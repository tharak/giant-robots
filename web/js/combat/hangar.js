// What a player starts with, all of it rolled: three pilots, three frames and twenty parts; and the
// squad made of them (hangar.html). The player equips and seats, and never builds a pilot. After
// Rolemaster: a pilot's stats grow from 20 by its stat gain rolls (table T-2.3), each has a potential
// (T-1.3), and a part's bonus comes from its table of special items (T-1.5).

import { Mulberry32 } from '../core/rng.js';
import { ROBOTS, WEAPONS, ITEMS, SLOTS, MOUNTS, ATTACHMENTS, BODY_SLOTS, SIZES, mounts, armsIn, bodyFor } from './robots.js';
import { MAP_SKILLS, LEARNT_SKILLS, USED_CATEGORIES, CATEGORIES, SKILLS } from './skills.js';
import { SETS, SET_BONUS, setsIn } from './sets.js';
import { STATS, WEAPON_COSTS, SHAKES, developmentOf, build, reaction, grit, injury, statBonus, openEnded } from './percentile.js';

const die = (rng, sides) => rng.range(1, sides + 1);
const dice = (rng, count, sides) => Array.from({ length: count }, () => die(rng, sides)).reduce((a, b) => a + b, 0);
const pick = (rng, list) => list[rng.range(0, list.length)];
/** Reads a d100 table: rows of [highest roll, what]. */
const read = (table, roll) => table.find(([to]) => roll <= to)[1];

/**
 * One stat gain roll, two d10, for a stat this far under the most it can be (T-2.3). Doubles of 5 and under lose
 * that much, higher ones gain both dice; else the low die, the high one or both, the further there is to go.
 */
export function statGain(a, b, distance) {
  if (a === b) return a <= 5 ? -a : 2 * a;
  return distance <= 10 ? Math.min(a, b) : distance <= 20 ? Math.max(a, b) : a + b;
}

/** The potential of a stat that starts at `from` (T-1.3): never under it. */
export function rollPotential(rng, from) {
  const [, base, count, sides] = POTENTIALS.find(([to]) => from <= to);
  return Math.max(from, base + dice(rng, count, sides));
}
/** T-1.3: [the highest start of the row, the fixed part, how many dice, their sides]. */
const POTENTIALS = Object.freeze([[24, 20, 8, 10], [34, 30, 7, 10], [44, 40, 6, 10], [54, 50, 5, 10], [64, 60, 4, 10], [74, 70, 3, 10], [84, 80, 2, 10], [91, 90, 1, 10], [92, 91, 1, 9], [93, 92, 1, 8], [94, 93, 1, 7], [95, 94, 1, 6], [96, 95, 1, 5], [97, 96, 1, 4], [98, 97, 1, 3], [99, 98, 1, 2], [100, 99, 1, 2]]);

/** Where every stat of a pilot starts, how often each rolls before any drops out, and how many drop out before each roll after that. */
export const STAT_START = 20;
export const FIRST_ROLLS = 2;
export const STATS_OUT = 2;

function shuffle(rng, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const k = rng.range(0, i + 1); [out[i], out[k]] = [out[k], out[i]]; }
  return out;
}

/**
 * A pilot's stats. All start at 20. Each gets two stat gain rolls, towards 100; then two stats, by chance, drop out
 * and the rest roll once more, until none is left. `rolls` says how many each had: 2 to 6. The `potential`, for what the
 * pilot may still gain later, is rolled from where each stat ends.
 */
export function rollStats(rng) {
  const ids = Object.keys(STATS);
  const stats = Object.fromEntries(ids.map((s) => [s, STAT_START]));
  const rolls = Object.fromEntries(ids.map((s) => [s, 0]));
  for (let left = shuffle(rng, ids); left.length; left = left.slice(STATS_OUT)) {
    for (const s of left) for (let i = 0; i < (left.length === ids.length ? FIRST_ROLLS : 1); i++) {
      stats[s] = Math.max(STAT_START, Math.min(100, stats[s] + statGain(die(rng, 10), die(rng, 10), 100 - stats[s])));
      rolls[s]++;
    }
  }
  const potential = Object.fromEntries(ids.map((s) => [s, Math.min(100, rollPotential(rng, stats[s]))]));
  return { stats, rolls, potential };
}

