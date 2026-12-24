// The order of a round as the player sees it: who acts first, second and so on by initiative (sim/initiative.js). A pure read, and
// nothing hidden from the player is told.

import { snapshot, canMoveAtAll } from '../sim/rules.js';
import { turnDone } from '../sim/round.js';
import { initiativeOf, placeOf, byPlace, robotKey } from '../sim/initiative.js';

/**
 * Every unit the player sees that acts this round, the first to act first: each { entity, name, side, roll,
 * place, done }, `place` 1 for the first, `done` whether its turn is over. `unseen(u)` says which units (snapshots) hide from the player: they are left out, so
 * the places have no gap to give them away.
 */
export function turnOrder(world, unseen = () => false) {
  return snapshot(world)
    .filter((u) => u.robot && !u.wreck && !u.off && (u.armed || canMoveAtAll(u) || world.has(u.entity, 'Base')))
    .map((u) => ({ u, key: robotKey(world, u.entity) }))
    .filter(({ u, key }) => initiativeOf(world, key) !== null && !unseen(u))
    .sort((a, b) => byPlace(placeOf(world, a.key), placeOf(world, b.key)))
    .map(({ u, key }, i) => ({ entity: u.entity, name: u.name ?? u.unitName, side: u.side, roll: initiativeOf(world, key), place: i + 1, done: turnDone(world, u.entity) }));
}
