// The body parts of the robots as 3D models: for each of the twelve sets (combat/sets.js), and for the bare frame, a head, a
// chest, a waist, two arms and two legs. Every part is modelled about the joint it hangs on, and every joint is where the
// others expect it (robot.js), so any part goes on any robot.
//
// A robot stands about ten high, feet on y = 0, and faces us (+z): its right side is at negative x. The right arm and leg are
// modelled there; a left one is made the same way and mirrored.

import { join, move, pair, mirror, turnX, turnY, turnZ, scale, block, chunk, drum, rod, ball, hoop, lathe, loft, rect, ring, tube, bar, plate, symmetric } from './mesh.js';

/** How high the hips are above the ground, and the waist's joint above the hips: the same for every part, so all stand level. */
export const HIP = 4.4;
export const WAIST = 0.9;

const range = (n) => Array.from({ length: n }, (_, i) => i);
/** A disc facing us, for lenses, cores and lamps. */
const disc = (r, t, n, paint) => turnX(drum(r, t, n, paint), 90);
/** A lamp in a dark rim, facing us. */
const lamp = (r, paint = 'glow') => join(disc(r * 1.35, 0.16, 8, 'dark'), move(disc(r, 0.16, 8, paint), 0, 0, 0.07));
/** Something that thins to a point along `points`: a horn, a claw, a sting. */
const horn = (points, r, paint = 'accent', n = 6) => tube(points, points.map((_, i) => Math.max(0.02, r * (1 - (i / (points.length - 1)) ** 1.4))), n, paint);
/** `f(t)` at `n` points from 0 to 1. */
const along = (n, f) => range(n).map((i) => f(i / (n - 1)));

// ---------------------------------------------------------------- What parts are made of

/** A neck and a skull `w` by `h` by `d` for a head, its brow and chin drawn in. */
const skull = (w, h, d, { paint = 'armor', chin = 0.7 } = {}) => join(
  move(rod(0.32, 0.5, 8, 'dark'), 0, 0.05, 0),
  move(block(w * chin, h, d * 0.86, paint, { top: { w, d, z: -0.04 }, edge: 0.12 }), 0, 0.2, 0.02),
);
/** The trunk of a chest: a dark belly, then the ribs, `b` wide at the bottom and `w` at the top, `d` deep, and a collar. The neck is 3 up. */
const trunk = (w, b, d, { paint = 'armor', edge = 0.18 } = {}) => join(
  move(block(b * 0.74, 1.05, d * 0.66, 'dark'), 0, 0, 0),
  move(block(b, 2.15, d * 0.88, paint, { top: { w, d }, edge, cut: d * 0.18 }), 0, 0.75, 0),
  move(block(w * 0.5, 0.34, d * 0.62, 'dark'), 0, 2.8, 0),
);
/** The pelvis `w` wide: a belt, a block between the legs and the axle of the hips. */
const pelvis = (w, d = 1.3, { belt = 'armor2' } = {}) => join(
  move(block(w, 0.62, d, belt, { edge: 0.1 }), 0, 0.28, 0),
  move(block(w * 0.44, 0.95, d * 0.84, 'armor', { top: { w: w * 0.62 } }), 0, -0.62, 0),
  turnZ(rod(0.2, w * 1.04, 8, 'joint'), 90),
);

/** How far forward the forearm is held, in degrees, and where the elbow and the wrist are from the shoulder. */
const HELD = 38;
const ELBOW = [-0.62, -1.6, 0];
const FOREARM = 1.65;
/** Something modelled hanging down from the elbow, put on the arm. */
const fromElbow = (m) => move(turnX(m, -HELD), ...ELBOW);
/** Where the hand is: what it holds is held there. */
export const GRIP = Object.freeze([ELBOW[0], ELBOW[1] - (FOREARM + 0.28) * Math.cos((HELD * Math.PI) / 180), (FOREARM + 0.28) * Math.sin((HELD * Math.PI) / 180)]);

/**
 * A right arm: `upper` and `fore` are how thick it is above and below the elbow, `pad` its shoulder and `more` what else it has,
 * on the shoulder; `cuff` what its forearm has, hanging down from the elbow. `fist`, its hand, hangs from the wrist.
 */
function arm({ upper = 0.7, fore = 0.85, pad, cuff = null, more = null, fist = knuckles(fore * 0.72), paint = 'armor' }) {
  return {
    arm: join(
      ball(0.42, 8, 'joint'), move(turnZ(rod(0.24, 0.7, 6, 'dark'), 90), -0.35, 0, 0),
      move(block(upper * 0.8, 1.45, upper * 0.85, 'dark', { top: { w: upper, d: upper } }), ELBOW[0], -1.5, 0),
      move(turnZ(rod(upper * 0.42, upper * 1.12, 8, 'joint'), 90), ...ELBOW),
      fromElbow(move(block(fore * 0.78, FOREARM - 0.12, fore * 0.82, paint, { top: { w: fore, d: fore * 1.06 } }), 0, -FOREARM, 0)),
      cuff && fromElbow(cuff), pad, more,
    ),
    hand: fromElbow(move(fist, 0, -FOREARM, 0)),
    grip: GRIP,
  };
}
/** A closed hand `w` wide, hanging from the wrist. */
const knuckles = (w, paint = 'dark') => join(
  move(rod(w * 0.32, 0.2, 8, 'joint'), 0, -0.02, 0),
  move(chunk(w, 0.52, w * 0.9, paint, { edge: 0.08 }), 0, -0.32, 0),
  move(chunk(w * 0.34, 0.34, w * 0.4, 'joint'), w * 0.5, -0.26, w * 0.24),
);
/** The hand of a claw: two curved fingers, `r` long. */
const pincer = (r, thick, paint = 'armor') => join(
  move(ball(thick * 1.1, 8, 'joint'), 0, -0.05, 0),
  horn([[-0.12, -0.05, 0], [-r * 0.62, -r * 0.45, 0.05], [-r * 0.55, -r * 1.05, 0.1], [-0.08, -r * 1.42, 0.12]], thick * 1.25, paint),
  horn([[0.12, -0.05, 0], [r * 0.5, -r * 0.4, 0.05], [r * 0.48, -r * 0.95, 0.1], [0.06, -r * 1.3, 0.12]], thick, paint),
);

/** Where the knee and the ankle are, below the hip and a little out. */
const KNEE = [-0.12, -2.05, 0.08];
const ANKLE = [-0.2, -3.86, -0.02];
const GROUND = -HIP;
/**
 * A right leg: `thigh` and `calf` are how thick it is above and below the knee, `knee` what is on its knee (at the knee), `more`
 * what else it has, on the hip; `foot`, from the ankle down, stands on the ground.
 */
function leg({ thigh = 0.95, calf = 1.0, knee, more = null, foot, paint = 'armor', bell = 1.15 }) {
  return {
    leg: join(
      ball(0.46, 8, 'joint'),
      move(block(thigh * 0.84, 1.75, thigh * 0.95, paint, { top: { w: thigh, d: thigh * 1.12, x: 0.06 } }), -0.1, -1.92, 0.04),
      move(turnZ(rod(calf * 0.38, calf * 0.96, 8, 'joint'), 90), ...KNEE),
      move(block(calf * bell, 1.6, calf * bell * 1.05, paint, { top: { w: calf * 0.84, d: calf * 0.9, x: 0.06, z: 0.04 } }), ANKLE[0], -3.76, ANKLE[2]),
      knee && move(knee, ...KNEE), more,
    ),
    foot: join(move(ball(calf * 0.34, 8, 'joint'), ANKLE[0], ANKLE[1] + 0.05, 0), move(foot, ANKLE[0], GROUND, 0)),
  };
}
/** A knee's guard, `w` wide. */
const guard = (w, paint = 'armor2') => move(chunk(w, 0.78, 0.34, paint, { top: { w: w * 0.7 }, edge: 0.08 }), 0, 0.06, w * 0.52);
/** A foot `w` wide and `d` long, standing on y = 0. */
const boot = (w, d, paint = 'armor', sole = 'dark') => join(
  move(block(w, 0.2, d, sole, { edge: 0.04 }), 0, 0, 0.18),
  move(block(w * 0.92, 0.42, d * 0.92, paint, { top: { w: w * 0.6, d: d * 0.44, z: -d * 0.16 }, edge: 0.05 }), 0, 0.17, 0.18),
);
/** A cloven hoof `w` wide. */
const hoof = (w, paint = 'accent') => join(
  move(pairOf(block(w * 0.46, 0.5, w * 1.15, paint, { top: { w: w * 0.36, d: w * 0.74, z: -0.1 }, edge: 0.05 }), w * 0.26), 0, 0, 0.14),
  move(block(w * 0.8, 0.3, w * 0.86, 'dark', { edge: 0.05 }), 0, 0.4, 0.02),
);
const pairOf = (m, x) => join(move(m, x, 0, 0), move(m, -x, 0, 0));
/** A paw `w` wide, of three toes with claws. */
const paw = (w, paint = 'armor') => join(
  move(block(w, 0.44, w * 1.1, paint, { top: { w: w * 0.66, d: w * 0.6, z: -0.14 }, edge: 0.06 }), 0, 0, 0),
  [-1, 0, 1].map((i) => join(
    move(block(w * 0.3, 0.3, w * 0.56, paint, { edge: 0.06 }), i * w * 0.34, 0, w * 0.66),
    horn([[i * w * 0.34, 0.16, w * 0.9], [i * w * 0.36, 0.1, w * 1.1], [i * w * 0.36, 0.01, w * 1.22]], 0.09),
  )),
);
/** A dome over a shoulder, `r` wide. */
const dome = (r, paint = 'armor', n = 8) => move(lathe([[r, -0.3], [r * 1.02, 0.02], [r * 0.8, r * 0.48], [r * 0.36, r * 0.74]], n, paint), -0.5, 0.05, 0);
/** A square shoulder, `w` by `h` by `d`, sloping out, with a band of its side's colour. */
const pauldron = (w, h, d, paint = 'armor', slope = 0.2) => join(
  move(block(w, h, d, paint, { top: { w: w * (1 - slope), d: d * 0.86, x: w * slope * 0.4 }, edge: 0.12 }), -0.52, 0.42 - h * 0.62, 0),
  move(block(w * 0.5, 0.12, d * 0.7, 'side', { edge: 0.03 }), -0.48, 0.42 + h * 0.36, 0),
);

