// Reads a robot of the duel out of its file, as tools/mech/build.py writes it: 'MECH', the length of a header in JSON, the
// header, and the numbers it points into. All of it is gzipped.

/** What each corner of a triangle has, and how many numbers of what kind: tools/mech/build.py FIELDS. */
export const FIELDS = Object.freeze({ place: [Int16Array, 4], normal: [Int8Array, 4], atlas: [Uint16Array, 2], tile: [Int16Array, 2], kind: [Uint8Array, 4] });
/** The numbers one corner of a painted marking has: its place, normal, and place on the picture. */
export const MARK = 8;

/** The bytes of a gzipped `response`, unpacked. */
export async function unpacked(response) {
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/**
 * `rows` rows of `wide` whole numbers of the kind `Kind`, from `at` in `bytes`. They are written a column at a time, each number less the one
 * above it, all the low bytes before the next higher ones: so they pack well (tools/mech/build.py small).
 */
export function column(bytes, at, rows, wide, Kind) {
  const out = new Kind(rows * wide);
  const size = Kind.BYTES_PER_ELEMENT;
  for (let c = 0; c < wide; c++) {
    const from = at + c * size * rows;
    let sum = 0;
    for (let i = 0; i < rows; i++) {
      let step = 0;
      for (let k = 0; k < size; k++) step |= bytes[from + k * rows + i] << (8 * k);
      sum = (sum + step) | 0;
      out[i * wide + c] = sum;
    }
  }
  return out;
}

/**
 * The robot in `buffer`: { metres, tile, limbs, pistons, decals, info }. A limb is { parent, at, corners, plates, large }: `at`, where its
 * joint is on its parent, `corners` its FIELDS, `plates` which three make each triangle, by plate (0 can't come off), and `large` how many
 * of those come before the bolts and hoses; or { parent, at, mirrors }, the mirror image of another. A decal is { limb, plate, picture, corners }.
 * `info` is what the duel must know of it: its weapon, its exhausts, and where blows land on it.
 */
export function readMech(buffer) {
  const bytes = new Uint8Array(buffer);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'MECH') throw new Error('Not a robot of the duel');
  const length = new DataView(buffer).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length)));
  const from = 8 + length;
  const limbs = {};
  for (const [name, l] of Object.entries(head.limbs)) {
    limbs[name] = l.mirrors ? l : {
      parent: l.parent, at: l.at,
      corners: Object.fromEntries(Object.entries(FIELDS).map(([field, [Kind, size]]) => [field, column(bytes, from + l.corners[field], l.count, size, Kind)])),
      plates: Object.fromEntries(Object.entries(l.plates).map(([k, [at, n]]) => [k, column(bytes, from + at, n, 1, Uint32Array)])),
      large: Object.fromEntries(Object.entries(l.plates).map(([k, [, n, large]]) => [k, large ?? n])),
    };
  }
  const decals = head.decals.map((d) => ({ ...d, corners: new Float32Array(column(bytes, from + d.corners[0], d.corners[1], MARK, Int32Array).buffer) }));
  return { ...head, limbs, decals };
}
