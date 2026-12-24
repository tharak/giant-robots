// The order of a round as the player sees it: who acts first, second and so on by initiative (sim/initiative.js), and the
// map as it will stand when one of their robots has its turn. Pure reads, and nothing hidden from the player is told.

import { snapshot, canMoveAtAll } from '../sim/rules.js';
import { planning, planAs, plannedRobot, ordersOf, turnIn } from '../sim/orders.js';
import { initiativeOf, placeOf, byPlace, robotKey } from '../sim/initiative.js';

/**
 * Every robot, tower and parasite the player sees that acts this round, the first to act first: each { entity, name, side, roll,
 * place }, `place` 1 for the first. `unseen(u)` says which units (snapshots) hide from the player: they are left out, so
 * the places have no gap to give them away.
 */
export function turnOrder(world, unseen = () => false) {
  return snapshot(world)
    .filter((u) => u.robot && !u.wreck && !u.off && (u.armed || canMoveAtAll(u)))
    .map((u) => ({ u, key: robotKey(world, u.entity) }))
    .filter(({ u, key }) => initiativeOf(world, key) !== null && !unseen(u))
    .sort((a, b) => byPlace(placeOf(world, a.key), placeOf(world, b.key)))
    .map(({ u, key }, i) => ({ entity: u.entity, name: u.name ?? u.unitName, side: u.side, roll: initiativeOf(world, key), place: i + 1 }));
}

/** The plans worked out for a plan on screen: how many of the orders come first -> the world by then. */
const plans = new WeakMap();

/**
 * The world of the session `s` as it stands when the player's unit `unit`, or, when that is null, their recruit `recruit`, has its
 * turn (sim/orders.js planAs): what it can be told to do is asked of this one. Outside the planning, the world on screen.
 */
export function worldAt(s, unit, recruit = null) {
  if (!s.game || s.replay || s.world === s.game || !planning(s.game) || ordersOf(s.game, s.me).length === 0) return s.world;
  const key = plannedRobot(s.game, s.me, unit, recruit);
  const n = turnIn(s.game, s.me, key);
  if (!plans.has(s.world)) plans.set(s.world, new Map());
  const known = plans.get(s.world);
  if (!known.has(n)) known.set(n, planAs(s.game, s.me, key));
  return known.get(n);
}
