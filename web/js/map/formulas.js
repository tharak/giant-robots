// Maps drawn by famous formulas, each for three players and fair by construction: the map is a
// hexagon of hexes round a centre hex, and every hex takes the terrain the formula gives the first
// of the three hexes it turns into under a turn of 120 degrees (canonical). So the map is the same
// seen from each start, and the starts (even-starts.js) are one hex turned twice. The map grows
// until its land is about the average of our maps' (LAND_TARGET), and the seed varies the formula a
// little (an angle, a scale) and where asteroids lie, the same way for all three.
//
//   sunflower   Vogel's model of a sunflower head: seed n at radius sqrt(n), turned n times the
//               golden angle (137.5 degrees, from the Fibonacci numbers). Land round each seed; the
//               gaps between them run in Fibonacci spirals.
//   golden      three arms of the golden spiral, r = phi^(2 theta / pi), round a core.
//   rose        the rose curve r = cos(3 theta): three petals.
//   koch        Koch's snowflake, four steps deep; asteroids lie along its frost.
//   sierpinski  Sierpinski's triangle: the hexes of Pascal's triangle that are odd are land, the
//               even ones space.
//   multibrot   the Multibrot set z -> z^4 + c, the Mandelbrot set's three-fold cousin.

import { hex, key, distance, within, toPixel, line, compareHex } from '../core/hex.js';
import { TERRAIN } from './mapgen.js';
import { evenStarts, startHexes, START_RADIUS } from './even-starts.js';

/** The land a formula map aims at: about the average of our maps' (tools/fairness.mjs). */
export const LAND_TARGET = 136;
const PHI = (1 + Math.sqrt(5)) / 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** The formula maps, in the menu's order. */
export const FORMULAS = [
  { id: 'sunflower', name: 'Sunflower', blurb: "Vogel's sunflower: seeds turned by the golden angle, the gaps between them running in Fibonacci spirals." },
  { id: 'golden', name: 'Golden spiral', blurb: 'Three arms of the golden spiral, r = φ^(2θ/π), wheeling round a core.' },
  { id: 'rose', name: 'Rose curve', blurb: 'The rose r = cos(3θ): three petals round a centre, a start at each tip.' },
  { id: 'koch', name: 'Koch snowflake', blurb: "Koch's snowflake, four steps deep, asteroids along its frost." },
  { id: 'sierpinski', name: 'Sierpinski triangle', blurb: "Sierpinski's triangle: the odd numbers of Pascal's triangle are land, the even ones open space." },
  { id: 'multibrot', name: 'Multibrot', blurb: "The set z → z⁴ + c, the Mandelbrot set's three-fold cousin: its lobes are the starts." },
];

/** The hex turned 120 degrees round the centre. */
const turn = (h) => hex(h.r, -h.q - h.r);

/** The hex of the three that a turn of 120 degrees links that stands for them (the formula is read there). */
function canonical(h) {
  const hs = [h, turn(h), turn(turn(h))];
  return hs.sort(compareHex)[0];
}

/** A hash of the seed and a hex, 0 to 1: the same for the three hexes a turn links. */
function chance(seed, h) {
  const c = canonical(h);
  let x = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(c.q, 0xc2b2ae35) ^ Math.imul(c.r, 0x27d4eb2f);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 2 ** 32;
}

/** A seed's small variations of a formula: a turn of it, a scale, numbers 0 to 1. */
function variation(seed) {
  const v = (i) => chance(seed + i * 7919, hex(i, -i));
  return { angle: v(1) * 2 * Math.PI, a: v(2), b: v(3), c: v(4) };
}

/** Koch's snowflake: its corners, the outline `depth` steps deep, round the origin at radius 1. */
function kochOutline(depth) {
  let pts = [0, 1, 2].map((i) => ({ x: Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 3), y: Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 3) }));
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = (b.x - a.x) / 3;
      const dy = (b.y - a.y) / 3;
      const p1 = { x: a.x + dx, y: a.y + dy };
      const p2 = { x: a.x + 2 * dx, y: a.y + 2 * dy };
      // The bump, outward (the outline runs clockwise from the top).
      const peak = { x: p1.x + dx * 0.5 + dy * (Math.sqrt(3) / 2), y: p1.y + dy * 0.5 - dx * (Math.sqrt(3) / 2) };
      next.push(a, p1, peak, p2);
    }
    pts = next;
  }
  return pts;
}

