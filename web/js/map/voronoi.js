// Voronoi regions for the map: seeded sites, Lloyd relaxation so regions come out
// evenly sized, and biomes with ocean along the edges so the land is an island.

import { ParkMiller } from '../core/rng.js';

export const NO_OWNER = -1;

/** `count` sites spread over a w x h map, repeatable from `seed`. */
export function makeSites(count, w, h, seed) {
  const rng = new ParkMiller(seed);
  const sites = [];
  for (let i = 0; i < count; i++) {
    const x = rng.nextFloat() * w;
    const y = rng.nextFloat() * h;
    sites.push({ x, y });
  }
  return sites;
}

/** Nearest site at every pixel centre. Ties go to the lower site index. */
export function voronoiGrid(sites, w, h) {
  const owner = new Int32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let best = NO_OWNER;
      let bestD = Infinity;
      for (let i = 0; i < sites.length; i++) {
        const dx = sites[i].x - px;
        const dy = sites[i].y - py;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      owner[y * w + x] = best;
    }
  }
  return { w, h, owner };
}

/** One Lloyd round: each site moves to the centroid of its cell. */
export function relaxStep(sites, w, h) {
  const grid = voronoiGrid(sites, w, h);
  const sum = sites.map(() => ({ x: 0, y: 0, n: 0 }));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = grid.owner[y * w + x];
      if (o !== NO_OWNER) {
        sum[o].x += x + 0.5;
        sum[o].y += y + 0.5;
        sum[o].n += 1;
      }
    }
  }
  return sites.map((s, i) => (sum[i].n > 0 ? { x: sum[i].x / sum[i].n, y: sum[i].y / sum[i].n } : s));
}

/** Sites after `rounds` Lloyd rounds. */
export function relaxedSites(count, w, h, seed, rounds) {
  let sites = makeSites(count, w, h, seed);
  for (let i = 0; i < rounds; i++) sites = relaxStep(sites, w, h);
  return sites;
}

/** Biomes: 'ocean', 'forest', 'plains' or 'swamp'. Latitude sets the band, jitter mixes the edges. */
export function biomeFromLatitude(t) {
  if (t < 0.6) return 'plains';
  return 'swamp';
}

/** Gives each site a biome, at random. Sites that own an edge pixel are ocean unless they lie inland. */
export function assignBiomes(sites, grid, seed, coast) {
  const rng = new ParkMiller(seed);
  const { w, h } = grid;
  const ocean = new Array(sites.length).fill(false);
  for (const o of edgeOwners(grid)) {
    if (o === NO_OWNER) continue;
    const s = sites[o];
    const inland = s.x > w * coast && s.x < w * (1 - coast) && s.y > h * coast && s.y < h * (1 - coast);
    ocean[o] = !inland;
  }
  return sites.map((s, i) => {
    // Draw for every site so a site's biome does not depend on its neighbours. The draw is the
    // biome's share (biomeFromLatitude's bands: 60% plains, 40% swamp), not where the site lies:
    // marsh turns up anywhere on the map, not in bands across it.
    const draw = rng.nextFloat();
    return ocean[i] ? 'ocean' : biomeFromLatitude(draw);
  });
}

function edgeOwners(grid) {
  const { w, h, owner } = grid;
  const out = new Set();
  for (let x = 0; x < w; x++) {
    out.add(owner[x]);
    out.add(owner[(h - 1) * w + x]);
  }
  for (let y = 0; y < h; y++) {
    out.add(owner[y * w]);
    out.add(owner[y * w + (w - 1)]);
  }
  return [...out];
}
