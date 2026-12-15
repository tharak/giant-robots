// The worth of a unit from its stats (sim/cost.js): it agrees with the tier table, and buying
// a stat costs what it adds.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { costOf, upgraded, canRaise, RANGE, IMMUNITY, STAT_MAX, RANGE_MAX } from '../js/sim/cost.js';
import { ALL_TIERS, TIERS, priceOf, upkeepOf } from '../js/sim/tier.js';

const statsOfTier = (tier) => {
  const t = TIERS[tier];
  return { attack: t.attack, defense: t.defense, attackRange: t.attackRange, defenseRange: t.defenseRange, resistances: t.resistances, canMove: t.move.terrains };
};

test('costOf gives the price and upkeep of every unit for sale', () => {
  for (const tier of ALL_TIERS) {
    assert.deepEqual(costOf(statsOfTier(tier)), { price: priceOf(tier), upkeep: upkeepOf(tier) }, tier);
  }
});

test('extra range and immunities add their price and upkeep', () => {
  const v = statsOfTier('villager');
  assert.deepEqual(costOf(upgraded(v, 'attackRange')), { price: 10 + RANGE.price, upkeep: 2 + RANGE.upkeep });
  assert.deepEqual(costOf(upgraded(v, 'resist', 'slash')), { price: 10 + IMMUNITY.price, upkeep: 2 + IMMUNITY.upkeep });
});

test('a unit that cannot move pays a third of the upkeep, rounded up', () => {
  assert.equal(costOf({ ...statsOfTier('knight'), canMove: [] }).upkeep, 6);
  assert.equal(costOf({ ...statsOfTier('villager'), canMove: [] }).upkeep, 1);
});

test('a unit with no might is worth nothing', () => {
  assert.deepEqual(costOf({ attack: 0, defense: 0, attackRange: 3, defenseRange: 0, resistances: ['slash'], canMove: [] }), { price: 0, upkeep: 0 });
});

test('stats stop at their caps, and an immunity is bought once', () => {
  const v = statsOfTier('villager');
  assert.equal(canRaise({ ...v, attack: STAT_MAX }, 'attack'), false);
  assert.equal(canRaise({ ...v, defenseRange: RANGE_MAX }, 'defenseRange'), false);
  assert.equal(canRaise(v, 'resist', 'slash'), true);
  assert.equal(canRaise(upgraded(v, 'resist', 'slash'), 'resist', 'slash'), false);
});
