// How a robot of the duel stands and moves. A pose is numbers by name (REST has them all): angles in degrees, places in metres,
// from where the robot has its home, facing +z. Its feet are put where the pose says and its legs find their own way there, so it
// stands on the floor whatever the rest of it does. A move is poses in time; between two of them each number goes smoothly.
// These are the moves of one with a hammer, and what all robots do alike; styles.js fits them to each robot and its weapon.

import * as T from '../vendor/three.js';

/**
 * The numbers of a pose. `x`, `y`, `z`: how far the hips are from where they stand; `hips`, `trunk`, `head`, `armR`, `armL`: three turns each,
 * X (over forwards), Y (round, to its left) and Z (over to its right); `elbowR`, `wristR`...: bends; `footR`...: X, Y, Z its place (Y: lifted) , `P` its pitch
 * (toes down) and `A` its turn outwards; `hold`: how firmly its left hand is on its weapon, 0 to 1; `gunX`, `gunY`: how a weapon on its shoulder is turned;
 * `tailX`, `tailY`: its tail, over forwards and to its left.
 */
export const REST = Object.freeze({
  x: 0, y: 0, z: 0, hipsX: 0, hipsY: 0, hipsZ: 0, trunkX: 0, trunkY: 0, trunkZ: 0, headX: 0, headY: 0, headZ: 0,
  armRX: 0, armRY: 0, armRZ: 0, elbowR: 0, twistR: 0, wristR: 0, wristRY: 0, wristRZ: 0,
  armLX: 0, armLY: 0, armLZ: 0, elbowL: 0, twistL: 0, wristL: 0, wristLY: 0, wristLZ: 0,
  footRX: -1.24, footRY: 0, footRZ: 0, footRP: 0, footRA: 0, footLX: 1.24, footLY: 0, footLZ: 0, footLP: 0, footLA: 0,
  hold: 0, gunX: 0, gunY: 0, tailX: 0, tailY: 0,
});
export const CHANNELS = Object.freeze(Object.keys(REST));

export const pose = (base, more = {}) => Object.freeze({ ...base, ...more });

/** Ready to fight: left foot and anvil arm forward, the maul up behind them. */
export const GUARD = pose(REST, {
  y: -0.34, z: 0.05, hipsY: -16, hipsX: 3, trunkY: -8, trunkX: 9, headY: 22, headX: -8,
  armRX: -14, armRZ: -16, elbowR: -72, wristR: 6, armLX: -34, armLZ: 14, armLY: -14, elbowL: -76, twistL: 12,
  footRX: -1.55, footRZ: -0.85, footRA: 26, footLX: 1.4, footLZ: 0.85, footLA: 6,
});
/** Behind its anvil, with all it has. */
export const BEHIND = pose(GUARD, {
  y: -0.6, z: -0.15, hipsY: -26, trunkY: -20, trunkX: 15, headY: 38, headX: 0, armLX: -84, armLY: -34, armLZ: 4, elbowL: -72, twistL: 20, armRX: -4, armRZ: -22, elbowR: -88, footRZ: -1.15, footLZ: 0.95,
});
/** Out on its feet. */
export const DAZED = pose(GUARD, {
  y: -0.62, trunkX: 24, trunkZ: 6, headX: 26, headY: 6, headZ: 8, armRX: -16, elbowR: -22, wristR: 26, armRZ: -10, armLX: -20, armLZ: 9, elbowL: -26, twistL: 0, hipsX: 6,
});
/** Down on one knee over its maul, dark. */
export const FALLEN = pose(REST, {
  y: -2.2, z: 0.4, hipsX: 16, hipsY: -8, trunkX: 34, trunkZ: 6, trunkY: 0, headX: 36, headZ: 8, headY: 4, armRX: -62, armRZ: -12, elbowR: -22, wristR: 34, armLX: -44, armLZ: 14, elbowL: -16,
  footRX: -1.3, footRZ: -2.0, footRP: 55, footRA: 4, footLX: 1.55, footLZ: 1.15, footLA: 14,
});

const LOADED = { hipsY: -36, trunkY: -30, trunkX: -8, trunkZ: -5, headY: 56, headX: -2, armRX: -168, armRZ: -14, elbowR: -62, wristR: -14, armLX: -52, armLZ: 20, elbowL: -48 };

