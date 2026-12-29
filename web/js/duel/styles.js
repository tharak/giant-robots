// How each robot fights with what it has: the moves of moves.js fitted to its build and its weapon. One that strikes swings or thrusts,
// after as many steps as it takes to reach the other; one that shoots takes aim from where it stands.

import * as T from '../vendor/three.js';
import { BEHIND, CHANNELS, DAZED, FALLEN, GUARD, MOVES, aimed, pose, strike } from './moves.js';

/**
 * What each kind of weapon asks of a robot. `quick`: how much faster than with a hammer it swings; `stance`: what is different from the hammer's
 * (GUARD); `grip` and `way`: where it holds the weapon then, and where that strikes; `up`: where its +z is, its sights or, of a scythe, its shaft; `ready`: the grip as it shoots, `flies`:
 * how fast what it shoots is, in metres a second; `down` and `cheer`: its right arm when it has fallen, and when it has won.
 */
export const KINDS = Object.freeze({
  hammer: { does: 'swing', quick: 1 },
  axe: { does: 'swing', quick: 1.05, stance: { hold: 1, armRX: -10, armRY: 14, armRZ: -10, elbowR: -66, wristR: -10, trunkY: -14 }, grip: [-1.55, 4.7, 1.5], up: [0.36, 0.8, 0.48] },
  saber: { does: 'swing', quick: 1.22, stance: { armRX: -20, armRZ: -20, elbowR: -58, wristR: 2, armLX: -44, armLY: -26, elbowL: -82, trunkY: -12, headY: 26 } },
  knife: { does: 'swing', quick: 1.42, stance: { y: -0.5, armRX: -34, armRZ: -12, elbowR: -84, wristR: 44, armLX: -40, armLY: -20, elbowL: -80, trunkX: 15, headX: -14, tailX: 6 } },
  lance: {
    does: 'thrust', stance: { hold: 1, hipsY: -30, trunkY: -14, headY: 42, trunkX: 8, armRX: 14, armRY: 34, armRZ: -10, elbowR: -52, wristR: 34, footRZ: -1.05 },
    grip: [-1.45, 4.75, 0.15], way: [0.13, 0.1, 1], down: { wristR: 26 }, cheer: { wristR: 78 },
  },
  gun: {
    does: 'shoot', stance: { hipsY: -8, trunkY: -4, headY: 12, armRX: -52, armRY: 6, armRZ: -4, elbowR: -34, armLX: -30, armLY: -30, elbowL: -84 },
    grip: [-1.35, 5.9, 2.5], way: [0.06, -0.12, 1], ready: [-1.05, 7.0, 3.6], up: [0, 1, 0], flies: 62, down: { armRX: -30, wristR: -64 }, cheer: { wristR: -12 },
  },
  rifle: {
    does: 'shoot', stance: { hold: 1, hipsY: -8, trunkY: -26, headY: 34, armRX: -26, armRY: 10, armRZ: -16, elbowR: -76 },
    grip: [-1.15, 5.7, 1.7], way: [0.34, -0.12, 1], ready: [-1.0, 7.05, 1.9], up: [0, 1, 0], flies: 95, down: { armRX: -22, wristR: -70 }, cheer: { wristR: -12 },
  },
  cannon: { does: 'shoot', stance: { armRX: -30, armRZ: -14, elbowR: -78, armLX: -40, elbowL: -70, trunkX: 6 }, way: [0, 0.02, 1], flies: 58 },
  drones: { does: 'send', stance: { armRX: -26, armRZ: -10, elbowR: -80, armLX: -34, armLY: -8, elbowL: -84 }, down: {}, cheer: {} },
});

/** The pose `p`, made for one who stands in GUARD, for one who stands in `guard`: as far from its own stance. */
export function over(guard, p) {
  if (p === GUARD) return guard;
  const out = {};
  for (const c of CHANNELS) out[c] = guard[c] + (p[c] - GUARD[c]);
  return Object.freeze(out);
}
/** The move `m`, `more` metres further on: hips and feet. */
const further = (p, more) => (more ? pose(p, { z: p.z + more, footRZ: p.footRZ + more, footLZ: p.footLZ + more }) : p);
const later = (m, by) => ({
  ...m, time: m.time + by, lands: m.lands + by, fires: m.fires?.map((t) => t + by), burn: m.burn?.map((t) => t + by), steps: (m.steps ?? []).map((t) => t + by), keys: m.keys.map(([t, ...rest]) => [t + by, ...rest]),
});

