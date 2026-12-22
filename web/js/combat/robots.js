// The six robots of the game: the parts they are made of, their weapons and armor, and the lab's test
// pilots. A robot and its pilot fight as one by percentile.js (after Rolemaster).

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
 * Rolemaster skill category. `size`: where it can be mounted (MOUNTS). A shield does not strike. On a map (field.js), a gun shoots to `range` hexes, with 10 less for each past `near`.
 */
export const WEAPONS = Object.freeze({
  saber: { name: 'saber', size: 'medium', type: 'slash', hits: 1, category: '1-H Edged' },
  axe: { name: 'axe', size: 'heavy', type: 'slash', hits: 1.2, category: '1-H Edged' },
  lance: { name: 'lance', size: 'heavy', type: 'puncture', hits: 1.7, category: 'Pole Arms' },
  hammer: { name: 'hammer', size: 'medium', type: 'crush', hits: 1.9, category: '2-Handed' },
  rifle: { name: 'rifle', size: 'heavy', type: 'puncture', ranged: true, range: 5, near: 2, hits: 1.8, category: 'Missile' },
  cannon: { name: 'cannon', size: 'heavy', type: 'crush', ranged: true, range: 4, near: 2, hits: 2.4, category: 'Missile Artillery' },
  knife: { name: 'knife', size: 'light', type: 'slash', hits: 0.7, category: '1-H Edged' },
  shield: { name: 'shield', size: 'medium', category: null },
  ram: { name: 'ram', type: 'crush', hits: 0.6, category: null },
});

/** The sizes of weapons and attachments, the smallest first. */
export const SIZES = Object.freeze(['light', 'medium', 'heavy']);

/** The skill of a weapon has its name. */
const skillName = (weapon) => `${weapon[0].toUpperCase()}${weapon.slice(1)}`;
const WEAPON_SKILLS = Object.freeze(Object.keys(WEAPONS).filter((w) => !['shield', 'ram'].includes(w)).map(skillName));
const LEG_SKILLS = Object.freeze(['Climbing', 'Flying/Gliding', 'Hiding']);

/**
 * A robot has no stats and no ranks: it is worn, as armor is, and its parts are items. As Rolemaster has it, a
 * "+10 item" adds 10 to every skill it is used with. A frame with a core in it is a working robot, naked: all the rest
 * only adds bonuses, each to skills. Each slot of a frame: what it is of the robot, by whose damage it loses its bonus, and what it helps:
 * `helps`, the skills by name (a core's depend on its category), and `does`, in words.
 */
export const ITEMS = Object.freeze({
  core: { name: 'Core', parts: ['chest'], helps: [], does: 'Powers the frame, which does not work without one. Every skill of one category, rolled with it' },
  head: { name: 'Head', parts: ['head'], helps: ['Stun Removal', 'Signaling'], does: 'Stun Removal and Signaling' },
  chest: { name: 'Chest', parts: ['chest'], helps: ['Body Development'], does: 'Body Development: the hull' },
  waist: { name: 'Waist', parts: ['waist'], helps: ['Swashbuckling'], does: 'Swashbuckling: all of its bonus is defence (DB)' },
  armR: { name: 'Right arm', parts: ['armR'], helps: WEAPON_SKILLS, does: 'Every weapon skill (OB): half its bonus, the left arm gives the other half' },
  armL: { name: 'Left arm', parts: ['armL'], helps: WEAPON_SKILLS, does: 'Every weapon skill (OB): half its bonus, the right arm gives the other half' },
  legR: { name: 'Right leg', parts: ['legR', 'footR'], helps: LEG_SKILLS, does: 'Climbing, Flying/Gliding and Hiding: half its bonus, the left leg gives the other half' },
  legL: { name: 'Left leg', parts: ['legL', 'footL'], helps: LEG_SKILLS, does: 'Climbing, Flying/Gliding and Hiding: half its bonus, the right leg gives the other half' },
});
/** The slots that take a body part, which has a design: the frame it was made for (hangar.js rollPart). */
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
  antenna: { name: 'Antenna', size: 'light', helps: ['Signaling'] },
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

/** What the items of every robot add up to, and the most in one: the highest the book prices (T-5.3). */
export const ITEM_POINTS = 60;
export const ITEM_MOST = 25;

/** The bonus that is left of the item in slot `id` of `r`: each step of damage to its parts takes a quarter, so a destroyed one gives nothing. */
export function itemOf(r, id) {
  const { parts } = ITEMS[id];
  const left = parts.reduce((sum, p) => sum + DESTROYED - (r.parts[p] ?? 0), 0) / (DESTROYED * parts.length);
  return Math.round(r.spec.items[id] * left);
}

/** What the two legs give together: the average of what is left of each. */
export const legsOf = (r) => Math.round((itemOf(r, 'legR') + itemOf(r, 'legL')) / 2);

/**
 * What the attachments of `spec` add to `skill`, each less a quarter for each step of damage in `parts` to what it is on.
 * Two that help the same skill do not add up: the better one counts.
 */
