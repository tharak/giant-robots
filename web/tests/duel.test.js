// The duel (web/duel.html): the file its robot is in, how it moves, and what is shown of a turn. No fight is played here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../js/vendor/three.js';
import { PARTS } from '../js/combat/robots.js';
import { FIELDS, MARK, readMech } from '../js/duel/mech-file.js';
import { DECALS, LIVERIES, MATERIALS } from '../js/duel/paint.js';
import { LIMBS_OF } from '../js/duel/mech.js';
import { lostOf, pieces } from '../js/duel/pieces.js';
import { ANKLE, CHANNELS, FACE, GUARD, MOVES, REST, aimed, aimedMove, during, legTo, strike } from '../js/duel/moves.js';
import { BLOWS, ORDERS, PARRIED, answer, armed, blowFor, force, newBout, orderOf, scenes } from '../js/duel/bout.js';

const packed = gunzipSync(readFileSync(new URL('../assets/duel/taurus.bin', import.meta.url)));
const taurus = readMech(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length));
const limbs = Object.entries(taurus.limbs);
const own = limbs.filter(([, l]) => !l.mirrors);

/** The joints of the robot, as js/duel/mech.js makes them. */
function skeleton() {
  const root = new T.Group();
  const joints = {};
  for (const [name, l] of limbs) {
    const j = joints[name] = new T.Group();
    j.position.set(...l.at);
    j.rest = j.position.clone();
    (l.parent ? joints[l.parent] : root).add(j);
  }
  return joints;
}
const place = (joints, limb, at) => {
  joints.pelvis.parent.updateMatrixWorld(true);
  return joints[limb].localToWorld(new T.Vector3(...at));
};

// ---- The file ----

test('a file that is no robot is refused', () => {
  assert.throws(() => readMech(new Uint8Array(16).buffer), /Not a robot/);
});

test('every limb hangs from one that comes before it', () => {
  const seen = new Set([null]);
  for (const [name, l] of limbs) {
    assert.ok(seen.has(l.parent ?? null), name);
    seen.add(name);
  }
});

test('every triangle has its corners in the file', () => {
  for (const [name, l] of own) {
    const count = l.corners.place.length / FIELDS.place[1];
    for (const index of Object.values(l.plates)) assert.ok(index.every((i) => i < count), name);
  }
});

test('every corner is of a material the paint knows', () => {
  for (const [name, l] of own) for (let i = 0; i < l.corners.kind.length; i += 4) assert.ok(l.corners.kind[i] < MATERIALS.length, name);
});

test('every normal is a metre long', () => {
  for (const [name, l] of own) {
    const n = l.corners.normal;
    for (let i = 0; i < n.length; i += 4 * 97) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) / 127 - 1) < 0.03, name);
  }
});

test('the bolts and hoses come after the large parts of a plate, and are not all of it', () => {
  for (const [name, l] of own) for (const [plate, index] of Object.entries(l.plates)) assert.ok(l.large[plate] > 0 && l.large[plate] <= index.length, `${name} ${plate}`);
});

test('every marking is on a picture that is on the sheet', () => {
  for (const d of taurus.decals) assert.ok(DECALS[d.picture], d.picture);
});

test('every marking has whole triangles', () => {
  for (const d of taurus.decals) assert.equal((d.corners.length / MARK) % 3, 0, d.picture);
});

test('both sides have a number of their own', () => {
  assert.notEqual(LIVERIES[0].number, LIVERIES[1].number);
});

test('every part of the rules\' robot wears on some limb of this one', () => {
  for (const part of Object.keys(PARTS)) assert.ok(LIMBS_OF[part]?.length > 0, part);
});

test('every limb that wears is a limb of the robot', () => {
  for (const limb of Object.values(LIMBS_OF).flat()) assert.ok(taurus.limbs[limb], limb);
});

// ---- Single plates ----

/** Two plates of two triangles, far apart, and a bolt of one beside the second. */
const PLACES = [[0, 0, 0], [900, 0, 0], [900, 900, 0], [0, 900, 0], [5000, 0, 0], [5900, 0, 0], [5900, 900, 0], [5000, 900, 0], [6000, 0, 0], [6040, 0, 0], [6040, 40, 0]].flatMap((p) => [...p, 0]);
const INDEX = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10];

test('a set of plates is told apart into single ones', () => {
  assert.equal(pieces(PLACES, INDEX, 200).length, 2);
});

test('a bolt goes with the plate nearest to it', () => {
  assert.ok(pieces(PLACES, INDEX, 200)[1].index.includes(8));
});

test('no triangle is lost when plates are told apart', () => {
  assert.equal(pieces(PLACES, INDEX, 200).flatMap((p) => p.index).length, INDEX.length);
});

test('corners at one place join their triangles, whatever their numbers', () => {
  const places = [0, 0, 0, 0, 500, 0, 0, 0, 500, 500, 0, 0, 0, 0, 0, 0, 500, 500, 0, 0, 0, 500, 0, 0];
  assert.equal(pieces(places, [0, 1, 2, 3, 4, 5], 10).length, 1);
});

test('a part loses no plate until it is damaged', () => {
  assert.deepEqual([lostOf(20, 0), lostOf(20, 1)], [0, 0]);
});

test('a destroyed part has lost all its plates', () => {
  assert.equal(lostOf(20, 4), 20);
});

test('the worse a part, the more plates it has lost', () => {
  assert.ok(lostOf(20, 2) < lostOf(20, 3) && lostOf(20, 3) < lostOf(20, 4));
});

// ---- Poses and moves ----

test('every pose of every move has every number', () => {
  for (const [name, m] of Object.entries(MOVES)) for (const [, p] of m.keys) assert.deepEqual(Object.keys(p).sort(), [...CHANNELS].sort(), name);
});