/**
 * The moves: { time, keys: [[when, the pose then, how it gets there, as]], lands, burn }. `lands`: when the blow does; `burn`: from when to when the
 * maul's rockets do. 'in' starts slowly, 'out' ends slowly, 'both' does both, 'even' neither. `as`: SAME if every robot takes just that pose; the
 * others are taken from its own stance (styles.js).
 */
export const SAME = true;

export const MOVES = Object.freeze({
  // Down on its head and shoulders.
  high: {
    lands: 1.52, burn: [1.18, 1.6], time: 3.1, steps: [0.78, 2.7], keys: [
      [0.42, pose(GUARD, { ...LOADED, z: 0.55, y: -0.2, footLZ: 1.7, footLY: 0.62, footLP: -14, armRX: -120, trunkY: -22 }), 'both'],
      [0.78, pose(GUARD, { ...LOADED, z: 1.25, y: -0.42, footLZ: 2.55 }), 'both'],
      [1.18, pose(GUARD, { ...LOADED, z: 1.4, y: -0.36, footLZ: 2.55, armRX: -176, trunkX: -13, trunkY: -34 }), 'out'],
      [1.52, pose(GUARD, { z: 1.9, y: -0.72, hipsY: 10, hipsX: 8, trunkY: -4, trunkX: 18, headY: -4, headX: -26, armRX: -98, armRZ: 4, armRY: 8, elbowR: -10, wristR: 74, armLX: 14, armLZ: 34, elbowL: -40, footLZ: 2.55, footRZ: -0.5, footRP: 26, footRY: 0.16 }), 'in'],
      [1.72, pose(GUARD, { z: 1.95, y: -0.8, hipsY: 12, hipsX: 9, trunkY: 0, trunkX: 22, headY: -8, headX: -26, armRX: -92, armRZ: 6, armRY: 8, elbowR: -14, wristR: 70, armLX: 16, armLZ: 36, elbowL: -42, footLZ: 2.55, footRZ: -0.5, footRP: 26, footRY: 0.16 }), 'out'],
      [2.3, pose(GUARD, { z: 1.2, y: -0.4, footLZ: 1.7, footLY: 0.42, trunkY: 2, trunkX: 12, armRX: -46, elbowR: -56, wristR: 26 }), 'both'],
      [2.7, pose(GUARD, { z: 0.3 }), 'both'],
      [3.1, GUARD, 'out'],
    ],
  },
  // Round from the side, at the height of its waist and arms.
  side: {
    lands: 1.46, burn: [1.12, 1.62], time: 3.0, steps: [0.74, 2.6], keys: [
      [0.4, pose(GUARD, { z: 0.6, y: -0.24, hipsY: -30, trunkY: -26, headY: 50, armRX: -52, armRZ: -58, elbowR: -48, wristR: 20, footLZ: 1.7, footLY: 0.55, footLP: -12, armLX: -48 }), 'both'],
      [0.74, pose(GUARD, { z: 1.25, y: -0.5, hipsY: -42, trunkY: -40, headY: 72, trunkX: 6, armRX: -62, armRZ: -82, armRY: -22, elbowR: -34, twistR: -60, wristR: 34, footLZ: 2.5, armLX: -58, armLZ: 22 }), 'both'],
      [1.12, pose(GUARD, { z: 1.35, y: -0.52, hipsY: -46, trunkY: -48, headY: 78, trunkX: 4, armRX: -62, armRZ: -88, armRY: -28, elbowR: -34, twistR: -80, wristR: 36, footLZ: 2.5, armLX: -58, armLZ: 24 }), 'out'],
      [1.46, pose(GUARD, { z: 1.8, y: -0.75, hipsY: 16, trunkY: 4, headY: -16, trunkX: 11, trunkZ: 5, armRX: -76, armRZ: -30, armRY: 14, elbowR: -10, twistR: -80, wristR: 70, footLZ: 2.5, footRP: 24, footRY: 0.15, footRZ: -0.45, armLX: 18, armLZ: 40, elbowL: -40 }), 'in'],
      [1.74, pose(GUARD, { z: 1.85, y: -0.75, hipsY: 22, trunkY: 18, headY: -34, trunkX: 11, trunkZ: 6, armRX: -72, armRZ: -10, armRY: 30, elbowR: -16, twistR: -80, wristR: 66, footLZ: 2.5, footRP: 28, footRY: 0.18, footRZ: -0.45, armLX: 22, armLZ: 44, elbowL: -44 }), 'out'],
      [2.25, pose(GUARD, { z: 1.1, y: -0.4, footLZ: 1.7, footLY: 0.4, trunkY: 10, armRX: -42, elbowR: -52, wristR: 26 }), 'both'],
      [2.6, pose(GUARD, { z: 0.3 }), 'both'],
      [3.0, GUARD, 'out'],
    ],
  },
  // Low, at the legs.
  low: {
    lands: 1.5, burn: [1.16, 1.6], time: 3.1, steps: [0.76, 2.7], keys: [
      [0.4, pose(GUARD, { ...LOADED, z: 0.6, y: -0.3, footLZ: 1.7, footLY: 0.55, footLP: -12, armRX: -100, trunkY: -22 }), 'both'],
      [0.76, pose(GUARD, { ...LOADED, z: 1.3, y: -0.55, footLZ: 2.6, armRX: -138, armRZ: -34, trunkX: 4 }), 'both'],
      [1.16, pose(GUARD, { ...LOADED, z: 1.4, y: -0.55, footLZ: 2.6, armRX: -146, armRZ: -36, trunkX: 2, trunkY: -36 }), 'out'],
      [1.5, pose(GUARD, { z: 2.0, y: -1.5, hipsY: 12, hipsX: 14, trunkY: 0, trunkX: 32, headY: -8, headX: -34, armRX: -74, armRZ: 0, armRY: 6, elbowR: -8, wristR: 58, armLX: 22, armLZ: 40, elbowL: -40, footLZ: 2.6, footRP: 34, footRY: 0.24, footRZ: -0.35 }), 'in'],
      [1.74, pose(GUARD, { z: 2.04, y: -1.55, hipsY: 14, hipsX: 14, trunkY: 4, trunkX: 35, headY: -12, headX: -34, armRX: -70, armRZ: 2, armRY: 8, elbowR: -10, wristR: 56, armLX: 24, armLZ: 42, elbowL: -40, footLZ: 2.6, footRP: 34, footRY: 0.24, footRZ: -0.35 }), 'out'],
      [2.3, pose(GUARD, { z: 1.1, y: -0.5, footLZ: 1.7, footLY: 0.4, trunkX: 16, armRX: -46, elbowR: -56, wristR: 26 }), 'both'],
      [2.7, pose(GUARD, { z: 0.3 }), 'both'],
      [3.1, GUARD, 'out'],
    ],
  },
  // Without its maul: head down, and at it with the horns.
  charge: {
    lands: 1.6, time: 3.4, steps: [0.55, 0.95, 1.35, 2.4, 2.9], keys: [
      [0.3, pose(GUARD, { y: -0.75, z: -0.5, trunkX: 24, headX: -10, headY: 10, hipsY: 0, trunkY: 0 }), 'both'],
      [0.55, pose(GUARD, { y: -0.55, z: 0.8, trunkX: 30, headX: 4, headY: 0, hipsY: 0, trunkY: 0, footRZ: 1.4, footLZ: 0.85, armLX: 10, armRX: -40 }), 'in'],
      [0.95, pose(GUARD, { y: -0.6, z: 2.3, trunkX: 34, headX: 8, headY: 0, hipsY: 0, trunkY: 0, footRZ: 1.4, footLZ: 3.1, armLX: -40, armRX: 10 }), 'even'],
      [1.35, pose(GUARD, { y: -0.65, z: 4.0, trunkX: 38, headX: 10, headY: 0, hipsY: 0, trunkY: 0, footRZ: 4.4, footLZ: 3.1, armLX: 14, armRX: -30 }), 'even'],
      [1.6, pose(GUARD, { y: -0.6, z: 5.0, trunkX: 40, headX: 12, headY: 0, hipsY: 0, trunkY: 0, footRZ: 4.4, footLZ: 4.0, armLX: 26, armLZ: 30, armRX: 24, armRZ: -30, footLP: 24, footLY: 0.1 }), 'even'],
      [1.85, pose(GUARD, { y: -0.4, z: 4.8, trunkX: 16, headX: -26, headY: 0, hipsY: 0, trunkY: 0, footRZ: 4.4, footLZ: 3.6, armLX: 10, armLZ: 30, armRX: 10, armRZ: -30 }), 'out'],
      [2.4, pose(GUARD, { y: -0.4, z: 2.8, footRZ: 1.6, footLZ: 3.6 }), 'both'],
      [2.9, pose(GUARD, { z: 0.8, footRZ: -0.6, footLZ: 1.8 }), 'both'],
      [3.4, GUARD, 'both'],
    ],
  },
  // Struck: the harder, the further it goes.
  flinch: { time: 0.95, keys: [[0.1, pose(GUARD, { z: -0.35, y: -0.5, trunkX: -8, trunkY: 10, headX: -20, headY: 4, armLX: -18, armRX: 4 }), 'out'], [0.95, GUARD, 'both']] },
  stagger: {
    time: 1.9, steps: [0.5, 1.5], keys: [
      [0.12, pose(GUARD, { z: -0.6, y: -0.35, trunkX: -26, trunkY: 18, trunkZ: 6, headX: -28, headY: 0, headZ: 12, armLX: -58, armLZ: 44, elbowL: -34, armRX: -30, armRZ: -40, elbowR: -46, footLP: -10, footLY: 0.12 }), 'out'],
      [0.5, pose(GUARD, { z: -1.35, y: -0.85, trunkX: -4, trunkY: 8, headX: 8, headY: 12, armLX: -40, armLZ: 34, elbowL: -44, armRX: -4, armRZ: -34, elbowR: -44, footRZ: -2.45, footLZ: 0.6 }), 'out'],
      [0.95, pose(GUARD, { z: -1.2, y: -0.95, trunkX: 20, trunkY: 0, headX: 16, footRZ: -2.45, footLZ: 0.6 }), 'both'],
      [1.35, pose(GUARD, { z: -0.6, y: -0.4, footRZ: -1.6, footRY: 0.35, footLZ: 0.6 }), 'both'],
      [1.9, GUARD, 'both'],
    ],
  },
  buckle: {
    time: 1.9, steps: [], keys: [
      [0.14, pose(GUARD, { y: -1.35, z: 0.2, trunkX: 28, trunkZ: -12, headX: -14, armLX: -54, armLZ: 30, elbowL: -40, armRX: -30, armRZ: -34, elbowR: -40, footLZ: 0.4, footLP: 12 }), 'out'],
      [0.6, pose(GUARD, { y: -1.7, z: 0.25, trunkX: 34, trunkZ: -14, headX: 4, armLX: -60, armLZ: 22, elbowL: -30, armRX: -26, armRZ: -26, elbowR: -42, footLZ: 0.4, footLP: 16, footLY: 0.05 }), 'out'],
      [1.2, pose(GUARD, { y: -0.9, trunkX: 18, trunkZ: -4, footLZ: 0.6 }), 'both'],
      [1.9, GUARD, 'both'],
    ],
  },
  // Not struck: the blow meets the anvil, or nothing.
  block: { time: 1.5, keys: [[0.22, pose(BEHIND, { z: -0.1 }), 'out'], [0.34, pose(BEHIND, { z: -0.75, y: -0.8, trunkX: 2, armLX: -74, elbowL: -88 }), 'out'], [0.8, pose(BEHIND, { z: -0.6 }), 'both'], [1.5, GUARD, 'both']], early: 0.24 },
  dodge: {
    time: 1.5, early: 0.34, steps: [0.36, 1.3], keys: [
      [0.36, pose(GUARD, { x: 0.95, z: -1.0, y: -0.75, trunkX: -6, trunkZ: -20, trunkY: 22, headX: -4, headZ: 10, armLX: -46, armLZ: 36, armRZ: -34, footLX: 2.3, footLZ: 0.2, footRZ: -1.5, footRX: -1.0 }), 'out'],
      [0.75, pose(GUARD, { x: 0.9, z: -0.95, y: -0.7, trunkX: 2, trunkZ: -15, trunkY: 14, footLX: 2.3, footLZ: 0.2, footRZ: -1.5, footRX: -1.0 }), 'both'],
      [1.1, pose(GUARD, { x: 0.3, z: -0.4, y: -0.4, footLX: 1.9, footLY: 0.3, footLZ: 0.5, footRZ: -1.2 }), 'both'],
      [1.5, GUARD, 'both'],
    ],
  },
  brace: { time: 0.6, keys: [[0.45, BEHIND, 'both'], [0.6, BEHIND, 'even']] },
  fall: {
    time: 3.4, stays: true, steps: [0.55, 1.4], keys: [
      [0.14, pose(GUARD, { z: -0.7, y: -0.3, trunkX: -30, trunkY: 20, trunkZ: 8, headX: -34, headZ: 16, armLX: -70, armLZ: 50, elbowL: -30, armRX: -40, armRZ: -50, elbowR: -36, footLP: -14, footLY: 0.16 }), 'out'],
      [0.6, pose(GUARD, { z: -1.0, y: -0.7, trunkX: -8, trunkY: 10, headX: 0, armLX: -30, armLZ: 30, elbowL: -30, armRX: -10, armRZ: -26, elbowR: -34, footRZ: -1.9, footLZ: 0.4 }), 'both'],
      [1.05, pose(FALLEN, { y: -1.2, z: -0.5, trunkX: 10, headX: 22, armRX: -30, armLX: -14, footRZ: -2.0, footRP: 30, footLZ: 0.5 }), 'both', SAME],
      [1.4, pose(FALLEN, { y: -2.3, z: -0.5, trunkX: 12, headX: 6, armRX: -50, armLX: -24, footRZ: -2.9, footLZ: 0.25 }), 'in', SAME],
      [1.6, pose(FALLEN, { y: -2.12, z: -0.5, trunkX: 20, footRZ: -2.9, footLZ: 0.25 }), 'out', SAME],
      [2.2, pose(FALLEN, { z: -0.5, trunkX: 39, headX: 42, footRZ: -2.9, footLZ: 0.25 }), 'in', SAME],
      [2.6, pose(FALLEN, { z: -0.5, trunkX: 32, footRZ: -2.9, footLZ: 0.25 }), 'out', SAME],
      [3.4, pose(FALLEN, { z: -0.5, footRZ: -2.9, footLZ: 0.25 }), 'both', SAME],
    ],
  },
  cheer: {
    time: 3.6, steps: [], keys: [
      [0.7, pose(GUARD, { y: -0.7, trunkX: 26, headX: 14, headY: 10, armRX: -20, elbowR: -60, armLX: -20, elbowL: -100, footLZ: 0.5, footRZ: -0.4 }), 'both'],
      [1.35, pose(GUARD, { y: 0.02, trunkX: -12, trunkY: 4, hipsY: -4, headX: -26, headY: 0, armRX: -172, armRZ: -16, elbowR: -10, wristR: 10, armLX: -30, armLZ: 42, elbowL: -100, footLZ: 0.5, footRZ: -0.4 }), 'both', SAME],
      [2.7, pose(GUARD, { y: 0, trunkX: -15, trunkY: -4, hipsY: -4, headX: -30, headY: 4, armRX: -176, armRZ: -18, elbowR: -6, wristR: 8, armLX: -30, armLZ: 44, elbowL: -104, footLZ: 0.5, footRZ: -0.4 }), 'both', SAME],
      [3.6, GUARD, 'both'],
    ],
  },
});

