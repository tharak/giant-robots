// The starter map: a fixed 24 by 16 battlefield the game opens on. Three home regions
// (one per faction), a lake and a mountain in the middle, a wood by each home. It is on a planet.

import { fromOffset } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';
import { usualGround } from './ground.js';

/** The starter map's size, in hexes. */
const COLS = 24;
const ROWS = 16;

/** The terrain each painted obstacle is. */
const TERRAIN_OF = { below: TERRAIN.BELOW_LAND, above: TERRAIN.ABOVE_LAND, forest: TERRAIN.LAND };

/** Region numbers. Region 0 is neutral ground; regions 1 to 3 are the faction home regions (a drawn island may have up to 6: see ISLAND_HOMES). */
export const NEUTRAL = 0;
export const HOMES = [1, 2, 3];
/** The home regions a drawn island may have, the letters 1 to 6: home 1 is the player's. */
export const ISLAND_HOMES = [1, 2, 3, 4, 5, 6];

/** Rectangles as [fromCol, fromRow, toCol, toRow], inclusive. Later rectangles paint over earlier ones. */
const PAINT = [
  // Home regions, faction 0 top left, faction 1 top right, faction 2 bottom middle.
  [1, 1, 7, 6, 1],
  [16, 1, 22, 6, 2],
  [8, 10, 15, 14, 3],
  // Obstacles in the neutral middle.
  [9, 2, 13, 4, 'below'],
  [17, 8, 18, 9, 'above'],
  [2, 8, 4, 10, 'forest'],
  [20, 10, 22, 12, 'forest'],
  [11, 6, 13, 8, 'forest'],
];

/** The seed that means "the starter map" in the game. */
export const STARTER_SEED = 0;

/** The starter map as { seed, tiles, extras }, the same shape islands.js islandMap returns. */
export function starterMap() {
  const tiles = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      let region = NEUTRAL;
      let terrain = TERRAIN.LAND;
      let ground = null;
      for (const [c0, r0, c1, r1, value] of PAINT) {
        if (col < c0 || col > c1 || row < r0 || row > r1) continue;
        if (typeof value === 'number') {
          region = value;
          terrain = TERRAIN.LAND;
        } else if (region === NEUTRAL) {
          terrain = TERRAIN_OF[value];
          ground = value === 'forest' ? 'forest' : null;
        }
      }
      const hex = fromOffset(col, row);
      tiles.push({ hex, biome: 'plains', terrain, region, ground: ground ?? usualGround(terrain, true) });
    }
  }
  return { seed: STARTER_SEED, tiles };
}