/** The fighting skills a pilot may prefer. The weapons' are their categories. */
export const FIGHTING_SKILLS = Object.freeze(['1-H Edged', '2-Handed', 'Pole Arms', 'Missile', 'Missile Artillery', 'Body Development', 'Stun Removal', 'Swashbuckling']);
/** What a pilot prefers, by chance: two stats, a fighting skill and a map skill. They have a bonus (percentile.js) and grow faster. */
export const rollLikes = (rng) => ({ stats: shuffle(rng, Object.keys(STATS)).slice(0, 2), skills: [pick(rng, FIGHTING_SKILLS), pick(rng, MAP_SKILLS)] });
/** How much more often the dice fall on what a pilot prefers when it learns, and its stat gain rolls at a new level, where the other stats have one. */
export const LIKED_OFTEN = 6;
export const LIKED_ROLLS = 2;

export const NAMES = Object.freeze('Ada Bram Cato Dara Eno Faye Goro Hale Iris Jun Kato Lio Mika Nadir Odile Pax Quill Rhea Sol Tamsin Ugo Vesna Wim Xan Yara Zeno Arlo Beryl Cyra Dov Edda Finch Greta Hugo Ilse Joss Kaya Lars Moss Nell'.split(' '));
/** The weapons a pilot may know best. */
export const MAIN_WEAPONS = Object.freeze(['saber', 'axe', 'lance', 'hammer', 'rifle', 'cannon']);
const categoryOf = Object.fromEntries(SKILLS.map((s) => [s.name, s.category]));

/**
 * Spends a level's development points for the pilot, by chance: nobody chooses. The first weapon and the hull
 * come up most, and what the pilot prefers far more often.
 */
function learn(rng, pilot) {
  const { learnt, weapons, likes, trained: [first, second] } = pilot;
  const add = (ranks, name) => () => { ranks[name] = (ranks[name] ?? 0) + 1; };
  // What can be bought: the skill it is for, how often the dice fall on it, the cost of each rank, and how to add one.
  const wares = [
    ...[0, 1].map((k) => [WEAPONS[first].category, 6, WEAPON_COSTS[0], () => weapons[first][k]++]),
    ...[0, 1].map((k) => [WEAPONS[second].category, 2, WEAPON_COSTS[1], () => { weapons[second] ??= [0, 0]; weapons[second][k]++; }]),
    ...[0, 1].map((k) => ['Stun Removal', 2, CATEGORIES['Self Control'].costs, () => pilot.stun[k]++]),
    ['Swashbuckling', 3, CATEGORIES['Combat Maneuvers'].costs, () => pilot.dodge++],
    ['Body Development', 5, CATEGORIES['Body Development'].costs, () => pilot.body++],
    ...[...new Set(LEARNT_SKILLS.map((s) => categoryOf[s]))].filter((c) => CATEGORIES[c].progression === 'standard')
      .map((c) => [likes.skills.find((s) => categoryOf[s] === c), 1, CATEGORIES[c].costs, add(learnt.categories, c)]),
    ...LEARNT_SKILLS.map((s) => [s, 1, CATEGORIES[categoryOf[s]].costs, add(learnt.skills, s)]),
  ].map(([skill, often, costs, buy]) => ({ often: often * (likes.skills.includes(skill) ? LIKED_OFTEN : 1), costs, buy, bought: 0 }));
  let left = developmentOf(pilot.stats);
  for (;;) {
    const open = wares.filter((w) => w.bought < w.costs.length && w.costs[w.bought] <= left);
    if (!open.length) break;
    let at = rng.range(0, open.reduce((sum, w) => sum + w.often, 0));
    const w = open.find((o) => (at -= o.often) < 0);
    left -= w.costs[w.bought++];
    w.buy();
  }
  pilot.unspent = left;
}

/** A pilot of level 1, all by chance. Its first weapon has a rank of each from the start; one who prefers a kind of weapon starts with it. */
export function rollPilot(rng, name = pick(rng, NAMES)) {
  const rolled = rollStats(rng);
  const likes = rollLikes(rng);
  const kind = MAIN_WEAPONS.filter((w) => WEAPONS[w].category === likes.skills[0]);
  const first = pick(rng, kind.length ? kind : MAIN_WEAPONS);
  const second = pick(rng, MAIN_WEAPONS.filter((w) => WEAPONS[w].category !== WEAPONS[first].category));
  const pilot = { name, level: 1, xp: 0, role: first, ...rolled, likes, trained: [first, second], weapons: { [first]: [1, 1] }, stun: [0, 0], dodge: 0, body: 0, learnt: { categories: {}, skills: {} } };
  learn(rng, pilot);
  // Every level to come is already in the stars: the same pilot always grows the same way.
  pilot.fate = rng.nextU32();
  return pilot;
}

