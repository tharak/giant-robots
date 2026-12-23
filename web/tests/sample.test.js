// The sample map: every unit is on it, and any unit can be moved.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleWorld, unitAt, moveSampleUnit, freeLandHexes, isFreeLand, SAMPLE_FACTION } from '../js/sim/sample.js';
import { UnitType } from '../js/sim/tier.js';
import { ownerAt } from '../js/sim/territory.js';
import { sampleSession } from '../js/game/sample.js';
import { held, floating, selectionMarks } from '../js/game/session.js';
import { within } from '../js/core/hex.js';

test('the sample map holds every kind of unit', () => {
  const world = sampleWorld();
  const tiers = new Set(world.query('Unit').map((id) => world.get(id, 'Unit').tier));
  assert.deepEqual(Object.values(UnitType).filter((t) => !tiers.has(t)), []);
});

test('the sample map holds a faction, a rival and aliens', () => {
  const world = sampleWorld();
  assert.ok(new Set(world.query('Side').map((id) => world.get(id, 'Side').side)).size >= 3);
});

/** Moves a robot of the sample to `to`. */
function moved(to) {
  const world = sampleWorld();
  const robot = unitAt(world, { q: -5, r: 2 });
  return { world, robot, ok: moveSampleUnit(world, robot, to) };
}

test('a unit moves to any free land hex', () => {
  const { world, robot } = moved({ q: 1, r: -1 });
  assert.deepEqual(world.get(robot, 'HexPos').hex, { q: 1, r: -1 });
});

test('the side of a unit moved takes the hex', () => {
  assert.equal(ownerAt(moved({ q: 1, r: -1 }).world, { q: 1, r: -1 }), SAMPLE_FACTION);
});

test('a unit does not move onto another', () => {
  assert.ok(!moved({ q: -3, r: 0 }).ok);
});

test('a unit does not move off the land', () => {
  assert.ok(!moved({ q: 8, r: 0 }).ok);
});

/** The sample with a rival's robot picked. */
function picked() {
  const s = sampleSession();
  const side = (id) => s.world.get(id, 'Side').side;
  s.selected = s.world.query('Unit', 'Side', 'Move').find((id) => side(id) !== SAMPLE_FACTION && side(id) < 2 && s.world.get(id, 'Move').amount > 0);
  return s;
}

test('any unit of the sample that can move is held, a rival\'s too', () => {
  const s = picked();
  assert.equal(held(s).unit, s.selected);
});

test('a unit held on the sample floats', () => {
  assert.ok(floating(picked()));
});

test('the free hexes a unit held on the sample can go to are ringed', () => {
  const s = picked();
  const { rings } = selectionMarks(s);
  assert.ok(rings.length > 0 && rings.every((h) => unitAt(s.world, h) === undefined));
});

test('the sample is a sandbox', () => {
  assert.equal(sampleWorld().resource('Sandbox'), true);
});

test('the free land hexes are those that are free land', () => {
  const world = sampleWorld();
  const name = (h) => `${h.q},${h.r}`;
  assert.deepEqual(freeLandHexes(world).map(name).sort(), within({ q: 0, r: 0 }, 9).filter((h) => isFreeLand(world, h)).map(name).sort());
});

test('a hex a unit moves onto is no longer free', () => {
  const world = sampleWorld();
  const [to] = freeLandHexes(world);
  moveSampleUnit(world, unitAt(world, { q: 1, r: 3 }), to);
  assert.equal(isFreeLand(world, to), false);
});