const EASE = {
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  both: (t) => t * t * (3 - 2 * t),
  even: (t) => t,
};

/** The move `move` at the time `t`, begun from the pose `from`, into `out`. */
export function during(move, from, t, out = {}) {
  let [before, start] = [from, 0];
  for (const [when, to, how] of move.keys) {
    if (t <= when) {
      const k = EASE[how](when === start ? 1 : Math.max(0, (t - start) / (when - start)));
      for (const c of CHANNELS) out[c] = before[c] + (to[c] - before[c]) * k;
      return out;
    }
    [before, start] = [to, when];
  }
  return Object.assign(out, before);
}

// ---- From a pose to the joints ----

const RAD = Math.PI / 180;
const euler = new T.Euler();
/** Turned round first, then over forwards, then over to its side. */
const turned = (q, x, y, z) => q.setFromEuler(euler.set(x * RAD, y * RAD, z * RAD, 'YXZ'));

const basis = (q, along, across) => {
  // The turn that takes -y to `along`, and +x as near `across` as can be.
  const y = along.clone().negate().normalize();
  const z = across.clone().cross(y).normalize();
  const x = y.clone().cross(z);
  return q.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
};

/**
 * The leg from the hip to the ankle, both in the space of the robot: { thigh, shin }, their turns in that space. `bones`: the thigh and the
 * shin at rest, from joint to joint; `aim`: which way the knee points, or, with `fold` -1, the way it does not: that of an elbow, or of a horse's hock.
 */