// ---------------------------------------------------------------- The sets

/** Left arms and legs are modelled as right ones and mirrored. */
const left = (limb) => Object.fromEntries(Object.entries(limb).map(([k, v]) => [k, Array.isArray(v) ? [-v[0], v[1], v[2]] : mirror(v)]));

/**
 * The parts of each set, by slot (combat/robots.js BODY_SLOTS), each a function that makes it:
 * - head: { head, sensor, top }: `sensor` its eyes, `top` where something is fixed on it. It sits on the neck.
 * - chest: { chest, shoulder, neck, back, front }: where the right shoulder, the neck and what is fixed on it go. It stands on the waist.
 * - waist: { waist, hip, front }: `hip`, how far out the legs are. Its middle is as high as the hips.
 * - armR, armL: { arm, hand, grip }. They hang from the shoulder. legR, legL: { leg, foot }, from the hip.
 */
export const BODY = Object.freeze({
  Frame: {
    head: () => ({
      head: join(move(rod(0.2, 0.7, 6, 'joint'), 0, 0.2, 0), move(block(0.7, 0.8, 0.75, 'armor2', { top: { w: 0.55, d: 0.6 } }), 0, 0.5, 0), pair(bar([0.4, 0.6, 0], [0.4, 1.35, -0.1], 0.06, 5, 'steel'))),
      sensor: move(disc(0.2, 0.2, 8, 'eye'), 0, 0.92, 0.38),
      top: [0, 1.3, 0],
    }),
    chest: () => ({
      chest: join(
        move(rod(0.3, 2.9, 8, 'joint'), 0, 1.45, -0.2),
        [0.8, 1.5, 2.2].map((y, i) => move(scale(hoop(0.85 + i * 0.22, 0.16, 10, 'armor'), 1.1, 1, 0.75), 0, y, 0)),
        move(turnZ(rod(0.22, 3.3, 8, 'joint'), 90), 0, 2.5, 0), move(ball(0.42, 8, 'glow'), 0, 1.5, 0.05),
        pair(bar([0.5, 0.2, 0.1], [1.2, 2.4, 0.1], 0.09, 5, 'steel')),
      ),
      shoulder: [-1.6, 2.5, 0], neck: [0, 2.9, 0], back: [0, 1.6, -0.75], front: [0, 1.9, 0.75],
    }),
    waist: () => ({
      waist: join(move(rod(0.34, 1.1, 8, 'joint'), 0, 0.42, 0), move(block(1.7, 0.4, 0.8, 'armor2'), 0, -0.1, 0), turnZ(rod(0.2, 2.1, 8, 'joint'), 90)),
      hip: 0.95, front: [0, 0.1, 0.45],
    }),
    armR: () => boneArm(),
    armL: () => left(boneArm()),
    legR: () => boneLeg(),
    legL: () => left(boneLeg()),
  },

  Aries: {
    // Ram horns
    head: () => ({
      head: join(
        skull(1.05, 1.15, 1.15), move(chunk(0.62, 0.55, 0.6, 'armor2', { edge: 0.1 }), 0, 0.5, 0.62), move(block(1.1, 0.28, 0.9, 'armor', { edge: 0.1 }), 0, 1.25, -0.05),
        pair(horn(along(12, (t) => {
          const a = (110 - 400 * t) * (Math.PI / 180);
          const r = 0.72 - 0.36 * t;
          return [0.62 + 0.62 * t, 0.82 + r * Math.sin(a), -0.1 - r * Math.cos(a)];
        }), 0.32)),
      ),
      sensor: pair(move(turnY(chunk(0.32, 0.13, 0.12, 'eye', { edge: 0 }), 14), 0.3, 0.98, 0.58)),
      top: [0, 1.52, -0.05],
    }),
    // Fleece mantle
    chest: () => ({
      chest: join(
        trunk(3.1, 2.1, 1.75), move(lamp(0.34), 0, 1.75, 0.9), pair(move(turnZ(chunk(1.05, 0.24, 0.2, 'armor2'), -24), 0.78, 1.3, 0.84)),
        range(11).map((i) => {
          const a = (i / 11) * 2 * Math.PI + 0.3;
          return move(scale(ball(0.52, 7, 'armor'), 1, 0.78, 1), Math.sin(a) * 1.32, 2.72 - 0.1 * Math.cos(a), Math.cos(a) * 0.78);
        }),
      ),
      shoulder: [-1.75, 2.3, 0], neck: [0, 3.05, 0.05], back: [0, 1.75, -0.95], front: [0, 2.0, 0.98],
    }),
    waist: () => ({
      waist: join(pelvis(2.0), move(plate([[-0.42, 0.5], [0.42, 0.5], [0.3, -0.75], [0, -1.05], [-0.3, -0.75]], 0.18, 'side'), 0, 0, 0.76), pair(move(turnZ(chunk(0.62, 0.8, 1.15, 'armor'), 14), 1.02, 0.05, 0))),
      hip: 0.95, front: [0, 0.2, 0.86],
    }),
    // Butting shoulder: a ram's head of a pauldron, its horn curled on its side
    armR: () => arm({ upper: 0.72, fore: 0.86, pad: join(pauldron(1.35, 1.25, 1.55), move(turnZ(hoop(0.42, 0.2, 10, 'accent'), 90), -1.24, 0.05, 0.05), move(turnZ(drum(0.16, 0.3, 8, 'accent'), 90), -1.24, 0.05, 0.05), move(chunk(0.7, 0.62, 0.5, 'armor2', { edge: 0.14 }), -0.62, 0.15, 0.88)) }),
    // Bracing arm: a plate along the forearm to lean on
    armL: () => left(arm({ upper: 0.72, fore: 0.86, pad: join(dome(0.88, 'armor'), move(ball(0.3, 7, 'side'), -0.82, 0.5, 0)), cuff: move(turnY(plate([[-0.46, 0.3], [0.46, 0.3], [0.55, -0.9], [0, -1.75], [-0.55, -0.9]], 0.2, 'armor2', 0.12), 90), -0.56, 0.05, 0) })),
    // Trampling hoof, driving hoof
    legR: () => leg({ thigh: 1.05, calf: 1.05, knee: join(guard(0.92), move(turnX(hoop(0.2, 0.12, 8, 'accent'), 90), 0, 0.08, 0.72)), more: fleece(), foot: hoof(1.2) }),
    legL: () => left(leg({ thigh: 1.05, calf: 1.05, knee: guard(0.92, 'side'), more: fleece(), foot: hoof(1.2) })),
  },

  Taurus: {
    // Bull horns, and a ring in its nose
    head: () => ({
      head: join(
        skull(1.4, 1.05, 1.25, { chin: 0.62 }), move(chunk(0.86, 0.55, 0.62, 'armor2', { edge: 0.1 }), 0, 0.42, 0.66), move(turnX(hoop(0.2, 0.07, 10, 'steel'), 78), 0, 0.16, 0.96),
        move(block(1.55, 0.34, 0.8, 'armor2', { edge: 0.1 }), 0, 1.06, -0.05),
        pair(horn([[0.55, 1.2, 0], [1.05, 1.22, 0.02], [1.55, 1.42, 0.12], [1.78, 1.9, 0.26], [1.7, 2.4, 0.38]], 0.33)),
      ),
      sensor: pair(move(turnZ(chunk(0.32, 0.14, 0.12, 'eye', { edge: 0 }), 16), 0.38, 0.82, 0.62)),
      top: [0, 1.42, -0.05],
    }),
    // Ox chest: deep, humped, two chimneys behind
    chest: () => ({
      chest: join(
        trunk(4.1, 2.7, 2.35, { edge: 0.26 }), move(block(2.7, 0.75, 1.5, 'armor2', { top: { w: 2.0, d: 1.0 }, edge: 0.16 }), 0, 2.6, -0.5),
        pair(move(turnY(chunk(1.25, 1.05, 0.34, 'armor2', { edge: 0.12 }), 12), 0.86, 2.0, 1.12)), move(lamp(0.3), 0, 1.25, 1.12),
        pair(join(move(rod(0.27, 1.7, 8, 'dark'), 1.15, 3.15, -1.0), move(hoop(0.27, 0.12, 8, 'steel'), 1.15, 3.95, -1.0), move(rod(0.17, 0.05, 8, 'fire'), 1.15, 3.99, -1.0))),
        pair(move(block(0.7, 0.12, 1.1, 'side', { edge: 0.03 }), 1.45, 2.88, 0.35)),
      ),
      shoulder: [-2.25, 2.15, 0], neck: [0, 2.95, 0.42], back: [0, 1.65, -1.2], front: [0, 2.0, 1.32],
    }),
    // Yoke belt
    waist: () => ({
      waist: join(pelvis(2.5, 1.65), move(turnZ(rod(0.24, 3.0, 8, 'accent'), 90), 0, 0.55, 0.78), move(turnX(hoop(0.36, 0.16, 10, 'steel'), 90), 0, 0.5, 1.0), move(block(0.7, 1.1, 0.2, 'side'), 0, -0.85, 0.72)),
      hip: 1.15, front: [0, 0.1, 1.0],
    }),
    // Goring arm: a horn on its fist
    armR: () => arm({ upper: 0.95, fore: 1.2, pad: join(pauldron(1.6, 1.45, 1.9, 'armor', 0.28), [0.45, -0.45].map((z) => horn([[-1.1, 0.35, z], [-1.5, 0.55, z], [-1.75, 0.95, z]], 0.22))), cuff: join(move(hoop(0.66, 0.18, 8, 'armor2'), 0, -1.4, 0), horn([[-0.62, -0.7, 0.1], [-0.88, -1.3, 0.12], [-0.8, -2.0, 0.2], [-0.52, -2.6, 0.3]], 0.26)) }),
    // Anvil arm: its forearm is one
    armL: () => left(arm({ upper: 0.95, fore: 1.0, pad: pauldron(1.6, 1.45, 1.9, 'armor', 0.28), cuff: join(move(block(1.7, 0.5, 1.35, 'steel', { edge: 0.12 }), 0, -1.68, 0), move(block(0.95, 0.5, 0.9, 'armor2', { top: { w: 0.8, d: 0.75 } }), 0, -1.2, 0), move(turnZ(lathe([[0.32, 0], [0.24, 0.35], [0.03, 0.85]], 8, 'steel'), 90), -0.8, -1.42, 0)) })),
    legR: () => leg({ thigh: 1.32, calf: 1.38, knee: guard(1.25), foot: hoof(1.5), more: move(turnZ(chunk(0.34, 1.3, 1.25, 'armor2', { edge: 0.1 }), -5), -0.76, -0.85, 0) }),
    legL: () => left(leg({ thigh: 1.32, calf: 1.38, knee: join(guard(1.25, 'side'), move(turnX(plate([[-0.5, 0], [0.5, 0], [0, 0.9]], 0.24, 'steel', 0.3), 8), 0, -1.45, 1.02)), foot: hoof(1.5), more: move(turnZ(chunk(0.34, 1.3, 1.25, 'armor2', { edge: 0.1 }), -5), -0.76, -0.85, 0) })),
  },

  Gemini: {
    // Twin visor: two faces in one helmet
    head: () => ({
      head: join(
        move(rod(0.28, 0.5, 8, 'dark'), 0, 0.05, 0),
        [[1, 'armor'], [-1, 'armor2']].map(([s, paint]) => move(turnY(join(block(0.62, 1.2, 1.0, paint, { top: { w: 0.5, d: 0.8 }, edge: 0.12 }), move(block(0.14, 0.8, 0.5, 'accent', { top: { d: 0.16, z: -0.3 }, edge: 0.03 }), s * 0.12, 1.1, -0.05)), s * 20), s * 0.36, 0.22, 0)),
      ),
      sensor: [1, -1].map((s) => move(turnY(chunk(0.44, 0.2, 0.14, 'eye', { edge: 0 }), s * 20), s * 0.52, 0.92, 0.48)).reduce((a, b) => join(a, b)),
      top: [0, 1.45, -0.05],
    }),
    // Mirror chest: one half of it the other's image, a core in each
    chest: () => ({
      chest: join(
        trunk(2.5, 1.6, 1.4), move(block(0.12, 2.0, 0.24, 'dark'), 0, 0.85, 0.66),
        [[1, 'armor'], [-1, 'armor2']].map(([s, paint]) => join(
          move(turnY(plate([[0, -0.85], [0.62, -0.1], [0.5, 0.8], [0, 0.95], [-0.5, 0.55], [-0.42, -0.4]], 0.26, paint, 0.16), s * 16), s * 0.62, 1.85, 0.74),
          move(lamp(0.21), s * 0.62, 1.9, 0.92),
        )),
        pair(move(turnZ(plate([[0, 0], [0.34, 0.1], [0.5, 1.5], [0.2, 1.2]], 0.12, 'accent', 0.2), -16), 0.62, 2.5, -0.62)),
      ),
      shoulder: [-1.45, 2.4, 0], neck: [0, 2.98, 0], back: [0, 1.8, -0.72], front: [0, 2.0, 0.95],
    }),
    // Joined waist: two rings linked
    waist: () => ({
      waist: join(pelvis(1.6, 1.0), pair(move(turnZ(turnX(hoop(0.4, 0.14, 10, 'accent'), 90), 0), 0.27, 0.45, 0.62)), pair(move(turnZ(chunk(0.34, 0.85, 0.8, 'armor'), 12), 0.84, -0.05, 0))),
      hip: 0.78, front: [0, 0.1, 0.72],
    }),
    armR: () => arm({ upper: 0.56, fore: 0.66, pad: twinDisc('armor', 'side'), cuff: move(plate([[0, 0.3], [0.2, 0.1], [0.14, -1.5], [0, -1.7], [-0.14, -1.5], [-0.2, 0.1]], 0.16, 'armor2'), 0, 0, -0.42) }),
    armL: () => left(arm({ upper: 0.56, fore: 0.66, paint: 'armor2', pad: twinDisc('armor2', 'side'), cuff: move(plate([[0, 0.3], [0.2, 0.1], [0.14, -1.5], [0, -1.7], [-0.14, -1.5], [-0.2, 0.1]], 0.16, 'armor'), 0, 0, -0.42) })),
    legR: () => leg({ thigh: 0.78, calf: 0.78, knee: join(guard(0.62), move(lamp(0.14), 0, 0.12, 0.56)), foot: boot(0.82, 1.6), more: null }),
    legL: () => left(leg({ thigh: 0.78, calf: 0.78, paint: 'armor2', knee: join(guard(0.62, 'armor'), move(lamp(0.14), 0, 0.12, 0.56)), foot: boot(0.82, 1.6, 'armor2') })),
  },

  Cancer: {
    // Stalk eyes, on a helmet with no neck
    head: () => ({
      head: join(move(lathe([[0.98, 0], [1.02, 0.3], [0.8, 0.72], [0.35, 0.92]], 10, 'armor'), 0, 0.02, 0.05), move(block(1.1, 0.36, 0.5, 'armor2', { edge: 0.08 }), 0, 0.12, 0.72), range(4).map((i) => move(rod(0.045, 0.34, 5, 'dark'), -0.33 + i * 0.22, 0.12, 1.0)), pair(bar([0.42, 0.7, 0.35], [0.62, 1.35, 0.55], 0.1, 6, 'joint'))),
      sensor: pair(join(move(ball(0.24, 8, 'armor2'), 0.63, 1.45, 0.56), move(disc(0.17, 0.14, 8, 'eye'), 0.64, 1.46, 0.77))),
      top: [0, 0.98, -0.1],
    }),
    // Carapace: a broad shell over a small body
    chest: () => ({
      chest: join(
        trunk(3.3, 2.5, 1.9, { paint: 'armor2' }), move(scale(lathe([[1.0, 0], [1.06, 0.12], [0.9, 0.5], [0.52, 0.82], [0.12, 0.92]], 12, 'armor'), 2.35, 1.55, 1.6), 0, 1.95, -0.2),
        range(5).map((i) => pair(horn([[1.55 + i * 0.16, 2.05, 1.15 - i * 0.55], [2.1 + i * 0.12, 2.0, 1.4 - i * 0.66], [2.42 + i * 0.1, 2.16, 1.52 - i * 0.74]], 0.17))),
        move(lamp(0.3), 0, 1.35, 0.95), [0.5, -0.5].map((x) => move(block(0.42, 0.12, 0.9, 'side', { edge: 0.03 }), x * 1.5, 3.15, 0.1)),
      ),
      shoulder: [-2.0, 1.95, 0.15], neck: [0, 2.85, 0.75], back: [0, 1.9, -1.5], front: [0, 1.7, 1.05],
    }),
    // Shell girdle
    waist: () => ({
      waist: join(pelvis(2.3, 1.6, { belt: 'armor' }), [0, 1, 2].map((i) => move(block(1.5 - i * 0.34, 0.42, 0.24, i % 2 ? 'armor' : 'armor2', { edge: 0.07 }), 0, 0.16 - i * 0.42, 0.86 - i * 0.06)), pair(move(turnZ(chunk(0.42, 0.9, 1.4, 'armor'), 16), 1.22, 0.05, 0))),
      hip: 1.08, front: [0, 0.2, 1.02],
    }),
    // Crusher claw, the heavy one, and cutter claw, the long one
    armR: () => arm({ upper: 0.8, fore: 1.3, pad: join(dome(1.05, 'armor'), move(ball(0.26, 7, 'side'), -0.85, 0.72, 0)), fist: pincer(1.12, 0.42), cuff: join(move(hoop(0.72, 0.18, 8, 'armor2'), 0, -1.42, 0), [0, 1, 2].map((i) => move(ball(0.16, 6, 'accent'), -0.66, -0.3 - i * 0.42, 0.1))) }),
    armL: () => left(arm({ upper: 0.8, fore: 0.95, pad: join(dome(1.05, 'armor'), move(ball(0.26, 7, 'side'), -0.85, 0.72, 0)), fist: pincer(1.28, 0.25), cuff: move(hoop(0.55, 0.16, 8, 'armor2'), 0, -1.42, 0) })),
    legR: () => leg({ thigh: 1.15, calf: 1.25, knee: guard(1.1), foot: crabFoot(1.35), more: sideLegs() }),
    legL: () => left(leg({ thigh: 1.15, calf: 1.25, knee: guard(1.1, 'side'), foot: crabFoot(1.35), more: sideLegs() })),
  },

  Leo: {
    // Mane crest
    head: () => ({
      head: join(
        skull(1.0, 1.1, 1.1), move(chunk(0.6, 0.42, 0.55, 'accent', { edge: 0.12 }), 0, 0.46, 0.62), move(chunk(0.26, 0.16, 0.16, 'black'), 0, 0.66, 0.86),
        range(11).map((i) => {
          const a = -120 + i * 24;
          return move(turnZ(move(turnX(plate([[-0.24, 0], [0.24, 0], [0.17, 0.75], [0, 1.0 + (i % 2) * 0.2], [-0.17, 0.75]], 0.16, i % 2 ? 'armor2' : 'armor', 0.2), 24), 0, 0.42, 0), -a), 0, 0.75, -0.2);
        }),
      ),
      sensor: pair(move(turnZ(chunk(0.28, 0.13, 0.12, 'eye', { edge: 0 }), 20), 0.27, 0.92, 0.56)),
      top: [0, 1.7, -0.25],
    }),
    // Proud chest: carried well forward
    chest: () => ({
      chest: join(
        trunk(3.1, 1.9, 1.7), pair(move(turnY(plate([[-0.62, -0.5], [0.3, -0.95], [0.78, 0.2], [0.62, 0.72], [-0.62, 0.72]], 0.5, 'armor', 0.2), 18), 0.72, 2.0, 0.85)),
        move(plate([[0, -0.75], [0.36, 0], [0.3, 0.55], [-0.3, 0.55], [-0.36, 0]], 0.3, 'accent', 0.25), 0, 1.85, 1.02), move(lamp(0.2), 0, 1.98, 1.16),
        pair(move(turnZ(block(0.9, 0.14, 1.1, 'side', { edge: 0.03 }), -8), 1.0, 2.92, 0)),
        range(5).map((i) => move(turnX(plate([[-0.2, 0], [0.2, 0], [0, 0.95]], 0.14, 'armor2', 0.2), -36), -0.72 + i * 0.36, 2.72, -0.6)),
      ),
      shoulder: [-1.78, 2.35, 0], neck: [0, 3.0, 0.1], back: [0, 1.7, -0.9], front: [0, 1.5, 1.1],
    }),
    // Tail guard, with the tail
    waist: () => ({
      waist: join(pelvis(1.9), pair(move(turnZ(plate([[-0.34, 0.5], [0.34, 0.5], [0.42, -0.7], [0, -1.1], [-0.3, -0.7]], 0.2, 'armor', 0.14), 12), 0.86, 0.1, 0.56)), move(block(0.42, 1.0, 0.16, 'side'), 0, -0.7, 0.74), tube([[0, 0.25, -0.6], [0, -0.35, -1.35], [0, -0.45, -2.1], [0, 0.2, -2.6], [0, 1.0, -2.55]], [0.2, 0.17, 0.14, 0.12, 0.1], 6, 'armor'), move(lathe([[0.03, 0], [0.32, 0.36], [0.24, 0.62], [0.03, 1.0]], 7, 'armor2'), 0, 0.85, -2.55)),
      hip: 0.95, front: [0, 0.2, 0.8],
    }),
    armR: () => arm({ upper: 0.74, fore: 0.92, pad: pauldron(1.35, 1.1, 1.5), fist: pawHand(0.78), cuff: move(chunk(0.24, 1.2, 0.8, 'armor2', { edge: 0.08 }), -0.5, -0.75, 0) }),
    armL: () => left(arm({ upper: 0.74, fore: 0.92, pad: join(dome(0.92, 'armor'), move(hoop(0.72, 0.14, 8, 'accent'), -0.5, 0.36, 0), move(ball(0.24, 7, 'side'), -0.5, 0.85, 0)), fist: pawHand(0.78), cuff: move(hoop(0.52, 0.16, 8, 'accent'), 0, -1.36, 0) })),
    // Pouncing leg: a spring at its calf. Prowling leg
    legR: () => leg({ thigh: 1.08, calf: 0.98, knee: guard(0.86), foot: paw(0.98), more: join(bar([-0.2, -1.6, -0.55], [-0.2, -3.5, -0.62], 0.12, 6, 'steel'), [0, 1, 2, 3].map((i) => move(hoop(0.2, 0.07, 8, 'accent'), -0.2, -2.0 - i * 0.36, -0.58))) }),
    legL: () => left(leg({ thigh: 1.08, calf: 0.98, knee: guard(0.86, 'side'), foot: paw(0.98) })),
  },

  Virgo: {
    // Wheat crown
    head: () => ({
      head: join(
        move(rod(0.24, 0.5, 8, 'dark'), 0, 0.05, 0), move(lathe([[0.34, 0], [0.56, 0.32], [0.58, 0.78], [0.42, 1.12], [0.12, 1.26]], 10, 'armor'), 0, 0.2, 0), move(hoop(0.6, 0.13, 12, 'accent'), 0, 1.0, 0),
        range(7).map((i) => {
          const a = ((i - 3) * 34 * Math.PI) / 180;
          return move(turnY(turnX(wheat(0.9 - Math.abs(i - 3) * 0.1), 8), (a * 180) / Math.PI), Math.sin(a) * 0.55, 1.0, Math.cos(a) * 0.55 - 0.05);
        }),
        move(turnX(plate([[-0.42, 0], [0.42, 0], [0.62, -1.3], [0.2, -1.6], [-0.2, -1.6], [-0.62, -1.3]], 0.1, 'armor2'), 10), 0, 1.0, -0.55),
      ),
      sensor: move(plate([[-0.36, 0.06], [0, -0.05], [0.36, 0.06], [0.3, 0.17], [0, 0.1], [-0.3, 0.17]], 0.12, 'eye'), 0, 0.72, 0.56),
      top: [0, 1.4, 0],
    }),
    // Harvest robe
    chest: () => ({
      chest: join(
        trunk(2.3, 1.4, 1.35), move(lathe([[0.95, 0], [1.1, 0.24], [0.62, 0.58]], 10, 'armor2'), 0, 2.45, 0), pair(move(turnZ(plate([[0, 0], [0.5, 0.1], [0.62, 1.35], [0.1, 1.6]], 0.16, 'armor'), -10), 0.12, 0.95, 0.72)), move(lamp(0.24), 0, 1.75, 0.82),
        pair(join(...[0, 1, 2].map((i) => move(turnZ(plate([[0, 0], [0.32, 0.3], [0.2, 1.7], [0, 2.0], [-0.12, 1.2]], 0.1, i % 2 ? 'armor2' : 'accent', 0.2), -34 - i * 24), 0.45, 2.1 - i * 0.2, -0.75)))),
      ),
      shoulder: [-1.42, 2.4, 0], neck: [0, 3.0, 0], back: [0, 1.7, -0.75], front: [0, 1.9, 0.95],
    }),
    // Sheaf sash: a skirt of leaves, tied
    waist: () => ({
      waist: join(pelvis(1.5, 1.0), move(hoop(0.78, 0.22, 10, 'accent', 0.34), 0, 0.5, 0), range(9).map((i) => move(turnY(turnX(plate([[-0.34, 0], [0.34, 0], [0.46, -1.3], [0, -1.65], [-0.46, -1.3]], 0.1, i % 3 === 1 ? 'side' : i % 2 ? 'armor2' : 'armor', 0.12), -14), i * 40), Math.sin((i * 40 * Math.PI) / 180) * 0.78, 0.36, Math.cos((i * 40 * Math.PI) / 180) * 0.62))),
      hip: 0.74, front: [0, 0.45, 0.85],
    }),
    // Reaping arm: a sickle along the forearm. Gathering arm: a sheaf on it
    armR: () => arm({ upper: 0.52, fore: 0.62, pad: leafPad(), cuff: move(turnY(plate([[0.1, 0.35], [0.62, -0.3], [0.72, -1.1], [0.2, -2.0], [0.42, -1.1], [0.3, -0.4]], 0.1, 'steel', 0.12), 90), -0.3, 0.1, 0) }),
    armL: () => left(arm({ upper: 0.52, fore: 0.62, pad: leafPad(), cuff: join(move(hoop(0.42, 0.14, 8, 'armor2'), 0, -0.9, 0), [-0.2, 0, 0.2].map((x) => move(turnX(wheat(1.1), 176), x, 0.1, -0.42))) })),
    legR: () => leg({ thigh: 0.74, calf: 0.72, knee: move(turnX(plate([[0, -0.5], [0.34, 0], [0, 0.75], [-0.34, 0]], 0.18, 'accent', 0.3), 0), 0, 0.1, 0.46), foot: heel(0.72) }),
    legL: () => left(leg({ thigh: 0.74, calf: 0.72, knee: move(plate([[0, -0.5], [0.34, 0], [0, 0.75], [-0.34, 0]], 0.18, 'side', 0.3), 0, 0.1, 0.46), foot: heel(0.72) })),
  },

  Libra: {
    // Pointer crest
    head: () => ({
      head: join(skull(0.92, 1.15, 1.0), move(plate([[-0.14, 0], [0.14, 0], [0.07, 1.3], [0, 1.65], [-0.07, 1.3]], 0.24, 'accent', 0.2), 0, 1.15, 0.1), move(turnX(hoop(0.5, 0.1, 14, 'accent'), 90), 0, 1.3, -0.02), pair(move(chunk(0.2, 0.7, 0.6, 'armor2'), 0.52, 0.72, 0))),
      sensor: join(move(chunk(0.7, 0.13, 0.12, 'eye', { edge: 0 }), 0, 0.92, 0.5), move(chunk(0.12, 0.5, 0.12, 'eye', { edge: 0 }), 0, 0.68, 0.48)),
      top: [0, 1.35, -0.3],
    }),
    // Fulcrum chest: it comes to a point
    chest: () => ({
      chest: join(
        move(block(1.15, 1.0, 1.05, 'dark'), 0, 0, 0), move(block(1.2, 2.2, 1.3, 'armor', { top: { w: 3.2, d: 1.65 }, edge: 0.16 }), 0, 0.72, 0), move(block(1.5, 0.3, 1.0, 'dark'), 0, 2.8, 0),
        move(plate([[0, -1.0], [0.85, 0.62], [-0.85, 0.62]], 0.24, 'armor2', 0.16), 0, 1.9, 0.82), move(lamp(0.25), 0, 2.12, 0.96), move(turnZ(rod(0.13, 3.5, 6, 'accent'), 90), 0, 2.86, 0.35), move(ball(0.24, 8, 'accent'), 0, 2.86, 0.4),
      ),
      shoulder: [-1.75, 2.4, 0], neck: [0, 3.02, 0], back: [0, 1.9, -0.85], front: [0, 1.4, 0.8],
    }),
    // Beam waist: a balance, a weight at each end
    waist: () => ({
      waist: join(pelvis(1.6, 1.15), move(turnZ(rod(0.15, 3.6, 8, 'accent'), 90), 0, 0.5, 0.1), pair(join(bar([1.76, 0.5, 0.1], [1.76, 0.05, 0.1], 0.05, 5, 'steel'), move(lathe([[0.1, 0.2], [0.3, 0.1], [0.24, -0.4], [0.05, -0.6]], 8, 'armor2'), 1.76, -0.1, 0.1))), move(block(0.5, 0.95, 0.16, 'side'), 0, -0.68, 0.62)),
      hip: 0.9, front: [0, 0.4, 0.66],
    }),
    // Right pan, left pan
    armR: () => arm({ upper: 0.68, fore: 0.8, pad: pan(), cuff: move(hoop(0.5, 0.12, 10, 'accent'), 0, -0.3, 0) }),
    armL: () => left(arm({ upper: 0.68, fore: 0.8, pad: pan(), cuff: move(hoop(0.5, 0.12, 10, 'accent'), 0, -1.3, 0) })),
    // Plumb leg, counterweight leg
    legR: () => leg({ thigh: 0.9, calf: 0.92, bell: 0.66, knee: join(move(turnX(drum(0.42, 0.36, 10, 'armor2'), 90), 0, 0.05, 0.4), move(disc(0.2, 0.12, 8, 'accent'), 0, 0.05, 0.62)), foot: join(move(lathe([[0.86, 0], [0.86, 0.16], [0.4, 0.44]], 12, 'armor'), 0, 0, 0.12), move(hoop(0.8, 0.12, 12, 'accent'), 0, 0.16, 0.12)) }),
    legL: () => left(leg({ thigh: 0.9, calf: 0.92, bell: 0.66, knee: join(move(turnX(drum(0.42, 0.36, 10, 'side'), 90), 0, 0.05, 0.4), move(disc(0.2, 0.12, 8, 'accent'), 0, 0.05, 0.62)), more: move(chunk(0.5, 0.9, 0.7, 'steel', { edge: 0.12 }), -0.7, -2.9, -0.1), foot: join(move(lathe([[0.86, 0], [0.86, 0.16], [0.4, 0.44]], 12, 'armor'), 0, 0, 0.12), move(hoop(0.8, 0.12, 12, 'accent'), 0, 0.16, 0.12)) })),
  },

  Scorpio: {
    // Many-eyed mask
    head: () => ({
      head: join(move(rod(0.28, 0.5, 8, 'dark'), 0, 0.05, 0), move(loft([rect(0.62, 0.7, 0.14, 0, 0, 0.18), rect(1.2, 1.15, 0.26, 0.5), rect(1.05, 1.0, 0.24, 0.92, 0, -0.1), rect(0.5, 0.55, 0.12, 1.15, 0, -0.25)], 'armor'), 0, 0.14, 0), pair(horn([[0.24, 0.3, 0.55], [0.42, 0.02, 0.85], [0.2, -0.16, 1.05]], 0.16)), move(plate([[-0.1, 0], [0.1, 0], [0, 0.8]], 0.5, 'armor2', 0.1), 0, 1.0, -0.3)),
      sensor: pair(join(...[[0.17, 0.62, 0.13], [0.42, 0.72, 0.1], [0.18, 0.9, 0.08], [0.4, 0.95, 0.065]].map(([x, y, r]) => move(turnY(disc(r, 0.14, 6, 'eye'), x * 34), x, y, 0.62 - x * 0.16 - Math.max(0, y - 0.7) * 0.3)))),
      top: [0, 1.2, -0.3],
    }),
    // Chitin plate, in rings one over the other
    chest: () => ({
      chest: join(
        move(block(1.3, 1.0, 1.0, 'dark'), 0, 0, 0), [0, 1, 2, 3].map((i) => move(block(1.6 + i * 0.36, 0.7, 1.15 + i * 0.12, i % 2 ? 'armor' : 'armor2', { top: { w: 1.45 + i * 0.36, d: 1.0 + i * 0.12 }, edge: 0.1, cut: 0.4 }), 0, 0.6 + i * 0.55, 0)),
        move(lamp(0.24, 'accent'), 0, 1.9, 0.78), move(lamp(0.12), 0, 2.45, 0.8), pair(horn([[0.95, 2.7, -0.2], [1.35, 3.1, -0.35], [1.42, 3.6, -0.3]], 0.18)), pair(move(block(0.55, 0.1, 0.7, 'side', { edge: 0.02 }), 0.72, 2.9, 0.05)),
      ),
      shoulder: [-1.5, 2.3, 0], neck: [0, 2.95, 0.05], back: [0, 1.7, -0.72], front: [0, 1.3, 0.72],
    }),
    // Tail coil: up behind it and over
    waist: () => {
      const way = [[0, 0.1, -0.5], [0, -0.15, -1.3], [0, 0.35, -2.1], [0, 1.4, -2.6], [0, 2.7, -2.65], [0, 3.9, -2.25], [0, 4.75, -1.5], [0, 5.1, -0.7]];
      return {
        waist: join(
          pelvis(1.6, 1.05), tube(way, [0.24, 0.24, 0.22, 0.2, 0.18, 0.16, 0.14, 0.12], 6, 'dark'),
          way.slice(1).map(([x, y, z], i) => move(scale(ball(0.52 - i * 0.045, 7, i % 2 ? 'armor2' : 'armor'), 1, 0.86, 1), x, y, z)),
          horn([[0, 5.15, -0.5], [0, 5.05, 0.05], [0, 4.6, 0.35], [0, 4.1, 0.38]], 0.24), pair(move(turnZ(chunk(0.3, 0.95, 0.9, 'armor'), 16), 0.85, 0, 0)), move(block(0.4, 0.8, 0.14, 'side'), 0, -0.55, 0.56),
        ),
        hip: 0.82, front: [0, 0.2, 0.62],
      };
    },
    // Pincer arm; venom arm, its flask and its needle
    armR: () => arm({ upper: 0.56, fore: 0.78, pad: spikePad(), fist: pincer(1.05, 0.24, 'armor2'), cuff: move(hoop(0.48, 0.14, 8, 'accent'), 0, -1.4, 0) }),
    armL: () => left(arm({ upper: 0.56, fore: 0.66, pad: spikePad(), cuff: join(move(rod(0.24, 0.95, 8, 'slime'), -0.5, -0.7, 0), move(drum(0.3, 0.2, 8, 'steel'), -0.5, -0.18, 0), move(drum(0.3, 0.2, 8, 'steel'), -0.5, -1.22, 0), horn([[-0.5, -1.25, 0], [-0.5, -1.8, 0.02], [-0.44, -2.6, 0.06]], 0.12, 'steel')) })),
    // Skittering leg, burrowing leg
    legR: () => leg({ thigh: 0.76, calf: 0.72, knee: horn([[0, 0, 0.2], [0, 0.25, 0.7], [0, 0.75, 0.95]], 0.26, 'armor2'), foot: talon(), more: horn([[-0.35, -0.5, -0.1], [-0.95, -0.95, -0.4], [-1.15, -1.9, -0.5]], 0.17, 'armor2') }),
    legL: () => left(leg({ thigh: 0.76, calf: 0.72, knee: horn([[0, 0, 0.2], [0, 0.25, 0.7], [0, 0.75, 0.95]], 0.26, 'armor2'), foot: talon(), more: move(turnX(lathe([[0.42, 0], [0.36, -0.4], [0.02, -1.2]], 6, 'steel'), -8), -0.2, -2.7, 0.52) })),
  },

  Sagittarius: {
    // Hunter's hood, one long lens
    head: () => ({
      head: join(move(rod(0.26, 0.5, 8, 'dark'), 0, 0.05, 0), move(block(0.72, 0.95, 0.72, 'black', { edge: 0.08 }), 0, 0.2, 0.08), loft([rect(1.05, 0.95, 0.3, 0.1, 0, -0.18), rect(1.2, 1.15, 0.34, 0.75, 0, -0.12), rect(0.95, 1.2, 0.3, 1.3, 0, -0.1), rect(0.2, 0.3, 0.06, 1.75, 0, -0.75)], 'armor'), move(block(1.1, 0.2, 0.4, 'armor2', { edge: 0.05 }), 0, 1.05, 0.44)),
      sensor: join(move(disc(0.22, 0.55, 8, 'dark'), -0.14, 0.78, 0.62), move(disc(0.16, 0.12, 8, 'eye'), -0.14, 0.78, 0.9), move(disc(0.09, 0.14, 6, 'eye'), 0.22, 0.78, 0.5)),
      top: [0, 1.5, -0.2],
    }),
    // Quiver chest: its quiver over the left shoulder
    chest: () => ({
      chest: join(
        trunk(2.35, 1.55, 1.35), move(turnZ(chunk(0.34, 2.9, 0.16, 'armor2'), -38), 0, 1.85, 0.74), move(lamp(0.22), 0.42, 2.2, 0.76), pair(move(chunk(0.62, 0.62, 0.2, 'armor', { edge: 0.1 }), 0.66, 1.4, 0.68)),
        move(turnZ(join(drum(0.4, 1.9, 8, 'armor2'), move(hoop(0.42, 0.12, 8, 'accent'), 0, 0.9, 0), [[-0.16, 0.1], [0.14, 0.14], [0, -0.16]].map(([x, z]) => move(join(move(rod(0.05, 0.9, 5, 'steel'), 0, 0.35, 0), move(plate([[-0.16, 0], [0.16, 0], [0.16, 0.42], [0, 0.26], [-0.16, 0.42]], 0.05, 'side'), 0, 0.5, 0)), x, 0.95, z))), -24), 0.55, 2.3, -0.95),
      ),
      shoulder: [-1.45, 2.4, 0], neck: [0, 2.98, 0], back: [-0.35, 1.7, -0.75], front: [0, 1.2, 0.72],
    }),
    // Centaur waist: a barrel behind, on two hind legs of its own
    waist: () => ({
      waist: join(pelvis(1.55, 1.05), move(turnX(lathe([[0.42, 0], [0.62, 0.3], [0.62, 1.5], [0.36, 1.9]], 8, 'armor'), -90), 0, 0.2, -0.35), move(turnX(hoop(0.63, 0.12, 8, 'accent'), 90), 0, 0.2, -1.5), pair(join(tube([[0.5, 0.05, -1.7], [0.68, -1.5, -1.5], [0.68, -2.7, -2.2], [0.68, -4.0, -1.9]], [0.36, 0.26, 0.18, 0.14], 6, 'armor'), move(block(0.5, 0.42, 0.62, 'accent', { top: { w: 0.32, d: 0.36 }, edge: 0.05 }), 0.68, -4.4, -1.82))), tube([[0, 0.6, -2.1], [0, 0.3, -2.7], [0, -0.8, -2.9]], [0.12, 0.26, 0.04], 6, 'armor2'), move(block(0.42, 0.8, 0.14, 'side'), 0, -0.55, 0.56)),
      hip: 0.8, front: [0, 0.2, 0.62],
    }),
    // Drawing arm, with a winch; bow arm, with the bow
    armR: () => arm({ upper: 0.56, fore: 0.66, pad: join(dome(0.76, 'armor'), move(ball(0.2, 6, 'side'), -0.5, 0.6, 0)), cuff: join(move(turnZ(drum(0.4, 0.26, 10, 'armor2'), 90), -0.42, -0.35, 0), move(turnZ(drum(0.16, 0.34, 8, 'steel'), 90), -0.46, -0.35, 0)) }),
    armL: () => left(arm({ upper: 0.56, fore: 0.66, pad: join(dome(0.76, 'armor'), move(ball(0.2, 6, 'side'), -0.5, 0.6, 0)), cuff: join(tube(along(9, (t) => [-0.5 - 0.75 * Math.sin(Math.PI * t), 0.75 - 2.7 * t, 0]), [0.04, 0.09, 0.12, 0.14, 0.15, 0.14, 0.12, 0.09, 0.04], 5, 'accent'), bar([-0.5, 0.75, 0], [-0.5, -1.95, 0], 0.025, 4, 'glow'), bar([-0.2, -0.6, 0], [-1.2, -0.6, 0], 0.09, 5, 'dark')) })),
    legR: () => leg({ thigh: 0.86, calf: 0.76, knee: guard(0.64), foot: hoof(0.92, 'armor2') }),
    legL: () => left(leg({ thigh: 0.86, calf: 0.76, knee: guard(0.64, 'side'), foot: hoof(0.92, 'armor2') })),
  },

  Capricorn: {
    // Ibex horns, ringed, swept back; a beard
    head: () => {
      const way = along(9, (t) => [0.32 + 0.5 * t, 1.2 + 1.55 * Math.sin(t * 2.2), 0.15 - 2.1 * t]);
      return {
        head: join(skull(1.05, 1.15, 1.15), move(chunk(0.62, 0.62, 0.62, 'armor2', { edge: 0.1 }), 0, 0.5, 0.62), move(plate([[-0.22, 0], [0.22, 0], [0.06, -0.85], [-0.06, -0.85]], 0.16, 'accent', 0.2), 0, 0.26, 0.8), pair(join(horn(way, 0.27), way.slice(1, 6).map((p, i) => move(ball(0.3 - i * 0.03, 6, 'accent'), ...p))))),
        sensor: pair(move(chunk(0.28, 0.16, 0.12, 'eye', { edge: 0 }), 0.3, 0.98, 0.58)),
        top: [0, 1.4, 0.05],
      };
    },
    // Crag chest: split rock
    chest: () => ({
      chest: join(
        trunk(3.5, 2.4, 2.0), move(lamp(0.28), 0, 1.3, 0.98),
        pair(join(
          move(turnZ(turnY(block(1.15, 1.35, 0.7, 'armor', { top: { w: 0.5, d: 0.3, x: 0.12, z: -0.1 }, edge: 0, cut: 0.3 }), 14), -8), 0.78, 1.6, 0.82), move(turnY(block(0.8, 0.8, 0.6, 'armor2', { top: { w: 0.3, d: 0.2 }, edge: 0, cut: 0.2 }), -20), 1.35, 1.25, 0.7),
          move(turnZ(block(1.0, 1.1, 1.0, 'armor', { top: { w: 0.24, d: 0.3, x: 0.1 }, edge: 0, cut: 0.26 }), -16), 1.1, 2.6, -0.35), move(block(0.5, 0.12, 0.9, 'side', { edge: 0.02 }), 0.62, 2.86, 0.4),
        )),
      ),
      shoulder: [-1.98, 2.2, 0], neck: [0, 2.98, 0.15], back: [0, 1.7, -1.05], front: [0, 2.2, 1.2],
    }),
    // Fishtail waist
    waist: () => ({
      waist: join(pelvis(2.2, 1.5), tube([[0, 0.2, -0.6], [0, -0.5, -1.3], [0, -1.0, -2.1], [0, -0.8, -2.8]], [0.5, 0.42, 0.28, 0.16], 7, 'armor2'), move(turnX(plate([[0, -0.2], [0.35, 0.5], [1.15, 1.25], [0.35, 1.0], [0, 0.8], [-0.35, 1.0], [-1.15, 1.25], [-0.35, 0.5]], 0.16, 'armor', 0.14), -62), 0, -0.85, -2.6), pair(move(turnZ(chunk(0.5, 1.0, 1.3, 'armor', { edge: 0, cut: 0.3 }), 14), 1.14, 0, 0)), move(block(0.55, 0.95, 0.16, 'side'), 0, -0.65, 0.78)),
      hip: 1.05, front: [0, 0.2, 0.86],
    }),
    // Summit arm, with a pick; ledge arm, with a shelf of rock
    armR: () => arm({ upper: 0.86, fore: 1.05, pad: cragPad(), cuff: join(horn([[0, -0.3, -0.5], [0, -0.7, -1.1], [0, -1.6, -1.45]], 0.22), move(chunk(0.3, 1.1, 0.95, 'armor2', { edge: 0 }), -0.55, -0.75, 0)) }),
    armL: () => left(arm({ upper: 0.86, fore: 1.05, pad: cragPad(), cuff: join(move(turnZ(block(0.7, 1.3, 1.3, 'armor', { top: { w: 0.4, d: 0.8 }, edge: 0, cut: 0.34 }), 4), -0.62, -1.5, 0), move(chunk(0.34, 0.7, 0.8, 'armor2', { edge: 0 }), -0.78, -1.0, 0)) })),
    legR: () => leg({ thigh: 1.2, calf: 1.22, knee: move(block(1.0, 0.95, 0.6, 'armor2', { top: { w: 0.4, d: 0.2 }, edge: 0, cut: 0.24 }), 0, -0.4, 0.55), foot: join(hoof(1.3), pair(horn([[0.62, 0.35, 0.1], [0.95, 0.2, 0.2], [1.1, 0.02, 0.24]], 0.14, 'steel'))) }),
    legL: () => left(leg({ thigh: 1.2, calf: 1.22, knee: move(block(1.0, 0.95, 0.6, 'side', { top: { w: 0.4, d: 0.2 }, edge: 0, cut: 0.24 }), 0, -0.4, 0.55), foot: join(hoof(1.3), pair(horn([[0.62, 0.35, 0.1], [0.95, 0.2, 0.2], [1.1, 0.02, 0.24]], 0.14, 'steel'))) })),
  },

  Aquarius: {
    // Rain visor: a wide bowl of glass
    head: () => ({
      head: join(move(lathe([[0.72, 0], [0.96, 0.18], [0.98, 0.42]], 12, 'armor2'), 0, 0.0, 0), move(lathe([[1.02, 0], [1.04, 0.1], [0.96, 0.2]], 12, 'accent'), 0, 0.38, 0), move(lathe([[0.9, 0], [0.86, 0.42], [0.58, 0.78], [0.14, 0.92]], 12, 'glass'), 0, 0.52, 0), move(plate([[-0.12, 0], [0.12, 0], [0.12, 1.0], [-0.12, 1.0]], 1.4, 'armor2'), 0, 0.5, -0.32)),
      sensor: pair(move(turnY(chunk(0.36, 0.24, 0.12, 'eye', { edge: 0 }), 20), 0.32, 0.86, 0.78)),
      top: [0, 1.5, -0.1],
    }),
    // Urn chest
    chest: () => ({
      chest: join(
        move(scale(lathe([[0.62, 0], [0.7, 0.18], [1.0, 0.8], [1.3, 1.6], [1.28, 2.15], [0.86, 2.62], [0.72, 2.8], [0.92, 3.0]], 12, 'armor'), 1.42, 1, 1.0), 0, 0, 0), move(scale(hoop(1.3, 0.16, 12, 'armor2', 0.26), 1.42, 1, 1.0), 0, 1.75, 0),
        move(join(lamp(0.4), move(disc(0.2, 0.12, 8, 'accent'), 0, 0, 0.14)), 0, 1.5, 1.3), pair(tube([[1.2, 2.5, -0.5], [1.7, 3.05, -0.9], [1.25, 3.2, -1.2], [0.7, 2.6, -1.2]], 0.15, 6, 'dark')), pair(move(block(0.62, 0.12, 0.62, 'side', { edge: 0.02 }), 1.15, 2.5, 0.25)),
      ),
      shoulder: [-2.02, 2.1, 0], neck: [0, 2.95, 0.05], back: [0, 1.7, -1.35], front: [0, 2.2, 1.2],
    }),
    // Spillway waist: pipes running down
    waist: () => ({
      waist: join(pelvis(2.2, 1.55, { belt: 'armor' }), [-0.5, 0, 0.5].map((x) => join(tube([[x, 0.5, 0.8], [x, 0.2, 1.02], [x, -0.6, 0.9]], 0.18, 6, 'armor2'), move(rod(0.13, 0.06, 6, 'accent'), x, -0.62, 0.9))), pair(move(drum(0.42, 0.95, 10, 'armor'), 1.22, 0.1, 0)), pair(move(hoop(0.42, 0.12, 10, 'side'), 1.22, 0.42, 0))),
      hip: 1.05, front: [0, 0.4, 1.1],
    }),
    // Pouring arm: a nozzle; vessel arm: a jar
    armR: () => arm({ upper: 0.82, fore: 1.0, pad: tank(), cuff: join(move(rod(0.2, 1.7, 8, 'armor2'), -0.68, -0.95, 0), move(lathe([[0.2, 0], [0.34, -0.4], [0.26, -0.4]], 8, 'steel'), -0.68, -1.75, 0), tube([[-0.68, -0.1, 0], [-0.75, 0.35, -0.25], [-0.45, 0.6, -0.5]], 0.12, 6, 'dark')) }),
    armL: () => left(arm({ upper: 0.82, fore: 1.0, pad: tank(), cuff: join(move(lathe([[0.3, -1.7], [0.62, -1.3], [0.72, -0.75], [0.5, -0.25], [0.34, -0.1], [0.46, 0.08]], 10, 'armor'), -0.2, 0, 0), move(hoop(0.7, 0.12, 10, 'accent'), -0.2, -0.85, 0)) })),
    legR: () => leg({ thigh: 1.15, calf: 1.3, knee: join(move(turnZ(drum(0.56, 1.2, 10, 'armor2'), 90), 0, 0, 0.04)), foot: boot(1.4, 1.85), more: [0, 1, 2].map((i) => move(hoop(0.72, 0.13, 10, i === 1 ? 'accent' : 'armor2'), ANKLE[0], -2.75 - i * 0.42, 0)).reduce((a, b) => join(a, b)) }),
    legL: () => left(leg({ thigh: 1.15, calf: 1.3, knee: join(move(turnZ(drum(0.56, 1.2, 10, 'armor2'), 90), 0, 0, 0.04)), foot: boot(1.4, 1.85), more: [0, 1, 2].map((i) => move(hoop(0.72, 0.13, 10, i === 1 ? 'side' : 'armor2'), ANKLE[0], -2.75 - i * 0.42, 0)).reduce((a, b) => join(a, b)) })),
  },

  Pisces: {
    // Gill mask
    head: () => ({
      head: join(
        move(rod(0.3, 0.5, 8, 'dark'), 0, 0.05, 0), move(loft([rect(0.66, 0.8, 0.2, 0, 0, 0.12), rect(1.02, 1.2, 0.3, 0.5), rect(0.9, 1.15, 0.28, 0.95, 0, -0.08), rect(0.4, 0.7, 0.12, 1.25, 0, -0.2)], 'armor'), 0, 0.15, 0),
        move(turnY(plate([[-0.7, 0], [0.62, 0], [0.1, 0.5], [-0.5, 1.15], [-0.95, 1.2]], 0.12, 'accent', 0.12), 90), 0, 1.2, -0.1), pair(join(...[0, 1, 2].map((i) => move(turnY(chunk(0.1, 0.62 - i * 0.08, 0.2, 'armor2', { edge: 0.03 }), 24), 0.54, 0.62, 0.18 - i * 0.24)), move(turnY(plate([[0, -0.25], [0.9, 0.1], [1.05, 0.6], [0.5, 0.42], [0, 0.35]], 0.09, 'accent', 0.12), 40), 0.46, 0.75, -0.35))),
      ),
      sensor: pair(move(turnY(disc(0.2, 0.14, 8, 'eye'), 26), 0.34, 0.86, 0.54)),
      top: [0, 1.42, -0.2],
    }),
    // Scale chest, row over row
    chest: () => ({
      chest: join(
        trunk(2.85, 1.85, 1.6, { paint: 'armor2' }), [0, 1, 2, 3].map((row) => range(4 + (row % 2)).map((i) => {
          const n = 4 + (row % 2);
          const x = (i - (n - 1) / 2) * 0.56;
          return move(turnX(turnY(plate([[0, -0.42], [0.3, -0.12], [0.3, 0.32], [-0.3, 0.32], [-0.3, -0.12]], 0.12, row % 2 ? 'armor' : 'armor2', 0.14), x * 14), 14), x, 1.1 + row * 0.44, 0.86 - Math.abs(x) * 0.12);
        })), move(lamp(0.24), 0, 2.78, 0.62), pair(move(turnZ(plate([[0, 0], [0.5, 0.15], [1.25, 1.35], [0.45, 0.95]], 0.1, 'accent', 0.14), 4), 0.55, 2.2, -0.8)), pair(move(block(0.6, 0.12, 0.9, 'side', { edge: 0.02 }), 1.0, 2.88, 0)),
      ),
      shoulder: [-1.66, 2.3, 0], neck: [0, 3.0, 0], back: [0, 1.6, -0.88], front: [0, 1.9, 1.0],
    }),
    // Ribbon waist: they trail behind it
    waist: () => ({
      waist: join(pelvis(1.8, 1.2), pair(join(...[[1.0, 0.95, 'accent'], [0.55, 1.25, 'armor']].map(([x, l, paint]) => tube([[x * 0.8, 0.4, -0.35], [x * 1.25, 0.1, -1.1], [x * 1.2, -0.7, -1.7 * l], [x * 1.7, -1.1, -2.4 * l], [x * 1.5, -1.9, -2.9 * l]], [0.16, 0.3, 0.32, 0.26, 0.04], 6, paint, 0.22)))), pair(move(turnZ(plate([[-0.3, 0.45], [0.3, 0.45], [0.4, -0.6], [0, -1.05], [-0.36, -0.5]], 0.16, 'armor', 0.14), 10), 0.86, 0.05, 0.42)), move(block(0.42, 0.9, 0.14, 'side'), 0, -0.62, 0.64)),
      hip: 0.92, front: [0, 0.2, 0.7],
    }),
    armR: () => arm({ upper: 0.68, fore: 0.8, pad: finPad(), cuff: move(turnY(plate([[0, 0.45], [0.75, 0.0], [1.0, -0.8], [0.5, -0.75], [0.55, -1.35], [0, -1.5]], 0.1, 'accent', 0.1), 90), 0, 0, -0.3) }),
    armL: () => left(arm({ upper: 0.68, fore: 0.8, pad: finPad(), cuff: move(plate([[0, 0.45], [-0.75, 0.2], [-1.05, -0.5], [-0.62, -0.6], [-0.7, -1.2], [0, -1.5]], 0.1, 'accent', 0.1), -0.3, 0, 0) })),
    // Upstream fluke, downstream fluke
    legR: () => leg({ thigh: 0.96, calf: 0.94, knee: guard(0.8), foot: flipper(), more: move(turnY(plate([[0, 0], [0.85, -0.5], [0.6, -0.9], [0, -1.1]], 0.1, 'accent', 0.1), 90), -0.2, -2.45, -0.4) }),
    legL: () => left(leg({ thigh: 0.96, calf: 0.94, knee: guard(0.8, 'side'), foot: flipper(), more: move(turnY(plate([[0, 0], [0.85, -0.5], [0.6, -0.9], [0, -1.1]], 0.1, 'accent', 0.1), 90), -0.2, -2.45, -0.4) })),
  },
});

