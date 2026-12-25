// Writes docs/skill-extremes.md: every skill rolled by a pilot with every bonus and by one with none, each in a robot
// with every bonus and in one with none, to see how far the bonuses carry a skill. Run it from the repo root:
//   node web/tools/skill-extremes.mjs
//
// The bonuses: a stat's bonus (every stat at 100 gives +10, at 50 none), a favoured stat (+2) and a favoured skill (+5),
// a part's bonus (every part at +25, the book's best), every attachment's (+25) and a whole set's (+10). Every pilot is of
// level 1 and every robot wears light armor, so only the bonuses and the ranks a favoured skill has more differ.

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mulberry32 } from '../js/core/rng.js';
import { STATS, build, skillNow, skillOf, openEnded } from '../js/combat/percentile.js';
import { SKILLS, WEAPONS_CATEGORY } from '../js/combat/skills.js';
import { ITEMS, WEAPONS, ATTACHMENTS, armored, attached, BODY_SLOTS } from '../js/combat/robots.js';
import { SETS } from '../js/combat/sets.js';
import { armyPool } from '../js/sim/roster.js';
import { newRobot } from '../js/sim/robots.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROLLS = 4000;
const PASS = 100;
const BEST_PART = 25;
const ids = Object.keys(STATS);
const allStats = (v) => Object.fromEntries(ids.map((id) => [id, v]));

/** A pilot: `best` with every stat at 100 and every stat and skill favoured, or plain, every stat at 50 and nothing favoured but weapons, as every pilot does. */
function pilotSpec(base, best) {
  const stats = allStats(best ? 100 : 50);
  const likes = best ? { stats: ids, skills: [WEAPONS_CATEGORY, ...SKILLS.map((s) => s.name)] } : { stats: [], skills: [WEAPONS_CATEGORY] };
  return { ...base, stats, pilot: { ...base.pilot, stats, potential: stats, likes, trained: [], level: 1 } };
}
/** The pilot in `spec` in a robot: `best` with every part at +25, a whole set of the skill's `category` and every attachment, or with plain parts. */
function robotSpec(spec, best, category) {
  const items = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, best && k !== 'core' ? BEST_PART : 0]));
  return { ...spec, armor: armored('light'), core: 'light', items, makes: {}, sets: best ? Object.fromEntries(Object.entries(SETS).filter(([, x]) => x.core === category).slice(0, 1).map(([make]) => [make, [...BODY_SLOTS, 'onBack']])) : {}, attachments: best ? Object.keys(ATTACHMENTS).map((kind) => ({ kind, bonus: BEST_PART, on: 'onBack' })) : [] };
}

const base = armyPool(1, 0)[0].spec;
const PAIRS = [
  ['No bonus', false, false],
  ['Best pilot', true, false],
  ['Best robot', false, true],
  ['Both best', true, true],
];
const FIGHT = { 'Body Development': (r) => r.build.body, 'Stun Removal': (r) => r.build.stun, Swashbuckling: (r) => r.build.dodge };
const MAIN = Object.keys(WEAPONS).filter((w) => !['knife', 'shield', 'ram'].includes(w));

/** The total of `skill` for one pairing: a weapon's OB, a built figure, a skill in use with the robot, or the pilot's own. */
function totalOf(skill, pilotBest, robotBest) {
  const spec = robotSpec(pilotSpec(base, pilotBest), robotBest, skill.category);
  if (skill.weapon) return build({ ...spec, main: skill.weapon, off: null }).main + attached(spec, skill.name);
  const r = newRobot(0, spec);
  if (FIGHT[skill.name]) return FIGHT[skill.name](r);
  if (skill.kind === 'used') return skillNow(r, skill.name);
  return skillOf(spec, skill.name);
}

