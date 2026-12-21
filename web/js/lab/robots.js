// The combat lab's six robots (stat-lab.html): the parts they are made of, their weapons and armor,
// and their stats in each of the two systems tried there (percentile.js, rings.js). Nothing here
// is read by the game itself.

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

/** Weapons: the critical they cause, their bonus to hit and hits (percentile), their damage dice (rings). */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', type: 'slash', ob: 10, hits: 1, dice: [3, 2] },
  axe: { name: 'axe', type: 'slash', ob: 5, hits: 1.15, dice: [3, 2] },
  lance: { name: 'lance', type: 'puncture', ob: 10, hits: 1, dice: [3, 2] },
  hammer: { name: 'hammer', type: 'crush', ob: 0, hits: 1.3, dice: [2, 2] },
  rifle: { name: 'rifle', type: 'puncture', ranged: true, ob: 10, hits: 1.1, dice: [5, 2] },
  cannon: { name: 'cannon', type: 'crush', ranged: true, ob: 5, hits: 1.4, dice: [6, 2] },
  knife: { name: 'knife', type: 'slash', ob: 0, hits: 0.7, dice: [1, 2] },
  ram: { name: 'ram', type: 'crush', ob: -20, hits: 0.6, dice: [0, 1] },
});

/** The robots. `off`: what the left hand holds. Each system's stats add up to the same for all six. */
export const ROBOTS = Object.freeze([
  {
    name: 'Atlas', role: 'line knight', side: 0, armor: 'medium', main: 'saber', off: 'shield', skill: 60, rank: 2,
    percentile: { ag: 80, co: 80, me: 75, re: 70, sd: 75, em: 75, in: 70, pr: 75, qu: 60, st: 80 },
    rings: { reflexes: 3, awareness: 3, stamina: 3, willpower: 4, agility: 4, intelligence: 3, strength: 3, perception: 3, sync: 3, focus: 3 },
  },
  {
    name: 'Lancer', role: 'fast striker', side: 0, armor: 'light', main: 'lance', off: 'knife', skill: 60, rank: 2,
    percentile: { ag: 92, co: 65, me: 65, re: 70, sd: 65, em: 75, in: 80, pr: 50, qu: 98, st: 80 },
    rings: { reflexes: 4, awareness: 3, stamina: 3, willpower: 3, agility: 4, intelligence: 3, strength: 3, perception: 3, sync: 3, focus: 3 },
  },
  {
    name: 'Bastion', role: 'siege breaker', side: 0, armor: 'heavy', main: 'hammer', off: null, skill: 60, rank: 2,
    percentile: { ag: 65, co: 98, me: 60, re: 60, sd: 90, em: 70, in: 75, pr: 75, qu: 50, st: 97 },
    rings: { reflexes: 2, awareness: 3, stamina: 4, willpower: 4, agility: 3, intelligence: 2, strength: 5, perception: 2, sync: 3, focus: 4 },
  },
  {
    name: 'Cinder', role: 'duelist', side: 1, armor: 'light', main: 'axe', off: 'knife', skill: 60, rank: 2,
    percentile: { ag: 88, co: 75, me: 75, re: 65, sd: 60, em: 72, in: 70, pr: 55, qu: 90, st: 90 },
    rings: { reflexes: 4, awareness: 3, stamina: 3, willpower: 3, agility: 5, intelligence: 2, strength: 4, perception: 2, sync: 3, focus: 3 },
  },
  {
    name: 'Titan', role: 'gun platform', side: 1, armor: 'heavy', main: 'cannon', off: null, skill: 60, rank: 2,
    percentile: { ag: 94, co: 98, me: 75, re: 80, sd: 80, em: 60, in: 60, pr: 90, qu: 40, st: 63 },
    rings: { reflexes: 2, awareness: 2, stamina: 4, willpower: 4, agility: 3, intelligence: 3, strength: 4, perception: 3, sync: 3, focus: 4 },
  },
  {
    name: 'Vector', role: 'marksman', side: 1, armor: 'medium', main: 'rifle', off: 'knife', skill: 60, rank: 2,
    percentile: { ag: 98, co: 60, me: 90, re: 92, sd: 70, em: 80, in: 75, pr: 45, qu: 85, st: 45 },
    rings: { reflexes: 4, awareness: 3, stamina: 3, willpower: 3, agility: 2, intelligence: 4, strength: 2, perception: 5, sync: 3, focus: 3 },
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
