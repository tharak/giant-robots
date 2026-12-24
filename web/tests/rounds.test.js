// Every faction plans at once and the round plays out phase by phase (sim/orders.js): the orders
// move the units, then every robot strikes (sim/combat.js); and who hides and who notices (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot } from '../js/sim/rules.js';
import { projection, planning, ordersOf, carryOut } from '../js/sim/orders.js';
import { robotKey, recruitKey, rollInitiative, initiativeOf, placeOf } from '../js/sim/initiative.js';
import { skirmish } from '../js/sim/scenario.js';
import { lineOfSight, hides, stealth, notice, AWARE } from '../js/sim/vision.js';
import { percentile, hiding, skillNow, SURPRISE } from '../js/combat/percentile.js';
import { unitSnapshot, moveReach } from '../js/sim/rules.js';
import { attackPhase, damagePhase, damageStart } from '../js/sim/combat.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key, line, neighbors } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { GROUNDS } from '../js/map/ground.js';
import { explore, SEES, SENSES } from '../js/combat/skills.js';
import { putRobot, nearlyOut, pool, steadySpec, loaded, MAKES, SLIPS } from './robots.js';

const H = (c, r) => fromOffset(c, r);
const own = (w, c, r, side) => territory.setOwner(w, H(c, r), side);
const unitsAt = (w, c, r) => snapshot(w).filter((u) => u.hex.q === H(c, r).q && u.hex.r === H(c, r).r);

/**
 * Plays every faction's given orders: each gives them and is ready, then the move, attack and
 * damage phases run, stopping before the next income (so no upkeep is paid).
 */
function playRound(w, ordersBySide) {
  for (const [side, orders] of Object.entries(ordersBySide)) {
    for (const order of orders) applyCommand(w, { type: 'Order', side: Number(side), order });
    applyCommand(w, { type: 'Ready', side: Number(side) });
  }
  while (w.resource('Turn').phase !== 'income') applyCommand(w, { type: 'Step' });
}

/** The same, but only the move phase. */
function playMoves(w, ordersBySide) {
  for (const [side, orders] of Object.entries(ordersBySide)) {
    for (const order of orders) applyCommand(w, { type: 'Order', side: Number(side), order });
    applyCommand(w, { type: 'Ready', side: Number(side) });
  }
  while (w.resource('Turn').phase === 'move') applyCommand(w, { type: 'Step' });
}

/** The robots `ids` act in this order this round. */
function inOrder(w, ...ids) {
  const order = ids.map((id) => robotKey(w, id));
  w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 30 - i])) });
}

/** `side` orders `order`. */
const give = (w, side, order) => applyCommand(w, { type: 'Order', side, order });

/** Two bases facing each other across a neutral hex (4,3): yours on the west, the rival's on the east. */
function facing() {
  const w = blankWorld();
  spawnBase(w, 0, H(1, 3), 20);
  spawnBase(w, 1, H(7, 3), 20);
  for (const c of [1, 2, 3]) own(w, c, 3, 0);
  for (const c of [5, 6, 7]) own(w, c, 3, 1);
  return w;
}

/** An order of yours to walk onto the neutral hex (4,3), given and waiting. */
function ordered() {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  give(w, 0, { type: 'Move', unit: mine, to: H(4, 3) });
  return { w, mine };
}

test('an order given does not change the game yet', () => {
  assert.equal(territory.ownerAt(ordered().w, H(4, 3)), null);
});

test('your plan shows an order carried out', () => {
  assert.equal(unitsAt(projection(ordered().w, 0), 4, 3)[0]?.side, 0);
});

test('your plan shows the hex an order takes as yours', () => {
  assert.equal(territory.ownerAt(projection(ordered().w, 0), H(4, 3)), 0);
});

test('the round waits until every faction is ready', () => {
  const { w } = ordered();
  applyCommand(w, { type: 'Ready', side: 0 });
  assert.equal(planning(w), true);
});

test('a faction cannot order another faction\'s unit', () => {
  const w = facing();
  const theirs = putRobot(w, 1, H(5, 3));
  assert.throws(() => give(w, 0, { type: 'Move', unit: theirs, to: H(4, 3) }), (e) => e.code === 'NotYours');
});

test('an order for a robot that hides tells nothing: there is no such unit', () => {
  const w = facing();
  const theirs = putRobot(w, 1, H(6, 3));
  w.get(theirs, 'Robot').hidden = true;
  assert.throws(() => give(w, 0, { type: 'Move', unit: theirs, to: H(4, 3) }), (e) => e.code === 'NoSuchUnit');
});

