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

test('a nebula makes no minerals and holds no fence', () => {
  const w = islandGame({ id: 'n', rows: ROWS });
  assert.ok(territory.groundAt(w, NEBULA).barren);
  assert.equal(territory.tileIncome(w, NEBULA), 0);
  assert.equal(territory.tileIncome(w, fromOffset(4, 2)), 1);
  territory.setOwner(w, NEBULA, 0);
  assert.deepEqual(territory.fenceSides(w, NEBULA), []);
});

test('a heavy robot goes round a nebula unless it swims; a lighter one goes in', () => {
  const w = islandGame({ id: 'n', rows: ROWS });
  const base = snapshot(w).find((u) => u.side === 0).hex;
  const id = putRobot(w, 0, [fromOffset(2, 1), fromOffset(2, 2), fromOffset(2, 3)].find((h) => !sameHex(h, base)));
  const move = w.get(id, 'Move');
  const goes = (heavy, swims) => {
    Object.assign(move, { heavy, swims, amount: 2 });
    return reachTargets(w, id).some((h) => sameHex(h, NEBULA));
  };
  assert.deepEqual([goes(false, false), goes(true, false), goes(true, true)], [true, false, true]);
  Object.assign(move, { heavy: true, swims: false });
  assert.throws(() => checkMove(w, id, NEBULA), (e) => e.code === 'Terrain');
});
