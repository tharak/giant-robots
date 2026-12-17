// The sample map: every unit is on it, and any unit can be moved and have its stats changed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleWorld, unitAt, moveSampleUnit, bumpSampleStat, freeLandHexes, isFreeLand, SAMPLE_FACTION } from '../js/sim/sample.js';
import { ALL_TIERS, UnitType } from '../js/sim/tier.js';
import { ownerAt } from '../js/sim/territory.js';

test('the sample map holds every unit a faction has, a rival, rebels and aliens', () => {
  const world = sampleWorld();
  const tiers = new Set(world.query('Unit').map((id) => world.get(id, 'Unit').tier));
  for (const t of [...ALL_TIERS, UnitType.BASE, UnitType.ARCHER, UnitType.REBEL, UnitType.ZOMBIE]) assert.ok(tiers.has(t), t);
  const sides = new Set(world.query('Side').map((id) => world.get(id, 'Side').side));
  assert.ok(sides.size >= 4);
});

test('a unit moves to any free land hex, and its side takes the hex', () => {
  const world = sampleWorld();
  const villager = unitAt(world, { q: -5, r: 2 });
  assert.equal(ownerAt(world, { q: 1, r: -1 }), null);
  assert.ok(moveSampleUnit(world, villager, { q: 1, r: -1 }));
  assert.deepEqual(world.get(villager, 'HexPos').hex, { q: 1, r: -1 });
  assert.equal(ownerAt(world, { q: 1, r: -1 }), SAMPLE_FACTION);
  // Not onto another unit, nor off the land.
  assert.ok(!moveSampleUnit(world, villager, { q: -3, r: 0 }));
  assert.ok(!moveSampleUnit(world, villager, { q: 8, r: 0 }));
});

test('a stat goes up by one, and back to its lowest after the most', () => {
  const world = sampleWorld();
  const villager = unitAt(world, { q: -5, r: 2 });
  assert.equal(bumpSampleStat(world, villager, 'attack'), 3);
  for (let i = 0; i < 6; i++) bumpSampleStat(world, villager, 'attack');
  assert.equal(bumpSampleStat(world, villager, 'attack'), 1);
  assert.equal(bumpSampleStat(world, villager, 'defenseRange'), 2);
});

test('any unit of the sample that can move is held as in a battle: it floats and its free hexes are ringed', async () => {
  const { sampleSession } = await import('../js/game/sample.js');
  const { held, floating, selectionMarks } = await import('../js/game/session.js');
  const s = sampleSession();
  const rival = s.world.query('Unit', 'Side', 'Move').find((id) => s.world.get(id, 'Side').side !== SAMPLE_FACTION && s.world.get(id, 'Side').side < 2 && s.world.get(id, 'Move').amount > 0);
  s.selected = rival;
  assert.equal(held(s).unit, rival);
  assert.ok(floating(s));
  const rings = selectionMarks(s).rings;
  assert.ok(rings.length > 0);
  for (const h of rings) assert.equal(unitAt(s.world, h), undefined);
});

test('the sample is a sandbox, and its rings are the hexes a unit can be moved to', async () => {
  const { within } = await import('../js/core/hex.js');
  const world = sampleWorld();
  assert.equal(world.resource('Sandbox'), true);
  const free = new Set(freeLandHexes(world).map((h) => `${h.q},${h.r}`));
  for (const h of within({ q: 0, r: 0 }, 9)) assert.equal(isFreeLand(world, h), free.has(`${h.q},${h.r}`), `${h.q},${h.r}`);
  const unit = unitAt(world, { q: 1, r: 0 });
  const [to] = freeLandHexes(world);
  assert.ok(moveSampleUnit(world, unit, to));
  assert.ok(!freeLandHexes(world).some((h) => h.q === to.q && h.r === to.r));
});