/** You and the rival each send a robot onto (4,3); the rival's has the higher initiative. */
function meeting() {
  const w = facing();
  const ids = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, H(5, 3))];
  inOrder(w, ids[1], ids[0]);
  playMoves(w, { 0: [{ type: 'Move', unit: ids[0], to: H(4, 3) }], 1: [{ type: 'Move', unit: ids[1], to: H(4, 3) }] });
  const [first] = unitsAt(w, 4, 3);
  return { w, ids, first, other: ids.find((id) => id !== first.entity) };
}

test('of two units sent to one hex the one of higher initiative gets it', () => {
  const { ids, first } = meeting();
  assert.equal(first.entity, ids[1]);
});

test('the one that gets the hex takes it for its side', () => {
  const { w, first } = meeting();
  assert.equal(territory.ownerAt(w, H(4, 3)), first.side);
});

test('the one that does not get the hex stops where it was', () => {
  const { w, other } = meeting();
  const stop = w.resource('EventLog').find((e) => e.type === 'Stopped');
  assert.deepEqual([stop.unit, stop.why, stop.path.length], [other, 'blocked', 0]);
});

test('two units that would change places both stop', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(4, 3));
  own(w, 4, 3, 1);
  // Each plans on the other gone: hidden from it.
  for (const id of [mine, theirs]) w.get(id, 'Robot').hidden = true;
  const orders = [{ type: 'Move', side: 0, unit: mine, to: H(4, 3), path: [H(4, 3)] }, { type: 'Move', side: 1, unit: theirs, to: H(3, 3), path: [H(3, 3)] }];
  w.setResource('Orders', [[orders[0]], [orders[1]], []]);
  for (let f = 0; f < 2; f++) applyCommand(w, { type: 'Ready', side: f });
  applyCommand(w, { type: 'Step' });
  assert.deepEqual([unitsAt(w, 3, 3)[0].entity, unitsAt(w, 4, 3)[0].entity], [mine, theirs]);
});

test('robots strike in the order of their initiative: one put out first does not strike back', () => {
  const w = facing();
  const both = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, H(4, 3))];
  for (const id of both) nearlyOut(w, id);
  const stands = (id) => w.has(id, 'Unit') && !w.get(id, 'Robot').wreck;
  for (let i = 0; i < 20 && both.every(stands); i++) {
    attackPhase(w);
    damagePhase(w);
  }
  assert.equal(both.filter(stands).length, 1);
});

/** You order two robots, one after the other, and everyone is ready. */
function twoOrders() {
  const w = facing();
  const [a, b] = [putRobot(w, 0, H(2, 3)), putRobot(w, 0, H(3, 3))];
  give(w, 0, { type: 'Move', unit: a, to: H(2, 2) });
  give(w, 0, { type: 'Move', unit: b, to: H(3, 2) });
  for (let f = 0; f < 2; f++) applyCommand(w, { type: 'Ready', side: f });
  return w;
}

test('a step plays one order, and no more', () => {
  const w = twoOrders();
  applyCommand(w, { type: 'Step' });
  assert.deepEqual([unitsAt(w, 2, 2).length, unitsAt(w, 3, 2).length], [1, 0]);
});

test('after the moves come damage, income and upkeep, then the next plan', () => {
  const w = twoOrders();
  const phases = [];
  while (!planning(w)) {
    applyCommand(w, { type: 'Step' });
    phases.push(w.resource('Turn').phase);
  }
  assert.deepEqual([...new Set(phases)], ['move', 'damage', 'income', 'upkeep', 'plan']);
});

test('a round after the upkeep is the next one', () => {
  const w = twoOrders();
  while (!planning(w)) applyCommand(w, { type: 'Step' });
  assert.equal(w.resource('Turn').round, 2);
});

/** A robot of yours with 2 moves on (1,2), and its ways. */
function runner() {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 2));
  w.get(mine, 'Move').amount = 2;
  return { w, mine, ways: moveReach(w, unitSnapshot(w, mine)) };
}
/** It walks from (1,2) to `to` with dice that roll `roll`. Returns the event. */
function walks(f, to, roll) {
  f.w.setResource('Dice', loaded(roll));
  return carryOut(f.w, { type: 'Move', side: 0, unit: f.mine, to })[0];
}

