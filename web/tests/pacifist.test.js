// A pacifist (rules.js isPacifist): it neither strikes another faction nor takes its land.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankWorld } from '../js/sim/examples.js';
import { snapshot, spawnBase, unitSnapshot } from '../js/sim/rules.js';
import { targetsOf } from '../js/sim/combat.js';
import { aiOrders } from '../js/sim/orders.js';
import { FACTIONS } from '../js/sim/constants.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const H = (c, r) => fromOffset(c, r);

/** You and a rival, a robot each, side by side. */
function field() {
  const w = blankWorld();
  for (const r of [2, 3, 4]) {
    for (const c of [1, 2, 3]) territory.setOwner(w, H(c, r), 0);
    for (const c of [4, 5, 6]) territory.setOwner(w, H(c, r), 1);
  }
  w.setResource('Roster', Array.from({ length: FACTIONS }, () => []));
  spawnBase(w, 0, H(1, 3), 20);
  spawnBase(w, 1, H(6, 3), 20);
  return { w, mine: putRobot(w, 0, H(3, 3)), foe: putRobot(w, 1, H(4, 3)) };
}

test('a pacifist does not strike another faction', () => {
  const { w, mine, foe } = field();
  const targets = () => targetsOf(w, unitSnapshot(w, mine), snapshot(w)).map((t) => t.entity);
  assert.deepEqual(targets(), [foe]);
  w.setResource('Pacifists', [0]);
  assert.deepEqual(targets(), []);
});

test('a pacifist AI orders nothing onto the land of another faction', () => {
  const { w } = field();
  w.setResource('Pacifists', [0]);
  for (const o of aiOrders(w, 0)) assert.notEqual(territory.ownerAt(w, o.to ?? o.at), 1);
});