const rng = new Mulberry32(7);
/** `total` rolled ROLLS times: an open-ended d100 + the total, its average and how often it passes 100. */
function roll(total) {
  let sum = 0;
  let passed = 0;
  for (let i = 0; i < ROLLS; i++) {
    const result = openEnded(rng) + total;
    sum += result;
    if (result > PASS) passed++;
  }
  return { average: sum / ROLLS, share: passed / ROLLS };
}

const signed = (n) => (n < 0 ? `−${-n}` : `${n}`);
const KIND_ORDER = ['used', 'could', 'none'];
const skills = [
  ...MAIN.map((w) => ({ name: `${w[0].toUpperCase()}${w.slice(1)}`, category: WEAPONS_CATEGORY, kind: 'used', weapon: w })),
  ...[...SKILLS].filter((s) => s.category !== WEAPONS_CATEGORY).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
];
// The magic skills (power points, spell lists) add up no stats: they have no total to roll.
const unrolled = skills.filter((s) => Number.isNaN(totalOf(s, false, false)));
const rows = skills.filter((s) => !unrolled.includes(s)).map((s) => {
  const totals = PAIRS.map(([, p, r]) => totalOf(s, p, r));
  return { s, totals, rolls: totals.map(roll) };
});

const lines = [];
const out = (t = '') => lines.push(t);
out('# Skills at the extremes: every bonus against none');
out();
out(`Written by \`web/tools/skill-extremes.mjs\`. Every skill is rolled ${ROLLS} times (an open-ended d100 + its total) by four`);
out('pairings of pilot and robot, and passes past 100, as a hide (Hiding) does:');
out();
out('- **No bonus**: every stat at 50 (bonus 0), nothing favoured but weapons, as every pilot does; every part plain.');
out('- **Best pilot**: every stat at 100 (bonus +10) and favoured (+2), every skill favoured (+5); the plain robot.');
out(`- **Best robot**: the plain pilot; every part at +${BEST_PART} (the best a part rolls), and an attachment and a whole set that help it, if there are any.`);
out('- **Both best**: the best pilot in the best robot.');
out();
out('Every pilot is of level 1 (a rank in everything, two in what it favours) and every robot wears light armor (no');
out('burden), so only the bonuses differ. A body part helps a whole category, an attachment its own skills.');
out('The skills with no use (could, none) count as they would if the game used them.');
out(`Left out, having no stats to add: ${unrolled.map((x) => `${x.name} (${x.category})`).join(', ')}.`);
out();
const head = ['Skill', 'Category', 'Use', ...PAIRS.map(([n]) => `${n}: total`), ...PAIRS.map(([n]) => `${n}: passes`)];
out(`| ${head.join(' | ')} |`);
out(`|${head.map((_, i) => (i < 3 ? '---' : '---:')).join('|')}|`);
for (const { s, totals, rolls } of rows) {
  out(`| ${[s.name, s.category, s.kind, ...totals.map(signed), ...rolls.map((r) => `${Math.round(100 * r.share)}%`)].join(' | ')} |`);
}
out();
const mean = (f) => rows.reduce((a, r) => a + f(r), 0) / rows.length;
out('## On average, over every skill');
out();
out('| Pairing | Total | Rolled | Passes |');
out('|---|---:|---:|---:|');
PAIRS.forEach(([n], i) => out(`| ${n} | ${signed(Math.round(mean((r) => r.totals[i])))} | ${Math.round(mean((r) => r.rolls[i].average))} | ${Math.round(100 * mean((r) => r.rolls[i].share))}% |`));
out();
const gain = (i) => rows.map((r) => r.totals[i] - r.totals[0]);
const range = (xs) => `${signed(Math.min(...xs))} to ${signed(Math.max(...xs))}`;
out(`What the best pilot adds to a skill: ${range(gain(1))}. What the best robot adds: ${range(gain(2))} (nothing to a skill no part serves).`);
out(`Both: ${range(gain(3))}.`);
out();

writeFileSync(join(root, 'docs', 'skill-extremes.md'), `${lines.join('\n')}\n`);
console.log(lines.slice(-12).join('\n'));
