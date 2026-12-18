// Every faction plans at once and the round plays out phase by phase (sim/orders.js): the orders
// move the units, then every unit shoots (sim/combat.js); and sight, the shadows (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, isContested } from '../js/sim/rules.js';
import { projection, planning, ordersOf, fogged } from '../js/sim/orders.js';
import { seenBy, visibleHexes, lineOfSight, visionRange, refreshSight, sightOf, shadowHexes } from '../js/sim/vision.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key, line } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';

const H = (c, r) => fromOffset(c, r);
const own = (w, c, r, side) => territory.setOwner(w, H(c, r), side);
const unitsAt = (w, c, r) => snapshot(w).filter((u) => u.hex.q === H(c, r).q && u.hex.r === H(c, r).r);

/**
 * Plays every faction's given orders: each gives them and is ready, then the move, attack and
 * damage phases run, stopping before the next income (so no upkeep is paid and no one rebels).
 */
function playRound(w, ordersBySide) {
  for (const [side, orders] of Object.entries(ordersBySide)) {
    for (const order of orders) applyCommand(w, { type: 'Order', side: Number(side), order });
    applyCommand(w, { type: 'Ready', side: Number(side) });
  }
  while (w.resource('Turn').phase !== 'income') applyCommand(w, { type: 'Step' });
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
  assert.equal(unitsAt(projection(w, 0), 4, 3)[0]?.side, 0, 'but your plan shows it');
  assert.equal(ordersOf(w, 0).length, 1);
  applyCommand(w, { type: 'Ready', side: 0 });
  assert.equal(planning(w), true, 'the rival is not ready yet');
});

test('a faction cannot order another faction\'s unit', () => {
  const w = facing();
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  // Out of sight it is not even on the faction's plan (NoSuchUnit); in sight it is not its own (NotYours).
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: theirs, to: H(4, 3) } }), (e) => ['NotYours', 'NoSuchUnit'].includes(e.code));
});

test('two equal units that reach the same hex together share it, contested, and it earns no one anything', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'knight', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'knight', false);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  // Each shoots the other for 3 against a defence of 3: neither dies.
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

test('units that meet on a hex fight in melee: two that kill each other both die', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  for (const id of [mine, theirs]) {
    w.get(id, 'Health').hp = 1;
    w.get(id, 'Defense').value = 1;
  }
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
  const phases = [];
  while (!planning(w)) {
    applyCommand(w, { type: 'Step' });
    phases.push(w.resource('Turn').phase);
  }
  assert.deepEqual(phases, ['damage', 'income', 'upkeep', 'plan'], 'with no order left the units shoot, the shots land, then income and upkeep');
  assert.equal(w.resource('Turn').round, 2);
});

test('a unit jumps anywhere in its province, and walks one hex beyond it', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(1, 2), 'villager', false);
  own(w, 1, 2, 0);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [] });
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.side), [0], 'it jumped to (3,3) and walked to (4,3)');
  assert.equal(territory.ownerAt(w, H(4, 3)), 0, 'alone there, it takes the hex');
  assert.ok(w.resource('EventLog').some((e) => e.type === 'Moved'));
});

/** Puts `h` in shadow: the hex beyond it (away from the factions' west) becomes above land. */
function shade(w, h) {
  const east = { q: h.q + 1, r: h.r };
  w.get(territory.tileEntity(w, east), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  w.setResource('Shadow', null);
}

test('there is no fog: a unit out of shadow is seen from anywhere', () => {
  const w = facing();
  spawnUnit(w, 0, H(1, 2), 'villager', false);
  spawnUnit(w, 1, H(7, 2), 'villager', false);
  refreshSight(w);
  assert.ok(sightOf(w, [0]).has(key(H(7, 2))));
  assert.ok(shadowHexes(w).size === 0, 'no above land, no shadow');
});

test('a hex beside above land is in shadow: a unit there is hidden until one of yours sees it, after the damage phase', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(3, 3), 'villager', false);
  w.get(mine, 'Vision').range = 3;
  spawnUnit(w, 1, H(7, 2), 'villager', false);
  shade(w, H(7, 2));
  refreshSight(w);
  assert.ok(shadowHexes(w).has(key(H(7, 2))));
  assert.ok(!sightOf(w, [0]).has(key(H(7, 2))), 'out of sight at first');
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: mine, to: H(4, 3) } });
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  applyCommand(w, { type: 'Step' });
  assert.ok(!sightOf(w, [0]).has(key(H(7, 2))), 'the unit has moved, but sees nothing new yet');
  while (w.resource('Turn').phase !== 'income') applyCommand(w, { type: 'Step' });
  assert.ok(sightOf(w, [0]).has(key(H(7, 2))), 'after the damage phase it does');
});

