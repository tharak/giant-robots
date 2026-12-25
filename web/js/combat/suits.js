// The combat lab's robots, one wearing each of the twelve sets whole (sets.js), and its test pilots. The tests and the
// examples of the rules use them too, as robots that are always the same.

import { SETS } from './sets.js';
import { MOUNTS, BODY_SLOTS, mounts, armorsOf } from './robots.js';
import { WEAPONS_CATEGORY } from './skills.js';

/** The bonus of every body part and attachment of the lab's robots. */
const LAB_BONUS = 10;
/** Weapons that leave a hand for a shield: the lab's robots with one have a plain one. */
const ONE_HANDED = Object.freeze(['saber', 'knife', 'gun']);
/** The lab's robots, one for each set: all of its parts and its weapon, and a medium core. */
export const ROBOTS = Object.freeze(Object.entries(SETS).map(([make, set]) => {
  const { kind } = set.weapon;
  const on = Object.keys(MOUNTS).find((m) => mounts(m, kind));
  const shield = ONE_HANDED.includes(kind);
  const makes = Object.fromEntries(BODY_SLOTS.map((slot) => [slot, make]));
  return {
    name: make, role: set.sign, core: 'medium', main: kind, off: shield ? 'shield' : null, makes, armor: armorsOf(makes),
    items: { core: 0, ...Object.fromEntries(BODY_SLOTS.map((slot) => [slot, LAB_BONUS])) },
    attachments: [{ kind, bonus: LAB_BONUS, on }, ...(shield ? [{ kind: 'shield', bonus: 0, on: 'onArmL' }] : [])],
    sets: { [make]: [...BODY_SLOTS, on] },
  };
}));

/** The pilot of every fight in the lab, to compare the robots alone: average, and preferring its weapons as every pilot does. */
export const TEST_PILOT = Object.freeze({
  name: 'Test pilot', role: 'the same in every robot', level: 1, trained: [], likes: { stats: [], skills: [WEAPONS_CATEGORY] },
  stats: { ag: 80, co: 75, me: 45, re: 70, sd: 70, em: 42, in: 70, pr: 43, qu: 85, st: 80 },
});

/** The test pilot, and two with the same points spent elsewhere, to see what a slow or an inattentive one costs. */
export const TEST_PILOTS = Object.freeze({
  sharp: { ...TEST_PILOT, label: 'quick and alert' },
  slow: { ...TEST_PILOT, label: 'slow', stats: { ...TEST_PILOT.stats, qu: 40, em: 65, pr: 65 } },
  distracted: { ...TEST_PILOT, label: 'inattentive', stats: { ...TEST_PILOT.stats, in: 20, em: 67, pr: 68 } },
});

/** The robot of number `robot` with `pilot` in it, ready to fight on `side`. */
export function man(robot, pilot = TEST_PILOT, side = 0) {
  const r = ROBOTS[robot];
  return { ...r, side, pilot, stats: pilot.stats };
}

/** Two robots to fight each other, by number, the same pilot in both. */
export const duel = (blue, red, pilot = TEST_PILOT) => [man(blue, pilot), man(red, pilot, 1)];

/** The lab's robot in the set `make`, all of its parts plain, with its pilot: always the same, for the tests and the examples of the rules. */
export function plainSuit(make) {
  const spec = man(ROBOTS.findIndex((r) => r.name === make));
  const none = Object.fromEntries(Object.keys(spec.items).map((k) => [k, 0]));
  return { ...spec, items: none, sets: {}, equipped: {}, pilot: { ...spec.pilot, name: 'Test' } };
}
