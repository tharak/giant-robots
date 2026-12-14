// Builds a hex battlefield from a Voronoi world. Each hex takes the biome of the
// Voronoi region under its centre, and the biome sets the terrain of the ground.

import { fromOffset, toPixel, key } from '../core/hex.js';
import { relaxedSites, voronoiGrid, assignBiomes } from './voronoi.js';

/** Circumradius of one hex, in the Voronoi pixel space. */
export const HEX_SIZE = 16;
/** Regions in the Voronoi diagram behind a battlefield. */
export const REGION_COUNT = 24;
/** Share of the map (from each edge) where edge regions count as sea. */
const COAST = 0.1;
/** Share of forest and swamp hexes that are patches of mountain or water; the rest are land. */
const OBSTACLE_PERCENT = 40;

/**
 * The terrain of a tile, as its level against the land: BELOW_LAND (-1) is what was water, LAND
 * (0) the ground units hold, ABOVE_LAND (1) what was mountain. A unit enters only the terrains in
 * its canMove (see sim/tier.js); every unit that moves walks on land, and nothing enters below or
 * above land yet.
 */
export const TERRAIN = Object.freeze({ BELOW_LAND: -1, LAND: 0, ABOVE_LAND: 1 });

/** The name of each terrain, for the panels. */
export const TERRAIN_NAMES = Object.freeze({ [TERRAIN.BELOW_LAND]: 'below land', [TERRAIN.LAND]: 'land', [TERRAIN.ABOVE_LAND]: 'above land' });

/**
 * The terrain of a hex in `biome`. Forest and swamp are scattered through their regions as
 * patches; a hash decides which hexes, so the same seed always gives the same map.
 */
export function terrainOf(biome, h, seed) {
  const patch = hash(seed, h) % 100 < OBSTACLE_PERCENT;
  switch (biome) {
    case 'ocean':
      return TERRAIN.BELOW_LAND;
    case 'plains':
      return TERRAIN.LAND;
    case 'forest':
      return patch ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
    case 'swamp':
      return patch ? TERRAIN.BELOW_LAND : TERRAIN.LAND;
    default:
      throw new Error(`unknown biome ${biome}`);
  }
}

const M64 = (1n << 64n) - 1n;

/** A well-mixed hash of a hex and the seed (64-bit, as in the Rust build). */
function hash(seed, h) {
  let x = BigInt(seed >>> 0) ^ (BigInt(h.q >>> 0) << 32n) ^ ((BigInt(h.r >>> 0) * 0x9e3779b97f4a7c15n) & M64);
  x = ((x ^ (x >> 30n)) * 0xbf58476d1ce4e5b9n) & M64;
  x = ((x ^ (x >> 27n)) * 0x94d049bb133111ebn) & M64;
  return Number((x ^ (x >> 31n)) & 0xffffffffn);
}

/**
 * Generates a cols x rows battlefield (odd-r offset layout) from `seed`.
 * * Returns { seed, tiles, index } where tiles are { hex, biome, terrain, region }
 * in row-major order and index maps hex keys to tiles.
 */
export function generate(seed, cols, rows) {
  const centres = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const h = fromOffset(col, row);
      centres.push({ hex: h, pixel: toPixel(h, HEX_SIZE) });
    }
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of centres) {
    minX = Math.min(minX, c.pixel.x);
    minY = Math.min(minY, c.pixel.y);
    maxX = Math.max(maxX, c.pixel.x);
    maxY = Math.max(maxY, c.pixel.y);
  }
  const originX = HEX_SIZE - minX;
  const originY = HEX_SIZE - minY;
  const w = Math.ceil(maxX - minX + 2 * HEX_SIZE);
  const h = Math.ceil(maxY - minY + 2 * HEX_SIZE);

  const sites = relaxedSites(REGION_COUNT, w, h, seed, 2);
  const grid = voronoiGrid(sites, w, h);
  const biomes = assignBiomes(sites, grid, seed, COAST);

  const tiles = [];
  const index = new Map();
  for (const c of centres) {
    const x = Math.min(Math.trunc(c.pixel.x + originX), w - 1);
    const y = Math.min(Math.trunc(c.pixel.y + originY), h - 1);
    const region = grid.owner[y * w + x];
    const biome = biomes[region];
    const tile = { hex: c.hex, biome, terrain: terrainOf(biome, c.hex, seed), region };
    index.set(key(c.hex), tile);
    tiles.push(tile);
  }
  return { seed, tiles, index };
}
