// What a unit may do. A unit acts once per turn: it moves anywhere inside its
// province, merges with an equal unit it lands on, or conquers a tile next to its
// province. Conquest needs a unit stronger than everything protecting the tile.

import { compareHex, distance, sameHex, within, key } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS } from './constants.js';
import { nextTier, priceOf, unitComponents, canMergeTier, isFixed, REBEL } from './tier.js';
import * as territory from './territory.js';
import * as relations from './relations.js';

/** Every unit on the map, in entity order. */
export function snapshot(world) {
  return world.query('HexPos', 'Side', 'Unit', 'Acted', 'Attack', 'Defense', 'Upkeep').map((id) => {
    const attack = world.get(id, 'Attack');
    const defense = world.get(id, 'Defense');
    return {
      entity: id,
      hex: world.get(id, 'HexPos').hex,
      side: world.get(id, 'Side').side,
      tier: world.get(id, 'Unit').tier,
      acted: world.get(id, 'Acted').acted,
      attack: attack.value,
      attackRange: attack.range,
      attackType: attack.type,
      defense: defense.value,
      defenseRange: defense.range,
      armor: defense.armor,
      upkeep: world.get(id, 'Upkeep').coins,
      fixed: world.has(id, 'Fixed'),
      canMerge: world.get(id, 'Unit').canMerge,
    };
  });
}

/**
 * Defence of the strongest unit defending `h`: a unit of the tile's owner defends the tiles within
 * its defence range of its own hex. The base is a unit, so it defends the tiles beside it. The
 * rebels own no tiles, so a rebel unit defends whatever the ground: a rebel base (a 0/2 at range
 * 0) defends its own hex, so only an attack of 3 or more takes it. Neutral tiles have no other
 * defence.
 */
export function protectionAt(world, h) {
  const owner = territory.ownerAt(world, h);
  let best = 0;
  // Every unit defends, the base included: its Defense component says how much and how far.
  for (const u of snapshot(world)) {
    const defends = u.side === REBELS || (owner !== null && u.side === owner);
    if (defends && distance(u.hex, h) <= u.defenseRange) best = Math.max(best, u.defense);
  }
  return best;
}

/**
 * The defence each empty tile shows: a unit defends the neighbouring tiles its owner holds within
 * its defence range, and a tile shows the strongest such defence. Tiles with a unit (or the base) on
 * them are skipped, as their own stack already shows it. Returns { hex, count } for each tile.
 */
export function defenceMap(world) {
  const units = snapshot(world);
  const busy = new Set(units.map((u) => key(u.hex)));
  const power = new Map();
  for (const u of units) {
    if (u.side >= FACTIONS) continue;
    for (const n of within(u.hex, u.defenseRange)) {
      if (busy.has(key(n)) || territory.ownerAt(world, n) !== u.side) continue;
      const k = key(n);
      const seen = power.get(k);
      power.set(k, { hex: n, count: Math.max(seen?.count ?? 0, u.defense) });
    }
  }
  return [...power.values()];
}

function info(world, unit) {
  const u = snapshot(world).find((x) => x.entity === unit);
  if (!u) throw new CommandError('NoSuchUnit');
  return u;
}

/** The unit must exist, belong to the faction whose turn it is, and not have acted yet. */
function ensureActive(world, unit) {
  const u = info(world, unit);
  if (u.side !== world.resource('Turn').side) throw new CommandError('NotYourTurn');
  if (u.acted) throw new CommandError('Acted');
  return u;
}

/**
 * Throws unless `unit` may conquer `to`: the tile must be land, next to the unit's
 * province, and not protected by anything the unit can't beat. There are no exceptions.
 */
export function canConquer(world, unit, to) {
  const u = info(world, unit);
  if (!territory.isLand(world, to)) throw new CommandError('Water');
  const province = territory.provinceOf(world, u.hex);
  if (!province) throw new CommandError('NotInProvince');
  // Your own tiles can be taken back only when they are cut off from every base.
  if (territory.ownerAt(world, to) === u.side && territory.provinceOf(world, to)) throw new CommandError('NoMove');
  if (province.tiles.some((t) => sameHex(t, to))) throw new CommandError('NoMove');
  if (!province.tiles.some((t) => distance(t, to) <= u.attackRange)) throw new CommandError('TooFar');
  // Your own cut-off tiles have no protection against you.
  if (territory.ownerAt(world, to) === u.side) return;
  if (u.attack <= protectionAt(world, to)) throw new CommandError('Protected');
}

