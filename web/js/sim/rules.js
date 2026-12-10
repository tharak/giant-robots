// What a unit may do. A unit acts once per turn: it moves anywhere inside its
// province, merges with an equal unit it lands on, or conquers a tile next to its
// province. Conquest needs a unit stronger than everything protecting the tile.

import { compareHex, distance, sameHex, within, key, neighbors } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, ZOMBIES } from './constants.js';
import { priceOf, unitComponents, UnitType, TIERS } from './tier.js';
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
      unitName: world.get(id, 'Unit').unitName,
      mergeInto: world.get(id, 'Unit').mergeInto,
      fenced: world.get(id, 'Unit').fenced,
      canMove: world.get(id, 'Unit').canMove,
      rebelsAs: world.get(id, 'Unit').rebelsAs,
      resistances: world.get(id, 'Unit').resistances,
    };
  });
}

/**
 * Defence of the strongest unit defending `h`: a unit of the tile's owner defends the tiles within
 * its defence range of its own hex. The base is a unit, so it defends the tiles beside it. The
 * rebels own no tiles, so a rebel unit defends whatever the ground: a rebel base (a 0/1 at range
 * 0) defends its own hex, so only an attack of 2 or more takes it. Neutral tiles have no other
 * defence.
 */
export function protectionAt(world, h) {
  const owner = territory.ownerAt(world, h);
  let best = 0;
  // Every unit defends, the base included: its Defense component says how much and how far.
  for (const u of snapshot(world)) {
    // Rebels and zombies own no tiles, so they defend whatever the ground.
    const defends = u.side >= FACTIONS || (owner !== null && u.side === owner);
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
 * Throws unless `unit` may conquer `to`: the tile must be a terrain the unit can move onto, next to the unit's
 * province, and not protected by anything the unit can't beat. There are no exceptions.
 */
export function canConquer(world, unit, to) {
  const u = info(world, unit);
  conquestCheck(world, u, territory.provinceOf(world, u.hex), to);
}

/**
 * Throws unless a unit with the stats of `u` (side, attack, attackRange, attackType, canMove),
 * acting from `province`, may conquer `to`. A move and a buy placed outside the province both ask it.
 */
function conquestCheck(world, u, province, to) {
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  if (!territory.hasBase(province)) throw new CommandError('NotInProvince');
  // Your own tiles can be taken back only when they are cut off: in a province with no base.
  if (territory.ownerAt(world, to) === u.side && !territory.isCutOff(world, to)) throw new CommandError('NoMove');
  if (province.tiles.some((t) => sameHex(t, to))) throw new CommandError('NoMove');
  if (!province.tiles.some((t) => distance(t, to) <= u.attackRange)) throw new CommandError('TooFar');
  // Your own cut-off tiles have no protection against you.
  if (territory.ownerAt(world, to) === u.side) return;
  // A unit that resists the attack's type keeps its hex, whatever the attack.
  if (snapshot(world).some((o) => sameHex(o.hex, to) && o.resistances.includes(u.attackType))) throw new CommandError('Resists');
  if (u.attack <= protectionAt(world, to)) throw new CommandError('Protected');
}

/**
 * Throws unless `unit` may move onto `to` now, and changes nothing. Returns what the move would be:
 * `{kind: 'move'}`, `{kind: 'merge', other, tier}`, `{kind: 'eradicate', other}` or `{kind: 'conquer'}`.
 * `moveUnit` and the player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = ensureActive(world, unit);
  if (u.canMove.length === 0) throw new CommandError('CantMove');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  // A unit moves only onto the terrains in its canMove.
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  const province = territory.provinceOf(world, u.hex);
  if (!territory.hasBase(province)) throw new CommandError('NotInProvince');
  // A tile outside the unit's province is conquered, even one of its own side's that was cut off.
  if (!province.tiles.some((t) => sameHex(t, to))) {
    if (territory.ownerAt(world, to) === u.side && !territory.isCutOff(world, to)) throw new CommandError('OtherProvince');
    canConquer(world, unit, to);
    return { u, kind: 'conquer' };
  }
  const other = snapshot(world).find((o) => sameHex(o.hex, to) && o.entity !== unit);
  if (!other) return { u, kind: 'move' };
  // Two of your units of the same tier merge into their mergeInto, unless it is NONE.
  if (other.side === u.side && other.tier === u.tier && u.mergeInto !== UnitType.NONE && other.mergeInto === u.mergeInto) {
    return { u, kind: 'merge', other, tier: u.mergeInto };
  }
  // A pest (a rebel or a zombie) inside the province is killed by a unit whose attack beats its defence.
  if (other.side >= FACTIONS) {
    if (u.attack <= other.defense) throw new CommandError('Protected');
    return { u, kind: 'eradicate', other };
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
  if (plan.kind === 'eradicate') {
    // Killing a pest costs no regard: rebels and zombies hold none.
    world.despawn(plan.other.entity);
    setPosition(world, unit, to);
    return [{ type: 'Defeated', hex: to }];
  }
  return takeHex(world, unit, to);
}

/**
 * `unit` conquers `to`: the units there retreat or are destroyed, a base's coins are looted, and the
 * hex becomes its side's. A move and a buy placed outside the province both end here.
 */
function takeHex(world, unit, to) {
  const u = info(world, unit);
  const fromOwner = territory.ownerAt(world, to);
  const attacker = u.side;
  // Taking a faction's tile costs its regard for the attacker: one coin, plus its base's treasury.
  if (fromOwner !== null) {
    let coins = 1;
    if (territory.isBase(world, to)) coins += territory.coinsIn(world, [to]);
    relations.penalise(world, fromOwner, attacker, coins);
  }
  const events = [];
  // A unit within its own side's fence retreats instead of being destroyed (see retreatHex).
  // Every other unit on the hex is destroyed, the base too. A base's coins are looted by the attacker.
  let loot = 0;
  for (const other of snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit)) {
    const refuge = retreatHex(world, other);
    if (refuge) {
      world.get(other.entity, 'HexPos').hex = refuge;
      events.push({ type: 'Retreated', from: to, hex: refuge });
      continue;
    }
    // Killing a faction's unit costs its coin price in regard. Rebels and zombies hold no regard.
    if (other.side < FACTIONS) relations.penalise(world, other.side, attacker, priceOf(other.tier));
    if (world.has(other.entity, 'Base')) {
      loot += world.get(other.entity, 'Base').coins;
      events.push({ type: 'BaseDestroyed', hex: to, coins: world.get(other.entity, 'Base').coins });
    } else if (world.has(other.entity, 'HauntedBase')) {
      // A haunted base keeps the coins of the base it was until someone takes it.
      loot += world.get(other.entity, 'HauntedBase').coins;
      events.push({ type: 'BaseDestroyed', hex: to, coins: world.get(other.entity, 'HauntedBase').coins });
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

/**
 * Where a unit about to be defeated on its hex retreats to, or null when it is destroyed. Only a
 * faction's unit that can move retreats, and only from a hex inside its own side's fence (a hex a
 * tower or base of its side defends). It goes to a hex beside it, in the same province, that it can
 * enter and that holds no unit: the one with the most fence defence, then the one with the most
 * neighbours in the province, then the first in hex order.
 */
export function retreatHex(world, u) {
  if (u.side >= FACTIONS || u.canMove.length === 0) return null;
  if (!territory.fencedBy(world, u.hex, u.side)) return null;
  const province = territory.provinceOf(world, u.hex);
  if (!province) return null;
  const inside = new Set(province.tiles.map(key));
  const busy = new Set(snapshot(world).map((o) => key(o.hex)));
  const options = neighbors(u.hex)
    .filter((h) => inside.has(key(h)) && !busy.has(key(h)) && territory.canEnter(world, h, u.canMove))
    .map((h) => ({ h, score: fenceDefence(world, h, u.side) * 100 + neighbors(h).filter((n) => inside.has(key(n))).length }))
    .sort((a, b) => b.score - a.score || compareHex(a.h, b.h));
  return options[0]?.h ?? null;
}

/** The defence the fencing units of `side` (its towers and bases) give the hex `h`: 0 if none reaches it. */
function fenceDefence(world, h, side) {
  let best = 0;
  for (const o of snapshot(world)) {
    if (o.side === side && o.fenced && distance(o.hex, h) <= o.defenseRange) best = Math.max(best, o.defense);
  }
  return best;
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
  return id;
}

/** Turns the unit `id` into a unit of `tier`: its tier and every stat component change with it. */
export function setTier(world, id, tier) {
  const parts = unitComponents(tier);
  for (const [name, value] of Object.entries(parts)) world.insert(id, name, value);
}

/** Spawns the base of `side` on `h`, holding `coins`: a unit of tier 'base' with a Base component for its treasury. */
export function spawnBase(world, side, h, coins) {
  const id = spawnUnit(world, side, h, UnitType.BASE, false);
  world.insert(id, 'Base', { coins });
  return id;
}

/** Spawns a haunted base on `h` for the zombies, holding the `coins` of the base it was. */
export function spawnHauntedBase(world, h, coins) {
  const id = spawnUnit(world, ZOMBIES, h, UnitType.HAUNTED_BASE, false);
  world.insert(id, 'HauntedBase', { coins });
  return id;
}

/** Spawns a rebel base on `h`, holding `coins`: a rebel unit of tier 'rebelBase' with a RebelBase component for the rebels' coins. */
export function spawnRebelBase(world, h, coins) {
  const id = spawnUnit(world, REBELS, h, UnitType.REBEL_BASE, false);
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
  if (!territory.hasBase(province)) throw new CommandError('NoProvince');
  const have = territory.coinsIn(world, province.bases);
  if (have < priceOf(tier)) throw new CommandError('Cannot', { need: priceOf(tier), have });
  const inProvince = province.tiles.some((t) => sameHex(t, at));
  if (!inProvince) {
    // A unit that can move may be placed on a neutral hex within its reach of the province: it
    // conquers the hex as a move would, and has used its action.
    if (territory.ownerAt(world, at) !== null) throw new CommandError('Occupied');
    const stats = TIERS[tier];
    if (stats.canMove.length === 0 || stats.attack === 0) throw new CommandError('Occupied');
    conquestCheck(world, { ...stats, side }, province, at);
    return { province, mergeInto: null, conquer: true };
  }
  if (!territory.isLand(world, at)) throw new CommandError('Occupied');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  if (!occupant) return { province, mergeInto: null };
  // Placed on your own unit of the same tier: the two merge into the next tier.
  if (occupant.side === side && occupant.tier === tier && occupant.mergeInto !== UnitType.NONE) {
    return { province, mergeInto: occupant, tier: occupant.mergeInto };
  }
  throw new CommandError('Occupied');
}

/**
 * Buys a unit of `tier` at the base on `base`, placed on a free tile of its province, or on a
 * neutral hex in its reach, which it conquers.
 */
export function buy(world, base, tier, at) {
  const side = world.resource('Turn').side;
  const plan = checkBuy(world, side, base, tier, at);
  spend(world, plan.province.bases, priceOf(tier));
  if (plan.conquer) {
    // The unit lands among the hex's occupants, if any, and takes the hex as a conquering move
    // does; like a unit that conquered, it has used its action.
    const id = world.spawn({ Side: { side }, HexPos: { hex: at }, Acted: { acted: true }, ...unitComponents(tier) });
    return [{ type: 'Bought', hex: at, tier }, ...takeHex(world, id, at)];
  }
  if (!plan.mergeInto) {
    spawnUnit(world, side, at, tier, false);
    return [{ type: 'Bought', hex: at, tier }];
  }
  setTier(world, plan.mergeInto.entity, plan.tier);
  return [{ type: 'Merged', hex: at, tier: plan.tier }];
}