/** How long two steps take, one with each foot, and how far they go at the most. */
const PACE = 0.64;
const STRIDE = 2.3;

/** The move `m` of one who stands in `guard`, begun and ended `more` metres nearer to the other: the steps there, the move, and the steps back. */
export function nearer(guard, m, more) {
  if (more < 0.15) return m;
  const n = Math.ceil(more / STRIDE);
  const steps = [];
  const walk = (a, b, t, first) => {
    const second = first === 'L' ? 'R' : 'L';
    const at = (k, [f, fy], [s, sy]) => pose(guard, {
      z: guard.z + a + (b - a) * k, y: guard.y - 0.08 * Math.sin(k * Math.PI * 2) ** 2, trunkX: guard.trunkX + (b > a ? 4 : -3),
      [`foot${first}Z`]: guard[`foot${first}Z`] + a + (b - a) * f, [`foot${first}Y`]: fy, [`foot${second}Z`]: guard[`foot${second}Z`] + a + (b - a) * s, [`foot${second}Y`]: sy,
    });
    steps.push(t + PACE * 0.5, t + PACE);
    return [[t + PACE * 0.25, at(0.25, [0.5, 0.42], [0, 0]), 'even'], [t + PACE * 0.5, at(0.5, [1, 0], [0, 0]), 'even'], [t + PACE * 0.75, at(0.75, [1, 0], [0.5, 0.42]), 'even'], [t + PACE, at(1, [1, 0], [1, 0]), 'even']];
  };
  const there = Array.from({ length: n }, (_, i) => walk((more * i) / n, (more * (i + 1)) / n, i * PACE, 'L')).flat();
  const by = n * PACE;
  const moved = later({ ...m, keys: m.keys.map(([t, p, ...rest]) => [t, further(p, more), ...rest]) }, by);
  const back = Array.from({ length: n }, (_, i) => walk((more * (n - i)) / n, (more * (n - i - 1)) / n, moved.time + i * PACE, 'R')).flat();
  return { ...moved, time: moved.time + by, steps: [...moved.steps, ...steps].sort((a, b) => a - b), keys: [...there, ...moved.keys, ...back] };
}

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = (v) => { const d = Math.hypot(...v); return v.map((x) => x / d); };

/** How the robot `body` ({ joints, info }) stands and moves with its weapon, or without any: `armed` false. */
export class Style {
  constructor(body, armed = true) {
    this.body = body;
    this.kind = armed ? body.info.weapon.kind : 'none';
    const k = this.as = KINDS[this.kind] ?? { does: 'charge' };
    let guard = pose(GUARD, k.stance);
    if (k.grip || k.way) guard = pose(aimed(body, guard, { at: k.grip, of: [0, 0, 0], way: k.way, up: k.up }));
    this.guard = guard;
    /** What it has instead of a hammer's arm when it is down. */
    const down = (p) => pose(p, k.down);
    this.stances = { guard, behind: pose(over(guard, BEHIND), { hold: 0 }), dazed: over(guard, DAZED), fallen: down(FALLEN) };
    this.moves = Object.fromEntries(['flinch', 'stagger', 'buckle', 'block', 'dodge', 'brace', 'fall', 'cheer', 'charge'].map((name) => {
      const free = name === 'block' || name === 'brace' || name === 'fall' ? { hold: 0 } : {};
      const keys = MOVES[name].keys.map(([t, p, how, same]) => [t, p === GUARD ? guard : pose(same ? pose(p, name === 'fall' ? k.down : name === 'cheer' ? { ...k.cheer, hold: 0 } : {}) : over(guard, p), free), how]);
      return [name, { ...MOVES[name], keys }];
    }));
  }