/**
 * The pilot a level higher, all by itself (section 7.3): a stat gain roll for every stat, towards its
 * potential, and one more for the two it prefers; then the level's development points.
 */
export function levelUp(pilot) {
  const next = structuredClone(pilot);
  next.level++;
  const rng = new Mulberry32(pilot.fate + next.level);
  for (const s of Object.keys(STATS)) {
    for (let i = 0; i < (next.likes.stats.includes(s) ? LIKED_ROLLS : 1); i++) {
      next.stats[s] = Math.max(1, Math.min(next.potential[s], next.stats[s] + statGain(die(rng, 10), die(rng, 10), next.potential[s] - next.stats[s])));
    }
  }
  learn(rng, next);
  return next;
}
export function atLevel(pilot, level) {
  let p = pilot;
  while (p.level < level) p = levelUp(p);
  return p;
}
/** The experience a pilot needs from `level` to the next one (table T-2.6). */
export const xpFor = (level) => 10000 * Math.min(5, Math.ceil((level + 1) / 5));

/** The pilot with `xp` more: past what its level needs, it goes up by itself. */
export function learnFrom(pilot, xp) {
  let p = { ...pilot, xp: pilot.xp + xp };
  while (p.xp >= xpFor(p.level)) { const left = p.xp - xpFor(p.level); p = { ...levelUp(p), xp: left }; }
  return p;
}

/** A level as typed, made a sound one. There is no most. */
export const levelOf = (text) => Math.max(1, Math.floor(Number(text)) || 1);

/** How an injury heals, in days, by kind and by how bad it is, for a roll up to the first number (T-5.4). */
const HEALING = Object.freeze({
  Burn: [[-26, 4, 20, 48], [15, 3, 15, 36], [65, 2, 10, 24], [Infinity, 1, 5, 12]],
  Bone: [[-26, 7, 28, 70], [15, 5, 20, 50], [35, 3, 12, 30], [65, 2, 8, 20], [Infinity, 1, 4, 10]],
  'Skin/Tissue': [[-26, 5, 25, 40], [15, 3, 15, 24], [35, 2, 10, 16], [Infinity, 1, 5, 8]],
  Head: [[-26, 13, 78, 130], [15, 10, 60, 100], [35, 7, 42, 70], [65, 5, 30, 50], [90, 3, 18, 30], [105, 2, 12, 20], [Infinity, 1, 6, 10]],
  Organ: [[-26, 13, 65, 130], [15, 9, 45, 90], [35, 6, 30, 60], [65, 4, 20, 40], [90, 3, 15, 30], [105, 2, 10, 20], [Infinity, 1, 5, 10]],
});
const INJURY_NAMES = Object.freeze({
  Burn: ['light burns', 'bad burns', 'burns all over'],
  Bone: ['a cracked rib', 'a broken arm', 'a shattered leg'],
  'Skin/Tissue': ['a cut', 'a deep wound', 'a lost hand'],
  Head: ['a concussion', 'a cracked skull', 'a lost eye'],
  Organ: ['a bruised lung', 'internal bleeding', 'a pierced lung'],
});
/** How bad a critical's injury is: light, medium or severe. */
const BADNESS = Object.freeze({ A: 0, B: 0, C: 1, D: 1, E: 2 });
/** The days of healing that the medicine of the base does in one turn. It heals everything, so nothing is ever permanent. */
export const DAYS_A_TURN = 30;