export function legTo(hip, ankle, bones, aim, fold = 1) {
  const [a, b] = [bones[0].length(), bones[1].length()];
  const way = ankle.clone().sub(hip);
  const far = Math.min(way.length(), (a + b) * 0.9995);
  way.normalize();
  const bend = Math.acos(Math.min(1, Math.max(-1, (a * a + far * far - b * b) / (2 * a * far))));
  const across = aim.clone().cross(way).normalize(); // the knee's axle, towards +x as the robot stands
  const thigh = way.clone().applyAxisAngle(across, -bend * fold);
  const knee = hip.clone().addScaledVector(thigh, a);
  const shin = hip.clone().addScaledVector(way, far).sub(knee).normalize();
  const rest = (bone) => basis(new T.Quaternion(), bone, new T.Vector3(1, 0, 0)).invert();
  return { thigh: basis(new T.Quaternion(), thigh, across).multiply(rest(bones[0])), shin: basis(new T.Quaternion(), shin, across).multiply(rest(bones[1])), knee };
}

/** How high an ankle is over the floor when its foot stands. */
export const ANKLE = 0.7;

/** How far from the middle Taurus has its hips: the feet of a narrower robot stand nearer to each other. */
const HIP = 1.0;
/** Where the hind feet stand behind the hips, and how far they follow the front ones. */
const HIND = 0.55;

