// What a robot is made of. A frame is only a skeleton with a core in it. The body parts of the twelve sets go on it, each
// with an armor of its own, and the parts carry the attachments: weapons and all the rest. A robot and its pilot fight as one by percentile.js (after Rolemaster).

import { SETS } from './sets.js';

/** A robot's parts. */
export const PARTS = Object.freeze({
  sensor: { name: 'sensor' },
  head: { name: 'head' },
  chest: { name: 'chest' },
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
 * Rolemaster skill category. `size`: where it can be mounted (MOUNTS). A shield is for parrying (percentile.js parryOf), and
 * bashes when no other weapon is left, `bash` better than a ram. On a map (sim/combat.js), a gun shoots to `range` hexes, with 10 less for each past `near`;
 * what `flies` goes over whatever stands between.
 */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', size: 'medium', type: 'slash', hits: 1, category: '1-H Edged' },
  axe: { name: 'axe', size: 'heavy', type: 'slash', hits: 1.3, category: '1-H Edged' },
  lance: { name: 'lance', size: 'heavy', type: 'puncture', hits: 1.9, category: 'Pole Arms' },
  hammer: { name: 'hammer', size: 'medium', type: 'crush', hits: 1.9, category: '2-Handed' },
  rifle: { name: 'rifle', size: 'heavy', type: 'puncture', ranged: true, range: 8, near: 4, hits: 1.8, category: 'Missile' },
  cannon: { name: 'cannon', size: 'heavy', type: 'crush', ranged: true, range: 6, near: 3, hits: 2.4, category: 'Missile Artillery' },
  gun: { name: 'gun', size: 'light', type: 'puncture', ranged: true, range: 4, near: 2, hits: 1, category: 'Missile' },
  drones: { name: 'drones', size: 'heavy', type: 'puncture', ranged: true, flies: true, range: 6, near: 4, hits: 1.7, category: 'Missile Artillery' },
  knife: { name: 'knife', size: 'light', type: 'slash', hits: 0.7, category: '1-H Edged' },
  shield: { name: 'shield', size: 'medium', type: 'crush', hits: 0.8, bash: 10, category: null },
  ram: { name: 'ram', type: 'crush', hits: 0.6, category: null },
});

/** The sizes of weapons and attachments, the smallest first. */
export const SIZES = Object.freeze(['light', 'medium', 'heavy']);

/** The skill of a weapon has its name. */
const skillName = (weapon) => `${weapon[0].toUpperCase()}${weapon.slice(1)}`;

/** The energy a core stores, by its size. A heavier one weighs more, as armor does (percentile.js burden). */
export const CORES = Object.freeze({ light: { store: 20 }, medium: { store: 30 }, heavy: { store: 40 } });
/** The energy a robot uses each round (sim/energy.js): for its frame, and for each attachment by its size. */
export const FRAME_USES = 5;
export const ATTACHMENT_USES = Object.freeze({ light: 0, medium: 1, heavy: 2 });

/**
 * A robot has no stats and no ranks: it is worn, as armor is, and its parts are items. As Rolemaster has it, a
 * "+10 item" adds 10 to what it is used with. A body part `helps` whole categories of skills, the same in every set; an
 * attachment (ATTACHMENTS) single skills; the core none: it is the robot's energy. A frame with a core in it is a working
 * robot, naked: all the rest only adds. `parts`: by whose damage the item in the slot loses its bonus.
 * An arm or a leg gives half of its bonus: the two make a whole.
 */
export const ITEMS = Object.freeze({
  core: { name: 'Core', parts: ['chest'], helps: [] },
  head: { name: 'Head', parts: ['head'], helps: ['Awareness • Searching'] },
  chest: { name: 'Chest', parts: ['chest'], helps: ['Body Development'] },
  waist: { name: 'Waist', parts: ['waist'], helps: ['Athletic • Gymnastics'] },
  armR: { name: 'Right arm', parts: ['armR'], helps: ['Athletic • Brawn'] },
  armL: { name: 'Left arm', parts: ['armL'], helps: ['Athletic • Brawn'] },
  legR: { name: 'Right leg', parts: ['legR', 'footR'], helps: ['Athletic • Endurance'] },
  legL: { name: 'Left leg', parts: ['legL', 'footL'], helps: ['Athletic • Endurance'] },
});
/** The slots that take a body part. Every body part is of one of the sets (sets.js). */
export const BODY_SLOTS = Object.freeze(['head', 'chest', 'waist', 'armR', 'armL', 'legR', 'legL']);

