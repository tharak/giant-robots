// The 3D models (js/models/): every part of every set, how they go together, and their colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_SLOTS, ATTACHMENTS, WEAPONS, MOUNTS, mounts } from '../js/combat/robots.js';
import { SETS } from '../js/combat/sets.js';
import { BODY } from '../js/models/body.js';
import { fixed } from '../js/models/gear.js';
import { partModel, robotModel, carried, whole, sizeOf, LIMBS } from '../js/models/robot.js';
import { UNITS, SCENERY } from '../js/models/things.js';
import { lookOf } from '../js/models/paints.js';
import { block, bounds, join, move, mirror, reach, triangles } from '../js/models/mesh.js';

const MAKES = [null, ...Object.keys(SETS)];
const all = (make) => Object.fromEntries(BODY_SLOTS.map((slot) => [slot, make]));
const meshesOf = (part) => Object.values(part).filter((m) => m?.paint);
/** What each kind of part must say of its joints, for the others to fit on it. */
const JOINTS = { chest: ['neck', 'shoulder', 'back', 'front'], waist: ['hip'], head: ['top'], armR: ['grip'], armL: ['grip'], legR: [], legL: [] };

for (const make of MAKES) {
  const name = make ?? 'the bare frame';
  test(`${name} has a model for each part of the body`, () => {
    for (const slot of BODY_SLOTS) assert.ok(meshesOf(partModel(make, slot)).every((m) => triangles(m) > 0), slot);
  });
  test(`the parts of ${name} say where the others join`, () => {
    for (const slot of BODY_SLOTS) for (const joint of JOINTS[slot]) assert.ok(partModel(make, slot)[joint] !== undefined, `${slot} ${joint}`);
  });
  test(`${name} stands on the ground`, () => {
    assert.ok(Math.abs(sizeOf(robotModel({ makes: all(make) })).min[1]) < 0.15);
  });
  test(`every paint of ${name} has a look`, () => {
    for (const slot of BODY_SLOTS) for (const m of meshesOf(partModel(make, slot))) for (const paint of new Set(m.paint)) assert.doesNotThrow(() => lookOf(paint, make, 0x2f7bff, 0));
  });
}

test('each set has parts of its own', () => {
  const heads = Object.keys(SETS).map((make) => JSON.stringify(partModel(make, 'head').head.at));
  assert.equal(new Set(heads).size, heads.length);
});

test('no model is missing for a set', () => {
  assert.deepEqual(Object.keys(BODY).sort(), ['Frame', ...Object.keys(SETS)].sort());
});

/** The pieces of the robot of `makes`, but those of `slot`. */
const others = (makes, slot) => robotModel({ makes }).pieces.filter((p) => p.slot !== slot);

for (const slot of BODY_SLOTS) {
  test(`changing the ${slot} for another set's leaves the make of the other parts`, () => {
    const swapped = others({ ...all('Aries'), [slot]: 'Scorpio' }, slot);
    assert.ok(swapped.every((p) => p.make === 'Aries'));
  });
  test(`the new ${slot} is of its own set`, () => {
    const pieces = robotModel({ makes: { ...all('Aries'), [slot]: 'Scorpio' } }).pieces.filter((p) => p.slot === slot);
    assert.ok(pieces.length > 0 && pieces.every((p) => p.make === 'Scorpio'));
  });
}

test('a new head leaves the shapes of the other parts as they were', () => {
  assert.deepEqual(others({ ...all('Aries'), head: 'Taurus' }, 'head').map((p) => p.mesh), others(all('Aries'), 'head').map((p) => p.mesh));
});

test('the head stands where the chest has its neck', () => {
  const headOf = (chest) => bounds(robotModel({ makes: { ...all('Aries'), chest } }).pieces.find((p) => p.part === 'head').mesh).min[1];
  const neck = (make) => partModel(make, 'chest').neck[1];
  assert.ok(Math.abs((headOf('Taurus') - headOf('Aries')) - (neck('Taurus') - neck('Aries'))) < 1e-9);
});

test('the arms hang where the chest has its shoulders', () => {
  const { joints } = robotModel({ makes: { ...all('Aries'), chest: 'Cancer' } });
  assert.equal(Math.abs(joints.armR[0]), Math.abs(partModel('Cancer', 'chest').shoulder[0]));
});