// ---------------------------------------------------------------- Pieces of one set or two
// Functions, so they may stand below what uses them.

function boneArm() {
  return {
    arm: join(ball(0.34, 8, 'joint'), bar([0, 0, 0], ELBOW, 0.14, 6, 'steel'), bar([-0.2, 0.2, -0.15], [ELBOW[0] - 0.12, ELBOW[1], -0.15], 0.07, 5, 'armor'), move(ball(0.26, 8, 'joint'), ...ELBOW), fromElbow(join(move(rod(0.13, FOREARM, 6, 'steel'), 0, -FOREARM / 2, 0), move(rod(0.08, FOREARM * 0.8, 5, 'armor'), -0.2, -FOREARM / 2, 0)))),
    hand: fromElbow(move(knuckles(0.5), 0, -FOREARM, 0)), grip: GRIP,
  };
}
function boneLeg() {
  return {
    leg: join(ball(0.36, 8, 'joint'), bar([0, 0, 0], KNEE, 0.17, 6, 'steel'), bar([-0.2, 0, -0.2], [KNEE[0] - 0.14, KNEE[1], -0.12], 0.08, 5, 'armor'), move(ball(0.3, 8, 'joint'), ...KNEE), bar(KNEE, ANKLE, 0.15, 6, 'steel'), bar([KNEE[0], KNEE[1], -0.2], [ANKLE[0], ANKLE[1], -0.24], 0.08, 5, 'armor')),
    foot: join(move(ball(0.24, 8, 'joint'), ANKLE[0], ANKLE[1], 0), move(join(move(block(0.7, 0.18, 1.35, 'armor2'), 0, 0, 0.15), move(block(0.34, 0.42, 0.5, 'joint'), 0, 0.12, -0.05)), ANKLE[0], GROUND, 0)),
  };
}
/** Wool round a thigh. */
function fleece() {
  return join(...range(6).map((i) => move(scale(ball(0.36, 6, 'armor'), 1, 0.8, 1), -0.12 + Math.cos(i * 1.05) * 0.48, -0.75 - (i % 2) * 0.3, Math.sin(i * 1.05) * 0.5)));
}
function twinDisc(paint, rim) {
  return join(move(turnZ(drum(0.66, 0.4, 12, paint), 90), -0.62, 0.05, 0), move(turnZ(hoop(0.6, 0.12, 12, rim), 90), -0.84, 0.05, 0), move(turnZ(drum(0.2, 0.2, 8, 'accent'), 90), -0.86, 0.05, 0));
}
/** Small crab's legs at its hip, bent out. */
function sideLegs() {
  return join(...[0.35, -0.35].map((z) => horn([[-0.5, -0.5, z], [-1.15, -0.35, z * 1.6], [-1.45, -1.1, z * 2.0], [-1.4, -2.0, z * 2.2]], 0.2, 'armor')));
}
function crabFoot(w) {
  return join(move(block(w, 0.5, w * 1.15, 'armor', { top: { w: w * 0.6, d: w * 0.5, z: -0.1 }, edge: 0.1 }), 0, 0, 0.1), [-1, 1].map((s) => horn([[s * w * 0.3, 0.26, w * 0.55], [s * w * 0.42, 0.2, w * 0.95], [s * w * 0.3, 0.02, w * 1.15]], 0.18)));
}
/** A fist with claws. */
function pawHand(w) {
  return join(move(rod(w * 0.32, 0.2, 8, 'joint'), 0, -0.02, 0), move(chunk(w, 0.5, w * 0.95, 'armor', { edge: 0.1 }), 0, -0.3, 0), [-1, 0, 1].map((i) => horn([[i * w * 0.3, -0.42, w * 0.4], [i * w * 0.32, -0.72, w * 0.55], [i * w * 0.32, -1.0, w * 0.42]], 0.1)));
}
/** An ear of wheat `h` high. */
function wheat(h) {
  return join(move(rod(0.035, h * 0.6, 4, 'accent'), 0, h * 0.3, 0), [0, 1, 2].map((i) => [-1, 1].map((s) => move(turnZ(scale(ball(0.12, 5, 'accent'), 0.7, 1.5, 0.7), -s * 24), s * 0.08, h * (0.5 + i * 0.17), 0))), move(scale(ball(0.1, 5, 'accent'), 0.7, 1.8, 0.7), 0, h, 0));
}
function leafPad() {
  return join(...[0, 1, 2].map((i) => move(turnZ(turnY(plate([[0, 0.55], [0.5, 0.1], [0.36, -0.7], [0, -1.15], [-0.36, -0.7], [-0.5, 0.1]], 0.14, i === 0 ? 'side' : i === 1 ? 'armor2' : 'armor', 0.16), 90), 16 + i * 14), -0.42 - i * 0.14, 0.2 - i * 0.05, 0)));
}
/** A foot on a heel. */
function heel(w) {
  return join(move(block(w, 0.18, 1.0, 'armor', { edge: 0.05 }), 0, 0, 0.45), move(block(w * 0.9, 0.44, 0.95, 'armor', { top: { w: w * 0.6, d: 0.42, z: -0.32 }, edge: 0.04 }), 0, 0.14, 0.3), move(block(0.2, 0.42, 0.24, 'accent', { top: { w: 0.34, d: 0.4 }, edge: 0.02 }), 0, 0, -0.4));
}
/** The pan of a pair of scales over a shoulder, hung from its rim. */
function pan() {
  return join(move(lathe([[0.3, -0.36], [0.95, 0.05], [1.0, 0.16], [0.9, 0.16], [0.3, -0.12]], 14, 'armor'), -0.55, 0.42, 0), move(hoop(0.98, 0.1, 14, 'accent'), -0.55, 0.58, 0), move(drum(0.3, 0.18, 10, 'side'), -0.55, 0.36, 0), [0, 1, 2].map((i) => bar([-0.55 + Math.cos(i * 2.09) * 0.95, 0.6, Math.sin(i * 2.09) * 0.95], [-0.55, 1.4, 0], 0.03, 4, 'steel')), move(ball(0.12, 6, 'accent'), -0.55, 1.42, 0));
}
function spikePad() {
  return join(move(scale(ball(0.72, 7, 'armor'), 1, 0.82, 1), -0.45, 0.1, 0), move(scale(ball(0.5, 7, 'armor2'), 1, 0.7, 1), -0.62, 0.42, 0), horn([[-0.85, 0.4, 0], [-1.3, 0.75, -0.1], [-1.45, 1.3, -0.15]], 0.2), move(chunk(0.42, 0.12, 0.42, 'side', { edge: 0.02 }), -0.55, 0.76, 0.05));
}
/** A foot of three spikes. */
function talon() {
  return join(move(ball(0.34, 7, 'armor2'), 0, 0.42, 0), [-34, 0, 34, 180].map((a) => turnY(horn([[0, 0.42, 0.1], [0, 0.46, 0.6], [0, 0.02, a === 180 ? 0.8 : 1.15]], 0.22, 'armor'), a)));
}
/** Rocks on a shoulder. */
function cragPad() {
  return join(move(turnZ(block(1.5, 1.2, 1.7, 'armor', { top: { w: 0.7, d: 0.9, x: 0.15 }, edge: 0, cut: 0.42 }), 6), -0.55, -0.45, 0), move(turnY(block(0.8, 1.0, 0.8, 'armor2', { top: { w: 0.2, d: 0.3 }, edge: 0, cut: 0.22 }), 25), -0.85, 0.2, 0.35), move(turnY(block(0.7, 0.8, 0.7, 'armor', { top: { w: 0.2, d: 0.2 }, edge: 0, cut: 0.2 }), -15), -0.7, 0.3, -0.45), move(chunk(0.12, 0.42, 0.9, 'side', { edge: 0.02 }), -1.2, -0.05, 0));
}
function tank() {
  return join(move(turnX(lathe([[0.3, -0.95], [0.66, -0.7], [0.7, 0.7], [0.3, 0.95]], 10, 'armor'), 90), -0.6, 0.15, 0), [0.5, -0.5].map((z) => move(turnX(hoop(0.7, 0.13, 10, z > 0 ? 'side' : 'armor2'), 90), -0.6, 0.15, z)), move(disc(0.24, 0.14, 8, 'accent'), -0.6, 0.15, 0.96));
}
function finPad() {
  return join(dome(0.84, 'armor'), [0, 1, 2].map((i) => move(turnZ(turnY(plate([[-0.4, 0], [0.45, 0], [0.1, 0.55], [-0.5, 1.0 - i * 0.2]], 0.08, 'accent', 0.12), 90), 28 + i * 24), -0.72 - i * 0.12, 0.5 - i * 0.22, 0.0)), move(ball(0.2, 6, 'side'), -0.45, 0.68, 0.1));
}
/** A foot that spreads like a fish's tail. */
function flipper() {
  return join(move(block(0.8, 0.46, 1.0, 'armor', { top: { w: 0.5, d: 0.46, z: -0.14 }, edge: 0.06 }), 0, 0, 0), move(turnX(plate(symmetric([[0, 0], [0.36, 0], [0.82, 1.35], [0.3, 1.1]]), 0.14, 'accent', 0.1), 90), 0, 0.09, 0.32), move(block(0.7, 0.16, 0.8, 'armor2', { edge: 0.03 }), 0, 0.08, 0.5));
}
