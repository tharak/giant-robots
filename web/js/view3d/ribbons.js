// Lines of light on the board: flat ribbons with a glow, whole or dashed, each in its colour. They are gathered, then made one mesh.

import * as T from '../vendor/three.js';

const colour = new T.Color();

/** Gathers ribbons. `line` lays one from `a` to `b` ([x, z]), at the height `y`; `mesh` makes them one mesh. */
export function ribbons() {
  const position = [];
  const colours = [];
  /** A strip between two sides, `p`-`q` and `r`-`s`, as opaque at each side as `m` and `n` say. */
  const strip = (p, q, r, s, rgb, m, n, y) => {
    for (const [v, a] of [[p, m], [q, m], [s, n], [p, m], [s, n], [r, n]]) {
      position.push(v[0], y, v[1]);
      colours.push(rgb.r, rgb.g, rgb.b, a);
    }
  };
  const piece = (a, b, width, glow, y, alpha, rgb) => {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const n = Math.hypot(dx, dz) || 1;
    const side = ([x, z], w) => [x - (dz / n) * w, z + (dx / n) * w];
    const at = (w) => [side(a, w), side(b, w)];
    const [w, g] = [width / 2, width / 2 + glow];
    strip(...at(-w), ...at(w), rgb, alpha, alpha, y);
    if (glow) {
      strip(...at(-g), ...at(-w), rgb, 0, alpha * 0.42, y - 0.002);
      strip(...at(w), ...at(g), rgb, alpha * 0.42, 0, y - 0.002);
    }
  };
  return {
    line(a, b, hex, { width = 0.05, glow = width * 2.4, y = 0.02, alpha = 1, dashed = false, dash = 0.17, gap = 0.13 } = {}) {
      const rgb = colour.set(hex).clone();
      if (!dashed) return piece(a, b, width, glow, y, alpha, rgb);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round((length + gap) / (dash + gap)));
      const step = (length + gap) / n;
      const at = (d) => [0, 1].map((i) => a[i] + ((b[i] - a[i]) * Math.min(d, length)) / length);
      for (let i = 0; i < n; i++) piece(at(i * step), at(i * step + step - gap), width, glow, y, alpha, rgb);
      return undefined;
    },
    /** A flat triangle, for the head of an arrow. */
    head(a, b, c, hex, y = 0.03) {
      const rgb = colour.set(hex);
      for (const v of [a, b, c]) {
        position.push(v[0], y, v[1]);
        colours.push(rgb.r, rgb.g, rgb.b, 1);
      }
    },
    mesh() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(colours), 4));
      const m = new T.Mesh(g, light);
      m.frustumCulled = false;
      return m;
    },
  };
}

/** What gives light and takes none: lines, rings, fences, beams. */
export const light = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false });

/** A flat ring of light round the origin, `r` wide, for what stands there. `dashes`: in how many pieces, 0 for a whole one. */
export function ringOf(r, hex, { width = 0.05, dashes = 0, fill = 0.16 } = {}) {
  const name = `${r} ${hex} ${width} ${dashes} ${fill}`;
  if (!rings.has(name)) rings.set(name, makeRing(r, hex, width, dashes, fill));
  return rings.get(name).clone();
}
/** The rings made: their shapes are shared by all that are alike. */
const rings = new Map();
function makeRing(r, hex, width, dashes, fill) {
  const lines = ribbons();
  const n = 36;
  const at = (i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)];
  for (let i = 0; i < n; i++) if (!dashes || Math.floor((i * dashes * 2) / n) % 2 === 0) lines.line(at(i), at(i + 1), hex, { width, glow: width * 2.2, y: 0.03 });
  const mesh = lines.mesh();
  if (fill) {
    const disc = new T.Mesh(new T.CircleGeometry(r, 32), new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: fill, depthWrite: false, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.022;
    mesh.add(disc);
  }
  return mesh;
}
