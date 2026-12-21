// The combat lab's six robots (stat-lab.html): the parts they are made of, their weapons and armor,
// and the pilots. A robot and its pilot fight as one by
// percentile.js (after Rolemaster); game.js (the game's own rules) has no pilots. Each build only says
// what was bought: its system works out what that costs and what it comes to.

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
 * Rolemaster skill category. On a map (field.js), a gun shoots to `range` hexes, with 10 less for each past `near`.
 */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', type: 'slash', hits: 1, category: '1-H Edged' },
  axe: { name: 'axe', type: 'slash', hits: 1.2, category: '1-H Edged' },
  lance: { name: 'lance', type: 'puncture', hits: 1.7, category: 'Pole Arms' },
  hammer: { name: 'hammer', type: 'crush', hits: 1.9, category: '2-Handed' },
  rifle: { name: 'rifle', type: 'puncture', ranged: true, range: 5, near: 2, hits: 1.8, category: 'Missile' },
  cannon: { name: 'cannon', type: 'crush', ranged: true, range: 4, near: 2, hits: 2.4, category: 'Missile Artillery' },
  knife: { name: 'knife', type: 'slash', hits: 0.7, category: '1-H Edged' },
  ram: { name: 'ram', type: 'crush', hits: 0.6, category: null },
});

/**
 * A robot has no stats and no ranks: it is worn, as armor is, and its parts are items. As Rolemaster has it, a
 * "+10 item" adds 10 to every skill it is used with. Each item: the parts it is made of, and what it helps.
 */
export const ITEMS = Object.freeze({
  weapon: { name: 'Main weapon', parts: ['handR'], does: 'Attacks with it (OB)' },
  arm: { name: 'Right arm', parts: ['armR'], does: 'Attacks with the main weapon (OB)' },
  off: { name: 'Left arm', parts: ['armL', 'handL'], does: 'What it holds: defence with a shield, or attacks with the spare weapon' },
  torso: { name: 'Torso', parts: ['torso'], does: 'Body Development: the hull' },
  waist: { name: 'Waist', parts: ['waist'], does: 'Defence (DB)' },
  head: { name: 'Head', parts: ['head'], does: 'Stun Removal and Signaling' },
  sensor: { name: 'Sensor', parts: ['sensor'], does: 'Observation and Locate Hidden' },
  legs: { name: 'Legs', parts: ['legR', 'legL'], does: 'Distance Running' },
  feet: { name: 'Feet', parts: ['footR', 'footL'], does: 'Climbing, Flying/Gliding and Hiding' },
});
/** What the items of every robot add up to, and the most in one: the highest the book prices (T-5.3). */
export const ITEM_POINTS = 60;
export const ITEM_MOST = 25;

/** The bonus that is left of an item of `r`: each step of damage to its parts takes a quarter, so a destroyed one gives nothing. */
export function itemOf(r, id) {
  const { parts } = ITEMS[id];
  const left = parts.reduce((sum, p) => sum + DESTROYED - (r.parts[p] ?? 0), 0) / (DESTROYED * parts.length);
  return Math.round(r.spec.items[id] * left);
}

/**
 * The robots. `off`: what the left hand holds. `items`: the bonus of each part, 60 in all, by steps of 5. `game`: the seven stats of the game, 14 points, which know no pilots.
 */
