// The starter map: a fixed 24 by 16 battlefield the game opens on. Three home regions
// (one per faction), a lake, a forest and a swamp in the middle, and a small rebel patch
// so rebels and rebel bases are on the map from the first turn.

import { fromOffset } from '../core/hex.js';
import { COLS, ROWS } from '../sim/constants.js';
import { LAND_LEVEL, WATER_LEVEL, SWAMP_LEVEL, FOREST_LEVEL } from './mapgen.js';

/** The level each painted obstacle is. */
const LEVEL_OF = { water: WATER_LEVEL, forest: FOREST_LEVEL, swamp: SWAMP_LEVEL };

/** Region numbers. Region 0 is neutral ground; regions 1 to 3 are the faction home regions. */
export const NEUTRAL = 0;
export const HOMES = [1, 2, 3];

/** Rectangles as [fromCol, fromRow, toCol, toRow], inclusive. Later rectangles paint over earlier ones. */
const PAINT = [
  // Home regions, faction 0 top left, faction 1 top right, faction 2 bottom middle.
  [1, 1, 7, 6, 1],
  [16, 1, 22, 6, 2],
  [8, 10, 15, 14, 3],
  // Obstacles in the neutral middle.
  [9, 2, 13, 4, 'water'],
  [17, 8, 18, 9, 'forest'],
  [5, 9, 6, 11, 'swamp'],
];

/** The seed that means "the starter map" in the game. */
export const STARTER_SEED = 0;

/** The starter map as { seed, tiles }, the same shape `generate` returns. */
export function starterMap() {
  const tiles = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      let region = NEUTRAL;
      let level = LAND_LEVEL;
      for (const [c0, r0, c1, r1, value] of PAINT) {
        if (col < c0 || col > c1 || row < r0 || row > r1) continue;
        if (typeof value === 'number') {
          region = value;
          level = LAND_LEVEL;
        } else if (region === NEUTRAL) {
          level = LEVEL_OF[value];
        }
      }
      const hex = fromOffset(col, row);
      tiles.push({ hex, biome: 'plains', level, region });
    }
  }
  return { seed: STARTER_SEED, tiles };
}

/** Rebel patch on neutral land: a rebel villager beside a rebel base, in the middle of the map. */
export const REBEL_PATCH = { villager: fromOffset(11, 7), base: fromOffset(12, 7) };
