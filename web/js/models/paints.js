// The paints of the models. A paint is a name on a model (mesh.js); what colour it is depends on the set the part is from,
// the side it fights for and how badly it is damaged, so one model serves them all.

/** The three colours of each set: its armor, what goes with it, and its horns, claws and ornaments. A bare frame is gunmetal. */
export const LIVERY = Object.freeze({
  Frame: [0x6b7285, 0x4b5164, 0x9aa3b8],
  Aries: [0xe9dcc3, 0x9c3b32, 0xd8a24a],
  Taurus: [0x8f4433, 0x4a3532, 0xf0e4cc],
  Gemini: [0xd7deee, 0x5d74b8, 0xffffff],
  Cancer: [0xd9582f, 0xf2c79c, 0x7d2a1b],
  Leo: [0xe3a52e, 0x7a4420, 0xfff1c4],
  Virgo: [0xefe3b4, 0x6a9a55, 0xe5b93f],
  Libra: [0x6e8ca3, 0xd9cfb6, 0xd2ab45],
  Scorpio: [0x58407a, 0x2e2440, 0xb4f25a],
  Sagittarius: [0x4f8558, 0x96703f, 0xd9c79a],
  Capricorn: [0x868c97, 0x474f5e, 0xd6c49c],
  Aquarius: [0x3b83b8, 0xc9e8f2, 0x55d6ff],
  Pisces: [0x33b0a4, 0xe0f5ea, 0xff8d6b],
});
/** Which of a set's colours each paint takes. */
const OF_SET = { armor: 0, armor2: 1, accent: 2 };
/** The paints that are the same on every part. */
const PLAIN = { dark: 0x343a4a, joint: 0x555d72, steel: 0xaeb8cc, black: 0x161a26, eye: 0x7dfcff, fire: 0xff9a3d, glass: 0x1d3350, rust: 0x9a5a34, bark: 0x6b4a34, leaf: 0x2f9e63, rock: 0x7d8299, snow: 0xe8efff, slime: 0x8fd14f, flesh: 0x5c8a3a };
/** How much of their own light these give, 0 to 1. */
const LIGHT = { glow: 1, eye: 1, fire: 1 };
/** How much like metal these look, 0 to 1; the rest are painted. */
const METAL = { steel: 0.9, joint: 0.7, dark: 0.55, accent: 0.45, armor: 0.25, armor2: 0.25, side: 0.2 };

/** What a part's condition (combat/robots.js CONDITIONS) does to its paints: a colour mixed in, how much of it, and the light it gives. */
export const WEAR = Object.freeze([
  null,
  { tint: 0xf9e34c, mix: 0.28, light: 0.1 },
  { tint: 0xff8a1f, mix: 0.45, light: 0.25 },
  { tint: 0xff2f2f, mix: 0.62, light: 0.5 },
  { tint: 0x17131f, mix: 0.88, light: 0 },
]);

const channels = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
/** `share` of the colour `b` in `a`. */
export const mix = (a, b, share) => {
  const [p, q] = [channels(a), channels(b)];
  return p.reduce((sum, v, i) => sum * 256 + Math.round(v + (q[i] - v) * share), 0);
};

/**
 * The look of the paint `name` on a part of the set `make` (null for a bare frame) for a side of the colour `side`, its part in
 * the condition `level`: { colour, light, metal }, `light` and `metal` 0 to 1.
 */
export function lookOf(name, make, side, level = 0) {
  const livery = LIVERY[make] ?? LIVERY.Frame;
  const own = name in OF_SET ? livery[OF_SET[name]] : name === 'side' || name === 'glow' ? side : PLAIN[name];
  if (own === undefined) throw new Error(`No such paint: ${name}`);
  const wear = WEAR[level];
  if (!wear) return { colour: own, light: LIGHT[name] ?? 0, metal: METAL[name] ?? 0 };
  // What is destroyed gives no light.
  const light = level >= WEAR.length - 1 ? 0 : Math.max(LIGHT[name] ?? 0, wear.light);
  return { colour: mix(own, wear.tint, wear.mix), light, metal: METAL[name] ?? 0 };
}
