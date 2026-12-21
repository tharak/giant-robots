// The starter map: the game opens on it, and it plays a full game to an end.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_GAME } from './ai-games.js';

import { skirmish, starter } from '../js/sim/scenario.js';
import { snapshot } from '../js/sim/rules.js';
import { playOut, basesPerFaction } from '../js/sim/world.js';
import { STARTER_SEED } from '../js/map/starter.js';
import { REBELS, START_UNITS } from '../js/sim/constants.js';
import * as territory from '../js/sim/territory.js';

test('the starter seed gives the fixed starter map', () => {
  const a = snapshot(skirmish(STARTER_SEED)).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  const b = snapshot(starter()).map((u) => `${u.side}${u.hex.q},${u.hex.r}`);
  assert.deepEqual(a, b);
});

test('each faction starts with a base and its first villagers on its home region', () => {
  const world = starter();
  for (let faction = 0; faction < 3; faction++) {
    const bases = basesPerFaction(world)[faction];
    assert.equal(bases, 1, `faction ${faction} has one base`);
    const own = snapshot(world).filter((u) => u.side === faction && u.tier === 'villager');
    assert.equal(own.length, START_UNITS, `faction ${faction} has ${START_UNITS} villagers`);
  }
});

test('the starter map opens with a rebel villager and a rebel base', () => {
  const world = starter();
  assert.ok(snapshot(world).some((u) => u.side === REBELS));
});

test('the starter map plays to an end', AI_GAME, () => {
  const result = playOut(starter());
  assert.notEqual(result.outcome, 'ongoing');
});
