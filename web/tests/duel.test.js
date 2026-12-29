// The duel (web/duel.html): the files its robots are in, how they move, and what is shown of a turn. No fight is played here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../js/vendor/three.js';
import { PARTS } from '../js/combat/robots.js';
import { FIELDS, MARK, column, readMech } from '../js/duel/mech-file.js';
import { DECALS, LIVERIES, MATERIALS, liveryOf } from '../js/duel/paint.js';
import { LIMBS_OF } from '../js/duel/mech.js';
import { lostOf, pieces } from '../js/duel/pieces.js';
import { ANKLE, CHANNELS, GUARD, MOVES, REST, aimed, during, legTo, strike } from '../js/duel/moves.js';
import { KINDS, Style, nearer, over } from '../js/duel/styles.js';
import { Sortie } from '../js/duel/drones.js';
import { BLOWS, CHOICE, FIRST, ORDERS, answer, armed, blowFor, force, namesOf, newBout, orderOf, scenes, signOf } from '../js/duel/bout.js';

/** The robots' files, read: name -> { sign, ...what readMech gives }. */
const robots = CHOICE.map(({ name }) => {
  const packed = gunzipSync(readFileSync(new URL(`../assets/duel/${name.toLowerCase()}.bin`, import.meta.url)));
  return { sign: name, ...readMech(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length)) };
});
const robot = Object.fromEntries(robots.map((r) => [r.sign, r]));
const limbsOf = (r) => Object.entries(r.limbs);
const ownOf = (r) => limbsOf(r).filter(([, l]) => !l.mirrors);

/** One test of each robot (of those that are `only`). */
function each(name, check, only = () => true) {
  for (const r of robots) if (only(r)) test(`${r.sign}: ${name}`, () => check(r));
}

/** The robot `r` as the moves need it: its joints, as js/duel/mech.js makes them, and what its file says. */
function body(r) {
  const root = new T.Group();
  const joints = {};
  for (const [name, l] of limbsOf(r)) {
    const j = joints[name] = new T.Group();
    j.position.set(...l.at);
    j.rest = j.position.clone();
    (l.parent ? joints[l.parent] : root).add(j);
  }
  return { root, joints, info: r.info };
}
const place = ({ root, joints }, limb, at) => {
  root.updateMatrixWorld(true);
  return joints[limb].localToWorld(new T.Vector3(...at));
};
const sole = (b, s) => place(b, `foot${s}`, [0, -ANKLE, 0]).y;
const does = (...what) => (r) => what.includes(KINDS[r.info.weapon.kind].does);
/** Where a blow may land: the chest of one who stands before it. */
const [CHEST, WAY] = [[0.4, 6.6, 11], [0, -0.7, 0.75]];

// ---- The file ----

test('a file that is no robot is refused', () => {
  assert.throws(() => readMech(new Uint8Array(16).buffer), /Not a robot/);
});

test('a column is read as it was written: steps, its low bytes first', () => {
  // 1, 300, 299 in two bytes: the steps 1, 299, -1.
  assert.deepEqual([...column(new Uint8Array([1, 43, 255, 0, 1, 255]), 0, 3, 1, Int16Array)], [1, 300, 299]);
});

each('every limb hangs from one that comes before it', (r) => {
  const seen = new Set([null]);
  for (const [name, l] of limbsOf(r)) {
    assert.ok(seen.has(l.parent ?? null), name);
    seen.add(name);
  }
});

each('every triangle has its corners in the file', (r) => {
  for (const [name, l] of ownOf(r)) {
    const count = l.corners.place.length / FIELDS.place[1];
    for (const index of Object.values(l.plates)) assert.ok(index.every((i) => i < count), name);
  }
});

each('every corner is of a material the paint knows', (r) => {
  for (const [name, l] of ownOf(r)) for (let i = 0; i < l.corners.kind.length; i += 4) assert.ok(l.corners.kind[i] < MATERIALS.length, name);
});

each('every normal is a metre long', (r) => {
  for (const [name, l] of ownOf(r)) {
    const n = l.corners.normal;
    for (let i = 0; i < n.length; i += 4 * 97) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) / 127 - 1) < 0.03, name);
  }
});

each('the bolts and hoses come after the large parts of a plate, and are not all of it', (r) => {
  for (const [name, l] of ownOf(r)) for (const [plate, index] of Object.entries(l.plates)) assert.ok(l.large[plate] > 0 && l.large[plate] <= index.length, `${name} ${plate}`);
});

each('every marking is on a picture that is on the sheet', (r) => {
  for (const d of r.decals) assert.ok(DECALS[['sign', 'name'].includes(d.picture) ? `${d.picture}-${r.sign}` : d.picture], d.picture);
});

each('every marking has whole triangles', (r) => {
  for (const d of r.decals) assert.equal((d.corners.length / MARK) % 3, 0, d.picture);
});

each('its weapon is of the kind the rules give it', (r) => {
  assert.equal(r.info.weapon.kind, CHOICE.find((c) => c.name === r.sign).weapon);
});