const set = (joints, name, x = 0, y = 0, z = 0) => turned(joints[name].quaternion, x, y, z);

/** What the weapon in its hand hangs from, in the pose `p`: hips, trunk and arms. */
function trunkAndArms(joints, p) {
  joints.pelvis.position.copy(joints.pelvis.rest).add(new T.Vector3(p.x, p.y, p.z));
  set(joints, 'pelvis', p.hipsX, p.hipsY, p.hipsZ);
  set(joints, 'torso', p.trunkX, p.trunkY, p.trunkZ);
  for (const s of ['R', 'L']) {
    set(joints, `up${s}`, p[`arm${s}X`], p[`arm${s}Y`], p[`arm${s}Z`]);
    // The forearm bends at the elbow, and turns about itself.
    joints[`fore${s}`].quaternion.setFromEuler(euler.set(p[`elbow${s}`] * RAD, p[`twist${s}`] * RAD, 0, 'XYZ'));
    set(joints, `hand${s}`, p[`wrist${s}`], p[`wrist${s}Y`], p[`wrist${s}Z`]);
  }
  set(joints, 'weapon', p.gunX, p.gunY);
}

const across = (v, axis) => v.addScaledVector(axis, -v.dot(axis)).normalize();

/** Puts the left hand on the weapon at the place `at` of it, as far as it reaches; `firm`: 0 to 1. */
function grasp(joints, at, firm) {
  const root = joints.pelvis.parent;
  joints.weapon.updateWorldMatrix(true, false);
  joints.torso.updateWorldMatrix(true, false);
  const inRoot = root.matrixWorld.clone().invert();
  const goal = joints.weapon.localToWorld(new T.Vector3(...at)).applyMatrix4(inRoot);
  const trunk = joints.pelvis.quaternion.clone().multiply(joints.torso.quaternion);
  const shoulder = joints.torso.localToWorld(joints.upL.rest.clone()).applyMatrix4(inRoot);
  const lower = joints.handL.rest.clone().add(new T.Vector3(0, joints.weapon.rest.y, 0));
  const reach = joints.foreL.rest.length() + lower.length();
  const far = goal.distanceTo(shoulder) / reach;
  const k = firm * (1 - Math.min(1, Math.max(0, (far - 0.985) / 0.2)));
  if (k <= 0) return;
  // Its elbow is down and to the outside.
  const { thigh: upper, shin: fore } = legTo(shoulder, goal, [joints.foreL.rest, lower], new T.Vector3(-0.75, 1, 0.3).applyQuaternion(trunk), -1);
  // The palm along the shaft, whichever way is nearer.
  const down = new T.Vector3(0, 1, 0).applyQuaternion(fore);
  const along = across(joints.weapon.localToWorld(new T.Vector3(at[0], at[1], at[2] + 1)).applyMatrix4(inRoot).sub(goal), down);
  const palm = across(new T.Vector3(0, 0, 1).applyQuaternion(fore), down);
  if (along.dot(palm) < 0) along.negate();
  const twist = Math.atan2(palm.clone().cross(along).dot(down), palm.dot(along));
  fore.premultiply(new T.Quaternion().setFromAxisAngle(down, twist));
  joints.upL.quaternion.slerp(trunk.invert().multiply(upper), k);
  joints.foreL.quaternion.slerp(upper.clone().invert().multiply(fore), k);
  joints.handL.quaternion.slerp(new T.Quaternion(), k);
}

