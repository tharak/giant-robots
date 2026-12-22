// Robots for the tests: the same pilot and frame every time (combat/robots.js man), so what a unit can do on
// the map does not depend on a roll. Not a test file itself.

import { ROBOTS, man } from '../js/combat/robots.js';
import { mount, named } from '../js/sim/robots.js';
import { spawnUnit } from '../js/sim/rules.js';
import { FACTIONS } from '../js/sim/constants.js';

/** The robot `frame` with the lab's test pilot, at level 1. Bastion: 2 moves, land only, a hammer. Titan: the same with a cannon. */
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
export const putRobot = (world, side, h, frame = 'Bastion') => spawnUnit(world, side, h, 'robot', false, 0, { spec: steadySpec(frame) });

/** Gives `side` a pool of `n` of that robot, to deploy: their ids are p0, p1 and so on. */
export function pool(world, side = 0, n = 1) {
  const all = world.resource('Roster') ?? Array.from({ length: FACTIONS }, () => []);
  all[side] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, spec: steadySpec(), out: false }));
  world.setResource('Roster', all);
}

/** Leaves the robot of unit `id` with 1 point of hull. */
export function nearlyOut(world, id) {
  const r = world.get(id, 'Robot');
  r.taken = r.build.hull - 1;
}