/**
 * Attachments: they are no part of the body, but are fixed on one. `size`: where they fit (MOUNTS). `helps`: the
 * skills they add their bonus to; Body Development is the hull. A weapon is one too, and helps the skill of its own name;
 * a shield helps Swashbuckling, all of its bonus defence.
 */
export const ATTACHMENTS = Object.freeze({
  ...Object.fromEntries(Object.entries(WEAPONS).filter(([kind]) => kind !== 'ram').map(([kind, w]) => {
    const name = skillName(kind);
    return [kind, { name, size: w.size, helps: [kind === 'shield' ? 'Swashbuckling' : name] }];
  })),
  sensor: { name: 'Sensor', size: 'light', helps: ['Observation', 'Locate Hidden'] },
  horn: { name: 'Horn', size: 'light', helps: ['Weight-lifting'] },
  antenna: { name: 'Antenna', size: 'light', helps: ['Signaling'] },
  // Sends the mothership's energy on (sim/energy.js).
  relay: { name: 'Relay', size: 'medium', helps: ['Signaling'] },
  // Repairs the robots beside it (sim/economy.js mending).
  repair: { name: 'Repair arm', size: 'medium', helps: ['Metal-crafts'] },
  camouflage: { name: 'Camouflage', size: 'heavy', helps: ['Hiding'] },
  propulsor: { name: 'Propulsor', size: 'medium', helps: ['Distance Running', 'Sprinting'] },
  grapple: { name: 'Grapple', size: 'medium', helps: ['Climbing', 'Scaling'] },
  gyro: { name: 'Gyro', size: 'medium', helps: ['Acrobatics', 'Tumbling'] },
  jetpack: { name: 'Jetpack', size: 'heavy', helps: ['Flying/Gliding', 'Jumping'] },
  plating: { name: 'Plating', size: 'heavy', helps: ['Body Development'] },
  cargo: { name: 'Cargo pack', size: 'heavy', helps: ['Foraging', 'Survival'] },
});
/** Where a frame takes attachments, one on each: the part of the body, and the size it carries. */
export const MOUNTS = Object.freeze({
  onHead: { name: 'On the head', part: 'head', size: 'light' },
  onArmR: { name: 'On the right arm', part: 'armR', size: 'medium' },
  onArmL: { name: 'On the left arm', part: 'armL', size: 'medium' },
  onChest: { name: 'On the chest', part: 'chest', size: 'medium' },
  onWaist: { name: 'On the waist', part: 'waist', size: 'medium' },
  onLegR: { name: 'On the right leg', part: 'legR', size: 'medium' },
  onLegL: { name: 'On the left leg', part: 'legL', size: 'medium' },
  // The back belongs to the chest.
  onBack: { name: 'On the back', part: 'chest', size: 'heavy' },
});
/** Whether the attachment `kind` can be fixed on `mount`: both must be of the same size. */
export const mounts = (mount, kind) => ATTACHMENTS[kind].size === MOUNTS[mount].size;
/** Every slot of a frame: for its core and body parts, then its mounts. */
export const SLOTS = Object.freeze({ ...ITEMS, ...MOUNTS });

/** The bonus that is left of the item in slot `id` of `r`: each step of damage to its parts takes a quarter, so a destroyed one gives nothing. */
export function itemOf(r, id) {
  const { parts } = ITEMS[id];
  const left = parts.reduce((sum, p) => sum + DESTROYED - (r.parts[p] ?? 0), 0) / (DESTROYED * parts.length);
  return Math.round(r.spec.items[id] * left);
}

