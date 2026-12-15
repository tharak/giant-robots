// Questions the player asks of the world: where a unit can go, and where a bought
// unit can be placed. Pure reads: each asks the rule's own check (checkMove, checkBuy),
// which changes nothing, so the answers can never disagree with what the rules allow.

import { compareHex, sameHex, key, within } from '../core/hex.js';
import { snapshot, unitSnapshot, checkMove, checkBuy } from '../sim/rules.js';
import { TIERS, ALL_TIERS } from '../sim/tier.js';
import * as territory from '../sim/territory.js';
import * as treasury from '../sim/treasury.js';

/** The unit standing on `h`, if any. */
export function unitOn(world, h) {
  for (const id of world.query('HexPos', 'Unit')) {
    const u = sameHex(world.get(id, 'HexPos').hex, h) ? unitSnapshot(world, id) : null;
    if (u) return u;
  }
  return null;
}

/** The side playing: whose provinces the questions below ask about when no side is given. */
const playing = (world) => world.resource('Turn').side;

/** The unit of `side` standing on `h`, if any: on a contested hex two sides' units stand together. */
export function unitOf(world, h, side) {
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    if (world.get(id, 'Side').side !== side || !sameHex(world.get(id, 'HexPos').hex, h)) continue;
    const u = unitSnapshot(world, id);
    if (u) return u;
  }
  return null;
}

/** The most coins any one of `side`'s provinces holds: the most a single unit can cost. */
export function bestTreasury(world, side = playing(world)) {
  return Math.max(0, ...territory.provinces(world, side).map((p) => treasury.treasuryOf(world, p)));
}

/** `side`'s provinces that have a unit of its own in them: those that hold coins, in hex order. */
function yourProvinces(world, side) {
  return territory.provinces(world, side).filter((p) => treasury.isAlive(world, p));
}

/**
 * A hex of the province that would pay for a unit of `tier` placed on `h`: the first of `side`'s
 * provinces that may place it there (on its own tiles, or on any hex it can take in the unit's
 * reach), or null when none may.
 */
export function placementFrom(world, h, tier, side = playing(world)) {
  for (const p of yourProvinces(world, side)) {
    if (allowed(() => checkBuy(world, side, p.tiles[0], tier, h))) return p.tiles[0];
  }
  return null;
}

/** Whether `side` could buy a unit of `tier` and place it on `h`. */
export function canPlace(world, h, tier, side = playing(world)) {
  return placementFrom(world, h, tier, side) !== null;
}

/**
 * Every hex a unit of `tier` can be placed on by `side`: tiles of its provinces, and every hex
 * within the unit's reach of them that it can take, neutral or a rival's.
 */
export function placementSpots(world, tier, side = playing(world)) {
  const reach = Math.max(1, TIERS[tier].attackRange);
  const candidates = new Map();
  for (const p of yourProvinces(world, side)) {
    for (const t of p.tiles) for (const h of within(t, reach)) candidates.set(key(h), h);
  }
  return [...candidates.values()].sort(compareHex).filter((h) => canPlace(world, h, tier, side));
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

/** Every hex some ready unit of `side` can go to this turn, each once, in hex order. */
export function takeableHexes(world, side = world.resource('Turn').side) {
  const found = new Map();
  for (const u of snapshot(world)) {
    if (u.side !== side || u.acted || u.canMove.length === 0) continue;
    for (const h of reachTargets(world, u.entity)) found.set(key(h), h);
  }
  return [...found.values()].sort(compareHex);
}

/**
 * The ready unit of `side` with the lowest attack that can act on `h` this turn: move there, merge,
 * or take it, whoever holds it. Ties go to the lower tier, then to the unit whose hex comes first.
 * Null when none can. `side` is the side whose turn it is, as only it can act.
 */
export function weakestTaker(world, h, side = world.resource('Turn').side) {
  const order = (tier) => (ALL_TIERS.includes(tier) ? ALL_TIERS.indexOf(tier) : ALL_TIERS.length);
  const takers = snapshot(world)
    .filter((u) => u.side === side && !u.acted && u.canMove.length > 0)
    .filter((u) => reachTargets(world, u.entity).some((t) => sameHex(t, h)))
    .sort((a, b) => a.attack - b.attack || order(a.tier) - order(b.tier) || compareHex(a.hex, b.hex));
  return takers[0]?.entity ?? null;
}

function allowed(check) {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}