/** Whether point `p` is inside the polygon `poly`, and how far it is from its outline. */
function inside(poly, p) {
  let odd = false;
  let near = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
    near = Math.min(near, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))));
  }
  return { in: odd, edge: near };
}

const KOCH = kochOutline(4);

/**
 * The terrain formula `id` gives the point `p` (x, y: the hexagon's corners are at radius 1), for
 * `seed`'s variation `v`, `rnd` a chance for the hex 0 to 1.
 */
function terrainAt(id, p, v, rnd) {
  const r = Math.hypot(p.x, p.y);
  const th = Math.atan2(p.y, p.x) + v.angle;
  if (r > 0.97) return TERRAIN.BELOW_LAND;
  switch (id) {
    case 'sunflower': {
      // Seeds n = 1..N at radius sqrt(n / N), turned n golden angles: land within reach of one.
      const N = 150 + Math.round(v.a * 40);
      let best = Infinity;
      for (let n = 1; n <= N; n++) {
        const rr = Math.sqrt(n / N) * 0.94;
        const a = n * GOLDEN_ANGLE + v.angle;
        best = Math.min(best, Math.hypot(p.x - rr * Math.cos(a), p.y - rr * Math.sin(a)));
      }
      const reach = 0.05 + v.b * 0.012;
      if (best < reach) return TERRAIN.LAND;
      return best < reach * 1.6 ? TERRAIN.ABOVE_LAND : TERRAIN.BELOW_LAND;
    }
    case 'golden': {
      // Each arm: r = k * phi^(2 theta / pi); a point is on an arm when its angle is near one of the
      // angles the arm passes its radius at.
      if (r < 0.22) return rnd < 0.12 ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
      const k = 0.08 + v.a * 0.03;
      const base = (Math.log(r / k) / Math.log(PHI)) * (Math.PI / 2);
      let off = Infinity;
      for (let arm = 0; arm < 3; arm++) {
        const d = th - (base + (arm * 2 * Math.PI) / 3);
        off = Math.min(off, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))));
      }
      const width = 0.55 + v.b * 0.25;
      if (off < width) return rnd < 0.08 ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
      return off < width + 0.2 && rnd < 0.5 ? TERRAIN.ABOVE_LAND : TERRAIN.BELOW_LAND;
    }
    case 'rose': {
      // r <= cos(3 theta) is a petal; a core joins them.
      const petal = Math.cos(3 * th);
      if (r < 0.25 + v.a * 0.08) return TERRAIN.LAND;
      const w = 0.98 * Math.max(0, petal) ** (0.45 + v.b * 0.3);
      if (r <= w) return rnd < 0.1 ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
      return r <= w + 0.1 && rnd < 0.45 ? TERRAIN.ABOVE_LAND : TERRAIN.BELOW_LAND;
    }
    case 'koch': {
      const c = Math.cos(v.angle);
      const s = Math.sin(v.angle);
      const q = { x: (p.x * c - p.y * s) / 0.95, y: (p.x * s + p.y * c) / 0.95 };
      const k = inside(KOCH, q);
      if (!k.in) return TERRAIN.BELOW_LAND;
      return k.edge < 0.07 && rnd < 0.55 ? TERRAIN.ABOVE_LAND : TERRAIN.LAND;
    }
    case 'sierpinski': {
      // Barycentric numbers i, j, k of a triangle 2^3 - 1 rows deep: a hex is land when adding them
      // carries nothing (Pascal's triangle mod 2, the same from each corner); the holes are space,
      // with rock round their rims.
      const n = 7;
      const corners = [0, 1, 2].map((i) => ({ x: 0.95 * Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 3), y: 0.95 * Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 3) }));
      const [A, B, C] = corners;
      const det = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
      const l1 = ((B.y - C.y) * (p.x - C.x) + (C.x - B.x) * (p.y - C.y)) / det;
      const l2 = ((C.y - A.y) * (p.x - C.x) + (A.x - C.x) * (p.y - C.y)) / det;
      const l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) return TERRAIN.BELOW_LAND;
      const i = Math.max(0, Math.min(n, Math.round(l1 * n)));
      const j = Math.max(0, Math.min(n, Math.round(l2 * n)));
      const kk = Math.max(0, n - i - j);
      if ((i & j) === 0 && (j & kk) === 0 && (i & kk) === 0) return TERRAIN.LAND;
      return rnd < 0.25 ? TERRAIN.ABOVE_LAND : TERRAIN.BELOW_LAND;
    }
    case 'multibrot': {
      // c = the point, scaled; iterate z -> z^4 + c: bounded is land, slow to escape is rock.
      const scale = 1.45 + v.a * 0.15;
      const ca = Math.cos(v.angle);
      const sa = Math.sin(v.angle);
      const cx = (p.x * ca - p.y * sa) * scale;
      const cy = (p.x * sa + p.y * ca) * scale;
      let zx = 0;
      let zy = 0;
      let i = 0;
      for (; i < 40 && zx * zx + zy * zy < 4; i++) {
        const x2 = zx * zx - zy * zy;
        const y2 = 2 * zx * zy;
        const nx = x2 * x2 - y2 * y2 + cx;
        zy = 2 * x2 * y2 + cy;
        zx = nx;
      }
      if (i >= 40) return TERRAIN.LAND;
      return i >= 4 ? TERRAIN.ABOVE_LAND : TERRAIN.BELOW_LAND;
    }
    default:
      throw new Error(`unknown formula ${id}`);
  }
}

