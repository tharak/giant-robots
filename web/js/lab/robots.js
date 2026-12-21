// The combat lab's six robots (stat-lab.html): the parts they are made of, their weapons and armor,
// and how each is built in the three systems tried there: percentile.js (after Rolemaster), rings.js
// (after Legend of the Five Rings) and game.js (the game's own rules). Each build only says what
// the robot bought: its system works out what that costs and what it comes to.

/** A robot's parts. `raises`: how hard the part is to aim at (rings.js), as L5R's Called Shot has it. */
export const PARTS = Object.freeze({
  sensor: { name: 'sensor', raises: 4 },
  head: { name: 'head', raises: 3 },
  torso: { name: 'torso', raises: 0 },
  waist: { name: 'waist', raises: 1 },
  armR: { name: 'right arm', raises: 1 },
  handR: { name: 'right hand', raises: 2 },
  armL: { name: 'left arm', raises: 1 },
  handL: { name: 'left hand', raises: 2 },
  legR: { name: 'right leg', raises: 1 },
  footR: { name: 'right foot', raises: 2 },
  legL: { name: 'left leg', raises: 1 },
  footL: { name: 'left foot', raises: 2 },
});
export const PART_IDS = Object.freeze(Object.keys(PARTS));

/** A part's condition, 0 to 4: the wireframe's green, yellow, orange, red and gone. */
export const CONDITIONS = Object.freeze(['intact', 'scratched', 'damaged', 'critical', 'destroyed']);
export const DESTROYED = 4;

/**
 * Weapons. `type`: the critical they cause; `hits`: how hard they hit (percentile). `category`: the
 * Rolemaster skill category. `skill` and `dice`: the L5R skill and damage, those of the weapon named
 * beside it; a gun's dice hold a bow's strength, as nothing is added to them.
 */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', type: 'slash', hits: 1, category: '1-H Edged', skill: 'Kenjutsu', dice: [3, 2] }, // katana
  axe: { name: 'axe', type: 'slash', hits: 1.15, category: '1-H Edged', skill: 'Heavy Weapons', dice: [0, 4] }, // ono
  lance: { name: 'lance', type: 'puncture', hits: 1, category: 'Pole Arms', skill: 'Spears', dice: [2, 2] }, // yari
  hammer: { name: 'hammer', type: 'crush', hits: 1.3, category: '2-Handed', skill: 'Heavy Weapons', dice: [3, 3] }, // tetsubo
  rifle: { name: 'rifle', type: 'puncture', ranged: true, hits: 1.1, category: 'Missile', skill: 'Kyujutsu', dice: [5, 2] }, // yumi
  cannon: { name: 'cannon', type: 'crush', ranged: true, hits: 1.4, category: 'Missile Artillery', skill: 'Kyujutsu', dice: [6, 2] }, // dai-kyu
  knife: { name: 'knife', type: 'slash', hits: 0.7, category: '1-H Edged', skill: 'Knives', dice: [1, 1] }, // tanto
  ram: { name: 'ram', type: 'crush', hits: 0.6, category: 'Striking', skill: 'Jiujutsu', dice: [0, 1] }, // unarmed
});

/**
 * The robots. `off`: what the left hand holds.
 *
 * `percentile`: the ten stats, bought from 660 points, and the ranks bought with development points, as
 * [category ranks, skill ranks] ('Body Development' has skill ranks only).
 * `rings`: the traits its family and its school raise, and the ranks bought with 40 experience.
 * `game`: the seven stats of the game, 14 points.
 */
export const ROBOTS = Object.freeze([
  {
    name: 'Atlas', role: 'line knight', side: 0, armor: 'medium', main: 'saber', off: 'shield',
    percentile: { stats: { ag: 85, co: 85, me: 68, re: 70, sd: 80, em: 31, in: 31, pr: 31, qu: 85, st: 92 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    rings: { family: 'agility', school: 'stamina', traits: { willpower: 3, reflexes: 3 }, skills: { Kenjutsu: 4, Defense: 3, Jiujutsu: 1, Knives: 1 } },
    game: { melee: 4, ranged: 1, range: 1, armor: 2, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Lancer', role: 'fast striker', side: 0, armor: 'light', main: 'lance', off: 'knife',
    percentile: { stats: { ag: 90, co: 75, me: 66, re: 65, sd: 75, em: 31, in: 31, pr: 31, qu: 94, st: 90 }, ranks: { main: [2, 2], off: [1, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    rings: { family: 'reflexes', school: 'agility', traits: { reflexes: 4, agility: 4 }, skills: { Spears: 3, Defense: 2, Knives: 1 } },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 3, move: 2, vision: 1 },
  },
  {
    name: 'Bastion', role: 'siege breaker', side: 0, armor: 'heavy', main: 'hammer', off: null,
    percentile: { stats: { ag: 75, co: 94, me: 65, re: 60, sd: 90, em: 31, in: 31, pr: 31, qu: 65, st: 94 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    rings: { family: 'strength', school: 'stamina', traits: { willpower: 3, agility: 3 }, skills: { 'Heavy Weapons': 4, Defense: 3, Jiujutsu: 1, Knives: 1 } },
    game: { melee: 4, ranged: 1, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Cinder', role: 'duelist', side: 1, armor: 'light', main: 'axe', off: 'knife',
    percentile: { stats: { ag: 90, co: 80, me: 60, re: 60, sd: 65, em: 31, in: 31, pr: 31, qu: 94, st: 94 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    rings: { family: 'strength', school: 'agility', traits: { agility: 4, reflexes: 3 }, skills: { 'Heavy Weapons': 4, Defense: 2, Knives: 1 } },
    game: { melee: 5, ranged: 1, range: 1, armor: 1, hp: 4, move: 1, vision: 1 },
  },
  {
    name: 'Titan', role: 'gun platform', side: 1, armor: 'heavy', main: 'cannon', off: null,
    percentile: { stats: { ag: 92, co: 94, me: 31, re: 90, sd: 90, em: 31, in: 90, pr: 31, qu: 45, st: 52 }, ranks: { main: [2, 2], 'Body Development': 2, 'Stun Removal': [2, 2] } },
    rings: { family: 'stamina', school: 'reflexes', traits: { willpower: 3, reflexes: 4 }, skills: { Kyujutsu: 4, Defense: 2, Jiujutsu: 1 } },
    game: { melee: 1, ranged: 4, range: 1, armor: 3, hp: 3, move: 1, vision: 1 },
  },
  {
    name: 'Vector', role: 'marksman', side: 1, armor: 'light', main: 'rifle', off: 'knife',
    percentile: { stats: { ag: 98, co: 70, me: 60, re: 60, sd: 70, em: 31, in: 31, pr: 31, qu: 88, st: 65 }, ranks: { main: [2, 2], off: [1, 2], 'Body Development': 2, 'Stun Removal': [1, 2] } },
    rings: { family: 'reflexes', school: 'stamina', traits: { reflexes: 4, void: 3 }, skills: { Kyujutsu: 3, Defense: 1, Knives: 1 } },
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
