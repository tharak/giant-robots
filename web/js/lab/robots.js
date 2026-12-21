// The combat lab's six robots (stat-lab.html): the parts they are made of, their weapons and armor,
// and how each is built in the two systems there: percentile.js (after Rolemaster) and game.js (the
// game's own rules). Each build only says what
// the robot bought: its system works out what that costs and what it comes to.

/** A robot's parts. */
export const PARTS = Object.freeze({
  sensor: { name: 'sensor' },
  head: { name: 'head' },
  torso: { name: 'torso' },
  waist: { name: 'waist' },
  armR: { name: 'right arm' },
  handR: { name: 'right hand' },
  armL: { name: 'left arm' },
  handL: { name: 'left hand' },
  legR: { name: 'right leg' },
  footR: { name: 'right foot' },
  legL: { name: 'left leg' },
  footL: { name: 'left foot' },
});
export const PART_IDS = Object.freeze(Object.keys(PARTS));

/** A part's condition, 0 to 4: the wireframe's green, yellow, orange, red and gone. */
export const CONDITIONS = Object.freeze(['intact', 'scratched', 'damaged', 'critical', 'destroyed']);
export const DESTROYED = 4;

/**
 * Weapons. `type`: the critical they cause; `hits`: how hard they hit (percentile). `category`: the
 * Rolemaster skill category.
 */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', type: 'slash', hits: 1, category: '1-H Edged' },
  axe: { name: 'axe', type: 'slash', hits: 1.15, category: '1-H Edged' },
  lance: { name: 'lance', type: 'puncture', hits: 1, category: 'Pole Arms' },
  hammer: { name: 'hammer', type: 'crush', hits: 1.3, category: '2-Handed' },
  rifle: { name: 'rifle', type: 'puncture', ranged: true, hits: 1.1, category: 'Missile' },
  cannon: { name: 'cannon', type: 'crush', ranged: true, hits: 1.4, category: 'Missile Artillery' },
  knife: { name: 'knife', type: 'slash', hits: 0.7, category: '1-H Edged' },
  ram: { name: 'ram', type: 'crush', hits: 0.6, category: 'Striking' },
});

/**
 * The robots. `off`: what the left hand holds.
 *
 * `percentile`: the ten stats, bought from 660 points, and the ranks bought with development points, as
 * [category ranks, skill ranks] ('Body Development' has skill ranks only).
 * `learnt`: the ranks bought with the rest of the points, in the skills of the map (skills.js).
 * `game`: the seven stats of the game, 14 points.
 */