test('a faction sees every hex it holds', () => {
  const w = facing();
  assert.ok(visibleHexes(w, [0]).has(key(H(3, 3))), 'a held hex with no unit near');
});

test('a robot sees as far as its vision: 2 at the start', () => {
  const w = facing();
  const id = spawnUnit(w, 0, H(3, 3), 'villager', false);
  assert.equal(visionRange(w, id), 2);
  assert.ok(seenBy(w, id).has(key(H(5, 3))), 'two hexes away');
});

test('melee strikes only an enemy on the same hex; ranged from 1 hex away to its range, never its own hex', () => {
  const w = facing();
  const mine = spawnUnit(w, 0, H(4, 3), 'villager', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  const strikes = () => attackPhase(w).filter((e) => e.type === 'Attacked' && e.unit === mine);
  assert.deepEqual(strikes().map((e) => e.melee), [false], 'a hex away: it shoots');
  w.get(mine, 'Attack').value = 0;
  assert.deepEqual(strikes(), [], 'with no ranged attack it cannot reach a hex away');
  w.get(theirs, 'HexPos').hex = H(4, 3);
  assert.deepEqual(strikes().map((e) => e.melee), [true], 'on its own hex: melee');
  w.get(mine, 'Attack').melee = 0;
  w.get(mine, 'Attack').value = 2;
  assert.deepEqual(strikes(), [], 'its ranged attack never reaches its own hex');
});

test('a hit does its attack less the armor off the HP, nothing through armor as great, and the damage stays', () => {
  const w = facing();
  spawnUnit(w, 0, H(4, 3), 'knight', false);
  const theirs = spawnUnit(w, 1, H(6, 3), 'pikeman', false);
  w.get(theirs, 'Attack').value = 0;
  attackPhase(w);
  damagePhase(w);
  // Ranged 4 through armor 3: 1 of its 3 HP.
  assert.equal(w.get(theirs, 'Health').hp, 2);
  attackPhase(w);
  damagePhase(w);
  assert.equal(w.get(theirs, 'Health').hp, 1, 'the damage stays from round to round');
  w.get(theirs, 'Defense').value = 4;
  attackPhase(w);
  damagePhase(w);
  assert.equal(w.get(theirs, 'Health').hp, 1, 'armor as great as the attack takes it all');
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

test('a unit sees as far as its vision stat, not its shield', () => {
  const w = facing();
  const archer = spawnUnit(w, 0, H(3, 3), 'archer', false);
  assert.equal(w.get(archer, 'Defense').range, 1);
  assert.equal(visionRange(w, archer), 4, 'the archer sees 4');
  const tower = spawnUnit(w, 0, H(2, 3), 'tower', false);
  assert.equal(visionRange(w, tower), 3);
});

test('a shot needs a line of sight: higher ground between blocks it', () => {
  const w = facing();
  spawnUnit(w, 0, H(3, 3), 'knight', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  attackPhase(w);
  damagePhase(w);
  assert.ok(w.has(theirs, 'Unit'), 'the asteroid between them stops the shot');
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.LAND;
  attackPhase(w);
  damagePhase(w);
  assert.ok(!w.has(theirs, 'Unit'), 'with open ground the knight destroys it');
});

test('units that did not move shoot first, then the ones that moved, as they moved', () => {
  const w = facing();
  const walker = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const still = spawnUnit(w, 0, H(4, 4), 'villager', false);
  spawnUnit(w, 1, H(5, 3), 'knight', false);
  w.setResource('Initiative', [walker]);
  const shots = attackPhase(w).map((e) => e.unit).filter((id) => id === walker || id === still);
  assert.deepEqual(shots, [still, walker]);
});

test('a walk the rules refuse when it plays out goes as far as it can and stops', () => {
  const w = facing();
  const walker = spawnUnit(w, 0, H(1, 2), 'villager', false);
  own(w, 1, 2, 0);
  w.get(walker, 'Move').amount = 3;
  const to = H(5, 3);
  // Planned: jump to (3,3), the edge of the province (1 move), then walk (4,3), (5,3) (2 more).
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: walker, to } });
  // Before the walk plays out, a tower of yours appears on (5,3): the move is now Blocked.
  spawnUnit(w, 0, to, 'tower', false);
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  const events = applyCommand(w, { type: 'Step' });
  assert.ok(events.some((e) => e.type === 'Stopped'), 'the order is not skipped');
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [walker], 'it stops on the last hex it could enter');
  assert.equal(w.get(walker, 'Acted').acted, true);
});