export function attached(spec, skill, parts = {}) {
  return Math.max(0, ...(spec.attachments ?? []).filter((a) => ATTACHMENTS[a.kind].helps.includes(skill))
    .map((a) => Math.round((a.bonus * (DESTROYED - (parts[MOUNTS[a.on].part] ?? 0))) / DESTROYED)));
}

/** What the two arms give together, the same way. */
export const armsOf = (r) => Math.round((itemOf(r, 'armR') + itemOf(r, 'armL')) / 2);

/** What the items of `spec` add up to: an arm or a leg gives half its bonus, so it counts for half. */
export const pointsIn = (spec) => Object.entries(spec.items).reduce((sum, [slot, n]) => sum + (/^(arm|leg)/.test(slot) ? n / 2 : n), 0)
  + (spec.attachments ?? []).reduce((sum, a) => sum + a.bonus, 0);

/**
 * The robots. `main`, `off`: its weapon, and its shield or spare one, as they are among its `attachments`. `items` and `attachments`: the bonus of each, 60 in all
 * (pointsIn), by steps of 5. `core`: the category of skills its core helps.
 */
export const ROBOTS = Object.freeze([
  {
    name: 'Atlas', role: 'line knight', armor: 'medium', main: 'saber', off: 'shield',
    items: { core: 10, head: 10, chest: 10, waist: 0, armR: 5, armL: 5, legR: 5, legL: 5 },
    attachments: [{ kind: 'saber', bonus: 5, on: 'onArmR' }, { kind: 'shield', bonus: 5, on: 'onArmL' }, { kind: 'sensor', bonus: 10, on: 'onHead' }], core: 'Athletic • Brawn',
  },
  {
    name: 'Lancer', role: 'fast striker', armor: 'light', main: 'lance', off: 'knife',
    items: { core: 15, head: 5, chest: 5, waist: 10, armR: 5, armL: 5, legR: 15, legL: 15 },
    attachments: [{ kind: 'lance', bonus: 5, on: 'onBack' }, { kind: 'knife', bonus: 0, on: 'onHead' }], core: 'Athletic • Endurance',
  },
  {
    name: 'Bastion', role: 'siege breaker', armor: 'heavy', main: 'hammer', off: null,
    items: { core: 10, head: 10, chest: 15, waist: 0, armR: 5, armL: 5, legR: 0, legL: 0 },
    attachments: [{ kind: 'hammer', bonus: 10, on: 'onArmR' }, { kind: 'sensor', bonus: 10, on: 'onHead' }], core: 'Athletic • Endurance',
  },
  {
    name: 'Cinder', role: 'duelist', armor: 'light', main: 'axe', off: 'knife',
    items: { core: 10, head: 5, chest: 5, waist: 10, armR: 10, armL: 10, legR: 15, legL: 15 },
    attachments: [{ kind: 'axe', bonus: 5, on: 'onBack' }, { kind: 'knife', bonus: 0, on: 'onHead' }], core: 'Athletic • Gymnastics',
  },
  {
    name: 'Titan', role: 'gun platform', armor: 'heavy', main: 'cannon', off: null,
    items: { core: 5, head: 5, chest: 15, waist: 0, armR: 5, armL: 5, legR: 0, legL: 0 },
    attachments: [{ kind: 'cannon', bonus: 10, on: 'onBack' }, { kind: 'sensor', bonus: 20, on: 'onHead' }], core: 'Athletic • Endurance',
  },
  {
    name: 'Vector', role: 'marksman', armor: 'light', main: 'rifle', off: null,
    items: { core: 5, head: 5, chest: 5, waist: 5, armR: 5, armL: 5, legR: 10, legL: 10 },
    attachments: [{ kind: 'rifle', bonus: 10, on: 'onBack' }, { kind: 'sensor', bonus: 15, on: 'onHead' }], core: 'Athletic • Gymnastics',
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

/** Whether what is on `mount` of `r` still works: the part is not destroyed, nor the hand of an arm. */
const holds = (r, mount) => { const { part } = MOUNTS[mount]; return !gone(r, part) && !(HANDS[part] && gone(r, HANDS[part])); };
const HANDS = Object.freeze({ armR: 'handR', armL: 'handL' });
const isWeapon = (a) => a.kind !== 'shield' && a.kind in WEAPONS;

/** The weapon `r` fights with: the first of its attachments that still works (they are in order, hangar.js assemble), or it rams. */
export function weaponOf(r) {
  const a = (r.spec.attachments ?? []).find((x) => isWeapon(x) && holds(r, x.on));
  return a ? WEAPONS[a.kind] : WEAPONS.ram;
}
/** The weapons and shield among `attachments`, as a robot is drawn and named: `main`, its first weapon, and `off`, a shield or its second. */
export function armsIn(attachments) {
  const [main, second] = attachments.filter(isWeapon).map((a) => a.kind);
  return { main: main ?? 'ram', off: attachments.some((a) => a.kind === 'shield') ? 'shield' : second ?? null };
}
/** The weapons on `spec`, by kind. */
export const weaponsOn = (spec) => (spec.attachments ?? []).filter(isWeapon).map((a) => a.kind);

/** Whether `r` still has a shield that works. */
export const hasShield = (r) => (r.spec.attachments ?? []).some((a) => a.kind === 'shield' && holds(r, a.on));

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
