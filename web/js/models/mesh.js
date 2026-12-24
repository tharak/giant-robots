// A small kit to make 3D models in code: plain lists of flat triangles, each with a paint. Nothing here draws, or needs a
// browser. x runs to our right, y up and z towards us; a robot faces us, so its right hand is at negative x.
//
// A mesh is { at, paint }: `at` holds nine numbers a triangle, its corners, counterclockwise seen from outside; `paint`
// one name a triangle (paints.js). Every function returns a new mesh and changes none.

/** A mesh with nothing in it. */
export const NOTHING = Object.freeze({ at: [], paint: [] });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

/** The closed solid of the triangles `tris` (three points each), turned the right side out. */
function solid(tris, paint) {
  let volume = 0;
  const at = [];
  const paints = [];
  for (const [a, b, c] of tris) {
    // A triangle with no area says nothing.
    if (Math.hypot(...cross(sub(b, a), sub(c, a))) < 1e-9) continue;
    volume += dot(a, cross(b, c));
    at.push(...a, ...b, ...c);
    paints.push(paint);
  }
  const mesh = { at, paint: paints };
  return volume < 0 ? turnedOut(mesh) : mesh;
}

/** `m` with every triangle facing the other way. */
function turnedOut(m) {
  const at = m.at.slice();
  for (let i = 0; i < at.length; i += 9) for (let k = 0; k < 3; k++) [at[i + 3 + k], at[i + 6 + k]] = [at[i + 6 + k], at[i + 3 + k]];
  return { at, paint: m.paint };
}

/** Each point of `m` taken through `f`, a function of x, y and z that returns the new three. */
const each = (m, f) => {
  const at = new Array(m.at.length);
  for (let i = 0; i < at.length; i += 3) [at[i], at[i + 1], at[i + 2]] = f(m.at[i], m.at[i + 1], m.at[i + 2]);
  return { at, paint: m.paint };
};

// ---------------------------------------------------------------- Putting together

/** All of `meshes` as one; what is null or false is passed over. */
export function join(...meshes) {
  const all = meshes.flat(Infinity).filter(Boolean);
  const at = [];
  const paint = [];
  for (const m of all) {
    for (const v of m.at) at.push(v);
    for (const p of m.paint) paint.push(p);
  }
  return { at, paint };
}
export const move = (m, x = 0, y = 0, z = 0) => each(m, (a, b, c) => [a + x, b + y, c + z]);
export const scale = (m, x, y = x, z = x) => {
  const out = each(m, (a, b, c) => [a * x, b * y, c * z]);
  return x * y * z < 0 ? turnedOut(out) : out;
};
/** `m` as a mirror shows it: what was on the left is on the right. */
export const mirror = (m) => scale(m, -1, 1, 1);
/** `m` and its mirror image. */
export const pair = (m) => join(m, mirror(m));
const turn = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
/** Turned by `deg` degrees about an axis: about x what is up comes towards us, about y what faces us goes to our right, about z what is on our right goes up. */
export const turnX = (m, deg) => { const [c, s] = turn(deg); return each(m, (x, y, z) => [x, y * c - z * s, y * s + z * c]); };
export const turnY = (m, deg) => { const [c, s] = turn(deg); return each(m, (x, y, z) => [x * c + z * s, y, z * c - x * s]); };
export const turnZ = (m, deg) => { const [c, s] = turn(deg); return each(m, (x, y, z) => [x * c - y * s, x * s + y * c, z]); };
/** `m` all in one paint. */
export const painted = (m, paint) => ({ at: m.at, paint: m.paint.map(() => paint) });

// ---------------------------------------------------------------- Shapes

/** A ring of eight points at height `y`: a rectangle `w` by `d` round (x, z), its corners cut by `cut`. */
export function rect(w, d, cut = 0, y = 0, x = 0, z = 0) {
  const [a, b, c] = [w / 2, d / 2, Math.min(cut, w / 2 - 1e-3, d / 2 - 1e-3)];
  return [[a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b], [a, c - b]].map(([p, q]) => [p + x, y, q + z]);
}
/** A ring of `n` points at height `y`: a circle of radius `r`, or an oval `r` by `rz`. */
export const ring = (r, n = 8, y = 0, x = 0, z = 0, rz = r) => Array.from({ length: n }, (_, i) => {
  const a = (2 * Math.PI * (i + 0.5)) / n;
  return [x + r * Math.cos(a), y, z + rz * Math.sin(a)];
});

