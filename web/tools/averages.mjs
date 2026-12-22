// Writes docs/pilot-averages.md: every stat and skill of the pilots, which the game uses, and their
// average values over many random pilots and robots, as the game rolls them (combat/hangar.js), at
// levels 1, 5 and 10. Run it from the repo root after changing how pilots or robots are rolled:
//   node web/tools/averages.mjs

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mulberry32 } from '../js/core/rng.js';
import { rollRobot } from '../js/combat/hangar.js';
import { STATS, statBonus, build, mapOwn, mapTotal, reachOf, notices, skillOf, burden } from '../js/combat/percentile.js';
import { SKILLS, LEARNT_SKILLS } from '../js/combat/skills.js';
import { WEAPONS, ITEMS, ATTACHMENTS, MOUNTS } from '../js/combat/robots.js';
import { setBonuses } from '../js/combat/sets.js';
import { armyPool } from '../js/sim/roster.js';
import { newRobot, figuresOf, robotPrice, robotUpkeep, mapFigures } from '../js/sim/robots.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LEVELS = [1, 5, 10];
const SAMPLE = 1200;

/** The specs rolled at `level`: level 1 from the battles' pools, as a battle deploys them; the others as the hangar rolls them. */
function specsAt(level) {
  if (level === 1) return Array.from({ length: SAMPLE / 12 }, (_, seed) => armyPool(seed + 1, 0).map((r) => r.spec)).flat();
  return Array.from({ length: SAMPLE }, (_, i) => rollRobot(new Mulberry32(1000 * level + i), level));
}
const rolled = Object.fromEntries(LEVELS.map((l) => [l, specsAt(l)]));

const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const avg = (xs, digits = 0) => mean(xs).toFixed(digits);
const pct = (xs) => `${Math.round(100 * mean(xs.map(Number)))}%`;
const signed = (s) => (s.startsWith('-') ? `−${s.slice(1)}` : s);
const at = (level, f) => rolled[level].map(f);
const robotOf = (spec) => newRobot(0, spec);
const robots = Object.fromEntries(LEVELS.map((l) => [l, rolled[l].map(robotOf)]));
const each = (level, f) => robots[level].map(f);

const lines = [];
const out = (s = '') => lines.push(s);
/** A table; its first `text` columns are words, the rest numbers. */
const table = (head, rows, text = 1) => {
  out(`| ${head.join(' | ')} |`);
  out(`|${head.map((h, i) => (i < text ? '---' : '---:')).join('|')}|`);
  for (const r of rows) out(`| ${r.join(' | ')} |`);
  out();
};

out('# Pilots and robots: stats, skills and their averages');
out();
out(`Written by \`web/tools/averages.mjs\` from the code as it is: ${SAMPLE} random robots and pilots at each level. Level 1`);
out('are the battles\' pools (`sim/roster.js armyPool`); levels 5 and 10 are rolled as the hangar rolls them');
out('(`combat/hangar.js rollRobot`), every level up with its stat gain rolls. Every robot is whole and every pilot unhurt.');
out('For what each figure means and the rules behind it, see [combat-mechanics.md](combat-mechanics.md).');
out();

// ---------------------------------------------------------------- Stats
out('## Stats');
out();
out('Ten stats, all the pilot\'s: the robot has none. A stat\'s bonus (−10 to +10, and +2 for a stat the pilot favours) is what');
out('counts in skills. The potential is as high as the stat can grow.');
out();
table(
  ['Stat', 'What it does', ...LEVELS.map((l) => `Level ${l}`), 'Bonus, level 1', 'Potential', 'Favoured'],
  Object.entries(STATS).map(([id, s]) => [
    `${s.name} (${id})`,
    s.does,
    ...LEVELS.map((l) => avg(at(l, (spec) => spec.pilot.stats[id]))),
    signed(avg(at(1, (spec) => statBonus(spec, id)), 1)),
    avg(at(1, (spec) => spec.pilot.potential[id])),
    pct(at(1, (spec) => spec.pilot.likes.stats.includes(id))),
  ]),
  2,
);

// ---------------------------------------------------------------- Skills in use
const FIGHT = {
  'Body Development': (r) => r.build.body,
  'Stun Removal': (r) => r.build.stun,
  Swashbuckling: (r) => r.build.dodge,
};
const weaponTotal = (spec, w) => build({ ...spec, main: w, off: null }).main;
const MAIN = ['saber', 'axe', 'lance', 'hammer', 'rifle', 'cannon'];

