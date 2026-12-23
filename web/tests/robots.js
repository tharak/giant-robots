// Robots for the tests: the same pilot and frame every time (combat/robots.js man), so what a unit can do on
// the map does not depend on a roll. Not a test file itself.

import { plainSuit } from '../js/combat/suits.js';
import { mount, named } from '../js/sim/robots.js';
import { spawnUnit } from '../js/sim/rules.js';
import { FACTIONS } from '../js/sim/constants.js';

/** A plain robot in the set `frame`, its pilot of level 1. Taurus: 2 moves, land only, a hammer. Aquarius: the same with a cannon. */
export const steadySpec = (frame = 'Taurus') => named(plainSuit(frame));

/** Puts that robot in the unit `id`. */
export function steady(world, id, frame = 'Taurus') {
  mount(world, id, steadySpec(frame));
  return id;
}

/** A robot of `side` on `h`, with the steady robot `frame` in it. */
export const putRobot = (world, side, h, frame = 'Taurus') => spawnUnit(world, side, h, 'robot', false, 0, { spec: steadySpec(frame) });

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

/** Dice that roll `rolls`, one after the other, the last again and again (so not one that is rolled on, 96 or more): 95 makes any maneuver, 6 makes none. */
export function loaded(...rolls) {
  let i = 0;
  return { range: (lo, hi) => Math.min(hi - 1, Math.max(lo, rolls[Math.min(i++, rolls.length - 1)])), nextU32: () => 0, clone: () => loaded(...rolls.slice(Math.min(i, rolls.length - 1))) };
}
export const MAKES = 95;
export const SLIPS = 6;