/** The hexagon of hexes within `R` of the centre, with the terrain formula `id` gives each. */
function shape(id, seed, R) {
  const v = variation(seed);
  const scale = toPixel(hex(R, 0), 1).x || 1;
  return within(hex(0, 0), R).map((h) => {
    const c = canonical(h);
    const p = toPixel(c, 1);
    // Rows of the game run bottom to top (as the previews draw them): y is flipped to match.
    return { hex: h, terrain: terrainAt(id, { x: p.x / scale, y: -p.y / scale }, v, chance(seed, h)) };
  });
}

/** Land hexes reachable over land from `from`. */
function reach(tiles, from) {
  const land = new Set(tiles.filter((t) => t.terrain === TERRAIN.LAND).map((t) => key(t.hex)));
  const seen = new Set([key(from)]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (const n of within(queue[i], 1)) {
      const k = key(n);
      if (land.has(k) && !seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  return seen;
}

/**
 * The map of formula `id` for `seed`: { tiles, seed, bases, homes, formula }, three starts on it.
 * Its hexagon is the size whose land comes nearest LAND_TARGET. The first start is the land hex furthest
 * from the centre (the formula's tip, petal or lobe) whose start fits on the map; the other two
 * are it turned. Starts the land does not join are joined by a road of land to the centre, the
 * same for the three.
 */
export function formulaMap(id, seed = 1) {
  // The size whose land comes nearest the target.
  let best = null;
  for (let size = 6; size <= 16; size++) {
    const t = shape(id, seed, size);
    const off = Math.abs(t.filter((x) => x.terrain === TERRAIN.LAND).length - LAND_TARGET);
    if (!best || off < best.off) best = { off, tiles: t, R: size };
  }
  let tiles = best.tiles;
  const R = best.R;
  const centre = hex(0, 0);
  const fits = (h) => distance(h, centre) <= R - START_RADIUS - 1;
  const land = tiles.filter((t) => t.terrain === TERRAIN.LAND && fits(t.hex)).map((t) => t.hex);
  const far = (h) => Math.hypot(toPixel(h, 1).x, toPixel(h, 1).y);
  const first = [...land].sort((a, b) => far(b) - far(a) || compareHex(a, b))[0] ?? hex(R - START_RADIUS - 1, 0);
  const bases = [first, turn(first), turn(turn(first))];
  // Its own road keeps the map the same from each start (below), so evenStarts lays none.
  let map = evenStarts({ tiles, seed }, bases, { join: false });
  // A road from each start to the centre when the land leaves them apart: one road, turned.
  if (!reach(map.tiles, bases[0]).has(key(bases[1]))) {
    const road = new Set();
    for (const h of [...line(bases[0], centre), ...within(centre, 1)]) for (const x of [h, turn(h), turn(turn(h))]) road.add(key(x));
    tiles = map.tiles.map((t) => (road.has(key(t.hex)) && t.region === 0 ? { ...t, terrain: TERRAIN.LAND } : t));
    map = { ...map, tiles, index: new Map(tiles.map((t) => [key(t.hex), t])) };
  }
  return { ...map, formula: id, radius: R };
}

export { startHexes };
