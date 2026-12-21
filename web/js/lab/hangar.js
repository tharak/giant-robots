// What a player starts with, all of it rolled: three pilots, three frames and twenty parts; and the
// squad made of them (hangar.html). The player equips and seats, and never builds a pilot. After
// Rolemaster: the points are rolled (600 + 10d10) and spent by its stat gain rolls (table T-2.3) towards
// a rolled potential (T-1.3), and a part's bonus comes from its table of special items (T-1.5).

import { Mulberry32 } from '../core/rng.js';
import { ROBOTS, WEAPONS, ITEMS } from './robots.js';
import { MAP_SKILLS, CATEGORIES, SKILLS } from './skills.js';
import { STATS, statCost, pointsOf, training, build, reaction, WEAPON_COSTS, STUN_COST, BODY_COST } from './percentile.js';
import { createBattle, actAi } from './battle.js';

const die = (rng, sides) => rng.range(1, sides + 1);
const dice = (rng, count, sides) => Array.from({ length: count }, () => die(rng, sides)).reduce((a, b) => a + b, 0);
const pick = (rng, list) => list[rng.range(0, list.length)];

/**
 * One stat gain roll, two d10, for a stat this far under its potential (T-2.3). Doubles of 5 and under lose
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

/**
 * A pilot's stats. Each starts at a d100, 20 at least, and has a potential. What is left of 600 + 10d10 points
 * goes to stat gain rolls, each for a stat picked by chance, until none can be paid for. Starts that cost more
 * than the points are rolled again.
 */
export function rollStats(rng) {
  const ids = Object.keys(STATS);
  const pool = 600 + dice(rng, 10, 10);
  let start;
  do start = Object.fromEntries(ids.map((s) => [s, Math.max(20, die(rng, 100))])); while (pointsOf(start) > pool);
  const potential = Object.fromEntries(ids.map((s) => [s, Math.min(100, rollPotential(rng, start[s]))]));
  const stats = { ...start };
  let rolls = 0;
  for (;;) {
    const left = pool - pointsOf(stats);
    const open = ids.filter((s) => stats[s] < potential[s] && statCost(stats[s] + 1) - statCost(stats[s]) <= left);
    if (!open.length) break;
    const s = pick(rng, open);
    let to = Math.max(20, Math.min(potential[s], stats[s] + statGain(die(rng, 10), die(rng, 10), potential[s] - stats[s])));
    while (statCost(to) - statCost(stats[s]) > left) to--;
    stats[s] = to;
    rolls++;
  }
  return { pool, start, potential, stats, rolls };
}

const NAMES = Object.freeze('Ada Bram Cato Dara Eno Faye Goro Hale Iris Jun Kato Lio Mika Nadir Odile Pax Quill Rhea Sol Tamsin Ugo Vesna Wim Xan Yara Zeno Arlo Beryl Cyra Dov Edda Finch Greta Hugo Ilse Joss Kaya Lars Moss Nell'.split(' '));
/** The weapons a frame's right hand can hold. */
export const MAIN_WEAPONS = Object.freeze(['saber', 'axe', 'lance', 'hammer', 'rifle', 'cannon']);
const categoryOf = Object.fromEntries(SKILLS.map((s) => [s.name, s.category]));

/** A pilot, stats and ranks by chance alone. Its first weapon has a rank of each from the start; the other development points go where the dice say, to it most often. */
export function rollPilot(rng, name = pick(rng, NAMES)) {
  const rolled = rollStats(rng);
  const first = pick(rng, MAIN_WEAPONS);
  const second = pick(rng, MAIN_WEAPONS.filter((w) => WEAPONS[w].category !== WEAPONS[first].category));
  const pilot = { name, role: `trained with the ${first}`, ...rolled, weapons: { [first]: [1, 1] }, stun: [0, 0], body: 0, learnt: { categories: {}, skills: {} } };
  const { learnt, weapons } = pilot;
  // What can be bought: how often the dice fall on it, its ranks, the cost of each, and how to add one.
  const wares = [
    ...[0, 1].map((k) => [6, () => weapons[first][k], WEAPON_COSTS[0], () => weapons[first][k]++]),
    ...[0, 1].map((k) => [2, () => weapons[second]?.[k] ?? 0, WEAPON_COSTS[1], () => { weapons[second] ??= [0, 0]; weapons[second][k]++; }]),
    ...[0, 1].map((k) => [2, () => pilot.stun[k], STUN_COST, () => pilot.stun[k]++]),
    [5, () => pilot.body, BODY_COST, () => pilot.body++],
    ...[...new Set(MAP_SKILLS.map((s) => categoryOf[s]))].filter((c) => CATEGORIES[c].progression === 'standard')
      .map((c) => [1, () => learnt.categories[c] ?? 0, CATEGORIES[c].costs, () => { learnt.categories[c] = (learnt.categories[c] ?? 0) + 1; }]),
    ...MAP_SKILLS.map((s) => [1, () => learnt.skills[s] ?? 0, CATEGORIES[categoryOf[s]].costs, () => { learnt.skills[s] = (learnt.skills[s] ?? 0) + 1; }]),
  ];
  for (;;) {
    const { development, spent } = training(pilot);
    const open = wares.filter(([, ranks, costs]) => ranks() < costs.length && costs[ranks()] <= development - spent);
    if (!open.length) return pilot;
    let at = rng.range(0, open.reduce((sum, [often]) => sum + often, 0));
    open.find(([often]) => (at -= often) < 0)[3]();
  }
}