/** A leg `name` ('R', 'L', and behind them 'HR', 'HL') with its foot at `spot`, turned `out` and pitched `pitch` (degrees). */
function stand(joints, name, spot, out, pitch, fold = 1) {
  const { position, quaternion } = joints.pelvis;
  const hip = joints[`thigh${name}`].rest.clone().applyQuaternion(quaternion).add(position);
  const sole = turned(new T.Quaternion(), 0, out, 0);
  // A foot turns on its toes when its heel comes up, and on its heel when they do.
  const pivot = new T.Vector3(0, -ANKLE, pitch > 0 ? 1.2 : -0.75);
  const tilt = turned(new T.Quaternion(), pitch, 0, 0);
  const ankle = new T.Vector3(0, 0, 0).sub(pivot).applyQuaternion(tilt).add(pivot).applyQuaternion(sole).add(spot);
  const aim = new T.Vector3(0, 0, 1).applyQuaternion(sole).add(new T.Vector3(0, 0, 1).applyQuaternion(quaternion)).setY(0.15).normalize();
  const { thigh, shin } = legTo(hip, ankle, [joints[`shin${name}`].rest, joints[`foot${name}`].rest], aim, fold);
  joints[`thigh${name}`].quaternion.copy(quaternion).invert().multiply(thigh);
  joints[`shin${name}`].quaternion.copy(thigh).invert().multiply(shin);
  joints[`foot${name}`].quaternion.copy(shin).invert().multiply(sole).multiply(tilt);
}

