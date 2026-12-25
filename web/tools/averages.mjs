// Writes docs/pilot-averages.md: every stat and skill of the pilots, which the game uses, and their
// average values over many random pilots and robots, as the game rolls them (combat/hangar.js), at
// levels 1, 5 and 10. Run it from the repo root after changing how pilots or robots are rolled:
//   node web/tools/averages.mjs

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mulberry32 } from '../js/core/rng.js';
import { rollRobot } from '../js/combat/hangar.js';
import { STATS, statBonus, build, ownSkill, skillNow, reachOf, noticing, hiding, canHide, skillOf, burden, weight, isHeavy } from '../js/combat/percentile.js';
import { GROUNDS } from '../js/map/ground.js';
import { SKILLS, LEARNT_SKILLS } from '../js/combat/skills.js';
import { WEAPONS, ITEMS, ATTACHMENTS, MOUNTS, BODY_SLOTS } from '../js/combat/robots.js';
import { setBonuses } from '../js/combat/sets.js';
import { armyPool, POOL_SIZE } from '../js/sim/roster.js';
import { ENERGY_REACH } from '../js/sim/constants.js';
import { newRobot, figuresOf, mapFigures } from '../js/sim/robots.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LEVELS = [1, 5, 10];
const SAMPLE = 1200;

/** The specs rolled at `level`: level 1 from the battles' pools, as a battle deploys them; the others as the hangar rolls them. */
function specsAt(level) {
  if (level === 1) return Array.from({ length: SAMPLE / POOL_SIZE }, (_, seed) => armyPool(seed + 1, 0).map((r) => r.spec)).flat();
  return Array.from({ length: SAMPLE }, (_, i) => rollRobot(new Mulberry32(1000 * level + i), level));
}
const rolled = Object.fromEntries(LEVELS.map((l) => [l, specsAt(l)]));

const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const avg = (xs, digits = 0) => mean(xs).toFixed(digits);
const pct = (xs) => `${Math.round(100 * mean(xs.map(Number)))}%`;
const signed = (s) => (/^-0(\.0)?$/.test(s) ? s.slice(1) : s.startsWith('-') ? `−${s.slice(1)}` : s);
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
const MAIN = ['saber', 'axe', 'lance', 'hammer', 'rifle', 'cannon', 'drones', 'gun', 'knife'];

out('## Skills in use');
out();
out('The skills the game reads. Every pilot has them all. The pilot\'s total is its three stats\' bonuses, its ranks (as many');
out('as its level, twice as many in what it favours and the weapon it knows best), its bond with the robot (Empathy\'s bonus)');
out('and +5 if it favours the skill. The robot adds what its parts, attachments and sets give, and what it wears takes off its');
out('burden (up to 10 all in medium, 20 all in heavy, less the Chain or Plate total, down to half) from athletics and hiding.');
out();
table(
  ['Skill', 'Category', 'What it does', ...LEVELS.map((l) => `Pilot, level ${l}`), 'With the robot, level 1'],
  [
    ['Its own weapon', 'Weapon', 'The one it brings and knows best: the one it fights with', ...LEVELS.map((l) => signed(avg(each(l, (r) => r.build.main)))), signed(avg(each(1, (r) => figuresOf(r).ob)))],
    ...MAIN.map((w) => [`${w[0].toUpperCase()}${w.slice(1)}`, `Weapon • ${WEAPONS[w].category}`, `Attack with ${w === 'axe' ? 'an' : 'a'} ${w}: most of its OB`, ...LEVELS.map((l) => signed(avg(at(l, (spec) => weaponTotal(spec, w))))), '']),
    ...Object.entries(FIGHT).map(([name, f]) => {
      const row = SKILLS.find((s) => s.name === name);
      return [name, row.category, row.does, ...LEVELS.map((l) => signed(avg(each(l, f)))), ''];
    }),
    ...SKILLS.filter((s) => LEARNT_SKILLS.includes(s.name)).map((s) => [
      s.name, s.category, s.does,
      ...LEVELS.map((l) => signed(avg(each(l, (r) => ownSkill(r, s.name))))),
      signed(avg(each(1, (r) => skillNow(r, s.name)))),
    ]),
  ],
  3,
);

