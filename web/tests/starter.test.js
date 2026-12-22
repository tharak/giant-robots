// The starter map: the game opens on it, and it plays a full game to an end.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiTest } from './ai-games.js';

import { skirmish, starter } from '../js/sim/scenario.js';
import { snapshot } from '../js/sim/rules.js';
import { playOut, basesPerFaction } from '../js/sim/world.js';
import { STARTER_SEED } from '../js/map/starter.js';
import { REBELS } from '../js/sim/constants.js';
import { reserves, POOL_SIZE } from '../js/sim/roster.js';

test('the starter seed gives the fixed starter map', () => {
  const a = snapshot(skirmish(STARTER_SEED)).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  const b = snapshot(starter()).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  assert.deepEqual(a, b);
});

test('each faction starts with a mothership on its home region and a pool of robots, none of them out', () => {
  const world = starter();
  for (let faction = 0; faction < 3; faction++) {
    const bases = basesPerFaction(world)[faction];
    assert.equal(bases, 1, `faction ${faction} has one base`);
    assert.equal(snapshot(world).filter((u) => u.side === faction).length, 1, `faction ${faction} has nothing else out`);
    assert.equal(reserves(world, faction).length, POOL_SIZE);
  }
});

test('the starter map opens with a rebel and a rebel base', () => {
  const world = starter();
  assert.deepEqual(snapshot(world).filter((u) => u.side === REBELS).map((u) => u.tier).sort(), ['rebel', 'rebelBase']);
});

aiTest('the starter map plays to an end', 1, () => {
  const result = playOut(starter());
  assert.notEqual(result.outcome, 'ongoing');
});