export const ROBOTS = Object.freeze([
  {
    name: 'Atlas', role: 'line knight', armor: 'medium', main: 'saber', off: 'shield',
    items: { weapon: 5, arm: 5, off: 5, torso: 10, waist: 0, head: 10, sensor: 10, legs: 10, feet: 5 },
    game: { melee: 4, ranged: 1, range: 1, armor: 2, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Lancer', role: 'fast striker', armor: 'light', main: 'lance', off: 'knife',
    items: { weapon: 5, arm: 5, off: 0, torso: 5, waist: 10, head: 5, sensor: 0, legs: 15, feet: 15 },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 3, move: 2, vision: 1 },
  },
  {
    name: 'Bastion', role: 'siege breaker', armor: 'heavy', main: 'hammer', off: null,
    items: { weapon: 10, arm: 5, off: 0, torso: 15, waist: 0, head: 10, sensor: 10, legs: 10, feet: 0 },
    game: { melee: 4, ranged: 1, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Cinder', role: 'duelist', armor: 'light', main: 'axe', off: 'knife',
    items: { weapon: 5, arm: 10, off: 0, torso: 5, waist: 10, head: 5, sensor: 0, legs: 10, feet: 15 },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Titan', role: 'gun platform', armor: 'heavy', main: 'cannon', off: null,
    items: { weapon: 10, arm: 5, off: 0, torso: 15, waist: 0, head: 5, sensor: 20, legs: 5, feet: 0 },
    game: { melee: 1, ranged: 4, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Vector', role: 'marksman', armor: 'light', main: 'rifle', off: 'knife',
    items: { weapon: 10, arm: 5, off: 0, torso: 5, waist: 5, head: 5, sensor: 15, legs: 5, feet: 10 },
    game: { melee: 1, ranged: 5, range: 2, armor: 1, hp: 3, move: 1, vision: 1 },
  },
]);

/**
 * The pilots: the mind, the hands and the skills. They wait until the robots are balanced: every fight
 * has TEST_PILOT in both robots. Each has learnt the weapon of the robot of its own number.
 *
 * `stats`: Rolemaster's ten, bought from 660 points. The rest are ranks bought with development
 * points: `body`, in Body Development; `weapons`, as [category ranks, skill ranks], in the order the pilot learnt them; `stun`, the
 * same for Stun Removal; `learnt`, in the skills of the map (skills.js).
 */
export const PILOTS = Object.freeze([
  {
    name: 'Mara', role: 'squad leader',
    stats: { ag: 85, co: 85, me: 68, re: 70, sd: 80, em: 31, in: 31, pr: 31, qu: 85, st: 92 },
    weapons: { saber: [2, 2] }, stun: [2, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 1, 'Athletic • Endurance': 2, Communications: 3 }, skills: { Observation: 1, 'Distance Running': 2, Signaling: 3, Foraging: 1 } },
  },
  {
    name: 'Juno', role: 'scout',
    stats: { ag: 90, co: 75, me: 66, re: 65, sd: 75, em: 31, in: 31, pr: 31, qu: 94, st: 90 },
    weapons: { lance: [2, 2], knife: [1, 2] }, stun: [1, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 1, 'Outdoor • Environmental': 2 }, skills: { Observation: 1, 'Distance Running': 2, Climbing: 1, 'Flying/Gliding': 1, Hiding: 1, Foraging: 2 } },
  },
  {
    name: 'Oskar', role: 'veteran searcher',
    stats: { ag: 75, co: 94, me: 65, re: 60, sd: 90, em: 31, in: 31, pr: 31, qu: 65, st: 94 },
    weapons: { hammer: [2, 2] }, stun: [2, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 2, 'Outdoor • Environmental': 2 }, skills: { 'Locate Hidden': 2, Observation: 1, 'Distance Running': 1, Foraging: 2 } },
  },
  {
    name: 'Kestrel', role: 'duelist',
    stats: { ag: 90, co: 80, me: 60, re: 60, sd: 65, em: 31, in: 31, pr: 31, qu: 94, st: 94 },
    weapons: { axe: [2, 2], knife: [0, 2] }, stun: [1, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 1, 'Athletic • Endurance': 2, 'Subterfuge • Stealth': 2 }, skills: { Observation: 1, 'Distance Running': 2, Climbing: 1, Hiding: 2 } },
  },
  {
    name: 'Ines', role: 'gunner',
    stats: { ag: 92, co: 94, me: 31, re: 90, sd: 90, em: 31, in: 90, pr: 31, qu: 45, st: 52 },
    weapons: { cannon: [2, 2] }, stun: [2, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 2, Communications: 3 }, skills: { Observation: 2, 'Locate Hidden': 1, 'Distance Running': 1, Signaling: 3 } },
  },
  {
    name: 'Wren', role: 'sniper',
    stats: { ag: 98, co: 70, me: 31, re: 45, sd: 70, em: 31, in: 75, pr: 31, qu: 88, st: 65 },
    weapons: { rifle: [2, 2], knife: [1, 2] }, stun: [1, 2], body: 2,
    learnt: { categories: { 'Awareness • Searching': 2 }, skills: { Observation: 2, Hiding: 2, 'Distance Running': 1, 'Flying/Gliding': 1 } },
  },
]);

/**
 * The pilot of every fight for now, to compare the robots alone: average, and trained the same with whatever weapons its robot holds (`weapons` is filled in by man).
 */
export const TEST_PILOT = Object.freeze({
  name: 'Test pilot', role: 'the same in every robot',
  stats: { ag: 80, co: 75, me: 45, re: 70, sd: 70, em: 42, in: 70, pr: 43, qu: 85, st: 80 },
  weapons: null, stun: [1, 2], body: 2,
  learnt: { categories: { 'Awareness • Searching': 1, 'Athletic • Endurance': 1, 'Athletic • Gymnastics': 1 }, skills: { Observation: 1, 'Locate Hidden': 1, 'Distance Running': 1, Climbing: 1, 'Flying/Gliding': 1, Hiding: 1, Foraging: 1, Signaling: 1 } },
});

/** The test pilot, and two with the same points spent elsewhere, to see what a slow or an inattentive one costs. */
export const TEST_PILOTS = Object.freeze({
  sharp: { ...TEST_PILOT, label: 'quick and alert' },
  slow: { ...TEST_PILOT, label: 'slow', stats: { ...TEST_PILOT.stats, qu: 40, em: 65, pr: 65 } },
  distracted: { ...TEST_PILOT, label: 'inattentive', stats: { ...TEST_PILOT.stats, in: 20, em: 67, pr: 68 }, learnt: { ...TEST_PILOT.learnt, skills: { ...TEST_PILOT.learnt.skills, Observation: 0 } } },
});

/** Two ranks with the main weapon and its category; two with the spare one, and one with its category if that is another. */
function trainedFor({ main, off }) {
  const weapons = { [main]: [2, 2] };
  if (off && off !== 'shield') weapons[off] = [WEAPONS[off].category === WEAPONS[main].category ? 0 : 1, 2];
  return weapons;
}

/**
 * The robot of number `robot` with `pilot` in it, ready to fight on `side`: the pilot's stats
 * and ranks, the robot's armor and items.
 */
export function man(robot, pilot = TEST_PILOT, side = 0) {
  const r = ROBOTS[robot];
  return { ...r, side, pilot: pilot.weapons ? pilot : { ...pilot, weapons: trainedFor(r) }, stats: pilot.stats };
}

/** Two robots to fight each other, by number, the same pilot in both. */
export const duel = (blue, red, pilot = TEST_PILOT) => [man(blue, pilot), man(red, pilot, 1)];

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
