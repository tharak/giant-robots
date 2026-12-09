// What a unit may do. A unit acts once per turn: it moves anywhere inside its
// province, merges with an equal unit it lands on, or conquers a tile next to its
// province. Conquest needs a unit stronger than everything protecting the tile.

import { distance, neighbors, sameHex, within, key } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, TOWN_DEFENSE } from './constants.js';
import { nextTier, priceOf, attackOf, defenseOf, attackRangeOf, defenseRangeOf, isFixed } from './tier.js';
import * as territory from './territory.js';
import * as relations from './relations.js';

/** Every unit on the map, in entity order. */
export function snapshot(world) {
  return world.query('HexPos', 'Side', 'Unit', 'Acted').map((id) => ({
    entity: id,
    hex: world.get(id, 'HexPos').hex,
    side: world.get(id, 'Side').side,
    tier: world.get(id, 'Unit').tier,
    moveRange: world.get(id, 'Unit').moveRange,
    acted: world.get(id, 'Acted').acted,
  }));
}

/**
 * Defence of the strongest unit or town defending `h`: a unit of the tile's owner defends the
 * tiles within its defence range of its own hex, and a town defends the tiles beside it.
 * Neutral tiles have no defence.
 */
export function protectionAt(world, h) {
  const owner = territory.ownerAt(world, h);
  if (owner === null) return 0;
  const area = [h, ...neighbors(h)];
  let best = 0;
  for (const u of snapshot(world)) {
    if (u.side === owner && distance(u.hex, h) <= defenseRangeOf(u.tier)) best = Math.max(best, defenseOf(u.tier));
  }
  for (const a of area) {
    if (territory.isTown(world, a) && territory.ownerAt(world, a) === owner) best = Math.max(best, TOWN_DEFENSE);
  }
  return best;
}

/**
 * The defence each empty tile shows: a unit defends the neighbouring tiles its owner holds within
 * its defence range, and a tile shows the strongest such defence. Tiles with a unit or town on
 * them are skipped, as their own stack already shows it. Returns { hex, count } for each tile.
 */
export function defenceMap(world) {
  const units = snapshot(world);
  const busy = new Set(units.map((u) => key(u.hex)));
  for (const id of world.query('HexPos', 'Town')) busy.add(key(world.get(id, 'HexPos').hex));
  const power = new Map();
  for (const u of units) {
    if (u.side >= FACTIONS) continue;
    for (const n of within(u.hex, defenseRangeOf(u.tier))) {
      if (busy.has(key(n)) || territory.ownerAt(world, n) !== u.side) continue;
      const k = key(n);
      const seen = power.get(k);
      power.set(k, { hex: n, count: Math.max(seen?.count ?? 0, defenseOf(u.tier)) });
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
 * province, and not protected by anything the unit can't beat. Heroes are the exception
 * and can take any tile next to their province.
 */
export function canConquer(world, unit, to) {
  const u = info(world, unit);
  if (territory.ownerAt(world, to) === u.side) throw new CommandError('NoMove');
  if (!territory.isLand(world, to)) throw new CommandError('Water');
  const province = territory.provinceOf(world, u.hex);
  if (!province) throw new CommandError('NotInProvince');
  if (!province.tiles.some((t) => distance(t, to) <= attackRangeOf(u.tier))) throw new CommandError('TooFar');
  if (u.tier === 'hero') return;
  if (attackOf(u.tier) <= protectionAt(world, to)) throw new CommandError('Protected');
}

/** Moves, merges or conquers with `unit`, then spends its action. Returns the events. */
export function moveUnit(world, unit, to) {
  const u = ensureActive(world, unit);
  if (isFixed(u.tier)) throw new CommandError('Fixed');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');

  if (territory.ownerAt(world, to) === u.side) {
    const province = territory.provinceOf(world, u.hex);
    if (!province) throw new CommandError('NotInProvince');
    if (!province.tiles.some((t) => sameHex(t, to))) throw new CommandError('OtherProvince');
    const others = snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit);
    if (others.length === 0) {
      setPosition(world, unit, to);
      return [{ type: 'Moved', unit, to }];
    }
    const other = others[0];
    const merged = nextTier(u.tier);
    if (other.side === u.side && other.tier === u.tier && merged) {
      world.despawn(unit);
      world.get(other.entity, 'Unit').tier = merged;
      return [{ type: 'Merged', hex: to, tier: merged }];
    }
    throw new CommandError('Blocked');
  }

  canConquer(world, unit, to);
  const fromOwner = territory.ownerAt(world, to);
  const attacker = u.side;
  // Taking a faction's tile costs its regard for the attacker: one coin, plus its town's treasury.
  if (fromOwner !== null) {
    let coins = 1;
    if (territory.isTown(world, to)) coins += territory.coinsIn(world, [to]);
    relations.penalise(world, fromOwner, attacker, coins);
  }
  const events = [];
  for (const other of snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit)) {
    // Killing a faction's unit costs its coin price in regard. Rebels hold no regard.
    if (other.side !== REBELS) relations.penalise(world, other.side, attacker, priceOf(other.tier));
    world.despawn(other.entity);
    events.push({ type: 'Defeated', hex: to });
  }
  // Taking the ground takes its rebel base too.
  const tile = territory.tileEntity(world, to);
  if (tile !== undefined) world.remove(tile, 'RebelBase');
  territory.setOwner(world, to, u.side);
  if (territory.isTown(world, to)) events.push({ type: 'TownCaptured', hex: to });
  setPosition(world, unit, to);
  events.push({ type: 'Conquered', hex: to, from: fromOwner });
  return events;
}

function setPosition(world, unit, to) {
  world.get(unit, 'HexPos').hex = to;
  world.get(unit, 'Acted').acted = true;
}

/** Spawns a unit of `tier` for `side` on `h`. `acted` says whether it starts already done for the turn. */
export function spawnUnit(world, side, h, tier, acted) {
  return world.spawn({ Side: { side }, HexPos: { hex: h }, Unit: { tier, moveRange: [0] }, Acted: { acted } });
}

/** Takes coins from the towns in order, up to `amount`. */
export function spend(world, towns, amount) {
  let left = amount;
  for (const h of towns) {
    const tile = territory.tileEntity(world, h);
    if (tile === undefined) continue;
    const town = world.get(tile, 'Town');
    const take = Math.min(town.coins, left);
    town.coins -= take;
    left -= take;
  }
}

/** Buys a unit of `tier` at the town on `town`, placed on a free tile of its province. */
export function buy(world, town, tier, at) {
  const side = world.resource('Turn').side;
  if (!territory.isTown(world, town)) throw new CommandError('NoTown');
  if (territory.ownerAt(world, town) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, town);
  if (!province) throw new CommandError('NoProvince');
  const have = territory.coinsIn(world, province.towns);
  if (have < priceOf(tier)) throw new CommandError('Cannot', { need: priceOf(tier), have });
  const inProvince = province.tiles.some((t) => sameHex(t, at));
  if (!inProvince || !territory.isLand(world, at) || territory.isTown(world, at)) throw new CommandError('Occupied');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  const merged = nextTier(tier);
  if (!occupant) {
    spend(world, province.towns, priceOf(tier));
    spawnUnit(world, side, at, tier, false);
    return [{ type: 'Bought', hex: at, tier }];
  }
  // Placed on your own unit of the same tier: the two merge into the next tier.
  if (occupant.side === side && occupant.tier === tier && merged) {
    spend(world, province.towns, priceOf(tier));
    world.get(occupant.entity, 'Unit').tier = merged;
    return [{ type: 'Merged', hex: at, tier: merged }];
  }
  throw new CommandError('Occupied');
}