/**
 * Throws unless `unit` may move onto `to` now, and changes nothing. Returns what the move would be:
 * `{kind: 'move'}`, `{kind: 'merge', other, tier}` or `{kind: 'conquer'}`. `moveUnit` and the
 * player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = ensureActive(world, unit);
  if (u.fixed) throw new CommandError('Fixed');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  const province = territory.provinceOf(world, u.hex);
  if (!province) throw new CommandError('NotInProvince');
  // A tile outside the unit's province is conquered, even one of its own side's that was cut off.
  if (!province.tiles.some((t) => sameHex(t, to))) {
    if (territory.ownerAt(world, to) === u.side && territory.provinceOf(world, to)) throw new CommandError('OtherProvince');
    canConquer(world, unit, to);
    return { u, kind: 'conquer' };
  }
  const other = snapshot(world).find((o) => sameHex(o.hex, to) && o.entity !== unit);
  if (!other) return { u, kind: 'move' };
  // Two of your units merge only when they are the same tier and both can merge.
  if (other.side === u.side && other.tier === u.tier && u.canMerge && other.canMerge) {
    return { u, kind: 'merge', other, tier: nextTier(u.tier) };
  }
  throw new CommandError('Blocked');
}

/** Moves, merges or conquers with `unit`, then spends its action. Returns the events. */
export function moveUnit(world, unit, to) {
  const plan = checkMove(world, unit, to);
  const u = plan.u;
  if (plan.kind === 'move') {
    setPosition(world, unit, to);
    return [{ type: 'Moved', unit, to }];
  }
  if (plan.kind === 'merge') {
    world.despawn(unit);
    setTier(world, plan.other.entity, plan.tier);
    return [{ type: 'Merged', hex: to, tier: plan.tier }];
  }
  const fromOwner = territory.ownerAt(world, to);
  const attacker = u.side;
  // Taking a faction's tile costs its regard for the attacker: one coin, plus its base's treasury.
  if (fromOwner !== null) {
    let coins = 1;
    if (territory.isBase(world, to)) coins += territory.coinsIn(world, [to]);
    relations.penalise(world, fromOwner, attacker, coins);
  }
  const events = [];
  // Every unit on the hex is destroyed, the base too. A base's coins are looted by the attacker.
  let loot = 0;
  for (const other of snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit)) {
    // Killing a faction's unit costs its coin price in regard. Rebels hold no regard.
    if (other.side !== REBELS) relations.penalise(world, other.side, attacker, priceOf(other.tier));
    if (world.has(other.entity, 'Base')) {
      loot += world.get(other.entity, 'Base').coins;
      events.push({ type: 'BaseDestroyed', hex: to, coins: world.get(other.entity, 'Base').coins });
    } else {
      events.push({ type: 'Defeated', hex: to });
    }
    world.despawn(other.entity);
  }
  territory.setOwner(world, to, u.side);
  setPosition(world, unit, to);
  // The loot goes to the attacker's base nearest the destroyed one, ties to the first in hex order.
  if (loot > 0) {
    const nearest = world
      .query('HexPos', 'Base', 'Side')
      .filter((id) => world.get(id, 'Side').side === attacker)
      .map((id) => ({ id, hex: world.get(id, 'HexPos').hex }))
      .sort((a, b) => distance(a.hex, to) - distance(b.hex, to) || compareHex(a.hex, b.hex))[0];
    if (nearest) world.get(nearest.id, 'Base').coins += loot;
  }
  events.push({ type: 'Conquered', hex: to, from: fromOwner });
  return events;
}

function setPosition(world, unit, to) {
  world.get(unit, 'HexPos').hex = to;
  world.get(unit, 'Acted').acted = true;
}