/** The pilot with the injuries of a battle ({ kind, grade }, percentile.js). For each, an open-ended d100 + 3 × Constitution's bonus says how long it takes. */
export function injure(rng, pilot, injuries) {
  const co = statBonus({ stats: pilot.stats, pilot }, 'co');
  return { ...pilot, injuries: [...(pilot.injuries ?? []), ...injuries.map(({ kind, grade }) => {
    const roll = openEnded(rng) + 3 * co;
    const days = HEALING[kind].find(([to]) => roll <= to)[1 + BADNESS[grade]];
    return { name: INJURY_NAMES[kind][BADNESS[grade]], wounds: SHAKES[grade], days, of: days };
  })] };
}
/** The days until the pilot is whole: the worst injury and half of all the others (section 32.2.3). */
function daysOf(pilot) {
  const days = (pilot.injuries ?? []).map((i) => i.days);
  return days.length ? (Math.max(...days) + days.reduce((a, b) => a + b, 0)) / 2 : 0;
}
/** The turns at the base until the pilot is whole. */
export const turnsToHeal = (pilot) => (pilot.injuries?.length ? Math.max(1, Math.ceil(daysOf(pilot) / DAYS_A_TURN - 1e-9)) : 0);
/** The wounds the pilot still feels. They pass bit by bit as it heals. */
export const woundsOf = (pilot) => (pilot.injuries?.length ? Math.ceil(pilot.injuries.reduce((sum, i) => sum + (i.wounds * i.days) / i.of, 0) - 1e-9) : 0);
/** The pilot after a turn at the base. */
export function heal(pilot) {
  const days = daysOf(pilot);
  if (days <= DAYS_A_TURN + 1e-9) return { ...pilot, injuries: [] };
  return { ...pilot, injuries: pilot.injuries.map((i) => ({ ...i, days: i.days * (1 - DAYS_A_TURN / days) })) };
}
/** Whether the pilot can fight: with as many wounds as would knock it out, it cannot. */
export const fit = (pilot) => woundsOf(pilot) < grit({ stats: pilot.stats, pilot });

/** What a part is: ours, most often an attachment (a weapon is one) or a core. */
export const PART_TABLE = Object.freeze([[35, 'attachment'], [47, 'core'], [55, 'head'], [64, 'chest'], [72, 'waist'], [80, 'armR'], [88, 'armL'], [94, 'legR'], [100, 'legL']]);
/** Its bonus: the odds of the book's special items, put in order (T-1.5). Its plain items give nothing here, and its strange creature, on 100, is our +25. */
export const BONUS_TABLE = Object.freeze([[5, 0], [34, 5], [85, 10], [95, 15], [99, 20], [100, 25]]);

/** The designs of body parts: the twelve sets (sets.js). Any fits any frame. */
export const MAKES = Object.freeze(Object.keys(SETS));
/** What a part can be, by its slot: an attachment, or the category of skills a core adds to. */
const KINDS = Object.freeze({ attachment: Object.keys(ATTACHMENTS), core: USED_CATEGORIES });

/** The set, by chance, of a body part, or of a weapon of `kind`: one of those whose weapon it is. Anything else has none. */
export function rollMake(rng, slot, kind) {
  const makes = BODY_SLOTS.includes(slot) ? MAKES : MAKES.filter((m) => slot === 'attachment' && SETS[m].weapon.kind === kind);
  return makes.length ? pick(rng, makes) : null;
}

/**
 * A part: { slot, bonus, kind, make }. `slot`: 'attachment', or the one slot of the frame it goes in (robots.js
 * ITEMS). `kind`: which attachment it is, or for a core the category it adds to. `make`: the set of a body part or a weapon.
 */
export function rollPart(rng, slot = read(PART_TABLE, die(rng, 100))) {
  const bonus = read(BONUS_TABLE, die(rng, 100));
  const kind = KINDS[slot] ? pick(rng, KINDS[slot]) : null;
  return { slot, bonus, kind, make: rollMake(rng, slot, kind) };
}
/** Whether `part` goes in `slot` of a frame (robots.js SLOTS). */
export const fits = (part, slot) => (MOUNTS[slot] ? part.slot === 'attachment' && mounts(slot, part.kind)
  : part.slot === slot);
const titled = (word) => word[0].toUpperCase() + word.slice(1);
const plainName = (p) => (p.slot === 'core' ? `Core${p.kind ? ` (${p.kind})` : ''}`
  : p.slot === 'attachment' ? (SETS[p.make] ? `${SETS[p.make].weapon.name} (${p.make} ${ATTACHMENTS[p.kind].name.toLowerCase()})` : ATTACHMENTS[p.kind].name)
  : SETS[p.make] ? `${SETS[p.make].parts[p.slot].name} (${p.make} ${ITEMS[p.slot].name.toLowerCase()})`
  : ITEMS[p.slot].name);
