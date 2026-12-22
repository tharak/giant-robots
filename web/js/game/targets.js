// Questions the player asks of the world: where a unit can go, and where a bought
// unit can be placed. Pure reads: each asks the rule's own check (checkMove, checkBuy),
// which changes nothing, so the answers can never disagree with what the rules allow.

import { compareHex, sameHex, key, within } from '../core/hex.js';
import { snapshot, unitSnapshot, unitMight, moveReach, checkMove, checkBuy } from '../sim/rules.js';
import { mapFigures } from '../sim/robots.js';
import { reserveRecruit } from '../sim/roster.js';
import * as territory from '../sim/territory.js';
import * as treasury from '../sim/treasury.js';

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
export function bestTreasury(world, side) {
  return Math.max(0, ...territory.provinces(world, side).map((p) => treasury.treasuryOf(world, p)));
}

/** `side`'s provinces that have a unit of its own in them: those that hold coins, in hex order. */
function yourProvinces(world, side) {
  return territory.provinces(world, side).filter((p) => treasury.isAlive(world, p));
}

/**
 * A hex of the province that would pay to deploy the recruit `recruit` (its id in the pool) on `h`: the first of
 * `side`'s provinces that may place it there (on its own tiles, or on any hex it can take in the robot's reach), or
 * null when none may.
 */
export function placementFrom(world, h, side, recruit) {
  for (const p of yourProvinces(world, side)) {
    if (allowed(() => checkBuy(world, side, p.tiles[0], h, recruit))) return p.tiles[0];
  }
  return null;
}

/**
 * Every hex `side` can deploy the recruit `recruit` on: tiles of its provinces, and every hex within the robot's
 * reach of them that it can take, neutral or a rival's.
 */
export function placementSpots(world, side, recruit) {
  const called = reserveRecruit(world, side, recruit);
  if (!called) return [];
  const reach = Math.max(1, mapFigures(called.spec).move.amount);
  const candidates = new Map();
  for (const p of yourProvinces(world, side)) {
    for (const t of p.tiles) for (const h of within(t, reach)) candidates.set(key(h), h);
  }
  return [...candidates.values()].sort(compareHex).filter((h) => placementFrom(world, h, side, recruit) !== null);
}

/**
 * Hexes the unit may go to this round: anywhere in its province (a jump) and the hexes it can walk
 * to beyond it (rules.js moveReach), less the ones the rules refuse.
 */
export function reachTargets(world, unit) {
  const u = unitSnapshot(world, unit);
  if (!u) return [];
  return [...moveReach(world, u).values()].map((r) => r.hex).sort(compareHex).filter((h) => allowed(() => checkMove(world, unit, h)));
}

/** Every hex some ready unit of `side` can go to this turn, each once, in hex order. */
export function takeableHexes(world, side) {
  const found = new Map();
  for (const u of snapshot(world)) {
    if (u.side !== side || u.acted || u.canMove.length === 0) continue;
    for (const h of reachTargets(world, u.entity)) found.set(key(h), h);
  }
  return [...found.values()].sort(compareHex);
}

/**
 * The ready unit of `side` that strikes the least hard (sim/robots.js mightOf) of those that can go to `h` this
 * turn. Ties go to the unit whose hex comes first.
 * Null when none can.
 */
export function weakestTaker(world, h, side) {
  const takers = snapshot(world)
    .filter((u) => u.side === side && !u.acted && u.canMove.length > 0)
    .filter((u) => reachTargets(world, u.entity).some((t) => sameHex(t, h)))
    .map((u) => ({ ...u, ...unitMight(world, u.entity) }))
    .sort((a, b) => a.power - b.power || compareHex(a.hex, b.hex));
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