test('a plan is checked against what the faction can see: units hidden in shadow are not on it', () => {
  const w = facing();
  shade(w, H(7, 1));
  refreshSight(w);
  const hidden = spawnUnit(w, 1, H(7, 1), 'villager', false);
  assert.ok(!sightOf(w, [0]).has(key(H(7, 1))));
  assert.ok(!snapshot(projection(w, 0)).some((u) => u.entity === hidden), 'the plan leaves it out');
  assert.ok(snapshot(w).some((u) => u.entity === hidden), 'the game has it');
});

test('a plan grows the province: a unit that walks out alone takes the hex, and a later order jumps to it', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const b = spawnUnit(w, 0, H(2, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.equal(territory.ownerAt(projection(w, 0), H(4, 3)), 0, 'the plan shows (4,3) yours');
  // (4,4) is next to (4,3) but not to the old province: b can only reach it from the grown one.
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(4, 4) } });
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  applyCommand(w, { type: 'Step' });
  assert.equal(territory.ownerAt(w, H(4, 3)), 0, 'taken in the move phase, after the step');
  applyCommand(w, { type: 'Step' });
  assert.deepEqual(unitsAt(w, 4, 4).map((u) => u.entity), [b], 'the second order played as planned');
});

test('a path keeps clear of the moves of its faction given before it: a hex an ally ends on is out of reach', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const b = spawnUnit(w, 0, H(2, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(4, 3) } }), (e) => e.code === 'TooFar');
  assert.equal(ordersOf(w, 0).length, 1);
});

test('moving into the hex an ally just left is no crossing', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const b = spawnUnit(w, 0, H(2, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(3, 3) } });
  assert.ok(!ordersOf(w, 0)[1].crosses);
  playRound(w, { 0: [], 1: [] });
  assert.deepEqual(unitsAt(w, 3, 3).map((u) => u.entity), [b]);
});

test('a unit takes every hex it walks through, not only the one it ends on', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(3, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(5, 3) } });
  const [order] = ordersOf(w, 0);
  assert.equal(order.path.length, 2, 'it walks two hexes');
  const through = order.path[0];
  assert.equal(territory.ownerAt(projection(w, 0), through), 0, 'the plan shows the hex it passes as taken');
  playRound(w, { 0: [], 1: [] });
  assert.equal(territory.ownerAt(w, through), 0, 'the hex it passed is its side\'s');
  assert.equal(territory.ownerAt(w, H(5, 3)), 0);
});

for (const backFirst of [false, true]) {
  test(`two ships in a line move on behind each other, whichever is ordered first (${backFirst ? 'back' : 'front'} ship first)`, () => {
    const w = facing();
    // front on (3,3), back on (2,3): front walks (4,3), (5,3); back follows to (3,3), (4,3).
    const front = spawnUnit(w, 0, H(3, 3), 'villager', false);
    const back = spawnUnit(w, 0, H(2, 3), 'villager', false);
    const orders = [
      { type: 'Move', unit: front, to: H(5, 3) },
      { type: 'Move', unit: back, to: H(4, 3) },
    ];
    for (const order of backFirst ? orders.reverse() : orders) applyCommand(w, { type: 'Order', side: 0, order });
    const given = ordersOf(w, 0);
    assert.ok(given.every((o) => !o.crosses), `no collision: each enters a hex the other has left ${JSON.stringify(given)}`);
    const plan = projection(w, 0);
    assert.deepEqual(unitsAt(plan, 5, 3).map((u) => u.entity), [front], 'the plan shows the front ship at (5,3)');
    assert.deepEqual(unitsAt(plan, 4, 3).map((u) => u.entity), [back], 'and the back ship behind it');
    playRound(w, { 0: [], 1: [] });
    assert.deepEqual(unitsAt(w, 5, 3).map((u) => u.entity), [front]);
    assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [back]);
  });
}

test('a faction\'s units pass through one another: one walks through an ally that holds its ground', () => {
  const w = facing();
  const a = spawnUnit(w, 0, H(2, 3), 'villager', false);
  const b = spawnUnit(w, 0, H(3, 3), 'villager', false);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.ok(ordersOf(w, 0)[0].path.some((h) => h.q === H(3, 3).q && h.r === H(3, 3).r), 'its path goes through the ally');
  playRound(w, { 0: [], 1: [] });
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [a], 'it got through');
  assert.deepEqual(unitsAt(w, 3, 3).map((u) => u.entity), [b]);
});
