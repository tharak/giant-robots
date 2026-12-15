// The sample map: every unit is on it, and any unit can be moved and have its stats changed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleWorld, unitAt, moveSampleUnit, bumpSampleStat, SAMPLE_FACTION } from '../js/sim/sample.js';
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
  assert.equal(bumpSampleStat(world, villager, 'attack'), 2);
  for (let i = 0; i < 4; i++) bumpSampleStat(world, villager, 'attack');
  assert.equal(bumpSampleStat(world, villager, 'attack'), 1);
  assert.equal(bumpSampleStat(world, villager, 'defenseRange'), 2);
});