test('the keys of every move come one after the other, the last at its end', () => {
  for (const [name, m] of Object.entries(MOVES)) {
    const times = m.keys.map(([t]) => t);
    assert.deepEqual(times, [...times].sort((a, b) => a - b), name);
    assert.equal(times.at(-1), m.time, name);
  }
});

test('every blow lands at a key of its move', () => {
  for (const [name, m] of Object.entries(MOVES)) if (m.lands) assert.ok(m.keys.some(([t]) => t === m.lands), name);
});

test('a move begins at the pose it is made from', () => {
  assert.deepEqual(during(MOVES.high, REST, 0), { ...REST });
});

test('a move ends at its last pose', () => {
  assert.deepEqual(during(MOVES.high, REST, MOVES.high.time + 1), { ...MOVES.high.keys.at(-1)[1] });
});

test('a leg reaches the ankle it is to reach', () => {
  const bones = [new T.Vector3(0, -2, 0), new T.Vector3(0, -2, 0)];
  const [hip, ankle] = [new T.Vector3(0, 4, 0), new T.Vector3(0.5, 0.8, 1)];
  const { knee, shin } = legTo(hip, ankle, bones, new T.Vector3(0, 0, 1));
  assert.ok(knee.clone().add(bones[1].clone().applyQuaternion(shin)).distanceTo(ankle) < 1e-6);
});

test('a knee bends forwards', () => {
  const bones = [new T.Vector3(0, -2, 0), new T.Vector3(0, -2, 0)];
  assert.ok(legTo(new T.Vector3(0, 3, 0), new T.Vector3(), bones, new T.Vector3(0, 0, 1)).knee.z > 0.5);
});

for (const [name, pose] of [['at rest', REST], ['ready', GUARD]]) {
  test(`its feet are on the floor when it stands ${name}`, () => {
    const joints = skeleton();
    strike(joints, pose);
    for (const s of ['R', 'L']) assert.ok(Math.abs(place(joints, `foot${s}`, [0, -ANKLE, 0]).y) < 0.02, s);
  });
}

test('no blow has it stand with a foot under the floor', () => {
  const joints = skeleton();
  for (const name of ['high', 'side', 'low', 'charge']) {
    for (const [t, p] of MOVES[name].keys) {
      strike(joints, p);
      for (const s of ['R', 'L']) assert.ok(place(joints, `foot${s}`, [0, -ANKLE, 0]).y > -0.05, `${name} ${t} ${s}`);
    }
  }
});

test('an aimed blow has the maul where it is to land', () => {
  const joints = skeleton();
  const { keys, lands } = MOVES.high;
  aimed(joints, keys.find(([t]) => t === lands)[1], [0, 7.3, 10.6], [0, -0.7, 0.7]);
  assert.ok(place(joints, 'maul', FACE).distanceTo(new T.Vector3(0, 7.3, 10.6)) < 0.15);
});

test('aiming a blow leaves the rest of its move as it is', () => {
  const m = aimedMove(skeleton(), MOVES.high, [0, 7.3, 10.6], [0, -0.7, 0.7]);
  assert.deepEqual(m.keys.slice(0, 3), MOVES.high.keys.slice(0, 3));
});

// ---- What is shown of a turn ----

test('both robots of a duel are Taurus, with the same hammer', () => {
  assert.ok(newBout(1).robots.every(armed));
});

test('they are on different sides', () => {
  assert.deepEqual(newBout(1).robots.map((r) => r.spec.side), [0, 1]);
});

test('an order to strike is at the other robot, with its parry', () => {
  assert.deepEqual(orderOf(ORDERS[1], { id: 1 }), { target: 1, parry: 20 });
});

test('an order to parry strikes at no one', () => {
  assert.deepEqual(orderOf(ORDERS[3], { id: 1 }), { guard: true });
});

for (const [came, entry] of Object.entries({
  critical: { tone: 'critical', hit: true }, hit: { tone: 'hit', hit: true }, parried: { tone: 'miss', hit: false, parried: true }, missed: { tone: 'miss', hit: false },
})) {
  test(`a blow in the log is shown as ${came}`, () => {
    assert.equal(scenes([{ actor: 0, target: 1, text: '', ...entry }])[0].came, came);
  });
}

test('a robot that goes out is shown to fall', () => {
  assert.equal(scenes([{ actor: 1, tone: 'out', out: 'breach', text: '' }])[0].kind, 'out');
});

test('a robot that loses its turn is shown stunned', () => {
  assert.equal(scenes([{ actor: 1, tone: 'lost', text: '' }])[0].kind, 'stunned');
});

test('there is a blow for every part', () => {
  for (const part of Object.keys(PARTS)) assert.ok(MOVES[BLOWS[part]?.move], part);
});

test('every blow lands on a limb of the robot', () => {
  for (const b of [...Object.values(BLOWS), PARRIED]) assert.ok(taurus.limbs[b.limb], b.limb);
});

test('a blow that hurts no part lands on armor', () => {
  assert.ok(MOVES[blowFor({ part: null }, 3).move]);
});

test('every answer to a blow is a move', () => {
  for (const came of ['critical', 'hit', 'parried', 'missed']) for (const severity of [null, 'A', 'E']) for (const part of ['chest', 'legL']) assert.ok(MOVES[answer({ came, severity, part })], `${came} ${severity} ${part}`);
});

test('a parried blow is met with the anvil', () => {
  assert.equal(answer({ came: 'parried' }), 'block');
});

test('a graver critical looks harder', () => {
  assert.ok(force({ came: 'critical', severity: 'E' }) > force({ came: 'critical', severity: 'A' }));
});
