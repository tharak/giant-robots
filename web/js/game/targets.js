// Questions the player asks of the world: where a unit can go, and where a bought
// unit can be placed. Pure reads of the simulation; nothing changes here.

import { compareHex, neighbors, sameHex, key } from '../core/hex.js';
import { snapshot, canConquer } from '../sim/rules.js';
import { nextTier, isFixed, priceOf, upkeepOf } from '../sim/tier.js';
import * as territory from '../sim/territory.js';

/** The unit standing on `h`, if any. */
export function unitOn(world, h) {
  return snapshot(world).find((u) => sameHex(u.hex, h)) ?? null;
}

/** Upkeep of the units in the province that holds the town at `h`. */
export function baseUpkeep(world, h) {
  const province = territory.provinceOf(world, h);
  if (!province) return 0;
  return snapshot(world)
    .filter((u) => u.side === province.owner && province.tiles.some((t) => sameHex(t, u.hex)))
    .reduce((sum, u) => sum + upkeepOf(u.tier), 0);
}

/** The most coins any one of your provinces holds: the most a single unit can cost. */
export function bestTreasury(world) {
  return Math.max(0, ...territory.provinces(world, 0).map((p) => territory.coinsIn(world, p.towns)));
}

/** Whether a unit of `tier` could be placed on `h`: in one of your provinces whose coins cover the price, on free land or on your own unit of the same tier (they merge). */
export function canPlace(world, h, tier) {
  const province = territory.provinceOf(world, h);
  if (!province || province.owner !== 0) return false;
  if (territory.coinsIn(world, province.towns) < priceOf(tier)) return false;
  if (territory.isTown(world, h) || !territory.isLand(world, h)) return false;
  const occupant = unitOn(world, h);
  if (!occupant) return true;
  return occupant.side === 0 && occupant.tier === tier && nextTier(tier) !== null;
}

/** Every tile in your provinces that a unit of `tier` can be placed on. */
export function placementSpots(world, tier) {
  const tiles = territory.provinces(world, 0).flatMap((p) => p.tiles);
  return tiles.filter((h) => canPlace(world, h, tier));
}

/** Hexes the unit may move, merge or conquer onto this turn. */
export function reachTargets(world, unit) {
  const u = snapshot(world).find((x) => x.entity === unit);
  if (!u) return [];
  const province = territory.provinceOf(world, u.hex);
  if (!province) return [];
  if (u.acted || isFixed(u.tier)) return [];
  const all = snapshot(world);
  const out = [];
  for (const t of province.tiles) {
    if (sameHex(t, u.hex)) continue;
    const o = all.find((x) => sameHex(x.hex, t));
    if (!o) out.push(t);
    else if (o.side === u.side && o.tier === u.tier && nextTier(u.tier)) out.push(t);
  }
  const edge = new Map();
  for (const t of province.tiles) for (const n of neighbors(t)) edge.set(key(n), n);
  for (const h of [...edge.values()].sort(compareHex)) {
    if (territory.ownerAt(world, h) !== u.side && conquerable(world, unit, h)) out.push(h);
  }
  return out;
}

function conquerable(world, unit, h) {
  try {
    canConquer(world, unit, h);
    return true;
  } catch {
    return false;
  }
}