out('## Skills in use');
out();
out('The skills the game reads. The pilot\'s total is its three stats\' bonuses, its ranks (−15 or −30 with none), its');
out('bond with the robot (Empathy\'s bonus), +5 if it favours the skill and the core\'s bonus if it is for the skill\'s category.');
out('On the map, the robot adds its part\'s bonus (its legs, head, core and attachments) and its armour takes off its burden');
out('(medium 10, heavy 20, less the Chain or Plate total, down to half) from athletics and hiding. "Ranked" is how many');
out('pilots have a rank in the skill or its category.');
out();
out('### In a fight');
out();
table(
  ['Skill', 'Category', 'What it does', ...LEVELS.map((l) => `Pilot, level ${l}`)],
  [
    ['Its own weapon', 'Weapon', 'The one it brings and knows best: the one it fights with', ...LEVELS.map((l) => signed(avg(each(l, (r) => r.build.main))))],
    ...MAIN.map((w) => [`${w[0].toUpperCase()}${w.slice(1)}`, `Weapon • ${WEAPONS[w].category}`, `Attack with ${w === 'axe' ? 'an' : 'a'} ${w}: most of its OB`, ...LEVELS.map((l) => signed(avg(at(l, (spec) => weaponTotal(spec, w)))))]),
    ...Object.entries(FIGHT).map(([name, f]) => {
      const row = SKILLS.find((s) => s.name === name);
      return [name, row.category, row.does, ...LEVELS.map((l) => signed(avg(each(l, f))))];
    }),
    ...SKILLS.filter((s) => s.kind === 'fight' && LEARNT_SKILLS.includes(s.name)).map((s) => [s.name, s.category, s.does, ...LEVELS.map((l) => signed(avg(at(l, (spec) => skillOf(spec, s.name)))))]),
  ],
  3,
);
out('### On the map');
out();
table(
  ['Skill', 'Category', 'What it does', ...LEVELS.map((l) => `Pilot, level ${l}`), 'With the robot, level 1', 'Ranked, level 1'],
  SKILLS.filter((s) => s.kind === 'map').map((s) => [
    s.name, s.category, s.does,
    ...LEVELS.map((l) => signed(avg(each(l, (r) => mapOwn(r, s.name))))),
    signed(avg(each(1, (r) => mapTotal(r, s.name)))),
    pct(at(1, (spec) => (spec.pilot.learnt.skills[s.name] ?? 0) + (spec.pilot.learnt.categories[s.category] ?? 0) > 0)),
  ]),
  3,
);

// ---------------------------------------------------------------- Every skill
out('## Every skill');
out();
out('All of Rolemaster\'s skills, with what each does here: **fight** and **map** are in use; **could** is an idea, not');
out('in the game; **none** has no use yet. The average is a level 1 pilot\'s total, as the skills in use count it: pilots');
out('take ranks only in the skills in use, so the others are untrained.');
out();
const KIND_ORDER = ['fight', 'map', 'could', 'none'];
table(
  ['Skill', 'Category', 'Use', 'What it does', 'Pilot, level 1'],
  [...SKILLS].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name)).map((s) => {
    const value = s.category.startsWith('Weapon') ? null : FIGHT[s.name] ? avg(each(1, FIGHT[s.name])) : avg(at(1, (spec) => skillOf(spec, s.name)));
    return [s.name, s.category, s.kind, s.does || '', value === null ? 'see above' : signed(value)];
  }),
  4,
);

