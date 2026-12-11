// The islands the menu offers. Each is drawn as text, one line per row of hexes (odd-r offset),
// as the game shows it: the first line is the top of the map, the highest row, and row 0 is the
// last line. islandMap reads it:
//   ~  water            .  neutral land        ^  mountain
//   1, 2, 3  land of the home region of you, rival 1 and rival 2: each gets a base at its centre
//   r  a rebel          R  a rebel base         (on neutral land)
//   z  a zombie         l  a ladder zombie      h  a haunted base   (on neutral land)
// The starter map, the game's first battlefield, is drawn with rectangles in map/starter.js.

import { fromOffset, toOffset } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';
import { starterMap, STARTER_SEED, REBEL_PATCH } from './starter.js';

export const ISLANDS = [
  {
    id: 'first-landing',
    name: 'First Landing',
    blurb: 'The starter battlefield: three homes, a lake, a wood and a rebel camp in the middle.',
    starter: true,
  },
  {
    id: 'crescent',
    name: 'Crescent',
    blurb: 'A long curved island. The rivals sit at its tips, and you hold the bend.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~...2222~~~~~~~',
      '~~~~~~~.....222222~~~~~~',
      '~~~~~~...~~~~22222.~~~~~',
      '~~~~~...~~~~~~~~~...~~~~',
      '~~~~1111~~~~~~~~~~..~~~~',
      '~~~111111~~~~~~~~~..~~~~',
      '~~~11111~~~~~~~~~~~..~~~',
      '~~~~1111.~~~~~~~~~~..~~~',
      '~~~~~~...~~~~~~~~~...~~~',
      '~~~~~~~...~~~~~~~...~~~~',
      '~~~~~~~~....^^.....~~~~~',
      '~~~~~~~~~..33333..~~~~~~',
      '~~~~~~~~~~333333~~~~~~~~',
      '~~~~~~~~~~~3333~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  {
    id: 'three-fingers',
    name: 'Three Fingers',
    blurb: 'Three narrow capes meet at a rebel camp. Whoever holds the knuckle holds the island.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~111~~~~~~~~~~~~~~222~~',
      '~~1111~~~~~~~~~~~~2222~~',
      '~~11111~~~~~~~~~~22222~~',
      '~~~1111.~~~~~~~~.2222~~~',
      '~~~~~...~~~~~~~~...~~~~~',
      '~~~~~~...~~~~~~...~~~~~~',
      '~~~~~~~....~~....~~~~~~~',
      '~~~~~~~~...~~...~~~~~~~~',
      '~~~~~~~~~..rR..~~~~~~~~~',
      '~~~~~~~~~~....~~~~~~~~~~',
      '~~~~~~~~~~....~~~~~~~~~~',
      '~~~~~~~~~~3333~~~~~~~~~~',
      '~~~~~~~~~33333~~~~~~~~~~',
      '~~~~~~~~~~3333~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  {
    id: 'lantern-atoll',
    name: 'Lantern Atoll',
    blurb: 'A ring of land around a lagoon. Rebels hold the islet in the middle and raid no one.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~1111....2222~~~~~',
      '~~~~~~11111.....2222~~~~',
      '~~~~~1111..~~~~..222~~~~',
      '~~~~~...~~~~~~~~~...~~~~',
      '~~~~...~~~~~~~~~~~...~~~',
      '~~~~..~~~~~rR~~~~~~..~~~',
      '~~~...~~~~~..~~~~~...~~~',
      '~~~~..~~~~~~~~~~~~..~~~~',
      '~~~~...~~~~~~~~~~...~~~~',
      '~~~~~...~~~~~~~~...~~~~~',
      '~~~~~~...^^^^.....~~~~~~',
      '~~~~~~~...3333...~~~~~~~',
      '~~~~~~~~~33333~~~~~~~~~~',
      '~~~~~~~~~~333~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  {
    id: 'gravemoor',
    name: 'Gravemoor',
    blurb: 'A haunted base in the moor raises zombies every round. Wall in your base before they come.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~1111~~~~~~~~~~2222~~~',
      '~~111111.......222222~~~',
      '~~11111..^^^^^..22222~~~',
      '~~~111....^^^....222~~~~',
      '~~~~.....z...z.....~~~~~',
      '~~~~~......h.......~~~~~',
      '~~~~~~...z.....z...~~~~~',
      '~~~~~~~....^^....~~~~~~~',
      '~~~~~~~...........~~~~~~',
      '~~~~~~~~..3333...~~~~~~~',
      '~~~~~~~~.333333.~~~~~~~~',
      '~~~~~~~~~33333~~~~~~~~~~',
      '~~~~~~~~~~333~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
];

/** The island with `id`. */
export function islandById(id) {
  const island = ISLANDS.find((i) => i.id === id);
  if (!island) throw new Error(`no island ${id}`);
  return island;
}

const UNITS_OF = { r: 'rebel', R: 'rebelBase', z: 'zombie', l: 'ladderZombie', h: 'hauntedBase' };

/**
 * The island's map as { seed, tiles }, the shape `generate` returns, and `extras`: the rebels and
 * zombies on it, as { hex, kind } with kind one of rebel, rebelBase, zombie, ladderZombie and
 * hauntedBase. Region 1 to 3 are the home regions; everything else is region 0.
 */
export function islandMap(island) {
  if (island.starter) {
    // The starter's rebel patch is placed by sim/scenario.js starter(); it is listed here for pictures.
    return { ...starterMap(), extras: [{ hex: REBEL_PATCH.villager, kind: 'rebel' }, { hex: REBEL_PATCH.base, kind: 'rebelBase' }] };
  }
  const tiles = [];
  const extras = [];
  // The game draws row 0 at the bottom, so the last line is row 0; tiles go from row 0 up, as
  // generate lists them.
  [...island.rows].reverse().forEach((line, row) => {
    [...line].forEach((ch, col) => {
      const hex = fromOffset(col, row);
      const region = '123'.includes(ch) ? Number(ch) : 0;
      const terrain = ch === '~' ? TERRAIN.WATER : ch === '^' ? TERRAIN.MOUNTAIN : TERRAIN.LAND;
      if (!'~^.123'.includes(ch) && !UNITS_OF[ch]) throw new Error(`${island.id}: unknown map letter ${ch}`);
      if (UNITS_OF[ch]) extras.push({ hex, kind: UNITS_OF[ch] });
      tiles.push({ hex, biome: 'plains', terrain, region });
    });
  });
  return { seed: STARTER_SEED, tiles, extras };
}

/** The letters a map may use. */
export const MAP_LETTERS = '~.^123rRzlh';

/**
 * What is wrong with `island`, a map as rows of text ({ name, blurb, rows }): a list of
 * problems, empty when it can be played.
 */
export function islandProblems(island) {
  const problems = [];
  if (!island || typeof island !== 'object') return ['not a map'];
  if (typeof island.name !== 'string') problems.push('it needs a name');
  if (!Array.isArray(island.rows) || island.rows.length === 0 || island.rows.some((r) => typeof r !== 'string')) {
    return [...problems, 'rows must be a list of lines of text'];
  }
  if (island.rows.length > 40 || island.rows.some((r) => r.length > 40)) problems.push('a map is at most 40 by 40 hexes');
  const bad = [...new Set(island.rows.join('').split('').filter((ch) => !MAP_LETTERS.includes(ch)))];
  if (bad.length) problems.push(`unknown letters: ${bad.join(' ')}`);
  for (const home of '123') {
    const n = island.rows.join('').split(home).length - 1;
    if (n < 3) problems.push(`home ${home} needs at least 3 hexes (it has ${n})`);
  }
  return problems;
}

/** The letter each extra is drawn with. */
const LETTER_OF = Object.fromEntries(Object.entries(UNITS_OF).map(([ch, kind]) => [kind, ch]));

/**
 * The rows of text that draw `map` ({ tiles, extras } as islandMap returns it): any island, the starter map
 * included, as text, for instance to send it to Konkr (game/konkr-map.js).
 */
export function mapRows(map) {
  const cells = map.tiles.map((t) => ({ ...toOffset(t.hex), t }));
  const cols = Math.max(...cells.map((c) => c.col)) + 1;
  const rows = Math.max(...cells.map((c) => c.row)) + 1;
  const grid = Array.from({ length: rows }, () => Array(cols).fill('~'));
  for (const { col, row, t } of cells) {
    grid[row][col] = t.terrain === TERRAIN.WATER ? '~' : t.terrain === TERRAIN.MOUNTAIN ? '^' : t.region >= 1 && t.region <= 3 ? String(t.region) : '.';
  }
  for (const e of map.extras ?? []) {
    const { col, row } = toOffset(e.hex);
    grid[row][col] = LETTER_OF[e.kind];
  }
  // The top line is the highest row.
  return grid.map((r) => r.join('')).reverse();
}
