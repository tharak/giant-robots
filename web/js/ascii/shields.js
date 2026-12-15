// The outlines of the shields, worked out on the board seen from above (render.js draws them).
//
// Every unit with a shield covers the hexes it defends, whole: its own side's hexes within its
// defence range. Over each hex the shield is as strong as the strongest unit covering it. A
// shield is drawn in levels: level k is a belt one row high round the side's hexes shielded k or
// more, a ring inside the one of level k - 1, so a hex shielded x shows x rings. A hex has one
// owner, so two sides' shields never meet.
//
// Each belt is where the depth into its hexes (how far inside them a point is, less the inset) is
// 0, traced on a grid by marching squares.

/**
 * The shields' outlines. `units` are the units with shields, each { mid, side, rows, colour,
 * blink }. `shielded` lists each side's levels, each { side, level, edges, inside, inset, blink }:
 * hexes (one, or a group) the side shields with at least `level`, `blink` when they blink (left
 * out: when any unit in them does), `edges` their outline ([from, to] each),
 * `inside(p)` whether a point is on them, the belt standing `inset` inside the outline. Points are
 * [x, y] in px seen from above; `W` is a hex's width. Returns the belts, each { points, row,
 * colour, blink, side }, `row` its level, its points round it with the inside on their right
 * (clockwise, y pointing down).
 */
export function shieldOutlines(units, W, shielded) {
  const step = W / 9; // the grid's spacing
  const loops = [];
  for (const held of shielded) {
    const { side, level } = held;
    const mine = units.filter((u) => u.side === side && u.rows >= level);
    if (mine.length === 0 || held.edges.length === 0) continue;
    // The grid: over the hexes, a margin round them.
    const xs = held.edges.map(([p]) => p[0]);
    const ys = held.edges.map(([p]) => p[1]);
    const x0 = Math.min(...xs) - 3 * step;
    const y0 = Math.min(...ys) - 3 * step;
    const nx = Math.ceil((Math.max(...xs) + 3 * step - x0) / step) + 1;
    const ny = Math.ceil((Math.max(...ys) + 3 * step - y0) / step) + 1;
    const into = territoryDepth(held, W);
    const field = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) field[j * nx + i] = into([x0 + i * step, y0 + j * step]);
    }
    // The border of the grid is outside, so every outline closes.
    for (let i = 0; i < nx; i++) field[i] = field[(ny - 1) * nx + i] = -1;
    for (let j = 0; j < ny; j++) field[j * nx] = field[j * nx + nx - 1] = -1;
    const grid = { field, nx, ny, x0, y0, step };
    const label = components(grid);
    // The units strong enough for this level in each piece of it.
    const members = new Map();
    for (const u of mine) {
      const l = labelAt(grid, label, u.mid);
      if (!l) continue;
      if (!members.has(l)) members.set(l, []);
      members.get(l).push(u);
    }
    for (const raw of trace(grid)) {
      const points = smooth(orient(grid, raw), 2);
      const inside = insidePoint(points, step);
      const group = members.get(inside ? labelAt(grid, label, inside) : 0) ?? mine;
      // It blinks as its hexes say, or if any of its units does.
      const blink = held.blink !== undefined ? held.blink : (group.find((g) => g.blink)?.blink ?? null);
      loops.push({ points, row: level, colour: mine[0].colour, blink, side });
    }
  }
  return loops;
}

/**
 * A function giving how far inside the hexes of `held` a point is, less its inset (negative
 * outside): inside, a smooth minimum of the distances to the outline's edges near, so the corners
 * are rounded. Edges are found through buckets a hex wide.
 */
function territoryDepth(held, W) {
  const size = W;
  // Small, so the depth in a lone hex stays near its true distance and the inner rings fit.
  const k = W * 0.035;
  const buckets = new Map();
  const key = (bx, by) => `${bx},${by}`;
  for (const e of held.edges) {
    const [a, b] = e;
    for (let bx = Math.floor(Math.min(a[0], b[0]) / size); bx <= Math.floor(Math.max(a[0], b[0]) / size); bx++) {
      for (let by = Math.floor(Math.min(a[1], b[1]) / size); by <= Math.floor(Math.max(a[1], b[1]) / size); by++) {
        if (!buckets.has(key(bx, by))) buckets.set(key(bx, by), []);
        buckets.get(key(bx, by)).push(e);
      }
    }
  }
  return (p) => {
    const bx = Math.floor(p[0] / size);
    const by = Math.floor(p[1] / size);
    let nearest = size;
    let sum = 0;
    const seen = new Set(); // an edge across two buckets counts once
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const e of buckets.get(key(bx + dx, by + dy)) ?? []) {
          if (seen.has(e)) continue;
          seen.add(e);
          const d = segmentDistance(p, e[0], e[1]);
          nearest = Math.min(nearest, d);
          sum += Math.exp(-d / k);
        }
      }
    }
    if (!held.inside(p)) return -nearest - held.inset;
    return (sum > 0 ? Math.min(size, -k * Math.log(sum)) : size) - held.inset;
  };
}