/** Which slot of the frame each part of the robot belongs to. */
export const SLOT_OF = Object.freeze({ sensor: 'head', head: 'head', chest: 'chest', waist: 'waist', armR: 'armR', handR: 'armR', armL: 'armL', handL: 'armL', legR: 'legR', footR: 'legR', legL: 'legL', footL: 'legL' });
/** The armor of a frame with nothing on it. */
export const BARE = 'light';
/** The armor of a body with parts of the sets `makes`, by slot. */
export const armorsOf = (makes) => Object.fromEntries(BODY_SLOTS.map((slot) => [slot, SETS[makes[slot]]?.armor ?? BARE]));
/** A body with `armor` on every part. */
export const armored = (armor) => Object.fromEntries(BODY_SLOTS.map((slot) => [slot, armor]));
/** The armor over `part` of the robot `spec`. */
export const armorAt = (spec, part) => spec.armor[SLOT_OF[part]];

const isLimb = (slot) => /^(arm|leg)/.test(slot);
/** What the body parts of `spec` add to every skill of `category`, less for damage (`parts`). */
export const bodyFor = (spec, category, parts = {}) => Math.round(BODY_SLOTS.reduce((sum, slot) => (
  ITEMS[slot].helps.includes(category) ? sum + itemOf({ spec, parts }, slot) / (isLimb(slot) ? 2 : 1) : sum), 0));

/**
 * What the attachments of `spec` add to `skill`, each less a quarter for each step of damage in `parts` to what it is on.
 * Two that help the same skill do not add up: the better one counts.
 */
export function attached(spec, skill, parts = {}) {
  return Math.max(0, ...(spec.attachments ?? []).filter((a) => ATTACHMENTS[a.kind].helps.includes(skill))
    .map((a) => Math.round((a.bonus * (DESTROYED - (parts[MOUNTS[a.on].part] ?? 0))) / DESTROYED)));
}

/** What a robot is called: after the set of its chest. */
export const nameFor = (makes) => makes.chest ?? BODY_SLOTS.map((s) => makes[s]).find(Boolean) ?? 'Frame';

const gone = (r, part) => r.parts[part] >= DESTROYED;

/** Whether what is on `mount` of `r` still works: the part is not destroyed, nor the hand of an arm. */
export const holds = (r, mount) => { const { part } = MOUNTS[mount]; return !gone(r, part) && !(HANDS[part] && gone(r, HANDS[part])); };
const HANDS = Object.freeze({ armR: 'handR', armL: 'handL' });
const isWeapon = (a) => a.kind !== 'shield' && a.kind in WEAPONS;

/** The weapon `r` fights with: the first of its attachments that still works (they are in order, hangar.js assemble), or its shield, or it rams. */
export function weaponOf(r) {
  const a = (r.spec.attachments ?? []).find((x) => isWeapon(x) && holds(r, x.on));
  return a ? WEAPONS[a.kind] : hasShield(r) ? WEAPONS.shield : WEAPONS.ram;
}
/** The weapons and shield among `attachments`, as a robot is drawn and named: `main`, its first weapon, and `off`, a shield or its second. */
export function armsIn(attachments) {
  const [main, second] = attachments.filter(isWeapon).map((a) => a.kind);
  return { main: main ?? 'ram', off: attachments.some((a) => a.kind === 'shield') ? 'shield' : second ?? null };
}
/** The weapons on `spec`, by kind. */
export const weaponsOn = (spec) => (spec.attachments ?? []).filter(isWeapon).map((a) => a.kind);

/** Whether `r` has an attachment of `kind` that still works. */
export const hasWorking = (r, kind) => (r.spec.attachments ?? []).some((a) => a.kind === kind && holds(r, a.on));
/** Whether `r` still has a shield that works. */
export const hasShield = (r) => hasWorking(r, 'shield');

/** How badly `r` aims for want of a sensor and a head, in steps: 0 to 3. */
export const blindness = (r) => (gone(r, 'sensor') ? 1 : 0) + (gone(r, 'head') ? 2 : 0);

/** How many of its legs `r` has lost, 0 to 2: a leg is lost when it or its foot is destroyed. */
export const legsLost = (r) => ['R', 'L'].filter((s) => gone(r, `leg${s}`) || gone(r, `foot${s}`)).length;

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