export const partName = (p) => `${plainName(p)}${p.bonus ? ` +${p.bonus}` : ', plain'}${p.bonus && BODY_SLOTS.includes(p.slot) && SETS[p.make] ? `: ${SETS[p.make].parts[p.slot].helps.join(', ')}` : ''}`;
/** What `part` helps, for its hint. */
export const partDoes = (p) => (p.slot === 'attachment' ? `${titled(ATTACHMENTS[p.kind].size)} attachment: ${ATTACHMENTS[p.kind].helps.join(', ')}${SETS[p.make] ? `. ${setDoes(p.make)}` : ''}`
  : SETS[p.make] ? `${SETS[p.make].parts[p.slot].helps.join(', ')}. ${setDoes(p.make)}` : `Powers the frame, which does not work without one. ${p.kind ? `Helps every skill of ${p.kind}` : 'A plain one helps nothing'}`);
/** A set in words. */
const setDoes = (make) => { const { sign, theme, core } = SETS[make]; return `${make}, ${sign}: ${theme}. ${[...SET_BONUS].reverse().map(([n, bonus]) => `${n} of its items give +${bonus}`).join(', ')} to ${core}`; };

/** What a part is worth, by its bonus: scrap in the hangar, and part of a robot's price in the game (sim/robots.js). */
export const WORTH = Object.freeze({ 0: 1, 5: 2, 10: 4, 15: 8, 20: 16, 25: 32 });

export const START = Object.freeze({ pilots: 3, frames: 3, parts: 20 });
/** The weapon a pilot brings: the one it knows best, with no bonus. So none is ever without. */
export const ownWeapon = (pilot) => ({ slot: 'attachment', bonus: 0, kind: pilot.trained[0], make: null });
/** The core every frame comes with: it works, and helps nothing. */
export const plainCore = () => ({ slot: 'core', bonus: 0, kind: null, make: null });

/** A side with these frames, all else rolled: a pilot for each, grown to `level`, `count` parts, the pilots' own weapons and the frames' plain cores. */
export function rollSide(rng, frames, level = 1, count = START.parts, names = [...NAMES]) {
  const pilots = frames.map(() => atLevel(rollPilot(rng, names.splice(rng.range(0, names.length), 1)[0]), level));
  return { frames, pilots, parts: [...Array.from({ length: count }, () => rollPart(rng)), ...pilots.map(ownWeapon), ...frames.map(plainCore)] };
}

/** What a player starts with from `seed`, with every pilot grown to `level`, and an enemy by the same rolls, in the other three frames. */
export function rollStart(seed, level = 1) {
  const rng = new Mulberry32(seed);
  const deck = shuffle(rng, ROBOTS.map((_, i) => i));
  const names = [...NAMES];
  return { player: rollSide(rng, deck.slice(0, START.frames), level, START.parts, names), enemy: rollSide(rng, deck.slice(START.frames), level, START.parts, names) };
}

/** An empty loadout: for each frame, the number of its pilot and of the part in each slot, or null. */
export const bare = (frames = START.frames) => Array.from({ length: frames }, () => ({ pilot: null, parts: Object.fromEntries(Object.keys(SLOTS).map((s) => [s, null])) }));

/** How good a weapon is in the hands of a robot: its attack, and how hard it hits. */
const strength = (ob, kind) => (60 + ob) * (0.6 + 0.4 * WEAPONS[kind].hits);
/** What the mounts in `parts` of a loadout carry: { kind, bonus, on }. The weapons come in the order `pilot`, if there is one, fights with them: the best first. */
export function attachmentsOn(stock, parts, pilot = null) {
  const all = Object.keys(MOUNTS).filter((s) => parts[s] !== null).map((on) => ({ kind: stock.parts[parts[on]].kind, bonus: stock.parts[parts[on]].bonus, on }));
  if (!pilot) return all;
  const body = bodyOn(stock, parts);
  const { weapons } = build({ stats: pilot.stats, pilot, main: 'ram', ...body, attachments: all });
  const worth = (a) => (a.kind in weapons ? strength(weapons[a.kind] + bodyFor(body, ATTACHMENTS[a.kind].name) + a.bonus, a.kind) : -Infinity);
  return all.sort((a, b) => (worth(b) === worth(a) ? 0 : worth(b) - worth(a)));
}
/** What `parts` of a loadout put on a frame but its attachments: the core, the bonus and the set of the part in each slot, the sets, and all that is `equipped`. */
function bodyOn(stock, parts) {
  const part = (slot) => (parts[slot] === null ? null : stock.parts[parts[slot]]);
  const equipped = Object.fromEntries(Object.keys(SLOTS).map((s) => [s, part(s)]));
  return {
    core: part('core')?.kind ?? null,
    items: Object.fromEntries(Object.keys(ITEMS).map((s) => [s, part(s)?.bonus ?? 0])),
    makes: Object.fromEntries(BODY_SLOTS.map((s) => [s, part(s)?.make ?? null])),
    sets: setsIn(equipped),
    // What is on it, to win.
    equipped,
  };
}