/** Reads a d100 table: rows of [highest roll, what]. */
const read = (table, roll) => table.find(([to]) => roll <= to)[1];

/** What a part is: ours, a little more often the weapons. */
export const PART_TABLE = Object.freeze([[16, 'weapon'], [28, 'arm'], [41, 'off'], [52, 'torso'], [62, 'waist'], [72, 'head'], [82, 'sensor'], [91, 'legs'], [100, 'feet']]);
/** Its bonus: the odds of the book's special items, put in order (T-1.5). Its plain items give nothing here, and its strange creature, on 100, is our +25. */
export const BONUS_TABLE = Object.freeze([[5, 0], [34, 5], [85, 10], [95, 15], [99, 20], [100, 25]]);

/** A part: { slot, bonus, kind }, `kind` being the weapon or the shield it is. */
export function rollPart(rng, slot = read(PART_TABLE, die(rng, 100))) {
  const bonus = read(BONUS_TABLE, die(rng, 100));
  const kind = slot === 'weapon' ? pick(rng, MAIN_WEAPONS) : slot === 'off' ? pick(rng, ['shield', 'knife']) : null;
  return { slot, bonus, kind };
}
export const partName = (p) => `${p.kind ? p.kind[0].toUpperCase() + p.kind.slice(1) : ITEMS[p.slot].name}${p.bonus ? ` +${p.bonus}` : ', plain'}`;

export const START = Object.freeze({ pilots: 3, frames: 3, parts: 20 });
/** Of the parts, this many are sure to be weapons, so that no robot has to go without. */
const SURE_WEAPONS = 3;

/** What a player starts with from `seed`, and what the enemy does, by the same rolls: the enemy has the other three frames. */
export function rollStart(seed) {
  const rng = new Mulberry32(seed);
  const deck = ROBOTS.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) { const k = rng.range(0, i + 1); [deck[i], deck[k]] = [deck[k], deck[i]]; }
  const names = [...NAMES];
  const side = (frames) => ({
    frames,
    pilots: Array.from({ length: START.pilots }, () => rollPilot(rng, names.splice(rng.range(0, names.length), 1)[0])),
    parts: Array.from({ length: START.parts }, (_, i) => rollPart(rng, i < SURE_WEAPONS ? 'weapon' : undefined)),
  });
  return { player: side(deck.slice(0, START.frames)), enemy: side(deck.slice(START.frames)) };
}

/** An empty loadout: for each frame, the number of its pilot and of the part in each slot, or null. */
export const bare = () => Array.from({ length: START.frames }, () => ({ pilot: null, parts: Object.fromEntries(Object.keys(ITEMS).map((s) => [s, null])) }));

/** The frame `i` of `stock` as `loadout` has it, ready to fight (as robots.js man makes one). Its pilot must be seated. */
export function assemble(stock, loadout, i, side = 0) {
  const frame = ROBOTS[stock.frames[i]];
  const { pilot, parts } = loadout[i];
  const part = (slot) => (parts[slot] === null ? null : stock.parts[parts[slot]]);
  return {
    ...frame, side,
    main: part('weapon')?.kind ?? 'ram',
    off: part('off')?.kind ?? null,
    items: Object.fromEntries(Object.keys(ITEMS).map((s) => [s, part(s)?.bonus ?? 0])),
    pilot: stock.pilots[pilot],
    stats: stock.pilots[pilot].stats,
  };
}
export const squad = (stock, loadout, side = 0) => stock.frames.map((_, i) => assemble(stock, loadout, i, side));