/** The skin over `rings`, one after the other, each of as many points as the first, and closed at both ends. */
export function loft(rings, paint = 'armor') {
  const n = rings[0].length;
  const tris = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    const [a, b] = [rings[k], rings[k + 1]];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tris.push([a[i], b[i], b[j]], [a[i], b[j], a[j]]);
    }
  }
  const [first, last] = [rings[0], rings.at(-1)];
  for (let i = 1; i + 1 < n; i++) tris.push([first[0], first[i], first[i + 1]], [last[0], last[i + 1], last[i]]);
  return solid(tris, paint);
}

/**
 * A block standing on y = 0, `w` wide, `h` high and `d` deep, its upright edges cut by `cut` and its top and bottom ones by `edge`.
 * `top` says how the top differs: `w` and `d` its size, `x` and `z` where it has moved to.
 */
export function block(w, h, d, paint = 'armor', { cut = Math.min(w, d) * 0.14, edge = Math.min(w, h, d) * 0.1, top = {} } = {}) {
  const [tw, td, tx, tz] = [top.w ?? w, top.d ?? d, top.x ?? 0, top.z ?? 0];
  const at = (t, inset) => rect(w + (tw - w) * t - 2 * inset, d + (td - d) * t - 2 * inset, cut, t * h, tx * t, tz * t);
  const e = Math.min(edge, h / 3);
  return loft(e > 0 ? [at(0, e), at(e / h, 0), at(1 - e / h, 0), at(1, e)] : [at(0, 0), at(1, 0)], paint);
}
/** The same with its middle at the origin. */
export const chunk = (w, h, d, paint, options) => move(block(w, h, d, paint, options), 0, -h / 2, 0);

/** A shape turned on a lathe: `profile` is its outline, [radius, height] from one end to the other, `n` its sides. */
export const lathe = (profile, n = 8, paint = 'armor') => loft(profile.map(([r, y]) => ring(Math.max(r, 1e-4), n, y)), paint);
/** A rod along y, its middle at the origin, `r` round and `h` long; `r2` at its top. */
export const rod = (r, h, n = 8, paint = 'dark', r2 = r) => lathe([[r, -h / 2], [r2, h / 2]], n, paint);
/** The same with its edges cut. */
export function drum(r, h, n = 10, paint = 'armor', edge = Math.min(r, h) * 0.15) {
  return lathe([[r - edge, -h / 2], [r, -h / 2 + edge], [r, h / 2 - edge], [r - edge, h / 2]], n, paint);
}
/** A ball, `n` sides round. */
export const ball = (r, n = 8, paint = 'dark') => lathe(Array.from({ length: Math.ceil(n / 2) + 1 }, (_, i) => {
  const a = -Math.PI / 2 + (Math.PI * i) / Math.ceil(n / 2);
  return [r * Math.cos(a), r * Math.sin(a)];
}), n, paint);
/** A ring lying flat: `r` to the middle of its rim, which is `t` thick. */
export function hoop(r, t, n = 12, paint = 'steel', h = t) {
  const section = [[r + t / 2, -h / 2], [r + t / 2, h / 2], [r - t / 2, h / 2], [r - t / 2, -h / 2]];
  const tris = [];
  const point = ([d, y], i) => { const a = (2 * Math.PI * i) / n; return [d * Math.cos(a), y, d * Math.sin(a)]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const [p, q] = [section[k], section[(k + 1) % 4]];
    const [a, b, c, d] = [point(p, i), point(q, i), point(q, i + 1), point(p, i + 1)];
    tris.push([a, b, c], [a, c, d]);
  }
  return solid(tris, paint);
}

/** A tube through `points`, `radii` round at each (a number for all), of `n` sides: a horn, a tail, a cable. `flat` presses it, across, to that share. */
export function tube(points, radii, n = 6, paint = 'dark', flat = 1) {
  const radius = (i) => (typeof radii === 'number' ? radii : radii[i]);
  // Each ring lies across the way the tube goes there, and keeps the turn of the one before.
  let side = null;
  const rings = points.map((p, i) => {
    const way = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
    if (!side) side = unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    side = unit(sub(side, way.map((v) => v * dot(side, way))));
    const up = cross(way, side);
    return Array.from({ length: n }, (_, k) => {
      const a = (2 * Math.PI * k) / n;
      const [u, v] = [radius(i) * Math.cos(a) * flat, radius(i) * Math.sin(a)];
      return [0, 1, 2].map((j) => p[j] + side[j] * u + up[j] * v);
    });
  });
  return loft(rings, paint);
}
/** A straight bar from `a` to `b`. */
export const bar = (a, b, r, n = 6, paint = 'dark', r2 = r) => tube([a, b], [r, r2], n, paint);

