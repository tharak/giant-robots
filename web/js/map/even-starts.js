// Equal starts: every faction of a generated map (a random one, mapgen.js, or a formula's,
// formulas.js) starts with the same land, so the same minerals and the same income. Its mothership
// stands on a start hex, and the hexes within START_RADIUS of it are its land, made land whatever
// the map had there. The rest of the map is left as it was made: only the terrain is random.
// Each start's land is its home region 1, 2 or 3 (sim/scenario.js setUp), the rest region 0.

import { within, distance, key, compareHex, toPixel } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';

/** How far a start's land reaches round its mothership: 1 gives the mothership's hex and the six round it. */
export const START_RADIUS = 1;

/** The hexes of a start on `base`. */
export const startHexes = (base) => within(base, START_RADIUS);

/**
 * `map` ({ tiles, seed }) with a start on each of `bases`, in faction order: those hexes land, in
 * home region faction + 1, every other hex in region 0. Returns a new map, with `bases` and the
 * home regions to hand to setUp.
 */
export function evenStarts(map, bases) {
  const start = new Map();
  bases.forEach((b, f) => {
    for (const h of startHexes(b)) start.set(key(h), f + 1);
  });
  const tiles = map.tiles.map((t) => {
    const home = start.get(key(t.hex));
    return home ? { ...t, terrain: TERRAIN.LAND, region: home } : { ...t, region: 0 };
  });
  return { ...map, tiles, index: new Map(tiles.map((t) => [key(t.hex), t])), bases, homes: bases.map((_, f) => f + 1) };
}

/**
 * Where a start goes in `region` of a random map: its land hex nearest the region's middle whose
 * whole start lies on the map and clear of the other starts `taken`.
 */
export function startIn(map, region, taken = []) {
  const onMap = new Set(map.tiles.map((t) => key(t.hex)));
  const land = map.tiles.filter((t) => t.region === region && t.terrain === TERRAIN.LAND).map((t) => t.hex);
  const pts = land.map((h) => toPixel(h, 1));
  const c = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  const d2 = (h) => {
    const p = toPixel(h, 1);
    return (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
  };
  const fits = (h) => startHexes(h).every((x) => onMap.has(key(x))) && taken.every((o) => distance(o, h) > 2 * START_RADIUS + 1);
  const ok = land.filter(fits).sort((a, b) => d2(a) - d2(b) || compareHex(a, b));
  return ok[0] ?? null;
}
