// Questions the player asks of the world: where a unit can go, and where a deployed
// unit can be placed. Pure reads: each asks the rule's own check (checkMove, checkDeploy),
// which changes nothing, so the answers can never disagree with what the rules allow.

import { compareHex, sameHex, key } from '../core/hex.js';
import { snapshot, unitSnapshot, unitMight, moveReach, checkMove, checkDeploy, deployReach, mayComeOut, basesOf } from '../sim/rules.js';

/** The unit of `side` standing on `h`, else a wreck of it there, if any. */
export function unitOf(world, h, side) {
  let wreck = null;
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    if (world.get(id, 'Side').side !== side || !sameHex(world.get(id, 'HexPos').hex, h)) continue;
    const u = unitSnapshot(world, id);
    if (u && !u.wreck) return u;
    wreck ??= u;
  }
  return wreck;
}

/** The hex of the mothership `side` would deploy the recruit `recruit` (its id in the pool) from onto `h`, or null when none may (rules.js checkDeploy). */
export const placementFrom = (world, h, side, recruit) => basesOf(world, side).find((b) => allowed(() => checkDeploy(world, side, b, h, recruit))) ?? null;

/** Where the unit `unit` can go this round, on foot (rules.js moveReach), by hex key. */
function reachOfUnit(world, unit) {
  const u = unitSnapshot(world, unit);
  return !u || u.acted || u.off ? new Map() : moveReach(world, u);
}

/** The same for `side`'s recruit `recruit`: beside its motherships, and as far on as the robot walks from there (deployReach). */
function reachOfRecruit(world, side, recruit) {
  const found = new Map();
  for (const b of basesOf(world, side)) {
    let called;
    try {
      called = mayComeOut(world, side, b, recruit);
    } catch {
      continue;
    }
    for (const [k, way] of deployReach(world, side, b, called)) if (!(found.get(k)?.chance >= way.chance)) found.set(k, { ...way, from: b });
  }
  return found;
}

const hexesOf = (reach) => [...reach.values()].map((way) => way.hex).sort(compareHex);
/** Every hex `side` can deploy the recruit `recruit` on. */
export const placementSpots = (world, side, recruit) => hexesOf(reachOfRecruit(world, side, recruit));
/** Every hex the unit `unit` can go to this round. */
export const reachTargets = (world, unit) => hexesOf(reachOfUnit(world, unit));
/** The chance (0 to 1) that what is held gets to each hex it can be sent to, by hex key: the unit `unit`, or, when it is null, `side`'s recruit `recruit`. */
export const chances = (world, unit, side, recruit) => new Map([...(unit !== null ? reachOfUnit(world, unit) : reachOfRecruit(world, side, recruit))].map(([k, way]) => [k, way.chance]));

/** The way what is held (as in `chances`) goes to `h`: the hexes it goes through from where it sets out (`points`), and how many of its steps take no roll (`sure`). Null when it can't go there. */
export function wayTo(world, unit, side, recruit, h) {
  const way = (unit !== null ? reachOfUnit(world, unit) : reachOfRecruit(world, side, recruit)).get(key(h));
  return way ? { points: [way.from ?? world.get(unit, 'HexPos').hex, ...way.path], sure: way.sure } : null;
}

/** Every hex some ready unit of `side` can go to this turn, each once, in hex order. `at(unit)` is the world as that unit's turn finds it (turn-order.js worldAt). */
export function takeableHexes(world, side, at = () => world) {
  const found = new Map();
  for (const u of snapshot(world)) {
    if (u.side !== side || u.acted || u.canMove.length === 0) continue;
    for (const h of reachTargets(at(u.entity), u.entity)) found.set(key(h), h);
  }
  return [...found.values()].sort(compareHex);
}

/**
 * The ready unit of `side` that strikes the least hard (sim/robots.js mightOf) of those that can go to `h` this
 * turn. Ties go to the unit whose hex comes first.
 * Null when none can. `at` as in takeableHexes.
 */
export function weakestTaker(world, h, side, at = () => world) {
  const takers = snapshot(world)
    .filter((u) => u.side === side && !u.acted && u.canMove.length > 0)
    .filter((u) => reachTargets(at(u.entity), u.entity).some((t) => sameHex(t, h)))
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