/** Puts the robot `body` in the pose `p`: { joints, info }, its joints (name -> an object of three.js at its place, whose `rest` that is) and what its file says of them. */
export function strike({ joints, info = {} }, p) {
  trunkAndArms(joints, p);
  set(joints, 'head', p.headX, p.headY, p.headZ);
  if (p.hold > 0 && info.weapon?.hold) grasp(joints, info.weapon.hold, p.hold);
  for (const s of ['R', 'L']) {
    // The pad follows its arm part of the way.
    joints[`pad${s}`].quaternion.identity().slerp(joints[`up${s}`].quaternion, 0.42);
    const side = s === 'R' ? -1 : 1;
    const wide = Math.abs(joints[`thigh${s}`].rest.x) - HIP;
    stand(joints, s, new T.Vector3(p[`foot${s}X`] + side * wide, ANKLE + p[`foot${s}Y`], p[`foot${s}Z`]), p[`foot${s}A`] * side, p[`foot${s}P`]);
    if (info.hind) {
      // A hind foot goes with the front foot of the other side, and stays behind the hips as they turn.
      const o = s === 'R' ? 'L' : 'R';
      const at = joints[`thighH${s}`].rest.clone().setY(0).applyQuaternion(turned(new T.Quaternion(), 0, p.hipsY, 0));
      stand(joints, `H${s}`, new T.Vector3(p.x * 0.5 + at.x + side * 0.12, ANKLE + p[`foot${o}Y`] * 0.8, at.z + (p[`foot${o}Z`] + p.z) * HIND), p.hipsY * 0.5, 0, -1);
    }
  }
  info.tail?.forEach((name, i, all) => {
    const wave = p.sway === undefined ? 0 : Math.sin(p.sway * 1.3 - i * 0.75) * 3.2;
    set(joints, name, p.tailX / all.length + wave * 0.35, p.tailY / all.length + wave, 0);
  });
}