test('running as far as the moves go is sure', () => {
  const way = runner().ways.get(key(H(3, 2)));
  assert.deepEqual([way.chance, way.sure], [1, 2]);
});

test('a sprint has the chance the card shows', () => {
  const { w, mine, ways } = runner();
  assert.equal(ways.get(key(H(5, 2))).chance, unitSnapshot(w, mine).odds.sprint);
});

test('only the last hexes of a sprint are not sure', () => {
  const { path, sure } = runner().ways.get(key(H(5, 2)));
  assert.deepEqual([path.length, sure], [4, 2]);
});

test('no robot goes further than a sprint', () => {
  assert.equal(runner().ways.get(key(H(6, 2))), undefined);
});

test('a sprint that comes off goes all the way', () => {
  assert.equal(walks(runner(), H(5, 2), MAKES).type, 'Moved');
});

test('a sprint that slips goes as far as the robot runs', () => {
  const f = runner();
  const e = walks(f, H(5, 2), SLIPS);
  assert.deepEqual([e.why, e.to], ['sprint', f.ways.get(key(H(5, 2))).path[1]]);
});

test('a sprint that slips has spent the move', () => {
  const f = runner();
  walks(f, H(5, 2), SLIPS);
  assert.equal(f.w.get(f.mine, 'Acted').acted, true);
});

/** A robot of yours on (3,3), an asteroid on (4,3). */
function climber() {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  return { w, mine };
}

/** The way of the climber onto the asteroid. */
const climb = ({ w, mine }) => moveReach(w, unitSnapshot(w, mine)).get(key(H(4, 3)));

test('a step above land costs two moves', () => {
  assert.equal(climb(climber()).cost, 2);
});

test('a step above land has the chance the card shows', () => {
  const f = climber();
  assert.equal(climb(f).chance, unitSnapshot(f.w, f.mine).odds.above);
});

test('a climb that comes off gets there', () => {
  assert.equal(walks(climber(), H(4, 3), MAKES).type, 'Moved');
});

test('a climb that slips stops before the hex', () => {
  const e = walks(climber(), H(4, 3), SLIPS);
  assert.deepEqual([e.why, e.path.length], ['above', 0]);
});

test('a climb that slips has spent the move', () => {
  const f = climber();
  walks(f, H(4, 3), SLIPS);
  assert.equal(f.w.get(f.mine, 'Acted').acted, true);
});

test('a plan takes every roll for made', () => {
  const { w, mine } = climber();
  give(w, 0, { type: 'Move', unit: mine, to: H(4, 3) });
  assert.deepEqual(unitsAt(projection(w, 0), 4, 3).map((u) => u.entity), [mine]);
});

/** You order the robot `recruit` of your pool out of the mothership on `from` onto `at`. */
const deploys = (w, at, recruit = 'p0', from = H(1, 3)) => give(w, 0, { type: 'Deploy', from, at, recruit });
/** Your mothership with two robots in it. */
function withPool() {
  const w = facing();
  pool(w, 0, 2);
  return w;
}

test('a robot is deployed only from a mothership', () => {
  assert.throws(() => deploys(withPool(), H(2, 3), 'p0', H(3, 3)), (e) => e.code === 'NoMothership');
});

test('a robot is deployed only onto a free hex', () => {
  const w = withPool();
  deploys(w, H(2, 3));
  assert.throws(() => deploys(w, H(2, 3), 'p1'), (e) => e.code === 'Occupied');
});

test('a robot that only comes out may still act', () => {
  const w = withPool();
  deploys(w, H(2, 3));
  playMoves(w, { 0: [], 1: [] });
  assert.equal(unitsAt(w, 2, 3)[0].acted, false);
});

test('a robot that walks on as it comes out has acted', () => {
  const w = withPool();
  deploys(w, H(4, 3));
  playMoves(w, { 0: [], 1: [] });
  assert.equal(unitsAt(w, 4, 3)[0].acted, true);
});

/** Makes the ground of `h` `ground` (map/ground.js). */
const lay = (w, h, ground) => Object.assign(w.get(territory.tileEntity(w, h), 'TileTerrain'), { terrain: GROUNDS[ground].terrain, ground });

