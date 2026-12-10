// Questions the player asks of the world: where a unit can go, and where a bought
// unit can be placed. Pure reads: each asks the rule's own check (checkMove, checkBuy),
// which changes nothing, so the answers can never disagree with what the rules allow.

import { compareHex, sameHex, key, within } from '../core/hex.js';
import { snapshot, checkMove, checkBuy } from '../sim/rules.js';
import * as territory from '../sim/territory.js';

/** The unit standing on `h`, if any. */
export function unitOn(world, h) {
  return snapshot(world).find((u) => sameHex(u.hex, h)) ?? null;
}

/** The most coins any one of your provinces holds: the most a single unit can cost. */
export function bestTreasury(world) {
  return Math.max(0, ...territory.provinces(world, 0).map((p) => territory.coinsIn(world, p.bases)));
}

/** Whether you could buy a unit of `tier` at the base of the province holding `h` and place it there. */
export function canPlace(world, h, tier) {
  const province = territory.provinceOf(world, h);
  if (!territory.hasBase(province) || province.owner !== 0) return false;
  return allowed(() => checkBuy(world, 0, province.bases[0], tier, h));
}

/** Every tile in your provinces that a unit of `tier` can be placed on. */
export function placementSpots(world, tier) {
  const tiles = territory.provinces(world, 0).filter(territory.hasBase).flatMap((p) => p.tiles);
  return tiles.filter((h) => canPlace(world, h, tier));
}

/**
 * Hexes the unit may move, merge or conquer onto this turn. The candidates are its province and
 * every hex within its attack range of the province; the rules decide which of them it may take.
 */
export function reachTargets(world, unit) {
  const u = snapshot(world).find((x) => x.entity === unit);
  if (!u) return [];
  const province = territory.provinceOf(world, u.hex);
  if (!province) return [];
  const candidates = new Map();
  for (const t of province.tiles) for (const h of within(t, Math.max(1, u.attackRange))) candidates.set(key(h), h);
  return [...candidates.values()].sort(compareHex).filter((h) => allowed(() => checkMove(world, unit, h)));
}

function allowed(check) {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}
