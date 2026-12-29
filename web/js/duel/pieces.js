// A limb's armor comes as sets of plates, each set drawn at once. Here a set is told apart into the single plates it is made of, so that
// a blow can knock off those nearest to it.

/** Corners nearer than this, in the numbers a place is stored in, are one. */
const SAME = 4;

/**
 * The plates of the triangles `index`, whose corners have their places at `size` numbers each in `places`: [{ index, lo, hi }, ...], the
 * triangles of each and the box round it, the largest first. What is smaller than `least` across (a bolt) goes with the plate nearest to it.
 */
export function pieces(places, index, least, size = 4) {
  const spots = new Map(); // where -> its number
  const parent = [];
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const spotOf = new Map();
  const spot = (corner) => {
    if (spotOf.has(corner)) return spotOf.get(corner);
    const at = corner * size;
    const key = `${Math.round(places[at] / SAME)},${Math.round(places[at + 1] / SAME)},${Math.round(places[at + 2] / SAME)}`;
    if (!spots.has(key)) spots.set(key, parent.push(parent.length) - 1);
    spotOf.set(corner, spots.get(key));
    return spots.get(key);
  };
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => root(spot(index[i + k])));
    parent[b] = a;
    parent[root(c)] = a;
  }
  const found = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const r = root(spot(index[i]));
    if (!found.has(r)) found.set(r, { index: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
    const p = found.get(r);
    for (let k = 0; k < 3; k++) {
      p.index.push(index[i + k]);
      for (let axis = 0; axis < 3; axis++) {
        const v = places[index[i + k] * size + axis];
        p.lo[axis] = Math.min(p.lo[axis], v);
        p.hi[axis] = Math.max(p.hi[axis], v);
      }
    }
  }
  const across = (p) => Math.max(...p.hi.map((v, axis) => v - p.lo[axis]));
  const all = [...found.values()].sort((a, b) => across(b) - across(a));
  const plates = all.filter((p, i) => i === 0 || across(p) >= least);
  // How far the box of `p` is from the middle of `q`.
  const apart = (p, q) => Math.hypot(...p.lo.map((lo, axis) => {
    const mid = (q.lo[axis] + q.hi[axis]) / 2;
    return Math.max(lo - mid, 0, mid - p.hi[axis]);
  }));
  for (const small of all.slice(plates.length)) {
    const own = plates.reduce((best, p) => (apart(p, small) < apart(best, small) ? p : best));
    for (const i of small.index) own.index.push(i);
  }
  return plates;
}

/** How many of `n` plates are off a part in each condition, 0 to 4. */
export const lostOf = (n, level) => Math.round(n * [0, 0, 0.22, 0.55, 1][level]);