/** Whether a robot on `ground` hides with dice that roll `roll`, its pilot at home in what `covers` says, `more` about its robot. */
function hidesOn(ground, { covers = {}, roll = MAKES, camouflage = false, struck = 0 } = {}) {
  const w = facing();
  lay(w, H(4, 3), ground);
  const id = putRobot(w, 1, H(4, 3));
  const r = w.get(id, 'Robot');
  const spec = steadySpec();
  const kinds = [...(covers.climb ? ['grapple'] : []), ...(camouflage ? ['camouflage'] : [])];
  r.spec = { ...spec, attachments: [...spec.attachments, ...kinds.map((kind) => ({ kind, bonus: 40, on: kind === 'grapple' ? 'onWaist' : 'onBack' }))] };
  r.struck = struck;
  w.setResource('Dice', loaded(roll));
  stealth(w, 5);
  return r.hidden;
}

test('no robot hides in the open', () => {
  assert.equal(hidesOn('open'), false);
});

test('a robot whose pilot climbs well hides among asteroids', () => {
  assert.equal(hidesOn('asteroids', { covers: { climb: true } }), true);
});

test('a robot hides on a roll: one that slips is seen', () => {
  assert.equal(hidesOn('asteroids', { covers: { climb: true }, roll: SLIPS }), false);
});

test('camouflage hides a robot in the open', () => {
  assert.equal(hidesOn('open', { camouflage: true }), true);
});

test('a robot that struck this round does not hide', () => {
  assert.equal(hidesOn('open', { camouflage: true, struck: 5 }), false);
});

const covers = (t) => explore((name) => t[name] ?? 0).covers;

test('a pilot is at home among asteroids with a step of Scaling', () => {
  assert.deepEqual(covers({ Scaling: 15 }), { climb: true, swim: false, stalk: false });
});

test('a pilot is at home in water with a step of Swimming', () => {
  assert.deepEqual(covers({ Swimming: 15 }), { climb: false, swim: true, stalk: false });
});

test('a pilot is at home in a forest with a step of Stalking', () => {
  assert.deepEqual(covers({ Stalking: 15 }), { climb: false, swim: false, stalk: true });
});

test('a forest costs two moves, one for a pilot good at Stalking', () => {
  assert.deepEqual([14, 15].map((n) => explore(() => n).costs.forest), [2, 1]);
});

test('a forest takes no roll', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  lay(w, H(4, 3), 'forest');
  assert.equal(moveReach(w, unitSnapshot(w, id)).get(key(H(4, 3))).chance, 1);
});

/** Whether (3,3) sees `to` with a forest on (4,3). */
function overForest(to, from = H(3, 3)) {
  const w = facing();
  lay(w, H(4, 3), 'forest');
  return lineOfSight(w, from, to);
}

test('a forest is seen from outside', () => {
  assert.equal(overForest(H(4, 3)), true);
});

test('a forest blocks the sight of what is behind it', () => {
  assert.equal(overForest(H(5, 3)), false);
});

test('out of a forest a unit sees well', () => {
  assert.equal(overForest(H(6, 3), H(4, 3)), true);
});

/** Whether a hidden robot of the rival's on (7,2) hides from `side`, with a robot of yours on `at`, noticed by `seenBy`. */
function hidden({ at = H(2, 3), side = 0, seenBy = [] } = {}) {
  const w = facing();
  putRobot(w, 0, at);
  const theirs = putRobot(w, 1, H(7, 2));
  Object.assign(w.get(theirs, 'Robot'), { hidden: true, seenBy });
  return hides(w, side, unitSnapshot(w, theirs), snapshot(w));
}

test('a hidden robot is not seen from two hexes off', () => {
  assert.ok(hidden({ at: H(5, 2) }));
});

test('a hidden robot is seen from beside it', () => {
  assert.ok(!hidden({ at: H(6, 2) }));
});

test('a robot never hides from its own side', () => {
  assert.ok(!hidden({ side: 1 }));
});

test('a hidden robot is seen by the side that noticed it', () => {
  assert.ok(!hidden({ seenBy: [0] }));
});

test('a robot one side noticed still hides from the others', () => {
  assert.ok(hidden({ seenBy: [0], side: 2 }));
});

/** What your robot on (1,1) finds of one that hides `far` hexes off when the dice roll what makes `total` with its Observation, then `find`. */
function finds(total, { find = SLIPS, far = 6, acted = false } = {}) {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 1));
  const theirs = putRobot(w, 1, { q: H(1, 1).q + far, r: H(1, 1).r });
  w.get(theirs, 'Robot').hidden = true;
  if (acted) {
    w.get(mine, 'Acted').acted = true;
    w.get(mine, 'Robot').struck = 5;
  }
  w.setResource('Dice', loaded(total - skillNow(w.get(mine, 'Robot'), 'Observation'), find));
  return notice(w).filter((e) => e.side === 0).map((e) => e.type);
}