// ---- Aiming ----

/** The numbers of a pose that aiming may change, and by how much each likes to: of a weapon in the hand, and of one on the shoulder. */
const HELD = { z: 0.5, trunkY: 16, trunkX: 9, armRX: 26, armRY: 20, armRZ: 22, elbowR: 16, twistR: 26, wristR: 18, wristRY: 9, wristRZ: 9 };
const MOUNTED = { trunkY: 9, trunkX: 4, gunX: 40, gunY: 40 };

/** Is the weapon of the robot with the joints `joints` on its trunk, and not in its hand? */
const mounted = (joints) => joints.weapon.parent === joints.torso;

/**
 * The pose nearest to `p` in which the weapon of `body` is as it is wanted, in the space of the robot (whose joints are left so): its place `of`
 * (its striking face if not said) at `at`, striking the way `way`, and its +z towards `up`; each only if given. Gauss and Newton's way to the
 * least error, by small steps.
 */
export function aimed({ joints, info }, p, { at = null, of = info.weapon.face, way = null, up = null }, tries = 14) {
  const gives = mounted(joints) ? MOUNTED : HELD;
  const names = Object.keys(gives);
  const goal = at && new T.Vector3(...at);
  const dir = way && new T.Vector3(...way).normalize();
  const root = joints.pelvis.parent;
  const [spot, foot] = [new T.Vector3(), new T.Vector3()];
  const top = up && new T.Vector3(...up);
  const heading = (v) => root.worldToLocal(joints.weapon.localToWorld(new T.Vector3(...v))).sub(foot).normalize();
  const errors = (q) => {
    trunkAndArms(joints, q);
    joints.weapon.updateWorldMatrix(true, false);
    root.worldToLocal(joints.weapon.localToWorld(foot.set(0, 0, 0)));
    const e = names.map((n) => (q[n] - p[n]) / gives[n] * 0.45);
    if (goal) e.push(...root.worldToLocal(joints.weapon.localToWorld(spot.set(...of))).sub(goal).multiplyScalar(4).toArray());
    if (dir) e.push(...heading(info.weapon.goes).sub(dir).multiplyScalar(goal && of === info.weapon.face ? 1.6 : 5).toArray());
    if (up) e.push(...heading([0, 0, 1]).sub(top).multiplyScalar(dir ? 0.8 : 4).toArray());
    return e;
  };
  const q = { ...p };
  for (let k = 0; k < tries; k++) {
    const e = errors(q);
    const slopes = names.map((n) => {
      const h = gives[n] * 0.01;
      const more = errors({ ...q, [n]: q[n] + h });
      return more.map((v, i) => (v - e[i]) / h * gives[n]);
    });
    const step = solve(slopes.map((a, i) => slopes.map((b, j) => a.reduce((s, v, r) => s + v * b[r], 0) + (i === j ? 0.05 : 0))), slopes.map((a) => -a.reduce((s, v, r) => s + v * e[r], 0)));
    names.forEach((n, i) => { q[n] += gives[n] * Math.max(-0.7, Math.min(0.7, step[i])); });
    if (step.every((v) => Math.abs(v) < 0.004)) break;
  }
  strike({ joints, info }, q);
  return q;
}

/** The x for which a·x = b, by elimination. */
function solve(a, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[best][i])) best = r;
    [a[i], a[best], b[i], b[best]] = [a[best], a[i], b[best], b[i]];
    for (let r = i + 1; r < n; r++) {
      const k = a[r][i] / a[i][i];
      for (let c = i; c < n; c++) a[r][c] -= k * a[i][c];
      b[r] -= k * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= a[i][c] * b[c];
    b[i] /= a[i][i];
  }
  return b;
}