/** The frame `i` of `stock` as `loadout` has it, ready to fight (as robots.js man makes one). Its pilot must be seated. Without a core it does not work (works). */
export function assemble(stock, loadout, i, side = 0) {
  const frame = ROBOTS[stock.frames[i]];
  const { pilot, parts } = loadout[i];
  const attachments = attachmentsOn(stock, parts, stock.pilots[pilot]);
  return {
    ...frame, side,
    ...armsIn(attachments),
    ...bodyOn(stock, parts),
    attachments,
    pilot: stock.pilots[pilot],
    stats: stock.pilots[pilot].stats,
    // It goes in as hurt as it is.
    wounds: woundsOf(stock.pilots[pilot]),
    frame: i,
  };
}
/** Whether a frame, as `o` of a loadout has it, can fight: with a core and a pilot. */
export const works = (o) => o.pilot !== null && o.parts.core !== null;
/** The frames that work, ready to fight. */
export const squad = (stock, loadout, side = 0) => stock.frames.map((_, i) => i).filter((i) => works(loadout[i])).map((i) => assemble(stock, loadout, i, side));

/** Every way to give `count` places one of `list` each; null where there are too few. */
function deals(list, count) {
  const all = [...list, ...Array(Math.max(0, count - list.length)).fill(null)];
  const go = (left, n) => (n ? left.flatMap((x, i) => go([...left.slice(0, i), ...left.slice(i + 1)], n - 1).map((rest) => [x, ...rest])) : [[]]);
  return go(all, count);
}
/** How good a pilot is at the moment, whatever the robot: its best weapon and its hull, less its wounds. */
function ability(pilot) {
  const b = build({ stats: pilot.stats, pilot, main: pilot.trained[0], off: null, items: { chest: 0 } });
  return b.main + b.body / 2 + b.dodge / 2 - 2 * injury({ wounds: woundsOf(pilot) });
}

/** The skills of the weapons. */
const ARMS = Object.keys(WEAPONS).filter((w) => w !== 'ram' && w !== 'shield').map((w) => ATTACHMENTS[w].name);
/** What each item of a set already on a robot is worth to another of it, in bonus. */
const SET_PULL = 3;

