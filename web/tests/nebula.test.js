// A nebula: land that makes no minerals, holds no fence, and stops a robot in heavy armor that cannot swim.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { islandGame } from '../js/sim/scenario.js';
import { checkMove, snapshot } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { reachTargets } from '../js/game/targets.js';
import { fromOffset, sameHex } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const ROWS = ['.......', '.11..2.', '.11n.2.', '.11..2.', '.......'];
const NEBULA = fromOffset(3, 2);

const nebula = () => islandGame({ id: 'n', rows: ROWS });

test('a nebula makes no minerals', () => {
  assert.equal(territory.tileIncome(nebula(), NEBULA), 0);
});

test('a nebula holds no fence', () => {
  const w = nebula();
  // Beside your mothership's own hexes, and yours.
  territory.setOwner(w, NEBULA, 0);
  assert.deepEqual(territory.fenceSides(w, NEBULA), []);
});

/** Your robot beside the nebula, in heavy armor or not, a swimmer or not. */
function beside(heavy, swims) {
  const w = nebula();
  const base = snapshot(w).find((u) => u.side === 0).hex;
  const id = putRobot(w, 0, [fromOffset(2, 1), fromOffset(2, 2), fromOffset(2, 3)].find((h) => !sameHex(h, base)));
  Object.assign(w.get(id, 'Move'), { heavy, swims, amount: 2 });
  return { w, id, enters: reachTargets(w, id).some((h) => sameHex(h, NEBULA)) };
}

test('a robot in lighter armor goes into a nebula', () => {
  assert.equal(beside(false, false).enters, true);
});

test('a robot in heavy armor goes round a nebula', () => {
  assert.equal(beside(true, false).enters, false);
});

test('a heavy robot that swims goes into a nebula', () => {
  assert.equal(beside(true, true).enters, true);
});

test('an order into a nebula is refused for a heavy robot', () => {
  const { w, id } = beside(true, false);
  assert.throws(() => checkMove(w, id, NEBULA), (e) => e.code === 'Terrain');
});