export const ROBOTS = Object.freeze([
  {
    name: 'Atlas', role: 'line knight', side: 0, armor: 'medium', main: 'saber', off: 'shield',
    percentile: { stats: { ag: 85, co: 85, me: 68, re: 70, sd: 80, em: 31, in: 31, pr: 31, qu: 85, st: 92 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    learnt: { categories: { 'Awareness • Searching': 1, 'Athletic • Endurance': 2, Communications: 3 }, skills: { Observation: 1, 'Distance Running': 2, Signaling: 3, Foraging: 1 } },
    game: { melee: 4, ranged: 1, range: 1, armor: 2, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Lancer', role: 'fast striker', side: 0, armor: 'light', main: 'lance', off: 'knife',
    percentile: { stats: { ag: 90, co: 75, me: 66, re: 65, sd: 75, em: 31, in: 31, pr: 31, qu: 94, st: 90 }, ranks: { main: [2, 2], off: [1, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    learnt: { categories: { 'Awareness • Searching': 1, 'Outdoor • Environmental': 2 }, skills: { Observation: 1, 'Distance Running': 2, Climbing: 1, 'Flying/Gliding': 1, Hiding: 1, Foraging: 2 } },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 3, move: 2, vision: 1 },
  },
  {
    name: 'Bastion', role: 'siege breaker', side: 0, armor: 'heavy', main: 'hammer', off: null,
    percentile: { stats: { ag: 75, co: 94, me: 65, re: 60, sd: 90, em: 31, in: 31, pr: 31, qu: 65, st: 94 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    learnt: { categories: { 'Awareness • Searching': 2, 'Outdoor • Environmental': 2 }, skills: { 'Locate Hidden': 2, Observation: 1, 'Distance Running': 1, Foraging: 2 } },
    game: { melee: 4, ranged: 1, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Cinder', role: 'duelist', side: 1, armor: 'light', main: 'axe', off: 'knife',
    percentile: { stats: { ag: 90, co: 80, me: 60, re: 60, sd: 65, em: 31, in: 31, pr: 31, qu: 94, st: 94 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    learnt: { categories: { 'Awareness • Searching': 1, 'Athletic • Endurance': 2, 'Subterfuge • Stealth': 2 }, skills: { Observation: 1, 'Distance Running': 2, Climbing: 1, Hiding: 2 } },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Titan', role: 'gun platform', side: 1, armor: 'heavy', main: 'cannon', off: null,
    percentile: { stats: { ag: 92, co: 94, me: 31, re: 90, sd: 90, em: 31, in: 90, pr: 31, qu: 45, st: 52 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    learnt: { categories: { 'Awareness • Searching': 2, Communications: 3 }, skills: { Observation: 2, 'Locate Hidden': 1, 'Distance Running': 2, Signaling: 3 } },
    game: { melee: 1, ranged: 4, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Vector', role: 'marksman', side: 1, armor: 'light', main: 'rifle', off: 'knife',
    percentile: { stats: { ag: 98, co: 70, me: 31, re: 45, sd: 70, em: 31, in: 75, pr: 31, qu: 88, st: 65 }, ranks: { main: [2, 2], off: [1, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    learnt: { categories: { 'Awareness • Searching': 2 }, skills: { Observation: 2, Hiding: 2, 'Distance Running': 1, 'Flying/Gliding': 1 } },
    game: { melee: 1, ranged: 5, range: 2, armor: 1, hp: 3, move: 1, vision: 1 },
  },
]);

const gone = (r, part) => r.parts[part] >= DESTROYED;

/** The weapon `r` fights with: the right hand's, else the left's, else it rams. */
export function weaponOf(r) {
  if (!gone(r, 'armR') && !gone(r, 'handR')) return WEAPONS[r.spec.main];
  const off = r.spec.off;
  if (off && off !== 'shield' && !gone(r, 'armL') && !gone(r, 'handL')) return WEAPONS[off];
  return WEAPONS.ram;
}

/** Whether `r` still holds a shield. */
export const hasShield = (r) => r.spec.off === 'shield' && !gone(r, 'armL') && !gone(r, 'handL');

/** How badly `r` aims for want of a sensor and a head, in steps: 0 to 3. */
export const blindness = (r) => (gone(r, 'sensor') ? 1 : 0) + (gone(r, 'head') ? 2 : 0);

/** How badly `r` dodges for want of legs, feet and waist, in steps: 0 to 4. */
export function lameness(r) {
  const side = (leg, foot) => (gone(r, leg) ? 2 : gone(r, foot) ? 1 : 0);
  return Math.min(4, side('legR', 'footR') + side('legL', 'footL') + (gone(r, 'waist') ? 2 : 0));
}

/** What goes with a limb when it is destroyed. */
const HANGS = Object.freeze({ armR: 'handR', armL: 'handL', legR: 'footR', legL: 'footL' });

/**
 * Adds `steps` to the condition of `part`, never past destroyed. An arm takes its hand with it, a
 * leg its foot. Returns whether this destroyed it.
 */
export function hurtPart(r, part, steps) {
  const before = r.parts[part];
  r.parts[part] = Math.min(DESTROYED, before + steps);
  if (r.parts[part] === DESTROYED && HANGS[part]) r.parts[HANGS[part]] = DESTROYED;
  return before < DESTROYED && r.parts[part] === DESTROYED;
}