// ---------------------------------------------------------------- Robots
out('## Robots');
out();
const share = (level, f) => {
  const n = {};
  for (const spec of rolled[level]) n[f(spec)] = (n[f(spec)] ?? 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${Math.round((100 * c) / rolled[level].length)}%`).join(', ');
};
out(`- **Frames, level 1:** ${share(1, (s) => s.name)}.`);
out(`- **Armour:** ${share(1, (s) => s.armor)}.`);
out(`- **Main weapon:** ${share(1, (s) => s.main)}.`);
out(`- **Shield, or second weapon:** ${share(1, (s) => s.off ?? 'nothing')}.`);
out(`- **Core, the category it adds to:** ${share(1, (s) => s.core ?? 'none')}.`);
out();
out('### Parts');
out();
out('A robot\'s parts are items: each gives a bonus to what it helps, rolled from the table (`combat/hangar.js`).');
out();
table(
  ['Part', 'Helps', ...LEVELS.map((l) => `Bonus, level ${l}`), 'Has one, level 1'],
  Object.entries(ITEMS).map(([id, item]) => [item.name, id === 'core' ? 'Every skill of its category' : 'The skill its set says (`combat/sets.js`)', ...LEVELS.map((l) => `+${avg(at(l, (spec) => spec.items[id]), 1)}`), pct(at(1, (spec) => spec.equipped?.[id] != null || spec.items[id] > 0))]),
  2,
);
out(`Robots with a bonus from a set (three items of it, or all eight): ${LEVELS.map((l) => `${pct(at(l, (spec) => setBonuses(spec).length > 0))} at level ${l}`).join(', ')}.`);
out();
out('### Attachments');
out();
out(`Fixed on a part of the body that has a mount of their size: ${Object.values(MOUNTS).map((m) => `${m.name.replace('On the ', '')} ${m.size}`).join(', ')}.`);
out();
table(
  ['Attachment', 'Size', 'Helps', 'Has one, level 1'],
  Object.entries(ATTACHMENTS).map(([kind, a]) => [a.name, a.size, a.helps.join(', '), pct(at(1, (spec) => spec.attachments.some((x) => x.kind === kind)))]),
  3,
);
out('### What they come to');
out();
const fig = (l, k) => each(l, (r) => figuresOf(r)[k]);
const map = (l, f) => rolled[l].map((spec) => f(mapFigures(spec)));
table(
  ['Figure', ...LEVELS.map((l) => `Level ${l}`)],
  [
    ['OB (attack)', ...LEVELS.map((l) => avg(fig(l, 'ob')))],
    ['DB (defence)', ...LEVELS.map((l) => avg(fig(l, 'db')))],
    ['Hull', ...LEVELS.map((l) => avg(fig(l, 'hull')))],
    ['Armor\'s burden on maneuvers (medium and heavy)', ...LEVELS.map((l) => avg(rolled[l].filter((spec) => spec.armor !== 'light').map(burden), 1))],
    ['Price', ...LEVELS.map((l) => avg(at(l, robotPrice)))],
    ['Upkeep', ...LEVELS.map((l) => avg(at(l, robotUpkeep)))],
    ['Moves', ...LEVELS.map((l) => avg(map(l, (m) => m.move.amount), 2))],
    ['Sight, in hexes', ...LEVELS.map((l) => avg(map(l, (m) => m.vision.range), 2))],
    ['Detects with the sensor', ...LEVELS.map((l) => avg(each(l, (r) => reachOf(r).detects), 2))],
    ['Hears the sensor\'s warning', ...LEVELS.map((l) => pct(each(l, notices)))],
    ['Hides by, in hexes', ...LEVELS.map((l) => avg(map(l, (m) => m.vision.hidden), 2))],
    ['Finds by, in hexes', ...LEVELS.map((l) => avg(map(l, (m) => m.vision.finds), 2))],
    ['Zone (collects), in hexes', ...LEVELS.map((l) => avg(map(l, (m) => m.zone.range), 2))],
    ['Climbs or scales above land', ...LEVELS.map((l) => pct(map(l, (m) => m.move.costs[1] !== null)))],
    ['Glides or leaps over below land', ...LEVELS.map((l) => pct(map(l, (m) => m.move.costs[-1] !== null)))],
    ['Sprints: more moves on land', ...LEVELS.map((l) => avg(map(l, (m) => m.move.sprint), 2))],
    ['Swims through a nebula in heavy armor', ...LEVELS.map((l) => pct(rolled[l].filter((spec) => spec.armor === 'heavy').map((spec) => mapFigures(spec).move.swims)))],
    ['Keeps in touch cut off', ...LEVELS.map((l) => pct(map(l, (m) => m.move.relay)))],
  ],
);
const dist = (l) => {
  const n = {};
  for (const m of map(l, (x) => x.move.amount)) n[m] = (n[m] ?? 0) + 1;
  return Object.keys(n).sort((a, b) => a - b).map((k) => `${k}: ${Math.round((100 * n[k]) / rolled[l].length)}%`).join(', ');
};
out(`Moves, robot by robot: ${LEVELS.map((l) => `level ${l}, ${dist(l)}`).join('; ')}. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with no moves.`);
out();

writeFileSync(join(root, 'docs', 'pilot-averages.md'), `${lines.join('\n')}\n`);
console.log(`Wrote docs/pilot-averages.md from ${SAMPLE} robots a level.`);
