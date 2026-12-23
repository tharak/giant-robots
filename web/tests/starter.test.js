// The starter map, which the game opens on.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { skirmish, starter } from '../js/sim/scenario.js';
import { snapshot } from '../js/sim/rules.js';
import { basesPerFaction } from '../js/sim/world.js';
import { STARTER_SEED } from '../js/map/starter.js';
import { FACTIONS } from '../js/sim/constants.js';
import { reserves, POOL_SIZE } from '../js/sim/roster.js';

test('the starter seed gives the fixed starter map', () => {
  const a = snapshot(skirmish(STARTER_SEED)).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  const b = snapshot(starter()).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  assert.deepEqual(a, b);
});

test('each faction starts with a mothership', () => {
  assert.deepEqual(basesPerFaction(starter()).slice(0, 3), [1, 1, 1]);
});

test('no faction starts with a robot out', () => {
  assert.ok(snapshot(starter()).every((u) => u.tier === 'base'));
});

test('each faction starts with a pool of robots', () => {
  const world = starter();
  assert.deepEqual([0, 1, 2].map((f) => reserves(world, f).length), [POOL_SIZE, POOL_SIZE, POOL_SIZE]);
});

test('the starter map opens with nothing but the factions on it', () => {
  assert.ok(snapshot(starter()).every((u) => u.side < FACTIONS));
});