/** The distance from p to the segment a to b. */
function segmentDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** The pieces of the region where `field` is positive: a label for each grid point, 0 outside. */
function components({ field, nx, ny }) {
  const label = new Int32Array(nx * ny);
  let next = 0;
  const queue = [];
  for (let start = 0; start < field.length; start++) {
    if (field[start] <= 0 || label[start]) continue;
    label[start] = ++next;
    queue.push(start);
    while (queue.length) {
      const n = queue.pop();
      const i = n % nx;
      const around = [i > 0 ? n - 1 : -1, i < nx - 1 ? n + 1 : -1, n - nx, n + nx];
      for (const m of around) {
        if (m < 0 || m >= field.length || label[m] || field[m] <= 0) continue;
        label[m] = next;
        queue.push(m);
      }
    }
  }
  return label;
}

/** The label of the piece the point p is in: that of the deepest grid point round it, or 0. */
function labelAt({ field, nx, ny, x0, y0, step }, label, p) {
  const i = Math.floor((p[0] - x0) / step);
  const j = Math.floor((p[1] - y0) / step);
  let best = 0;
  let deepest = 0;
  for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const a = i + di;
    const b = j + dj;
    if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
    const v = field[b * nx + a];
    if (v > deepest) {
      deepest = v;
      best = label[b * nx + a];
    }
  }
  return best;
}

/** The field at p, between the grid points round it. */
function sample({ field, nx, ny, x0, y0, step }, p) {
  const u = (p[0] - x0) / step;
  const v = (p[1] - y0) / step;
  const i = Math.max(0, Math.min(nx - 2, Math.floor(u)));
  const j = Math.max(0, Math.min(ny - 2, Math.floor(v)));
  const fu = u - i;
  const fv = v - j;
  const at = (a, b) => field[b * nx + a];
  return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
}

/**
 * The closed outlines of the region where the grid's field is positive, by marching squares: each
 * a list of points, in no particular direction.
 */
function trace({ field, nx, ny, x0, y0, step }) {
  const v = (i, j) => field[j * nx + i];
  // A crossing on a grid edge: the horizontal edge right of point (i, j) or the vertical one under it.
  const hEdge = (i, j) => 2 * (j * nx + i);
  const vEdge = (i, j) => 2 * (j * nx + i) + 1;
  const point = (id) => {
    const n = id >> 1;
    const i = n % nx;
    const j = (n - i) / nx;
    const a = v(i, j);
    const b = id & 1 ? v(i, j + 1) : v(i + 1, j);
    const t = a / (a - b);
    return id & 1 ? [x0 + i * step, y0 + (j + t) * step] : [x0 + (i + t) * step, y0 + j * step];
  };
  const links = new Map();
  const link = (a, b) => {
    if (!links.has(a)) links.set(a, []);
    if (!links.has(b)) links.set(b, []);
    links.get(a).push(b);
    links.get(b).push(a);
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = v(i, j) > 0;
      const b = v(i + 1, j) > 0;
      const c = v(i + 1, j + 1) > 0;
      const d = v(i, j + 1) > 0;
      const top = a !== b ? hEdge(i, j) : -1;
      const right = b !== c ? vEdge(i + 1, j) : -1;
      const bottom = d !== c ? hEdge(i, j + 1) : -1;
      const left = a !== d ? vEdge(i, j) : -1;
      const cuts = [top, right, bottom, left].filter((e) => e >= 0);
      if (cuts.length === 2) link(cuts[0], cuts[1]);
      else if (cuts.length === 4) {
        // A saddle: the middle decides which corners join.
        const middle = (v(i, j) + v(i + 1, j) + v(i + 1, j + 1) + v(i, j + 1)) / 4 > 0;
        if (middle === a) {
          link(top, right);
          link(bottom, left);
        } else {
          link(left, top);
          link(right, bottom);
        }
      }
    }
  }
  const loops = [];
  const done = new Set();
  for (const start of links.keys()) {
    if (done.has(start)) continue;
    const ids = [start];
    done.add(start);
    let prev = start;
    let cur = links.get(start)[0];
    while (cur !== undefined && cur !== start && !done.has(cur)) {
      ids.push(cur);
      done.add(cur);
      const nexts = links.get(cur);
      const nxt = nexts[0] === prev ? nexts[1] : nexts[0];
      prev = cur;
      cur = nxt;
    }
    if (ids.length >= 3) loops.push(ids.map(point));
  }
  return loops;
}

/** The loop `points` turned, if need be, so the region is on its right (y pointing down). */
function orient(grid, points) {
  let votes = 0;
  const n = points.length;
  for (let t = 0; t < 5; t++) {
    const i = Math.floor((t * n) / 5);
    const p = inwardPoint(points[i], points[(i + 1) % n], grid.step * 0.4);
    if (p) votes += sample(grid, p) > 0 ? 1 : -1;
  }
  return votes >= 0 ? points : points.reverse();
}

/** A point `d` to the right of the middle of the step from a to b, or null for no step. */
function inwardPoint(a, b, d) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-9) return null;
  return [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * d, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * d];
}

/** A point just inside the loop `points` (the region on its right). */
function insidePoint(points, step) {
  const n = points.length;
  let best = 0;
  for (let i = 1; i < n; i++) {
    const L = Math.hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]);
    const B = Math.hypot(points[(best + 1) % n][0] - points[best][0], points[(best + 1) % n][1] - points[best][1]);
    if (L > B) best = i;
  }
  return inwardPoint(points[best], points[(best + 1) % n], step * 0.5);
}

/** The closed loop `points` smoothed by `times` rounds of corner cutting (Chaikin). */
function smooth(points, times) {
  let pts = points;
  for (let t = 0; t < times; t++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}