// ---------------------------------------------------------------- Every skill
out('## Every skill');
out();
out('All of Rolemaster\'s skills, with what each does here: **used** is in use; **could** is an idea, not');
out('in the game; **none** has no use yet. The average is a level 1 pilot\'s total, as the skills in use count it.');
out();
const KIND_ORDER = ['used', 'could', 'none'];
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
out(`- **Set of the chest, which names the robot, level 1:** ${share(1, (s) => s.name)}.`);
out(`- **Armour of the chest:** ${share(1, (s) => s.armor.chest)}.`);
out(`- **Main weapon:** ${share(1, (s) => s.main)}.`);
out(`- **Shield, or second weapon:** ${share(1, (s) => s.off ?? 'nothing')}.`);
out(`- **Core:** ${share(1, (s) => s.core)}.`);
out();
out('### Parts');
out();
out('A robot\'s body parts are items: each gives a bonus to every skill of what it helps, rolled from the table (`combat/hangar.js`).');
out();
table(
  ['Part', 'Helps', ...LEVELS.map((l) => `Bonus, level ${l}`), 'Has one, level 1'],
  BODY_SLOTS.map((id) => [id, ITEMS[id]]).map(([id, item]) => [item.name, `${item.helps.join(', ')}${/^(arm|leg)/.test(id) ? ', half of it' : ''}`, ...LEVELS.map((l) => `+${avg(at(l, (spec) => spec.items[id]), 1)}`), pct(at(1, (spec) => spec.equipped?.[id] != null || spec.items[id] > 0))]),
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
    ['What it wears takes off Quickness', ...LEVELS.map((l) => avg(rolled[l].map(weight), 1))],
    ['What it wears takes off maneuvers', ...LEVELS.map((l) => avg(rolled[l].map(burden), 1))],
    ['Energy it uses a round', ...LEVELS.map((l) => avg(map(l, (m) => m.energy.uses), 1))],
    ['Energy its core stores', ...LEVELS.map((l) => avg(map(l, (m) => m.energy.store), 1))],
    ['Moves', ...LEVELS.map((l) => avg(map(l, (m) => m.move.amount), 2))],
    ['Finds one that hides, a round', ...LEVELS.map((l) => pct(each(l, noticing)))],
    ['Hides, where it can, a round', ...LEVELS.map((l) => pct(each(l, hiding)))],
    ...Object.values(GROUNDS).filter((g) => g.cover).map((g) => [`Can hide in ${g.name}`, ...LEVELS.map((l) => pct(each(l, (r) => canHide(r, g))))]),
    ['Can hide anywhere', ...LEVELS.map((l) => pct(each(l, (r) => canHide(r, null))))],
    ['Rounds a full core lasts', ...LEVELS.map((l) => avg(map(l, (m) => m.energy.store / m.energy.uses), 2))],
    ['Zone (collects), in hexes', ...LEVELS.map((l) => avg(map(l, (m) => m.zone.range), 2))],
    ['A climb or a scaling above land comes off', ...LEVELS.map((l) => pct(map(l, (m) => m.move.odds.above)))],
    ['A swim comes off', ...LEVELS.map((l) => pct(map(l, (m) => m.move.odds.water)))],
    ['A leap over open space comes off', ...LEVELS.map((l) => pct(map(l, (m) => m.move.odds.below)))],
    ['A sprint comes off', ...LEVELS.map((l) => pct(map(l, (m) => m.move.odds.sprint)))],
    ['Swims through a nebula, of the heavy ones', ...LEVELS.map((l) => pct(rolled[l].filter(isHeavy).map((spec) => mapFigures(spec).move.swims)))],
    ['A relay it carries sends energy, in hexes', ...LEVELS.map((l) => avg(each(l, (r) => ENERGY_REACH + reachOf(r).signals), 2))],
    ['Its repair arm gives of a hull a round', ...LEVELS.map((l) => pct(each(l, (r) => reachOf(r).mends)))],
  ],
);
const dist = (l) => {
  const n = {};
  for (const m of map(l, (x) => x.move.amount)) n[m] = (n[m] ?? 0) + 1;
  return Object.keys(n).sort((a, b) => a - b).map((k) => `${k}: ${Math.round((100 * n[k]) / rolled[l].length)}%`).join(', ');
};
out(`Moves, robot by robot: ${LEVELS.map((l) => `level ${l}, ${dist(l)}`).join('; ')}. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with a move or none.`);
out();

writeFileSync(join(root, 'docs', 'pilot-averages.md'), `${lines.join('\n')}\n`);
console.log(`Wrote docs/pilot-averages.md from ${SAMPLE} robots a level.`);
