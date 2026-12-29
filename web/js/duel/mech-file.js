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
 * The robot in `buffer`: { metres, tile, limbs, pistons, decals }. A limb is { parent, at, corners, plates, large }: `at`, where its
 * joint is on its parent, `corners` its FIELDS, `plates` which three make each triangle, by plate (0 can't come off), and `large` how many
 * of those come before the bolts and hoses; or
 * { parent, at, mirrors }, the mirror image of another. A decal is { limb, plate, picture, corners }.
 */
export function readMech(buffer) {
  if (new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== 'MECH') throw new Error('Not a robot of the duel');
  const length = new DataView(buffer).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)));
  const from = 8 + length;
  const limbs = {};
  for (const [name, l] of Object.entries(head.limbs)) {
    limbs[name] = l.mirrors ? l : {
      parent: l.parent, at: l.at,
      corners: Object.fromEntries(Object.entries(FIELDS).map(([field, [Kind, size]]) => [field, new Kind(buffer, from + l.corners[field], l.count * size)])),
      plates: Object.fromEntries(Object.entries(l.plates).map(([k, [at, n]]) => [k, new Uint32Array(buffer, from + at, n)])),
      large: Object.fromEntries(Object.entries(l.plates).map(([k, [, n, large]]) => [k, large ?? n])),
    };
  }
  const decals = head.decals.map((d) => ({ ...d, corners: new Float32Array(buffer, from + d.corners[0], d.corners[1] * MARK) }));
  return { ...head, limbs, decals };
}