test('a robot is in five limbs', () => {
  assert.deepEqual(Object.keys(robotModel({ makes: all('Leo') }).joints), LIMBS);
});

test('a whole robot has all the triangles of its pieces', () => {
  const model = robotModel({ makes: all('Leo') });
  assert.equal(triangles(whole(model)), model.pieces.reduce((n, p) => n + triangles(p.mesh), 0));
});

for (const kind of Object.keys(ATTACHMENTS)) {
  const on = Object.keys(MOUNTS).find((m) => mounts(m, kind));
  test(`${ATTACHMENTS[kind].name}: a robot that carries one shows it`, () => {
    const { pieces } = robotModel({ makes: all('Virgo'), attachments: [{ kind, on, bonus: 0 }] });
    assert.ok(pieces.some((p) => p.gear === kind && triangles(p.mesh) > 0));
  });
}

test('the first weapon is in the right hand', () => {
  assert.equal(carried({ attachments: [{ kind: 'saber', on: 'onArmR' }] }).right.kind, 'saber');
});

test('a shield is on the left arm', () => {
  assert.equal(carried({ attachments: [{ kind: 'saber', on: 'onArmR' }, { kind: 'shield', on: 'onArmL' }] }).left.kind, 'shield');
});

test('a cannon stays on the back', () => {
  assert.deepEqual(carried({ attachments: [{ kind: 'cannon', on: 'onBack' }] }).fixed.map((a) => a.kind), ['cannon']);
});

test('a weapon no hand is free for stays on its mount', () => {
  assert.deepEqual(carried({ attachments: ['saber', 'hammer', 'axe'].map((kind) => ({ kind, on: null })) }).fixed.map((a) => a.kind), ['axe']);
});

test('every attachment has a model on its mount', () => {
  for (const kind of Object.keys(ATTACHMENTS)) assert.ok(triangles(fixed(kind)) > 0, kind);
});

test('every weapon but the ram is an attachment that can be shown', () => {
  assert.deepEqual(Object.keys(WEAPONS).filter((kind) => kind !== 'ram' && !(kind in ATTACHMENTS)), []);
});

for (const [name, make] of Object.entries(UNITS)) {
  test(`the ${name} has a model`, () => {
    assert.ok(Object.values(make()).every((m) => triangles(m) > 0));
  });
}

for (const [name, ways] of Object.entries(SCENERY)) {
  test(`the scenery of ${name} has models`, () => {
    assert.ok(ways.length > 0 && ways.every((make) => triangles(make()) > 0));
  });
}

test('the mothership has a part for each of a robot\'s', () => {
  assert.equal(Object.keys(UNITS.base()).length, 12);
});

test('a hurt part has another colour than one intact', () => {
  assert.notEqual(lookOf('armor', 'Aries', 0, 3).colour, lookOf('armor', 'Aries', 0, 0).colour);
});

test('a destroyed part gives no light', () => {
  assert.equal(lookOf('armor', 'Aries', 0, 4).light, 0);
});

test('an unknown paint is refused', () => {
  assert.throws(() => lookOf('no such paint', 'Aries', 0, 0));
});

// The shapes themselves (mesh.js).
test('moving a mesh moves its box', () => {
  assert.deepEqual(bounds(move(block(2, 2, 2), 3, 0, 0)).min[0], bounds(block(2, 2, 2)).min[0] + 3);
});

test('a mirrored mesh faces outwards still', () => {
  /** Six times the volume within: positive when the triangles face out. */
  const volume = ({ at }) => { let v = 0; for (let i = 0; i < at.length; i += 9) { const [a, b, c, d, e, f, g, h, k] = at.slice(i, i + 9); v += a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g); } return v; };
  assert.ok(volume(mirror(block(2, 1, 1))) > 0);
});

test('joined meshes keep all their triangles', () => {
  assert.equal(triangles(join(block(1, 1, 1), block(2, 2, 2))), 2 * triangles(block(1, 1, 1)));
});

test('reach finds how far a mesh is', () => {
  assert.ok(Math.abs(reach(block(2, 2, 2), [5, 1, 0], [-1, 0, 0]) - 4) < 0.05);
});

test('reach finds nothing where there is nothing', () => {
  assert.equal(reach(block(2, 2, 2), [5, 9, 0], [-1, 0, 0]), null);
});

