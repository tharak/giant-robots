// Every faction plans at once and the orders play out together (sim/orders.js); where factions
// meet, every unit strikes at once (rules.js clash); and the fog of war (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, isContested } from '../js/sim/rules.js';
import { projection, planning, ordersOf } from '../js/sim/orders.js';
import { visibleHexes, lineOfSight, visionRange } from '../js/sim/vision.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key, line } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';

const H = (c, r) => fromOffset(c, r);
const own = (w, c, r, side) => territory.setOwner(w, H(c, r), side);
const unitsAt = (w, c, r) => snapshot(w).filter((u) => u.hex.q === H(c, r).q && u.hex.r === H(c, r).r);

/**
 * Plays every faction's given orders: each gives them and is ready, then their steps run, stopping
 * before the round ends (so no upkeep is paid and no one rebels).
 */
function playRound(w, ordersBySide) {
  let steps = 0;
  for (const [side, orders] of Object.entries(ordersBySide)) {
    for (const order of orders) applyCommand(w, { type: 'Order', side: Number(side), order });
    applyCommand(w, { type: 'Ready', side: Number(side) });
    steps = Math.max(steps, orders.length);
  }
  for (let i = 0; i < steps; i++) applyCommand(w, { type: 'Step' });
}

/** Two bases facing each other across a neutral hex (4,3): yours on the west, the rival's on the east. */
function facing() {
  const w = blankWorld();
  spawnBase(w, 0, H(1, 3), 20);
  spawnBase(w, 1, H(7, 3), 20);
  for (const c of [1, 2, 3]) own(w, c, 3, 0);
  for (const c of [5, 6, 7]) own(w, c, 3, 1);
  return w;
}

test('an order waits: the game does not change until every faction is ready', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'knight', false);
  spawnUnit(w, 1, H(5, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: mine, to: H(4, 3) } });
  assert.equal(territory.ownerAt(w, H(4, 3)), null, 'nothing happened yet');
  assert.equal(territory.ownerAt(projection(w, 0), H(4, 3)), 0, 'but your plan shows it');
  assert.equal(ordersOf(w, 0).length, 1);
  applyCommand(w, { type: 'Ready', side: 0 });
  assert.equal(planning(w), true, 'the rival is not ready yet');
});

test('a faction cannot order another faction\'s unit', () => {
  const w = facing();
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: theirs, to: H(4, 3) } }), { code: 'NotYours' });
});

test('two equal units that reach the same hex together share it, contested, and it earns no one anything', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'knight', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'knight', false);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  // Each strikes for 3 against a defence of 3: neither dies.
  assert.equal(unitsAt(w, 4, 3).length, 2);
  assert.ok(isContested(w, H(4, 3)));
  assert.equal(territory.ownerAt(w, H(4, 3)), null, 'the hex keeps its owner');
  assert.ok(w.resource('EventLog').some((e) => e.type === 'Contested'));
});

test('the stronger of two units that meet on a hex kills the other and takes it', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'hero', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.side), [0]);
  assert.equal(territory.ownerAt(w, H(4, 3)), 0);
});

test('units that both beat the other\'s defence both die', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'hero', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'hero', false);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  assert.equal(unitsAt(w, 4, 3).length, 0);
  assert.equal(territory.ownerAt(w, H(4, 3)), null);
});

test('orders play out one step at a time: each faction\'s first order, then each one\'s second', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(2, 3), 'villager', false);
  const b = spawnUnit(w, 0, H(3, 3), 'villager', false);
  own(w, 2, 2, 0);
  own(w, 3, 2, 0);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(2, 2) } });
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(3, 2) } });
  for (let f = 0; f < 2; f++) applyCommand(w, { type: 'Ready', side: f });
  applyCommand(w, { type: 'Step' });
  assert.equal(unitsAt(w, 2, 2).length, 1, 'the first order has played');
  assert.equal(unitsAt(w, 3, 2).length, 0, 'the second has not');
  applyCommand(w, { type: 'Step' });
  assert.equal(unitsAt(w, 3, 2).length, 1);
  applyCommand(w, { type: 'Step' });
  assert.equal(planning(w), true, 'with no order left the round ends');
  assert.equal(w.resource('Turn').round, 2);
});

test('an order that can no longer be carried out is skipped', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'hero', false);
  own(w, 3, 4, 0);
  // Step 1: your villager steps aside while the hero takes (4,3). Step 2: your villager's order to
  // take (4,3), given when it was free, now meets the hero's shield, and is skipped.
  playRound(w, {
    0: [{ type: 'Move', unit: mine, to: H(3, 4) }, { type: 'Move', unit: mine, to: H(4, 3) }],
    1: [{ type: 'Move', unit: theirs, to: H(4, 3) }],
  });
  assert.equal(territory.ownerAt(w, H(4, 3)), 1);
  assert.deepEqual(unitsAt(w, 3, 4).map((u) => u.side), [0], 'your villager is alive, where it stepped');
  assert.ok(w.resource('EventLog').some((e) => e.type === 'OrderSkipped' && e.side === 0));
});

test('a unit sees its defence range plus 2', () => {
  const w = facing();
  const id = spawnUnit(w, 0, H(3, 3), 'villager', false);
  assert.equal(visionRange(w, id), 3);
  const seen = visibleHexes(w, [0]);
  assert.ok(seen.has(key(H(6, 3))), 'three hexes away');
});

test('a hex higher than a unit blocks its sight of what lies beyond, but not of the hex itself', () => {
  const w = blankWorld();
  const from = H(1, 3);
  const wall = H(2, 3);
  const beyond = H(3, 3);
  assert.deepEqual(line(from, beyond).map(key), [from, wall, beyond].map(key));
  w.get(territory.tileEntity(w, wall), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  assert.equal(lineOfSight(w, from, wall), true);
  assert.equal(lineOfSight(w, from, beyond), false);
  // Below land blocks nothing.
  w.get(territory.tileEntity(w, wall), 'TileTerrain').terrain = TERRAIN.BELOW_LAND;
  assert.equal(lineOfSight(w, from, beyond), true);
});

test('a world copy is a copy: changing it leaves the original as it was', () => {
  const w = facing();
  const copy = w.clone();
  territory.setOwner(copy, H(4, 3), 0);
  copy.resource('Rng').range(0, 10);
  assert.equal(territory.ownerAt(w, H(4, 3)), null);
  assert.notEqual(copy.resource('Rng').state, w.resource('Rng').state);
});