const permutations = (list) => (list.length ? list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])) : [[]]);

/** A sound loadout: quick pilots in light frames, each with the weapon that is best in its hands, and the best of the other parts shared out. */
export function autoEquip(stock) {
  const out = bare();
  const best = (options, worth) => options.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const seats = best(permutations(stock.pilots.map((_, i) => i)), (order) => order.reduce((sum, p, i) => sum + reaction({ stats: stock.pilots[p].stats, armor: ROBOTS[stock.frames[i]].armor }), 0));
  seats.forEach((p, i) => { out[i].pilot = p; });
  const of = (slot) => stock.parts.map((p, i) => i).filter((i) => stock.parts[i].slot === slot);
  // Attack and how hard the weapon hits, for every pilot with every weapon.
  const worth = out.map((_, i) => Object.fromEntries(of('weapon').map((w) => {
    const spec = assemble(stock, out.map((o, k) => (k === i ? { ...o, parts: { ...o.parts, weapon: w } } : o)), i);
    return [w, (60 + build(spec).main + spec.items.weapon) * (0.6 + 0.4 * WEAPONS[spec.main].hits)];
  })));
  const triples = of('weapon').flatMap((a) => of('weapon').flatMap((b) => of('weapon').map((c) => [a, b, c]))).filter((t) => new Set(t).size === 3);
  best(triples, (t) => t.reduce((sum, w, i) => sum + worth[i][w], 0)).forEach((w, i) => { out[i].parts.weapon = w; });
  for (const slot of Object.keys(ITEMS).filter((s) => s !== 'weapon')) {
    // A shield is worth its own 20 as well.
    const value = (i) => stock.parts[i].bonus + (stock.parts[i].kind === 'shield' ? 20 : 0);
    of(slot).sort((a, b) => value(b) - value(a)).slice(0, out.length).forEach((p, i) => { out[i].parts[slot] = p; });
  }
  return out;
}

/** Puts part or pilot `what` in `slot` ('pilot' or an item's) of frame `i`. Where it was gets what was here, so nothing is used twice. */
export function put(loadout, i, slot, what) {
  const get = (o) => (slot === 'pilot' ? o.pilot : o.parts[slot]);
  const set = (o, v) => (slot === 'pilot' ? { ...o, pilot: v } : { ...o, parts: { ...o.parts, [slot]: v } });
  const here = get(loadout[i]);
  return loadout.map((o, k) => (k === i ? set(o, what) : what !== null && get(o) === what ? set(o, here) : o));
}

/** A loadout as text for a link, and back; null if the text is no loadout for `stock`. */
export const pack = (loadout) => loadout.map((o) => [o.pilot, ...Object.values(o.parts)].map((n) => n ?? '').join('.')).join('_');
export function unpack(text, stock) {
  const out = bare();
  const rows = (text ?? '').split('_').map((r) => r.split('.').map((n) => (/^\d+$/.test(n) ? Number(n) : null)));
  const slots = Object.keys(ITEMS);
  if (rows.length !== out.length || rows.some((r) => r.length !== slots.length + 1)) return null;
  rows.forEach(([pilot, ...parts], i) => { out[i].pilot = pilot; slots.forEach((s, k) => { out[i].parts[s] = parts[k]; }); });
  const once = (list) => { const used = list.filter((n) => n !== null); return new Set(used).size === used.length; };
  const fits = out.every((o) => (o.pilot === null || stock.pilots[o.pilot]) && slots.every((s) => o.parts[s] === null || stock.parts[o.parts[s]]?.slot === s));
  return fits && once(out.map((o) => o.pilot)) && once(out.flatMap((o) => Object.values(o.parts))) ? out : null;
}

/** The player's squad against the enemy's, which equips itself. Every frame of the player's must have a pilot. */
export const match = (start, loadout) => [...squad(start.player, loadout), ...squad(start.enemy, autoEquip(start.enemy), 1)];

/** How often the player's squad wins, over `count` fights between AIs. */
export function chances(specs, count = 200) {
  let won = 0;
  for (let i = 0; i < count; i++) {
    const battle = createBattle('percentile', 1 + i, specs);
    while (battle.winner === null) actAi(battle);
    won += battle.winner === 0 ? 1 : battle.winner === 'draw' ? 0.5 : 0;
  }
  return won / count;
}
