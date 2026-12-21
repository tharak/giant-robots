// Robots for the tests: the same pilot and frame every time (combat/robots.js man), so what a unit can do on
// the map does not depend on a roll. Not a test file itself.

import { ROBOTS, man } from '../js/combat/robots.js';
import { mount, named } from '../js/sim/robots.js';
import { spawnUnit } from '../js/sim/rules.js';

/** The robot `frame` with the lab's test pilot, at level 1. Bastion: 2 moves, sight 3, land only, a hammer. Titan: the same with a cannon. */
export function steadySpec(frame = 'Bastion') {
  const spec = man(ROBOTS.findIndex((r) => r.name === frame));
  return named({ ...spec, equipped: {}, pilot: { ...spec.pilot, name: 'Test', level: 1 } });
}

/** Puts that robot in the unit `id`. */
export function steady(world, id, frame = 'Bastion') {
  mount(world, id, steadySpec(frame));
  return id;
}

/** A robot of `side` on `h`, with the steady robot `frame` in it. */
export const putRobot = (world, side, h, frame = 'Bastion') => steady(world, spawnUnit(world, side, h, 'villager', false), frame);

/** Leaves the robot of unit `id` with 1 point of hull. */
export function nearlyOut(world, id) {
  const r = world.get(id, 'Robot');
  r.taken = r.build.hull - 1;
}