  /**
   * Its attack on `at`, a place in its own space: a move that lands there. `blow`: 'high', 'side' or 'low', for one that swings; `way`: which way the
   * blow goes, for the same; `came`: what comes of it ('missed' goes on past, 'parried' springs back).
   */
  attack(at, { blow = 'high', way = [0, -0.7, 0.7], came = 'hit' } = {}) {
    if (this.as.does === 'swing') return this.#swing(at, blow, way, came);
    if (this.as.does === 'thrust') return this.#thrust(at, came);
    if (this.as.does === 'shoot') return this.#shoot(at);
    if (this.as.does === 'send') return this.#send();
    return this.#charge(at);
  }

  /** Solves `make(more)` ({ move, miss }) for the steps `more` it takes to land where it should. */
  #near(make) {
    let more = 0;
    let made = make(0);
    for (let i = 0; i < 4 && made.miss > 0.12; i++) made = make(more += made.miss);
    return nearer(this.guard, made.move, more);
  }

  /** Where its weapon strikes or shoots from, as the robot now stands. */
  #face() {
    const { joints, info } = this.body;
    joints.weapon.updateWorldMatrix(true, false);
    return joints.pelvis.parent.worldToLocal(joints.weapon.localToWorld(new T.Vector3(...info.weapon.face))).toArray();
  }

  /** How much further forward it should be to be at `at`. */
  #short(at) {
    return at[2] - this.#face()[2];
  }

  #swing(at, blow, way, came) {
    const { body, guard, as } = this;
    const { time, lands, burn, steps, keys } = MOVES[blow];
    const q = as.quick;
    const hold = guard.hold;
    const sting = body.info.sting ? 62 : 0;
    return this.#near((more) => {
      const goal = add(at, [0, 0, -more]);
      const i = keys.findIndex(([t]) => t === lands);
      const own = keys.map(([t, p, how], n) => [t / q, p === GUARD ? guard : pose(p, { hold, tailX: n < i ? -sting * 0.4 : n === i || n === i + 1 ? sting : 0 }), how]);
      const hit = aimed(body, own[i][1], { at: goal, way });
      const miss = this.#short(goal);
      own[i][1] = pose(hit);
      // After it: further the same way, if it met nothing, or, having met armor, a little back.
      const [, p] = keys[i];
      const [, after] = keys[i + 1];
      const rest = { ...own[i + 1][1] };
      const missed = came === 'missed';
      for (const c of CHANNELS) if (hit[c] !== own[i][1][c] || hit[c] !== p[c]) rest[c] = hit[c] + (missed ? after[c] - p[c] : 0);
      Object.assign(rest, { hold, tailX: sting });
      own[i + 1][1] = pose(aimed(body, rest, { at: add(goal, unit(way), missed ? 1.5 : -0.28), way }));
      return { miss, move: { time: time / q, lands: lands / q, burn: body.info.weapon.jets ? burn.map((t) => t / q) : undefined, steps: steps.map((t) => t / q), keys: own } };
    });
  }

  #thrust(at, came) {
    const { body, guard, as } = this;
    return this.#near((more) => {
      const goal = add(at, [0, 0, -more]);
      // From the hip, straight at it.
      const from = [-1.0, 5.3 + (at[1] - 5.3) * 0.3, 4.6];
      const way = unit(add(goal, from, -1));
      const drawn = (z, back, how) => pose(aimed(body, pose(guard, how), { at: add([as.grip[0], as.grip[1] + (at[1] - 5.3) * 0.12, as.grip[2] + z], way, -back), of: [0, 0, 0], way }));
      const low = at[1] < 3 ? 0.7 : 0;
      const forth = { z: 2.1, y: -0.85 - low, hipsY: 0, hipsX: 6 + low * 8, trunkY: 4, trunkX: 16 + low * 14, headY: -4, headX: -22, armRX: -40, armRY: 10, elbowR: -24, wristR: 46, footLZ: 2.6, footRP: 28, footRY: 0.17, footRZ: -0.4 };
      const hit = pose(aimed(body, pose(guard, forth), { at: goal, way }));
      const miss = this.#short(goal);
      const past = came === 'missed' ? 1.1 : came === 'parried' ? -0.35 : 0.22;
      const keys = [
        [0.36, drawn(0.5, 0.45, { z: 0.5, y: -0.28, footLZ: 1.7, footLY: 0.55, footLP: -12, hipsY: -36, trunkY: -22, headY: 56 }), 'both'],
        [0.76, drawn(1.15, 0.95, { z: 1.15, y: -0.5, footLZ: 2.6, hipsY: -40, trunkY: -30, headY: 68, trunkX: 4 }), 'both'],
        [1.02, drawn(1.2, 1.15, { z: 1.2, y: -0.52, footLZ: 2.6, hipsY: -42, trunkY: -34, headY: 74, trunkX: 2 }), 'out'],
        [1.24, hit, 'in'],
        [1.4, pose(aimed(body, { ...hit, z: hit.z + 0.05 }, { at: add(goal, way, past), way })), 'out'],
        [1.8, drawn(1.3, 0.3, { z: 1.3, y: -0.5, footLZ: 2.6, trunkY: -20, headY: 50 }), 'both'],
        [2.15, pose(guard, { z: 0.8, y: -0.3, footLZ: 1.7, footLY: 0.4 }), 'both'],
        [2.55, guard, 'both'],
      ];
      return { miss, move: { time: 2.55, lands: 1.24, steps: [0.76, 2.5], keys } };
    });
  }

  #shoot(at) {
    const { body, guard, as } = this;
    const from = as.ready ?? [-1.35, 8.6, 1];
    let way = unit(add(at, from, -1));
    const goal = (back) => (as.ready ? { at: add(from, way, -back), of: [0, 0, 0], way, up: as.up } : { way });
    const low = at[1] < 4 ? 5 : 0;
    let still = pose(guard, { y: -0.45, trunkX: guard.trunkX + low, headX: guard.headX + (7 - at[1]) * 2.2, headZ: guard.hold ? -7 : 0 });
    // The barrel is not where its grip is: aimed once more, from where its mouth has come to be.
    for (let i = 0; i < 3; i++) {
      still = pose(aimed(body, still, goal(0)));
      way = unit(add(at, this.#face(), -1));
    }
    // Pushed back by it: the whole of a small one's arm, the trunk of a large one.
    const back = pose(as.ready ? aimed(body, pose(still, { trunkX: still.trunkX - 5, y: -0.52, z: still.z - 0.1 }), goal(0.42)) : pose(still, { trunkX: still.trunkX - 15, z: still.z - 0.35, y: -0.62, headX: still.headX - 6, gunX: still.gunX - 4 }));
    const flight = (at[2] - 5) / as.flies;
    const fires = 0.95;
    return { time: 2.3, fires: [fires], lands: fires + flight, steps: [], keys: [[0.5, still, 'both'], [fires, still, 'even'], [fires + 0.07, back, 'out'], [1.5, still, 'both'], [1.75, still, 'even'], [2.3, guard, 'both']] };
  }

  #send() {
    const { guard } = this;
    const call = pose(guard, { trunkX: guard.trunkX + 5, armRX: -20, elbowR: -112, armLX: -24, elbowL: -112, headX: -14, y: -0.55 });
    const point = pose(guard, { trunkY: 14, headY: 2, trunkX: 12, armRX: -84, armRY: 6, armRZ: -4, elbowR: -8, wristR: 0, armLX: -10, armLZ: 20, elbowL: -60, z: 0.35, y: -0.45, footRP: 10 });
    return { time: 4.4, sends: 0.5, lands: 2.5, steps: [], keys: [[0.4, call, 'both'], [0.72, point, 'in'], [3.0, point, 'even'], [3.6, guard, 'both'], [4.4, guard, 'even']] };
  }

  /** With nothing in its hands: head down, and at it. */
  #charge(at) {
    const { charge } = MOVES;
    const { joints, info } = this.body;
    strike(this.body, charge.keys.find(([t]) => t === charge.lands)[1]);
    joints.head.updateWorldMatrix(true, false);
    const brow = joints.pelvis.parent.worldToLocal(joints.head.localToWorld(new T.Vector3(...info.hits.head.thrust[0])));
    const more = Math.max(-1.6, Math.min(2.4, at[2] - brow.z));
    const part = (t) => (t <= charge.lands ? t / charge.lands : (charge.time - t) / (charge.time - charge.lands));
    return { ...charge, keys: charge.keys.map(([t, p, how]) => [t, p === GUARD ? this.guard : further(p, more * part(t)), how]) };
  }
}