/** Spawns a unit of `tier` for `side` on `h`. `acted` says whether it starts already done for the turn. */
export function spawnUnit(world, side, h, tier, acted) {
  // A hex holds one unit, the base included.
  if (world.query('HexPos', 'Unit').some((id) => sameHex(world.get(id, 'HexPos').hex, h))) {
    throw new Error(`spawnUnit: the hex ${h.q},${h.r} already holds a unit`);
  }
  const id = world.spawn({ Side: { side }, HexPos: { hex: h }, Acted: { acted }, ...unitComponents(tier) });
  // A rebel unit gets the rebel's stats; a fixed one (the rebel base) keeps its tier's.
  if (side === REBELS && !isFixed(tier)) makeRebelStats(world, id);
  return id;
}

/** Turns the unit `id` into a unit of `tier`: its tier and every stat component change with it. */
export function setTier(world, id, tier) {
  const parts = unitComponents(tier);
  for (const [name, value] of Object.entries(parts)) world.insert(id, name, value);
  if (!parts.Fixed) world.remove(id, 'Fixed');
}

/** Gives the unit `id` a rebel's stats: it attacks for 1, defends for nothing and pays no upkeep. */
/** Gives a rebel the rebel's stats (REBEL): every rebel is the same. */
export function makeRebelStats(world, id) {
  world.get(id, 'Unit').canMerge = REBEL.canMerge;
  world.get(id, 'Unit').fences = REBEL.fences;
  world.get(id, 'Attack').value = REBEL.attack;
  world.get(id, 'Defense').value = REBEL.defense;
  world.get(id, 'Upkeep').coins = REBEL.upkeep;
}

/** Spawns the base of `side` on `h`, holding `coins`: a unit of tier 'base' with a Base component for its treasury. */
export function spawnBase(world, side, h, coins) {
  const id = spawnUnit(world, side, h, 'base', false);
  world.insert(id, 'Base', { coins });
  return id;
}

/** Spawns a rebel base on `h`, holding `coins`: a rebel unit of tier 'rebelBase' with a RebelBase component for the rebels' coins. */
export function spawnRebelBase(world, h, coins) {
  const id = spawnUnit(world, REBELS, h, 'rebelBase', false);
  world.insert(id, 'RebelBase', { coins });
  return id;
}

/** Takes coins from the bases in order, up to `amount`. */
export function spend(world, bases, amount) {
  let left = amount;
  for (const h of bases) {
    const id = territory.baseAt(world, h);
    if (id === undefined) continue;
    const treasury = world.get(id, 'Base');
    const take = Math.min(treasury.coins, left);
    treasury.coins -= take;
    left -= take;
  }
}

/**
 * Throws unless `side` may buy a unit of `tier` at the base on `base` and place it on `at`, and
 * changes nothing. Returns the province and, when the unit lands on its twin, the unit it merges
 * into. `buy` and the player's placement spots both ask this.
 */
export function checkBuy(world, side, base, tier, at) {
  if (!territory.isBase(world, base)) throw new CommandError('NoBase');
  if (territory.ownerAt(world, base) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, base);
  if (!province) throw new CommandError('NoProvince');
  const have = territory.coinsIn(world, province.bases);
  if (have < priceOf(tier)) throw new CommandError('Cannot', { need: priceOf(tier), have });
  const inProvince = province.tiles.some((t) => sameHex(t, at));
  if (!inProvince || !territory.isLand(world, at)) throw new CommandError('Occupied');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  if (!occupant) return { province, mergeInto: null };
  // Placed on your own unit of the same tier: the two merge into the next tier.
  if (occupant.side === side && occupant.tier === tier && canMergeTier(tier) && occupant.canMerge) {
    return { province, mergeInto: occupant, tier: nextTier(tier) };
  }
  throw new CommandError('Occupied');
}

/** Buys a unit of `tier` at the base on `base`, placed on a free tile of its province. */
export function buy(world, base, tier, at) {
  const side = world.resource('Turn').side;
  const plan = checkBuy(world, side, base, tier, at);
  spend(world, plan.province.bases, priceOf(tier));
  if (!plan.mergeInto) {
    spawnUnit(world, side, at, tier, false);
    return [{ type: 'Bought', hex: at, tier }];
  }
  setTier(world, plan.mergeInto.entity, plan.tier);
  return [{ type: 'Merged', hex: at, tier: plan.tier }];
}
