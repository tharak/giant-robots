// Converts Konkr's maps into islands of this game and writes them to web/js/map/konkr-islands.js:
// its built-in levels (assets/content.json), one menu section per expedition in the game's order,
// and its test maps (assets/test-maps.json).
// Run: node web/tools/konkr-islands.mjs [path to a Konkr release's assets folder]
// A map that can't be played here (no home for you, no rival home, or over 40 by 40) is skipped,
// with why.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { konkrTextToIsland } from '../js/game/konkr-map.js';
import { islandProblems } from '../js/map/islands.js';
import { islandGame } from '../js/sim/scenario.js';

const RELEASE = '2.38.7';
const DEFAULT = `/home/tharak/Documents/git/hexmapGame/_site/releases/${RELEASE}/assets`;
const assets = process.argv[2] ?? DEFAULT;
const release = assets.match(/releases\/([^/]+)\//)?.[1] ?? 'unknown release';
const web = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The order the expeditions come in the game: the tutorial first, the community maps last. */
const EXPEDITION_ORDER = ['x-first-steps', 'x-old-world', 'x-dead-islands', 'x-islands-of-pain', 'x-experimental', 'x-community-maps'];

const content = JSON.parse(readFileSync(join(assets, 'content.json'), 'utf8'));
const tests = JSON.parse(readFileSync(join(assets, 'test-maps.json'), 'utf8'));
const manifestOf = (level) => (typeof level.manifest === 'string' ? JSON.parse(level.manifest) : level.manifest);

/** Each source of maps: a menu section, and its levels as { id, name, author, description, data }. */
const sources = [];
const expeditions = [...content.expeditions].sort((a, b) => order(a.id) - order(b.id));
for (const e of expeditions) {
  const islands = e.objects
    .filter((o) => o.type === 'island' && content.levels[o.id])
    .sort((a, b) => (a.ordinalNumber ?? 0) - (b.ordinalNumber ?? 0));
  sources.push({
    section: { id: `konkr-${e.id}`, title: `Konkr: ${e.metadata.name}`, from: `Konkr's built-in expedition "${e.metadata.name}" (release ${release}, assets/content.json).` },
    levels: islands.map((o) => {
      const level = content.levels[o.id];
      const m = manifestOf(level);
      return { id: o.id, name: m.name, author: m.author, description: m.description, data: level.data };
    }),
  });
}
sources.push({
  section: { id: 'konkr-tests', title: 'Konkr test maps', from: `Konkr's own test maps for its AI (release ${release}, assets/test-maps.json).` },
  levels: tests.levels.map((l) => ({ id: l.id, name: l.name, data: l.data })),
});

function order(id) {
  const i = EXPEDITION_ORDER.indexOf(id);
  return i < 0 ? EXPEDITION_ORDER.length : i;
}

const sections = [];
const islands = [];
let total = 0;
for (const { section, levels } of sources) {
  let kept = 0;
  for (const level of levels) {
    total++;
    const island = await konkrTextToIsland(level.data);
    const blurb = [level.author ? `By ${level.author}.` : '', firstLine(level.description)].filter(Boolean).join(' ') || `A Konkr map (${level.id}).`;
    const out = { id: `konkr-${level.id}`, name: level.name, blurb, source: 'konkr', section: section.id, rows: island.rows };
    if (island.bases) out.bases = island.bases;
    if (island.units) {
      out.units = island.units;
      out.coins = island.coins;
    }
    if (island.things) out.things = island.things;
    if (island.features) out.features = island.features;
    for (const k of ['loot', 'mana', 'undead']) if (island[k]) out[k] = island[k];
    if (level.author) out.author = level.author;
    const problems = islandProblems(out);
    if (!problems.length) {
      try {
        islandGame(out);
      } catch (e) {
        problems.push(e.message);
      }
    }
    if (problems.length) {
      console.log(`skipped ${level.name} (${section.title}): ${problems.join('; ')}`);
      continue;
    }
    islands.push(out);
    kept++;
  }
  if (kept) sections.push(section);
  console.log(`${section.title}: ${kept} of ${levels.length}`);
}

/** The first line of a level's description, without Konkr's markup, for a card. */
function firstLine(text) {
  if (!text) return '';
  return text.split('\n')[0].replace(/[*_#[\]]/g, '').trim();
}

const fields = (i) =>
  [
    `    id: ${JSON.stringify(i.id)},`,
    `    name: ${JSON.stringify(i.name)},`,
    `    blurb: ${JSON.stringify(i.blurb)},`,
    ...(i.author ? [`    author: ${JSON.stringify(i.author)},`] : []),
    `    source: 'konkr',`,
    `    section: ${JSON.stringify(i.section)},`,
    `    rows: [\n${i.rows.map((r) => `      ${JSON.stringify(r)},`).join('\n')}\n    ],`,
    ...(i.bases ? [`    bases: ${JSON.stringify(i.bases)},`] : []),
    ...(i.units ? [`    units: ${JSON.stringify(i.units)},`, `    coins: ${JSON.stringify(i.coins)},`] : []),
    ...(i.things ? [`    things: ${JSON.stringify(i.things)},`] : []),
    ...(i.features ? [`    features: ${JSON.stringify(i.features)},`] : []),
    ...['loot', 'mana', 'undead'].filter((k) => i[k]).map((k) => `    ${k}: ${JSON.stringify(i[k])},`),
  ].join('\n');
const page = `// Generated by web/tools/konkr-islands.mjs from Konkr release ${release}: don't edit by hand.
// Each is a Konkr map read by game/konkr-map.js: Konkr's player is home 1 and its other factions
// with land homes 2 to 6, its forests are above land, its homes' towns are where their bases start
// (bases, as [row, column] of the rows), and its homes' units and the coins on its towns and camps
// start where Konkr has them (units, coins). KONKR_SECTIONS are the menu sections they go in, in order: one for each of
// Konkr's expeditions, then its test maps.

export const KONKR_SECTIONS = ${JSON.stringify(sections, null, 2)};

export const KONKR_ISLANDS = [
${islands.map((i) => `  {\n${fields(i)}\n  },`).join('\n')}
];
`;
writeFileSync(join(web, 'js/map/konkr-islands.js'), page);
console.log(`Wrote ${islands.length} of ${total} Konkr maps to web/js/map/konkr-islands.js.`);
