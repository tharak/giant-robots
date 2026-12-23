// The islands the menu offers. Each is drawn as text, one line per row of hexes (odd-r offset),
// as the game shows it: the first line is the top of the map, the highest row, and row 0 is the
// last line. islandMap reads it:
//   ~  below land       .  neutral land        ^  above land      f  a forest      n  a nebula
//   1 to 6   land of a home region: 1 is yours, 2 to 6 the rivals'. Each gets a base at its centre.
//            A map needs home 1 and at least one rival home; our islands use 1, 2 and 3.
//   z  a parasite       l  a climbing parasite  h  an infested mothership   (all on neutral land)
// `planet` says whether it is one: water, mountains and forests. Without it, it lies in space (map/ground.js).
// The starter map, the game's first battlefield, is drawn with rectangles in map/starter.js.

import { fromOffset } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';
import { usualGround } from './ground.js';
import { starterMap, STARTER_SEED } from './starter.js';

export const ISLANDS = [
  {
    id: 'first-landing',
    name: 'First Landing',
    blurb: 'The starter battlefield: three homes, a lake and a mountain in the middle.',
    starter: true,
  },
  {
    id: 'crescent',
    planet: true,
    name: 'Crescent',
    blurb: 'A long curved island. The rivals sit at its tips, and you hold the bend.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~...2222~~~~~~~',
      '~~~~~~~.fff.222222~~~~~~',
      '~~~~~~ff.~~~~22222.~~~~~',
      '~~~~~...~~~~~~~~~...~~~~',
      '~~~~1111~~~~~~~~~~..~~~~',
      '~~~111111~~~~~~~~~..~~~~',
      '~~~11111~~~~~~~~~~~ff~~~',
      '~~~~1111.~~~~~~~~~~f.~~~',
      '~~~~~~...~~~~~~~~~...~~~',
      '~~~~~~~ff.~~~~~~~...~~~~',
      '~~~~~~~~.f..^^..ff.~~~~~',
      '~~~~~~~~~..33333..~~~~~~',
      '~~~~~~~~~~333333~~~~~~~~',
      '~~~~~~~~~~~3333~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  {
    id: 'three-fingers',
    planet: true,
    name: 'Three Fingers',
    blurb: 'Three narrow capes meet in the middle. Whoever holds the knuckle holds the island.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~111~~~~~~~~~~~~~~222~~',
      '~~1111~~~~~~~~~~~~2222~~',
      '~~11111~~~~~~~~~~22222~~',
      '~~~1111.~~~~~~~~.2222~~~',
      '~~~~~...~~~~~~~~...~~~~~',
      '~~~~~~ff.~~~~~~.ff~~~~~~',
      '~~~~~~~f...~~...f~~~~~~~',
      '~~~~~~~~...~~...~~~~~~~~',
      '~~~~~~~~~..ff..~~~~~~~~~',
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
    planet: true,
    name: 'Lantern Atoll',
    blurb: 'A ring of land around a lagoon. The islet in the middle is out of reach but for who can fly.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~1111.ff.2222~~~~~',
      '~~~~~~11111.....2222~~~~',
      '~~~~~1111..~~~~..222~~~~',
      '~~~~~...~~~~~~~~~...~~~~',
      '~~~~.ff~~~~~~~~~~~ff.~~~',
      '~~~~f.~~~~~..~~~~~~.f~~~',
      '~~~...~~~~~..~~~~~...~~~',
      '~~~~..~~~~~~~~~~~~..~~~~',
      '~~~~...~~~~~~~~~~...~~~~',
      '~~~~~.ff~~~~~~~~ff.~~~~~',
      '~~~~~~...^^^^.....~~~~~~',
      '~~~~~~~...3333...~~~~~~~',
      '~~~~~~~~~33333~~~~~~~~~~',
      '~~~~~~~~~~333~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
  },
  {
    id: 'gravemoor',
    planet: true,
    name: 'Gravemoor',
    blurb: 'An infested mothership in the moor raises parasites every round. Wall in your mothership before they come.',
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~1111~~~~~~~~~~2222~~~',
      '~~111111..fff..222222~~~',
      '~~11111..^^^^^..22222~~~',
      '~~~111.f..^^^..f.222~~~~',
      '~~~~.....z...z.....~~~~~',
      '~~~~~.ff...h...ff..~~~~~',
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

const UNITS_OF = { z: 'zombie', l: 'ladderZombie', h: 'hauntedBase' };

/**
 * The island's map as { seed, tiles }, the shape `generate` returns, and `extras`: the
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
      if (!`~^.fn${HOME_LETTERS}`.includes(ch) && !UNITS_OF[ch]) throw new Error(`${island.id}: unknown map letter ${ch}`);
      const hex = fromOffset(col, row);
      const terrain = ch === '~' ? TERRAIN.BELOW_LAND : ch === '^' ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
      if (UNITS_OF[ch]) extras.push({ hex, kind: UNITS_OF[ch] });
      tiles.push({ hex, biome: 'plains', terrain, region: HOME_LETTERS.includes(ch) ? Number(ch) : 0, ground: ch === 'n' ? 'nebula' : ch === 'f' ? 'forest' : usualGround(terrain, island.planet) });
    });
  });
  return { seed: STARTER_SEED, tiles, extras };
}