each('a blow at any part has a limb to land on', (r) => {
  for (const part of [...Object.keys(PARTS), 'parry', 'core']) assert.ok(r.limbs[r.info.hits[part]?.limb], part);
});

each('its exhausts are on a limb it has', (r) => {
  assert.ok(r.info.vents.length > 0 && r.limbs[r.info.ventsOn ?? 'torso']);
});

each('its masks are a picture, not the blank of a build without light', (r) => {
  assert.ok(readFileSync(new URL(`../assets/duel/${r.sign.toLowerCase()}-masks.jpg`, import.meta.url)).length > 500000);
});

each('both sides have a number of their own', ({ sign }) => {
  assert.notEqual(liveryOf(sign, 0, sign).number, liveryOf(sign, 1, sign).number);
});

each('two of a kind are painted differently', ({ sign }) => {
  assert.notDeepEqual(LIVERIES[sign][0], LIVERIES[sign][1]);
});

each('every part of the rules\' robot wears on some limb of this one', (r) => {
  for (const part of Object.keys(PARTS)) assert.ok(LIMBS_OF[part].some((limb) => r.limbs[limb]), part);
});

each('every limb wears with some part, but for the drones', (r) => {
  const worn = new Set(Object.values(LIMBS_OF).flat());
  for (const [limb] of limbsOf(r)) assert.ok(worn.has(limb) || r.info.weapon.drones?.includes(limb), limb);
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

test('an elbow bends the other way', () => {
  const bones = [new T.Vector3(0, -2, 0), new T.Vector3(0, -2, 0)];
  assert.ok(legTo(new T.Vector3(0, 3, 0), new T.Vector3(), bones, new T.Vector3(0, 0, 1), -1).knee.z < -0.5);
});

test('a pose for one in the hammer\'s stance is as far from another\'s stance', () => {
  assert.equal(over({ ...GUARD, headX: 10 }, { ...GUARD, headX: GUARD.headX + 5 }).headX, 15);
});

test('steps are only taken if they are needed', () => {
  assert.equal(nearer(GUARD, MOVES.high, 0.1), MOVES.high);
});

test('a blow after two steps lands later by the time they take', () => {
  const m = nearer(GUARD, MOVES.high, 2);
  assert.ok(m.keys.some(([t]) => Math.abs(t - m.lands) < 1e-9) && m.lands > MOVES.high.lands);
});

test('after its steps back it stands where it stood', () => {
  assert.ok(Math.abs(nearer(GUARD, MOVES.high, 2).keys.at(-1)[1].z - GUARD.z) < 1e-9);
});

each('its feet are on the floor when it is ready', (r) => {
  const b = body(r);
  strike(b, new Style(b).guard);
  for (const s of r.info.hind ? ['R', 'L', 'HR', 'HL'] : ['R', 'L']) assert.ok(Math.abs(sole(b, s)) < 0.02, s);
});

each('it stands in every stance with every number', (r) => {
  for (const [name, p] of Object.entries(new Style(body(r)).stances)) for (const c of CHANNELS) assert.ok(Number.isFinite(p[c]), `${name} ${c}`);
});

each('no foot is under the floor in an attack', (r) => {
  const b = body(r);
  for (const [t, p] of new Style(b).attack(CHEST, { way: WAY }).keys) {
    strike(b, p);
    for (const s of ['R', 'L']) assert.ok(sole(b, s) > -0.05, `${t} ${s}`);
  }
});

each('its attack lands at a time within it', (r) => {
  const m = new Style(body(r)).attack(CHEST, { way: WAY });
  assert.ok(m.lands > 0 && m.lands < m.time);
});

each('its attack ends as it stands', (r) => {
  const style = new Style(body(r));
  assert.deepEqual({ ...style.attack(CHEST, { way: WAY }).keys.at(-1)[1] }, { ...style.guard });
});

for (const [blow, at, way] of [['high', CHEST, WAY], ['side', [-0.8, 5, 11.4], [0.75, -0.1, 0.65]], ['low', [0.8, 2.6, 11], [0.3, -0.7, 0.65]]]) {
  each(`its ${blow} blow has its weapon where it is to land`, (r) => {
    const b = body(r);
    const m = new Style(b).attack(at, { blow, way });
    strike(b, m.keys.find(([t]) => Math.abs(t - m.lands) < 1e-9)[1]);
    assert.ok(place(b, 'weapon', r.info.weapon.face).distanceTo(new T.Vector3(...at)) < 0.2);
  }, does('swing', 'thrust'));
}

each('it aims at what it shoots at', (r) => {
  const b = body(r);
  const m = new Style(b).attack(CHEST);
  strike(b, m.keys.find(([t]) => Math.abs(t - m.fires[0]) < 1e-9)[1]);
  const [muzzle, behind] = [place(b, 'weapon', r.info.weapon.face), place(b, 'weapon', r.info.weapon.face.map((v, i) => v - r.info.weapon.goes[i]))];
  const off = muzzle.clone().sub(behind).angleTo(new T.Vector3(...CHEST).sub(muzzle));
  assert.ok(off < 0.12, `${off}`);
}, does('shoot'));

each('its shot leaves before it lands', (r) => {
  const m = new Style(body(r)).attack(CHEST);
  assert.ok(m.fires[0] < m.lands);
}, does('shoot'));

each('its left hand is on its weapon when it is ready', (r) => {
  const b = body(r);
  strike(b, new Style(b).guard);
  assert.ok(place(b, 'handL', r.limbs.weapon.at).distanceTo(place(b, 'weapon', r.info.weapon.hold)) < 0.35);
}, (r) => Boolean(r.info.weapon.hold));

each('without its weapon it charges', (r) => {
  assert.equal(new Style(body(r), false).as.does, 'charge');
});

test('a tail bends by all its joints together', () => {
  const b = body(robot.Leo);
  strike(b, { ...REST, tailY: 50 });
  assert.ok(Math.abs(turnOf(b, robot.Leo.info.tail) - 50) < 1e-6);
});
/** How far the joints `names` are turned about y, together, in degrees. */
function turnOf(b, names) {
  return names.reduce((sum, name) => sum + new T.Euler().setFromQuaternion(b.joints[name].quaternion, 'YXZ').y, 0) * (180 / Math.PI);
}

test('an aimed weapon has its face where it is wanted', () => {
  const b = body(robot.Taurus);
  const { keys, lands } = MOVES.high;
  aimed(b, keys.find(([t]) => t === lands)[1], { at: [0, 7.3, 10.6], way: [0, -0.7, 0.7] });
  assert.ok(place(b, 'weapon', b.info.weapon.face).distanceTo(new T.Vector3(0, 7.3, 10.6)) < 0.15);
});

/** A sortie of Gemini's drones, `seconds` into it: { b, sortie, flying, shots }. */
function sortie(seconds) {
  const b = body(robot.Gemini);
  strike(b, new Style(b).guard);
  b.root.updateMatrixWorld(true);
  const shots = [];
  const s = new Sortie(b, new T.Vector3(0, 6, 11), (from, time) => shots.push({ from, time }));
  let flying = true;
  for (let t = 0; t < seconds; t += 0.05) flying = s.update(0.05);
  return { b, flying, shots };
}

test('the drones leave their perches', () => {
  const { b } = sortie(1.5);
  for (const d of b.info.weapon.drones) assert.ok(b.joints[d].position.distanceTo(b.joints[d].rest) > 4, d);
});

test('the drones shoot from where they stop', () => {
  assert.ok(sortie(2.5).shots.length >= 12);
});

test('the drones shoot from nearer than their robot stands', () => {
  for (const { from } of sortie(2.5).shots) assert.ok(from.distanceTo(new T.Vector3(0, 6, 11)) < 8);
});

test('the drones are back on their perches at last', () => {
  const { b } = sortie(4);
  for (const d of b.info.weapon.drones) assert.ok(b.joints[d].position.distanceTo(b.joints[d].rest) < 1e-9, d);
});

test('the sortie is over when they are back', () => {
  assert.equal(sortie(4).flying, false);
});

// ---- What is shown of a turn ----

test('there are twelve robots to choose from', () => {
  assert.equal(CHOICE.length, 12);
});

test('a duel is between the two robots that are asked for', () => {
  assert.deepEqual(newBout(1, ['Virgo', 'Pisces']).robots.map((r) => r.spec.name), ['Virgo 07', 'Pisces 13']);
});

test('a duel is between two robots there are if none are asked for', () => {
  assert.deepEqual(FIRST.map(signOf), [...FIRST]);
});

test('two of a kind have different names', () => {
  assert.notEqual(...namesOf(['Leo', 'Leo']));
});

test('a robot is found by its name in any letters', () => {
  assert.equal(signOf('sCorpio'), 'Scorpio');
});

test('a robot there is not is not found', () => {
  assert.equal(signOf('ophiuchus'), null);
});

each('it has its weapon as a duel begins', ({ sign }) => {
  assert.ok(armed(newBout(1, [sign, sign]).robots[0]));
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
  for (const part of Object.keys(PARTS)) assert.ok(MOVES[BLOWS[part]], part);
});

test('a blow that is parried lands on what parries it', () => {
  assert.equal(blowFor({ came: 'parried', part: 'head' }).part, 'parry');
});

test('a blow that hurts a part lands on it', () => {
  assert.equal(blowFor({ came: 'critical', part: 'legL' }).part, 'legL');
});

test('a blow that hurts no part lands on armor', () => {
  assert.ok(BLOWS[blowFor({ part: null }, 3).part]);
});

test('every answer to a blow is a move', () => {
  for (const came of ['critical', 'hit', 'parried', 'missed']) for (const severity of [null, 'A', 'E']) for (const part of ['chest', 'legL']) assert.ok(MOVES[answer({ came, severity, part })], `${came} ${severity} ${part}`);
});

test('a parried blow is met with the arm or the shield', () => {
  assert.equal(answer({ came: 'parried' }), 'block');
});

test('a graver critical looks harder', () => {
  assert.ok(force({ came: 'critical', severity: 'E' }) > force({ came: 'critical', severity: 'A' }));
});