test('a high roll of Observation notices one that hides', () => {
  assert.deepEqual(finds(SEES), ['Noticed']);
});

test('a lesser roll of Observation only senses it', () => {
  assert.deepEqual(finds(SENSES), ['Sensed']);
});

test('a low roll of Observation tells nothing', () => {
  assert.deepEqual(finds(SENSES - 1), []);
});

test('Locate Hidden finds one that is only sensed', () => {
  assert.deepEqual(finds(SENSES, { find: 95 }), ['Noticed']);
});

test('a robot looks around after a move and a strike too', () => {
  assert.deepEqual(finds(SEES, { acted: true }), ['Noticed']);
});

test('no robot notices one further off than it is aware of', () => {
  assert.deepEqual(finds(SEES, { far: AWARE + 1 }), []);
});

test('a robot noticed is seen by that side until it hides again', () => {
  const w = facing();
  const theirs = putRobot(w, 1, H(7, 2));
  const t = w.get(theirs, 'Robot');
  Object.assign(t, { hidden: true, seenBy: [0] });
  stealth(w, 5);
  assert.deepEqual(t.seenBy, []);
});

test('striking from hiding adds the surprise', () => {
  const w = facing();
  const r = w.get(putRobot(w, 0, H(3, 3)), 'Robot');
  const ob = () => percentile.figures({}, r)[0][1];
  const plain = ob();
  r.hidden = true;
  assert.equal(ob(), plain + SURPRISE);
});

test('a strike gives a hidden robot away', () => {
  const w = facing();
  const r = w.get(putRobot(w, 0, H(3, 3)), 'Robot');
  r.hidden = true;
  putRobot(w, 1, H(4, 3));
  attackPhase(w);
  damagePhase(w);
  assert.equal(r.hidden, false);
});

/** Whether your robot `frame` on (2,3) takes aim at a rival on `at`, with one of your own on `friend`. */
function aims(frame, at, friend = null) {
  const w = facing();
  const id = putRobot(w, 0, H(2, 3), frame);
  putRobot(w, 1, at);
  if (friend) putRobot(w, 0, friend);
  return attackPhase(w).some((e) => e.type === 'Attacked' && e.unit === id);
}

test('a blade reaches the hex beside it', () => {
  assert.ok(aims('Taurus', H(3, 3)));
});

test('a blade does not reach two hexes off', () => {
  assert.ok(!aims('Taurus', H(4, 3)));
});

test('a gun reaches as far as its range', () => {
  assert.ok(aims('Aquarius', H(6, 3)));
});

test('a gun does not shoot through one of its own', () => {
  assert.ok(!aims('Aquarius', H(4, 3), H(3, 3)));
});

test('the damage a robot takes stays', () => {
  const w = facing();
  const id = putRobot(w, 1, H(5, 3));
  w.get(id, 'Robot').taken = 5;
  playRound(w, { 0: [], 1: [] });
  assert.equal(w.get(id, 'Robot').taken, 5);
});

/** Whether (1,3) sees `to` with (2,3) made of `terrain`. */
function sees(to, terrain) {
  const w = blankWorld();
  w.get(territory.tileEntity(w, H(2, 3)), 'TileTerrain').terrain = terrain;
  return lineOfSight(w, H(1, 3), to);
}

test('higher ground is seen', () => {
  assert.equal(sees(H(2, 3), TERRAIN.ABOVE_LAND), true);
});

test('higher ground blocks the sight of what lies beyond', () => {
  assert.equal(sees(H(3, 3), TERRAIN.ABOVE_LAND), false);
});

test('what is below land blocks no sight', () => {
  assert.equal(sees(H(3, 3), TERRAIN.BELOW_LAND), true);
});

test('changing a copy of a world leaves the original as it was', () => {
  const w = facing();
  territory.setOwner(w.clone(), H(4, 3), 0);
  assert.equal(territory.ownerAt(w, H(4, 3)), null);
});

test('a copy of a world has dice of its own', () => {
  const w = facing();
  const copy = w.clone();
  copy.resource('Rng').range(0, 10);
  assert.notEqual(copy.resource('Rng').state, w.resource('Rng').state);
});

