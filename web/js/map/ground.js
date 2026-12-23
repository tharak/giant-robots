// What a hex is made of. Its terrain is only its level against the land (mapgen.js TERRAIN); its ground is what lies there,
// and says what it takes to go in, whether a robot can hide in it, and what it looks like. In space the land has open
// space below it, asteroids above it and nebulae on it; on a planet water, mountains and forests.

import { key, neighbors } from '../core/hex.js';
import { TERRAIN, hash } from './mapgen.js';

/**
 * Each kind of ground: its `terrain`, its `name`, and
 * - `way`: which of a robot's costs and maneuvers (combat/skills.js explore) entering it takes; without one it costs a move;
 * - `rolls`: whether it takes a roll to step onto it;
 * - `cover`: what a robot must be good at to hide in it (explore `covers`), if it can be hidden in at all;
 * - `tall`: it stands in the way of sight like higher ground, though it is land;
 * - `barren`: it makes no minerals, no fence stands on it, and no robot in heavy armor goes in unless it swims.
 */
export const GROUNDS = Object.freeze({
  open: { terrain: TERRAIN.LAND, name: 'open land' },
  forest: { terrain: TERRAIN.LAND, name: 'forest', way: 'forest', cover: 'stalk', tall: true },
  nebula: { terrain: TERRAIN.LAND, name: 'nebula', cover: 'swim', barren: true },
  space: { terrain: TERRAIN.BELOW_LAND, name: 'open space', way: 'below', rolls: true },
  water: { terrain: TERRAIN.BELOW_LAND, name: 'water', way: 'water', rolls: true, cover: 'swim' },
  asteroids: { terrain: TERRAIN.ABOVE_LAND, name: 'asteroids', way: 'above', rolls: true, cover: 'climb' },
  mountains: { terrain: TERRAIN.ABOVE_LAND, name: 'mountains', way: 'above', rolls: true, cover: 'climb' },
});

/** The ground of a hex of `terrain` with nothing particular on it: in space, or on a planet. */
export function usualGround(terrain, planet = false) {
  if (terrain === TERRAIN.LAND) return 'open';
  if (terrain === TERRAIN.BELOW_LAND) return planet ? 'water' : 'space';
  return planet ? 'mountains' : 'asteroids';
}

/** Whether the random map of `seed` is a planet: every other one is. The rest lie in space. */
export const onPlanet = (seed) => seed % 2 === 1;

/** Of a hundred land hexes, how many begin a wood; and how likely, of a hundred, a hex beside one is to be in it. */
const WOODS = 6;
const SPREADS = 60;

/** `map` as a planet: its hexes get a planet's ground, and woods grow on the land of no home. */
export function asPlanet(map) {
  const wild = new Set(map.tiles.filter((t) => t.terrain === TERRAIN.LAND && !t.region).map((t) => key(t.hex)));
  const woods = new Set();
  for (const { hex } of map.tiles) {
    if (!wild.has(key(hex)) || hash(map.seed ^ 0x3f0e57, hex) % 100 >= WOODS) continue;
    woods.add(key(hex));
    for (const n of neighbors(hex)) if (wild.has(key(n)) && hash(map.seed ^ 0x51ced, n) % 100 < SPREADS) woods.add(key(n));
  }
  const tiles = map.tiles.map((t) => ({ ...t, ground: t.ground ?? (woods.has(key(t.hex)) ? 'forest' : usualGround(t.terrain, true)) }));
  return { ...map, tiles, index: new Map(tiles.map((t) => [key(t.hex), t])) };
}
