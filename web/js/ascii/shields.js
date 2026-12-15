// The outlines of the shields, worked out on the board seen from above (render.js draws them).
//
// Every unit with a shield projects a dome over the hexes it defends: a circle round it, out to
// the middle of the farthest. A hex has one owner and a unit defends only its own side's hexes,
// so each side's shields are cut to the hexes it holds, just inside its provinces' rims; and a
// side's shields that touch or overlap are one shield, their union, with a single belt round it
// as high as the strongest of them. A dome that meets nothing and fits on its side's hexes stays
// a dome.
//
// Each dome gives a depth at every point: how far inside it the point is (negative outside). A
// side's depth is the smooth maximum of its domes' depths, so a union is rounded where its domes
// join, cut by the depth into the side's hexes. The outlines are where that depth is 0, traced on
// a grid by marching squares.

/**
 * The shields' outlines. `domes` are the units' shields, each { mid, radius, side, rows, colour,
 * blink }. `territories` maps each side to the hexes it holds: { edges, inside, inset }, `edges`
 * their outline ([from, to] each), `inside(p)` whether a point is on them, the shields stopping
 * `inset` inside the outline. Points are [x, y] in px seen from above; `W` is a hex's width.
 * Returns { domes, loops }: `domes` those drawn as domes, alone and whole; `loops` every other
 * outline, each { points, rows, colour, blink, side }, its points round it with the inside on
 * their right (clockwise, y pointing down).
 */
export function shieldOutlines(domes, W, territories) {
  if (domes.length === 0) return { domes: [], loops: [] };
  const step = W / 9; // the grid's spacing
  const k = W * 0.1; // how round the joins of a union are
  const margin = W * 0.6; // how far outside a dome its depth is worked out
  // The grid: over every dome, a margin round it.
  const x0 = Math.min(...domes.map((d) => d.mid[0] - d.radius)) - margin - 2 * step;
  const y0 = Math.min(...domes.map((d) => d.mid[1] - d.radius)) - margin - 2 * step;
  const nx = Math.ceil((Math.max(...domes.map((d) => d.mid[0] + d.radius)) + margin + 2 * step - x0) / step) + 1;
  const ny = Math.ceil((Math.max(...domes.map((d) => d.mid[1] + d.radius)) + margin + 2 * step - y0) / step) + 1;
  const drawn = [];
  const loops = [];
  for (const side of new Set(domes.map((d) => d.side))) {
    const mine = domes.filter((d) => d.side === side);
    // The side's depth: the smooth maximum of its domes', as the sum of exp(depth / k).
    const sum = new Float64Array(nx * ny);
    for (const d of mine) {
      const i0 = Math.max(0, Math.floor((d.mid[0] - d.radius - margin - x0) / step));
      const i1 = Math.min(nx - 1, Math.ceil((d.mid[0] + d.radius + margin - x0) / step));
      const j0 = Math.max(0, Math.floor((d.mid[1] - d.radius - margin - y0) / step));
      const j1 = Math.min(ny - 1, Math.ceil((d.mid[1] + d.radius + margin - y0) / step));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const depth = d.radius - Math.hypot(x0 + i * step - d.mid[0], y0 + j * step - d.mid[1]);
          if (depth > -margin) sum[j * nx + i] += Math.exp(depth / k);
        }
      }
    }
    // Cut to the side's own hexes.
    const held = territories.get(side);
    const into = held ? territoryDepth(held, W) : () => -margin;
    const field = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n = j * nx + i;
        field[n] = sum[n] > 0 ? Math.min(k * Math.log(sum[n]), into([x0 + i * step, y0 + j * step])) : -margin;
      }
    }
    // The border of the grid is outside, so every outline closes.
    for (let i = 0; i < nx; i++) field[i] = field[(ny - 1) * nx + i] = -1;
    for (let j = 0; j < ny; j++) field[j * nx] = field[j * nx + nx - 1] = -1;
    const grid = { field, nx, ny, x0, y0, step };
    const label = components(grid);
    // The domes in each piece of the region.
    const members = new Map();
    for (const d of mine) {
      const l = labelAt(grid, label, d.mid);
      if (!l) continue;
      if (!members.has(l)) members.set(l, []);
      members.get(l).push(d);
    }
    const byPiece = new Map();
    for (const raw of trace(grid)) {
      const points = smooth(orient(grid, raw), 2);
      const inside = insidePoint(points, step);
      const l = inside ? labelAt(grid, label, inside) : 0;
      if (!byPiece.has(l)) byPiece.set(l, []);
      byPiece.get(l).push(points);
    }
    for (const [l, outlines] of byPiece) {
      const group = members.get(l) ?? [];
      // A dome alone, cut by nothing, stays a dome.
      const lone = group.length === 1 && outlines.length === 1 ? group[0] : null;
      if (lone && outlines[0].every(([px, py]) => Math.abs(Math.hypot(px - lone.mid[0], py - lone.mid[1]) - lone.radius) < step)) {
        drawn.push(lone);
        continue;
      }
      // The union takes the strongest shield's height and colour; it blinks if any of them does.
      const strongest = group.reduce((a, b) => (b.rows > a.rows ? b : a), group[0] ?? { rows: 1, colour: mine[0].colour });
      const blink = group.find((g) => g.blink)?.blink ?? null;
      for (const points of outlines) loops.push({ points, rows: strongest.rows, colour: strongest.colour, blink, side });
    }
  }
  return { domes: drawn, loops };
}

/**
 * A function giving how far inside the hexes of `held` a point is, less its inset (negative
 * outside): inside, a smooth minimum of the distances to the outline's edges near, so the corners
 * are rounded. Edges are found through buckets a hex wide.
 */
function territoryDepth(held, W) {
  const size = W;
  const k = W * 0.1;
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
