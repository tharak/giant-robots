// Builds a hex battlefield from a Voronoi world. Each hex takes the biome of the
// Voronoi region under its centre, and the biome sets the terrain of the ground. Each inland
// region is a section of the galaxy, and asteroid belts (above land) run along the borders
// between sections, with passes through them (asteroidBelts).

import { fromOffset, toPixel, key, neighbors } from '../core/hex.js';
import { relaxedSites, voronoiGrid, assignBiomes } from './voronoi.js';

/** Circumradius of one hex, in the Voronoi pixel space. */
export const HEX_SIZE = 16;
/** Regions in the Voronoi diagram behind a battlefield. */
export const REGION_COUNT = 24;
/** Share of the map (from each edge) where edge regions count as sea. */
const COAST = 0.1;
/** Share of swamp hexes that are patches of open space (below land); the rest are land. */
const OBSTACLE_PERCENT = 40;
/** A border between two sections gets one pass through its belt, and one more for each this many of its hexes. */
const PASS_EVERY = 10;
/** Pieces of land smaller than this are left as they lie: the belts are not opened to join them. */
const SMALL_PIECE = 6;

/**
 * The terrain of a tile, as its level against the land: BELOW_LAND (-1) is what was water, LAND
 * (0) the ground units hold, ABOVE_LAND (1) what was mountain. What lies on it is its ground (map/ground.js). A unit enters only the terrains in
 * its canMove (see sim/tier.js): every unit that moves walks on land, and only robots try the others.
 */
export const TERRAIN = Object.freeze({ BELOW_LAND: -1, LAND: 0, ABOVE_LAND: 1 });

/** The name of each terrain, for the panels. */
export const TERRAIN_NAMES = Object.freeze({ [TERRAIN.BELOW_LAND]: 'below land', [TERRAIN.LAND]: 'land', [TERRAIN.ABOVE_LAND]: 'above land' });

/**
 * The terrain of a hex in `biome`. Swamp is scattered with patches of space; a hash decides which
 * hexes, so the same seed always gives the same map. Above land comes only from the asteroid belts.
 */
export function terrainOf(biome, h, seed) {
  const patch = hash(seed, h) % 100 < OBSTACLE_PERCENT;
  switch (biome) {
    case 'ocean':
      return TERRAIN.BELOW_LAND;
    case 'plains':
      return TERRAIN.LAND;
    case 'swamp':
      return patch ? TERRAIN.BELOW_LAND : TERRAIN.LAND;
    default:
      throw new Error(`unknown biome ${biome}`);
  }
}

const M64 = (1n << 64n) - 1n;

/** A well-mixed hash of a hex and the seed (64-bit). */
export function hash(seed, h) {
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
  asteroidBelts(tiles, index, seed);
  return { seed, tiles, index };
}

/**
 * Lays the asteroid belts between the sections of the galaxy: a land hex beside a hex of another
 * inland region with a lower number becomes above land, so each border is one hex thick. Every
 * border keeps passes, a hex wide, spread along it: one, and one more for each PASS_EVERY of
 * its hexes, so each section can be reached from the ones beside it. Changes `tiles` in place.
 */
function asteroidBelts(tiles, index, seed) {
  const inland = (t) => t && t.biome !== 'ocean';
  const borders = new Map(); // "a,b" -> the belt hexes between regions a < b
  for (const t of tiles) {
    if (!inland(t) || t.terrain !== TERRAIN.LAND) continue;
    const other = neighbors(t.hex).map((n) => index.get(key(n))).find((n) => inland(n) && n.region < t.region);
    if (!other) continue;
    const pair = `${other.region},${t.region}`;
    if (!borders.has(pair)) borders.set(pair, []);
    borders.get(pair).push(t);
  }
  for (const [pair, belt] of [...borders].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Along the border: by its longer extent, so the passes spread from one end to the other.
    const px = belt.map((t) => toPixel(t.hex, 1));
    const span = (f) => Math.max(...px.map(f)) - Math.min(...px.map(f));
    const along = span((p) => p.x) >= span((p) => p.y) ? (t) => toPixel(t.hex, 1).x : (t) => toPixel(t.hex, 1).y;
    belt.sort((a, b) => along(a) - along(b) || a.hex.q - b.hex.q || a.hex.r - b.hex.r);
    const passes = 1 + Math.floor(belt.length / PASS_EVERY);
    const open = new Set();
    // Each pass sits in its share of the border, nudged by the seed so belts differ between maps.
    const nudge = (hash(seed, { q: pair.length, r: belt.length }) % 1000) / 1000;
    for (let i = 0; i < passes; i++) {
      const at = Math.min(belt.length - 1, Math.floor(((i + 0.25 + nudge * 0.5) / passes) * belt.length));
      open.add(at);
    }
    belt.forEach((t, i) => {
      if (!open.has(i)) t.terrain = TERRAIN.ABOVE_LAND;
    });
  }
  // The belts, and the swamp's patches of space: what may be opened to join the land up again.
  const walls = [...borders.values()].flat().filter((t) => t.terrain === TERRAIN.ABOVE_LAND);
  const holes = tiles.filter((t) => t.biome === 'swamp' && t.terrain === TERRAIN.BELOW_LAND);
  joinSections(tiles, index, [...walls, ...holes]);
}

/**
 * A pass can open onto another belt, and a swamp's patches of space can cut its land in two: while
 * one of `walls` (belt hexes, swamp holes) has land of two separate pieces beside it (each of
 * SMALL_PIECE hexes or more), it becomes land, so no section's land is cut off from the land beside it. Changes `tiles` in place.
 */
function joinSections(tiles, index, belts) {
  belts.sort((a, b) => a.hex.q - b.hex.q || a.hex.r - b.hex.r);
  for (;;) {
    // The pieces of land: each land hex's piece number (small pieces left out).
    const piece = new Map();
    const small = new Set();
    let n = 0;
    for (const t of tiles) {
      if (t.terrain !== TERRAIN.LAND || piece.has(key(t.hex))) continue;
      const queue = [t.hex];
      piece.set(key(t.hex), n);
      for (let i = 0; i < queue.length; i++) {
        for (const x of neighbors(queue[i])) {
          const k = key(x);
          if (index.get(k)?.terrain === TERRAIN.LAND && !piece.has(k)) {
            piece.set(k, n);
            queue.push(x);
          }
        }
      }
      if (queue.length < SMALL_PIECE) small.add(n);
      n++;
    }
    const big = (x) => {
      const p = piece.get(key(x));
      return p === undefined || small.has(p) ? undefined : p;
    };
    const bridge = belts.find((t) => t.terrain !== TERRAIN.LAND && new Set(neighbors(t.hex).map(big).filter((p) => p !== undefined)).size > 1);
    if (!bridge) return;
    bridge.terrain = TERRAIN.LAND;
  }
}
