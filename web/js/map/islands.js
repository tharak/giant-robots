// The islands the menu offers. Each is drawn as text, one line per row of hexes (odd-r offset),
// as the game shows it: the first line is the top of the map, the highest row, and row 0 is the
// last line. islandMap reads it:
//   ~  below land       .  neutral land        ^  above land (asteroids)      n  a nebula
//   1 to 6   land of a home region: 1 is yours, 2 to 6 the rivals'. Each gets a base at its centre.
//            A map needs home 1 and at least one rival home; our islands use 1, 2 and 3.
//   r  a rebel          R  a rebel base         z  a parasite       l  a climbing parasite
//   h  an infested mothership                   (all on neutral land)
// The starter map, the game's first battlefield, is drawn with rectangles in map/starter.js.

import { fromOffset } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';
import { starterMap, STARTER_SEED } from './starter.js';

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
    blurb: 'An infested mothership in the moor raises parasites every round. Wall in your mothership before they come.',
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

/** The letters of the home regions, 1 to 6. */
const HOME_LETTERS = '123456';

const UNITS_OF = { r: 'rebel', R: 'rebelBase', z: 'zombie', l: 'ladderZombie', h: 'hauntedBase' };

/**
 * The island's map as { seed, tiles }, the shape `generate` returns, and `extras`: the rebels and
 * parasites on it, as { hex, kind } with kind a unit type (sim/tier.js). Regions 1 to 6 are the home
 * regions; everything else is region 0.
 */
export function islandMap(island) {
  if (island.starter) return starterMap();
  const tiles = [];
  const extras = [];
  // The game draws row 0 at the bottom, so the last line is row 0; tiles go from row 0 up, as
  // generate lists them.
  [...island.rows].reverse().forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (!`~^.n${HOME_LETTERS}`.includes(ch) && !UNITS_OF[ch]) throw new Error(`${island.id}: unknown map letter ${ch}`);
      const hex = fromOffset(col, row);
      const terrain = ch === '~' ? TERRAIN.BELOW_LAND : ch === '^' ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
      if (UNITS_OF[ch]) extras.push({ hex, kind: UNITS_OF[ch] });
      tiles.push({ hex, biome: 'plains', terrain, region: HOME_LETTERS.includes(ch) ? Number(ch) : 0, ...(ch === 'n' ? { nebula: true } : {}) });
    });
  });
  return { seed: STARTER_SEED, tiles, extras };
}