/** Twice the area of a flat outline, positive when it runs counterclockwise. */
const area = (outline) => outline.reduce((sum, [x, y], i) => {
  const [p, q] = outline[(i + 1) % outline.length];
  return sum + x * q - p * y;
}, 0);
const inside = ([px, py], [a, b, c]) => {
  const s = ([ax, ay], [bx, by]) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  return s(a, b) >= 0 && s(b, c) >= 0 && s(c, a) >= 0;
};
/** A flat outline (counterclockwise) as triangles, by cutting its ears. */
function ears(outline) {
  const left = outline.map((_, i) => i);
  const out = [];
  for (let guard = 0; left.length > 3 && guard < 500; guard++) {
    const k = left.findIndex((_, i) => {
      const three = [left.at(i - 1), left[i], left[(i + 1) % left.length]];
      const corners = three.map((j) => outline[j]);
      return area(corners) > 1e-9 && !left.some((j) => !three.includes(j) && inside(outline[j], corners));
    });
    if (k < 0) break;
    out.push([left.at(k - 1), left[k], left[(k + 1) % left.length]]);
    left.splice(k, 1);
  }
  out.push([left[0], left[1], left[2]]);
  return out;
}
/**
 * A plate: the flat `outline` ([x, y] points) made `t` thick, its middle on z = 0. With `edge` its rim is ground: the
 * outline shrinks to that share of itself on both faces, as a blade's does.
 */
export function plate(outline, t, paint = 'armor', edge = 0) {
  const flat = area(outline) < 0 ? [...outline].reverse() : outline;
  const mid = flat.reduce(([x, y], [p, q]) => [x + p / flat.length, y + q / flat.length], [0, 0]);
  const at = (z, s) => flat.map(([x, y]) => [mid[0] + (x - mid[0]) * s, mid[1] + (y - mid[1]) * s, z]);
  const rings = edge ? [at(-t / 2, 1 - edge), at(0, 1), at(t / 2, 1 - edge)] : [at(-t / 2, 1), at(t / 2, 1)];
  const tris = [];
  for (let k = 0; k + 1 < rings.length; k++) flat.forEach((_, i) => {
    const j = (i + 1) % flat.length;
    tris.push([rings[k][i], rings[k][j], rings[k + 1][j]], [rings[k][i], rings[k + 1][j], rings[k + 1][i]]);
  });
  for (const [a, b, c] of ears(flat)) tris.push([rings[0][c], rings[0][b], rings[0][a]], [rings.at(-1)[a], rings.at(-1)[b], rings.at(-1)[c]]);
  return solid(tris, paint);
}
/** An outline on both sides of the middle: the points of its right half, from the bottom to the top. */
export const symmetric = (half) => [...half, ...[...half].reverse().filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y])];

// ---------------------------------------------------------------- Asking about one

/** The box round `m`: { min, max }, three numbers each. */
export function bounds(m) {
  const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  m.at.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3], v);
    max[i % 3] = Math.max(max[i % 3], v);
  });
  return { min, max };
}
/** How many triangles `m` has. */
export const triangles = (m) => m.paint.length;
/** How far from `from` a ray along `way` first meets `m`, in lengths of `way`, or null if it passes by. */
export function reach(m, from, way) {
  let best = null;
  for (let i = 0; i < m.at.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => m.at.slice(i + k, i + k + 3));
    const [u, v] = [sub(b, a), sub(c, a)];
    const p = cross(way, v);
    const det = dot(u, p);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(from, a);
    const x = dot(s, p) / det;
    const q = cross(s, u);
    const y = dot(way, q) / det;
    const t = dot(v, q) / det;
    if (x >= 0 && y >= 0 && x + y <= 1 && t > 0 && (best === null || t < best)) best = t;
  }
  return best;
}