/** A sound loadout: the best pilots who can fight, quick pilots in light frames, each with the weapon that is best in its hands, and the best of the other parts shared out. */
export function autoEquip(stock) {
  const out = bare(stock.frames.length);
  const best = (options, worth) => options.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const able = stock.pilots.map((_, i) => i).filter((i) => fit(stock.pilots[i])).sort((a, b) => ability(stock.pilots[b]) - ability(stock.pilots[a]) || a - b).slice(0, out.length).sort((a, b) => a - b);
  const seats = best(deals(able, out.length), (order) => order.reduce((sum, p, i) => sum + (p === null ? 0 : reaction({ pilot: stock.pilots[p], stats: stock.pilots[p].stats, armor: ROBOTS[stock.frames[i]].armor })), 0));
  const manned = out.map((_, i) => i).filter((i) => seats[i] !== null);
  seats.forEach((p, i) => { out[i].pilot = p; });
  const of = (slot) => stock.parts.map((p, i) => i).filter((i) => fits(stock.parts[i], slot));
  const size = (i) => SIZES.indexOf(ATTACHMENTS[stock.parts[i].kind].size);
  /** The first free mount among `parts` of the size of the attachment `a`. */
  const free = (parts, a) => Object.keys(MOUNTS).find((m) => parts[m] === null && mounts(m, stock.parts[a].kind));
  const loose = stock.parts.map((_, i) => i).filter((i) => stock.parts[i].slot === 'attachment');
  const isArm = (i) => stock.parts[i].kind in WEAPONS && stock.parts[i].kind !== 'shield';
  // The cores first, then a weapon for every pilot, the best for all of them together.
  of('core').sort((a, b) => stock.parts[b].bonus - stock.parts[a].bonus).slice(0, manned.length).forEach((p, i) => { out[manned[i]].parts.core = p; });
  const arms = loose.filter(isArm);
  const worth = manned.map((i) => Object.fromEntries(arms.map((w) => {
    const spec = assemble(stock, out.map((o, k) => (k === i ? { ...o, parts: { ...o.parts, [free(o.parts, w)]: w } } : o)), i);
    const { kind, bonus } = stock.parts[w];
    return [w, strength(build(spec).weapons[kind] + bonus, kind)];
  })));
  best(deals(arms, manned.length), (t) => t.reduce((sum, w, i) => sum + (w === null ? 0 : worth[i][w]), 0)).forEach((w, i) => { if (w !== null) { const { parts } = out[manned[i]]; parts[free(parts, w)] = w; } });
  // Then the body, part by part to the robot it is worth most on: its bonus, unless it is for a weapon the robot has not, and some for each item of its set there.
  for (const slot of BODY_SLOTS) {
    const left = of(slot);
    const open = manned.map((i) => out[i].parts);
    while (left.length && open.length) {
      const [part, parts] = best(left.flatMap((p) => open.map((o) => [p, o])), ([p, o]) => {
        const { bonus, make } = stock.parts[p];
        const on = Object.values(o).filter((n) => n !== null).map((n) => stock.parts[n]);
        const idle = SETS[make]?.parts[slot].helps.every((s) => ARMS.includes(s) && !on.some((x) => x.slot === 'attachment' && ATTACHMENTS[x.kind].name === s));
        return (idle ? 0 : bonus) + SET_PULL * on.filter((x) => x.make && x.make === make).length;
      });
      parts[slot] = part;
      left.splice(left.indexOf(part), 1);
      open.splice(open.indexOf(parts), 1);
    }
  }
  // Then the others, the best first and then the largest, spare weapons last: each to the robot with the fewest that has none of its kind.
  const on = manned.map((i) => out[i].parts);
  const carried = (parts) => Object.keys(MOUNTS).filter((m) => parts[m] !== null).map((m) => parts[m]);
  const used = new Set(on.flatMap(carried));
  // A shield is worth its own 20 as well.
  const value = (i) => stock.parts[i].bonus + (stock.parts[i].kind === 'shield' ? 20 : 0) - (isArm(i) ? 100 : 0);
  for (const a of loose.filter((i) => !used.has(i)).sort((x, y) => value(y) - value(x) || size(y) - size(x))) {
    const [to] = on.filter((parts) => free(parts, a) && !carried(parts).some((n) => stock.parts[n].kind === stock.parts[a].kind)).sort((x, y) => carried(x).length - carried(y).length);
    if (to) to[free(to, a)] = a;
  }
  return out;
}

/** Puts part or pilot `what` in `slot` ('pilot' or a frame's) of frame `i`. Nothing is used twice: the same slot of the frame it was on gets what was here, any other slot is left empty. */
export function put(loadout, i, slot, what) {
  if (slot === 'pilot') return loadout.map((o, k) => (k === i ? { ...o, pilot: what } : what !== null && o.pilot === what ? { ...o, pilot: loadout[i].pilot } : o));
  const here = loadout[i].parts[slot];
  return loadout.map((o, k) => ({ ...o, parts: Object.fromEntries(Object.entries(o.parts).map(([s, n]) => [s, k === i && s === slot ? what : what !== null && n === what ? (s === slot ? here : null) : n])) }));
}

/** The player's squad against the enemy's, which equips itself. Every frame of the player's must have a pilot. */
export const match = (start, loadout) => [...squad(start.player, loadout), ...squad(start.enemy, autoEquip(start.enemy), 1)];

/** The parts a robot of the game is rolled: about as many as each of the three of a hangar gets. */
const ROBOT_PARTS = 7;
/** A robot ready to fight, all by chance: a pilot grown to `level`, a frame, and the best of its parts on it. */
export function rollRobot(rng, level = 1, name = undefined) {
  const stock = rollSide(rng, [rng.range(0, ROBOTS.length)], level, ROBOT_PARTS, name ? [name] : [...NAMES]);
  return assemble(stock, autoEquip(stock), 0);
}
/** The robot `spec` with `pilot` as it is now in it. */
export const seat = (spec, pilot) => ({ ...spec, pilot, stats: pilot.stats, wounds: woundsOf(pilot) });
