// The worth of a unit from its stats (sim/cost.js): it agrees with the tier table, a robot's
// worth follows its points, and a bought point costs what it adds.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { costOf, upgraded, canRaise, tierStats, pointsOf, IMMUNITY, BASE_POINTS, POINTS_TO_DOUBLE } from '../js/sim/cost.js';
import { ALL_TIERS, priceOf, upkeepOf } from '../js/sim/tier.js';

test('costOf gives the price and upkeep of every unit for sale', () => {
  for (const tier of ALL_TIERS) {
    assert.deepEqual(costOf(tierStats(tier)), { price: priceOf(tier), upkeep: upkeepOf(tier) }, tier);
  }
});

test('a robot starts with every stat at 2, and every 4 points more double its price and triple its upkeep', () => {
  const v = tierStats('villager');
  assert.equal(BASE_POINTS, 14);
  assert.equal(pointsOf(v), BASE_POINTS);
  const plus = (n) => ({ ...v, free: n });
  assert.deepEqual(costOf(plus(POINTS_TO_DOUBLE)), { price: 20, upkeep: 6 });
  assert.deepEqual(costOf(plus(2 * POINTS_TO_DOUBLE)), { price: 40, upkeep: 18 });
  // Moving a point between stats changes nothing.
  assert.deepEqual(costOf({ ...v, melee: 1, ranged: 3 }), costOf(v));
});

test('a free point bought adds to the points; an immunity adds its price and upkeep', () => {
  const v = tierStats('villager');
  assert.equal(pointsOf(upgraded(v, 'point')), BASE_POINTS + 1);
  assert.deepEqual(costOf(upgraded(v, 'resist', 'slash')), { price: 10 + IMMUNITY.price, upkeep: 2 + IMMUNITY.upkeep });
});

test('a unit that cannot move is priced by its might and pays a third of the upkeep, rounded up', () => {
  assert.deepEqual(costOf(tierStats('tower')), { price: 20, upkeep: 2 });
  assert.deepEqual(costOf({ ...tierStats('tower'), armor: 0, ranged: 0 }), { price: 0, upkeep: 0 });
});

test('a point can always be bought, and an immunity once', () => {
  const v = tierStats('villager');
  assert.equal(canRaise(v, 'point'), true);
  assert.equal(canRaise(v, 'resist', 'slash'), true);
  assert.equal(canRaise(upgraded(v, 'resist', 'slash'), 'resist', 'slash'), false);
});