test('higher ground between stops a shot', () => {
  const w = facing();
  const gun = putRobot(w, 0, H(3, 3), 'Aquarius');
  putRobot(w, 1, H(5, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  assert.ok(!attackPhase(w).some((e) => e.unit === gun));
});

test('a walk whose way is blocked when it plays out goes as far as it can and stops', () => {
  const w = facing();
  const walker = putRobot(w, 0, H(3, 3));
  give(w, 0, { type: 'Move', unit: walker, to: H(5, 3) });
  const [near] = ordersOf(w, 0)[0].path;
  // Before the walk plays out, a tower of yours appears on (5,3).
  spawnUnit(w, 0, H(5, 3), 'tower');
  for (const side of [0, 1]) applyCommand(w, { type: 'Ready', side });
  const stop = applyCommand(w, { type: 'Step' }).find((e) => e.type === 'Stopped');
  assert.deepEqual([stop.why, stop.path], ['blocked', [near]]);
});

test('a plan leaves out the robots that hide', () => {
  const w = facing();
  const id = putRobot(w, 1, H(7, 1));
  w.get(id, 'Robot').hidden = true;
  assert.ok(!snapshot(projection(w, 0)).some((u) => u.entity === id));
});

test('an order may go through a hex an earlier order takes', () => {
  const w = facing();
  const [a, b] = [putRobot(w, 0, H(3, 3)), putRobot(w, 0, H(2, 3))];
  playMoves(w, { 0: [{ type: 'Move', unit: a, to: H(4, 3) }, { type: 'Move', unit: b, to: H(4, 4) }], 1: [] });
  assert.deepEqual(unitsAt(w, 4, 4).map((u) => u.entity), [b]);
});

test('a hex an ally was ordered to is taken', () => {
  const { w } = ordered();
  const b = putRobot(w, 0, H(2, 3));
  assert.throws(() => give(w, 0, { type: 'Move', unit: b, to: H(4, 3) }), (e) => e.code === 'Blocked');
});

test('a refused order is not kept', () => {
  const { w } = ordered();
  const b = putRobot(w, 0, H(2, 3));
  try { give(w, 0, { type: 'Move', unit: b, to: H(4, 3) }); } catch { /* refused */ }
  assert.equal(ordersOf(w, 0).length, 1);
});

test('a unit may move into the hex an ally just left', () => {
  const w = facing();
  const a = putRobot(w, 0, H(3, 3));
  const b = putRobot(w, 0, H(2, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(3, 3) } });
  playRound(w, { 0: [], 1: [] });
  assert.deepEqual(unitsAt(w, 3, 3).map((u) => u.entity), [b]);
});

/** A robot of yours ordered two hexes on, through a hex no one holds. */
function through() {
  const w = facing();
  give(w, 0, { type: 'Move', unit: putRobot(w, 0, H(3, 3)), to: H(5, 3) });
  return { w, passed: ordersOf(w, 0)[0].path[0] };
}

test('a plan shows the hexes a unit walks through as taken', () => {
  const { w, passed } = through();
  assert.equal(territory.ownerAt(projection(w, 0), passed), 0);
});

test('a unit takes the hexes it walks through', () => {
  const { w, passed } = through();
  playMoves(w, { 0: [], 1: [] });
  assert.equal(territory.ownerAt(w, passed), 0);
});

test('a unit takes the hex it ends on', () => {
  const { w } = through();
  playMoves(w, { 0: [], 1: [] });
  assert.equal(territory.ownerAt(w, H(5, 3)), 0);
});

test('two robots in a line move on behind each other, the front one ordered first', () => {
  const w = facing();
  const [front, back] = [putRobot(w, 0, H(3, 3)), putRobot(w, 0, H(2, 3))];
  playMoves(w, { 0: [{ type: 'Move', unit: front, to: H(5, 3) }, { type: 'Move', unit: back, to: H(4, 3) }], 1: [] });
  assert.deepEqual([unitsAt(w, 5, 3)[0].entity, unitsAt(w, 4, 3)[0].entity], [front, back]);
});

test('units walk round one another, their own side\'s too', () => {
  const w = facing();
  const a = putRobot(w, 0, H(2, 3));
  putRobot(w, 0, H(3, 3));
  give(w, 0, { type: 'Move', unit: a, to: H(4, 3) });
  assert.ok(!ordersOf(w, 0)[0].path.some((h) => key(h) === key(H(3, 3))));
});

/** A gun of yours on (1,1), and two robots of the rival's in its line. */
function lineUp() {
  const w = facing();
  return { w, gun: putRobot(w, 0, H(1, 1), 'Sagittarius'), first: putRobot(w, 1, H(3, 1)), second: putRobot(w, 1, H(5, 1)) };
}
/** Whom the shot of the gun is rolled against, one after the other, with dice that roll `roll`. */
function shotAt(roll) {
  const f = lineUp();
  attackPhase(f.w);
  f.w.setResource('Dice', loaded(roll));
  const targets = damagePhase(f.w).filter((e) => e.type === 'Fought' && e.unit === f.gun && e.target !== undefined).map((e) => (e.target === f.first ? 'first' : 'second'));
  return [...new Set(targets)];
}

test('a gun aims at the first robot on its line', () => {
  const { w, gun, first } = lineUp();
  assert.deepEqual(attackPhase(w).filter((e) => e.unit === gun).map((e) => e.target), [first]);
});

test('a shot that hits stops', () => {
  assert.deepEqual(shotAt(MAKES), ['first']);
});

test('a shot that misses flies on to the next', () => {
  assert.deepEqual(shotAt(SLIPS), ['first', 'second']);
});

test('drones fly over whatever stands between', () => {
  const w = facing();
  const spec = steadySpec('Aquarius');
  const drones = spawnUnit(w, 0, H(2, 3), 'robot', false, 0, { spec: { ...spec, attachments: spec.attachments.map((a) => (a.kind === 'cannon' ? { ...a, kind: 'drones' } : a)) } });
  putRobot(w, 0, H(3, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  putRobot(w, 1, H(5, 3));
  assert.ok(attackPhase(w).some((e) => e.type === 'Attacked' && e.unit === drones));
});

// ---------------------------------------------------------------- Initiative

/** Two robots of yours in a line, `back` on (2,3) and `front` on (3,3), which acts first when `frontFirst`. */
function column(frontFirst) {
  const w = facing();
  const [back, front] = [putRobot(w, 0, H(2, 3)), putRobot(w, 0, H(3, 3))];
  inOrder(w, ...(frontFirst ? [front, back] : [back, front]));
  return { w, back, front };
}
/** Everyone is ready: the orders given play out, up to the damage. */
function moveAll(w) {
  for (let f = 0; f < 2; f++) applyCommand(w, { type: 'Ready', side: f });
  while (w.resource('Turn').phase === 'move') applyCommand(w, { type: 'Step' });
}

test('a game starts with every recruit\'s initiative rolled', () => {
  const w = skirmish(3);
  assert.ok(w.resource('Roster')[0].every((r) => initiativeOf(w, recruitKey(0, r.id)) !== null));
});

test('a new round rolls anew', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  inOrder(w, id);
  w.resource('Initiative').rolls[robotKey(w, id)] = 99;
  playRound(w, { 0: [], 1: [] });
  while (!planning(w)) applyCommand(w, { type: 'Step' });
  assert.notEqual(initiativeOf(w, robotKey(w, id)), 99);
});

test('the order goes from the highest roll to the lowest', () => {
  const w = skirmish(3);
  const { order, rolls } = w.resource('Initiative');
  assert.deepEqual(order.map((k) => rolls[k]), Object.values(rolls).sort((a, b) => b - a));
});

test('rolling the same round again gives the same order', () => {
  const w = skirmish(3);
  const before = [...w.resource('Initiative').order];
  rollInitiative(w);
  assert.deepEqual(w.resource('Initiative').order, before);
});

test('rolling initiative takes nothing from the dice of the fighting', () => {
  const w = skirmish(3);
  const next = w.resource('Dice').clone().nextU32();
  rollInitiative(w);
  assert.equal(w.resource('Dice').clone().nextU32(), next);
});

test('a wreck rolls no initiative', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  w.get(id, 'Robot').wreck = true;
  rollInitiative(w);
  assert.equal(initiativeOf(w, robotKey(w, id)), null);
});

test('one that did not roll acts last', () => {
  assert.equal(placeOf(skirmish(3), 'nobody'), Infinity);
});

test('the robots move by initiative, whatever the order they were told in', () => {
  const w = facing();
  const [a, b] = [putRobot(w, 0, H(2, 3)), putRobot(w, 0, H(3, 3))];
  inOrder(w, b, a);
  give(w, 0, { type: 'Move', unit: a, to: H(2, 2) });
  give(w, 0, { type: 'Move', unit: b, to: H(3, 2) });
  moveAll(w);
  assert.deepEqual(w.resource('EventLog').filter((e) => e.type === 'Moved').map((e) => e.unit), [b, a]);
});

test('robots of different sides take turns by initiative', () => {
  const w = facing();
  const [a, b, c] = [putRobot(w, 0, H(2, 3)), putRobot(w, 1, H(6, 3)), putRobot(w, 0, H(3, 3))];
  inOrder(w, a, b, c);
  give(w, 0, { type: 'Move', unit: a, to: H(2, 2) });
  give(w, 0, { type: 'Move', unit: c, to: H(3, 2) });
  give(w, 1, { type: 'Move', unit: b, to: H(6, 2) });
  moveAll(w);
  assert.deepEqual(w.resource('EventLog').filter((e) => e.type === 'Moved').map((e) => e.unit), [a, b, c]);
});

test('a robot may be sent where a faster one of its side leaves', () => {
  const { w, back, front } = column(true);
  give(w, 0, { type: 'Move', unit: front, to: H(4, 3) });
  give(w, 0, { type: 'Move', unit: back, to: H(3, 3) });
  moveAll(w);
  assert.deepEqual([unitsAt(w, 3, 3)[0].entity, unitsAt(w, 4, 3)[0].entity], [back, front]);
});

test('a robot can\'t be sent where a slower one of its side stands, though that one is to leave', () => {
  const { w, back, front } = column(false);
  give(w, 0, { type: 'Move', unit: front, to: H(4, 3) });
  assert.throws(() => give(w, 0, { type: 'Move', unit: back, to: H(3, 3) }), (e) => e.code === 'Blocked');
});

test('a robot can\'t be sent where a slower one of its side is to go', () => {
  const { w, back, front } = column(false);
  give(w, 0, { type: 'Move', unit: front, to: H(3, 2) });
  assert.throws(() => give(w, 0, { type: 'Move', unit: back, to: H(3, 2) }), (e) => e.code === 'TooFar');
});

test('an order that leaves a slower robot unable to do its own is refused', () => {
  const w = facing();
  const [slow, fast] = [putRobot(w, 0, H(3, 3)), putRobot(w, 0, H(2, 3))];
  inOrder(w, fast, slow);
  // Ringed by its own side's units but for (4,3), its only way out.
  const out = H(4, 3);
  for (const h of neighbors(H(3, 3))) if (key(h) !== key(out) && !snapshot(w).some((u) => key(u.hex) === key(h))) spawnUnit(w, 0, h, 'tower');
  give(w, 0, { type: 'Move', unit: slow, to: H(5, 2) });
  w.get(fast, 'Move').amount = 9;
  assert.throws(() => give(w, 0, { type: 'Move', unit: fast, to: out }), (e) => e.code === 'InTheWay');
});

test('your plan shows two orders given in the wrong order as they will play out', () => {
  const { w, back, front } = column(true);
  give(w, 0, { type: 'Move', unit: front, to: H(4, 3) });
  give(w, 0, { type: 'Move', unit: back, to: H(3, 3) });
  const plan = projection(w, 0);
  assert.deepEqual([unitsAt(plan, 3, 3)[0].entity, unitsAt(plan, 4, 3)[0].entity], [back, front]);
});

test('a recruit comes out on its own turn', () => {
  const w = facing();
  pool(w, 0, 1);
  const unit = putRobot(w, 0, H(3, 3));
  const [k, u] = [recruitKey(0, 'p0'), robotKey(w, unit)];
  w.setResource('Initiative', { order: [k, u], rolls: { [k]: 20, [u]: 5 } });
  give(w, 0, { type: 'Move', unit, to: H(4, 3) });
  give(w, 0, { type: 'Deploy', from: H(1, 3), at: H(2, 3), recruit: 'p0' });
  moveAll(w);
  assert.deepEqual(w.resource('EventLog').filter((e) => ['Moved', 'Deployed'].includes(e.type)).map((e) => e.type), ['Deployed', 'Moved']);
});

test('the robots strike in the order they moved in', () => {
  const w = facing();
  const [a, b] = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, H(4, 3))];
  inOrder(w, b, a);
  attackPhase(w);
  damageStart(w);
  assert.deepEqual(w.resource('Strikes').order.filter((id) => id === a || id === b), [b, a]);
});
