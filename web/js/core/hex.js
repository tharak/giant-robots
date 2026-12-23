// Pointy-top hex math in axial coordinates. Pure, no ECS.
// A hex is a plain { q, r } object; `key` turns one into a string for Maps and Sets.

export const SQRT3 = Math.sqrt(3);

export const DIRECTIONS = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export const hex = (q, r) => ({ q, r });

export const key = (h) => `${h.q},${h.r}`;

export const sameHex = (a, b) => a.q === b.q && a.r === b.r;

/** Orders hexes by q, then r. Used wherever the order of hexes must be stable. */
export const compareHex = (a, b) => a.q - b.q || a.r - b.r;

export const add = (a, b) => ({ q: a.q + b.q, r: a.r + b.r });

export const neighbors = (h) => DIRECTIONS.map((d) => add(h, d));

export function distance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Converts from "odd-r" offset coordinates (odd rows shifted right). */
export function fromOffset(col, row) {
  return { q: col - (row - (row & 1)) / 2, r: row };
}

/** Converts to "odd-r" offset coordinates: the inverse of fromOffset. */
export function toOffset(h) {
  return { col: h.q + (h.r - (h.r & 1)) / 2, row: h.r };
}

/** Pixel centre of a hex with circumradius `size`. */
export function toPixel(h, size) {
  return { x: SQRT3 * size * (h.q + h.r / 2), y: 1.5 * size * h.r };
}

/** The hex containing a pixel point. */
export function fromPixel(p, size) {
  const q = ((SQRT3 / 3) * p.x - p.y / 3) / size;
  const r = ((2 / 3) * p.y) / size;
  return roundAxial(q, r);
}

/** Rounds rounds half away from zero, like Rust's f32::round. */
function roundHalfAway(x) {
  return x < 0 ? -Math.round(-x) : Math.round(x);
}

function roundAxial(q, r) {
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = roundHalfAway(x);
  const ry = roundHalfAway(y);
  let rz = roundHalfAway(z);
  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) {
    rx = -ry - rz;
  } else if (dy <= dz) {
    rz = -rx - ry;
  }
  return { q: rx, r: rz };
}

/**
 * The hexes on the straight line from `a` to `b`, both included, one for each step: the hexes the
 * line between their centres passes through. The line is nudged a hair off the edges between
 * hexes, so it never runs exactly along one and each step picks a single hex.
 */
export function line(a, b) {
  const n = distance(a, b);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    const q = a.q + 1e-6 + (b.q - a.q) * t;
    const r = a.r + 2e-6 + (b.r - a.r) * t;
    out.push(roundAxial(q, r));
  }
  return out;
}

/** The hexes a shot from `a` at `b` flies over, up to `range` from `a`: the straight line between them (line), and on beyond `b`. */
export function ray(a, b, range) {
  const n = distance(a, b);
  const out = [];
  for (let i = 1; n > 0 && i <= range; i++) out.push(roundAxial(a.q + 1e-6 + ((b.q - a.q) * i) / n, a.r + 2e-6 + ((b.r - a.r) * i) / n));
  return out;
}

/** Every hex within `radius` steps of `h`, including `h`. */
export function within(h, radius) {
  const out = [];
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
      out.push(add(h, { q: dq, r: dr }));
    }
  }
  return out;
}

/**
 * Cheapest path from `start` to `goal` over hexes where `cost` returns a step cost,
 * with total cost at most `maxCost`. Dijkstra over the hex grid. Ties are broken by
 * hex order, so the same map always gives the same path.
 */
export function findPath(start, goal, maxCost, cost) {
  const best = new Map([[key(start), 0]]);
  const came = new Map();
  const heap = new MinHeap();
  heap.push([0, start]);
  while (heap.size > 0) {
    const [g, at] = heap.pop();
    if (sameHex(at, goal)) {
      const path = [goal];
      let cur = goal;
      while (came.has(key(cur))) {
        cur = came.get(key(cur));
        path.push(cur);
      }
      return path.reverse();
    }
    if (g > (best.get(key(at)) ?? Infinity)) continue;
    for (const n of neighbors(at)) {
      const c = cost(n);
      if (c === null || c === undefined) continue;
      const ng = g + c;
      if (ng > maxCost) continue;
      if (ng < (best.get(key(n)) ?? Infinity)) {
        best.set(key(n), ng);
        came.set(key(n), at);
        heap.push([ng, n]);
      }
    }
  }
  return null;
}

/** A binary min-heap of [cost, hex] pairs, ordered by cost, then hex. */
class MinHeap {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  static less(a, b) {
    if (a[0] !== b[0]) return a[0] < b[0];
    return compareHex(a[1], b[1]) < 0;
  }

  push(item) {
    const items = this.items;
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!MinHeap.less(items[i], items[parent])) break;
      [items[i], items[parent]] = [items[parent], items[i]];
      i = parent;
    }
  }

  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && MinHeap.less(items[l], items[m])) m = l;
        if (r < items.length && MinHeap.less(items[r], items[m])) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m], items[i]];
        i = m;
      }
    }
    return top;
  }
}
