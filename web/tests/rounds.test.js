// Every faction plans at once and the round plays out phase by phase (sim/orders.js): the orders
// move the units, then every robot strikes (sim/combat.js); and who hides and who notices (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, isContested } from '../js/sim/rules.js';
import { projection, planning, ordersOf } from '../js/sim/orders.js';
import { lineOfSight, hides, stealth, notice, watching, inCover, COVER, AWARE } from '../js/sim/vision.js';
import { percentile, noticing, SURPRISE } from '../js/combat/percentile.js';
import { unitSnapshot } from '../js/sim/rules.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key, line } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { putRobot, nearlyOut } from './robots.js';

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
  const mine = putRobot(w, 0, H(3, 3));
  putRobot(w, 1, H(5, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: mine, to: H(4, 3) } });
  assert.equal(territory.ownerAt(w, H(4, 3)), null, 'nothing happened yet');
  assert.equal(unitsAt(projection(w, 0), 4, 3)[0]?.side, 0, 'but your plan shows it');
  assert.equal(ordersOf(w, 0).length, 1);
  applyCommand(w, { type: 'Ready', side: 0 });
  assert.equal(planning(w), true, 'the rival is not ready yet');
});

test('a faction cannot order another faction\'s unit', () => {
  const w = facing();
  const theirs = putRobot(w, 1, H(5, 3));
  const order = { type: 'Order', side: 0, order: { type: 'Move', unit: theirs, to: H(4, 3) } };
  assert.throws(() => applyCommand(w, order), (e) => e.code === 'NotYours');
  // Hidden, it is not even on the faction's plan.
  w.get(theirs, 'Robot').hidden = true;
  w.get(theirs, 'HexPos').hex = H(6, 3);
  assert.throws(() => applyCommand(w, order), (e) => e.code === 'NoSuchUnit');
});

test('two equal units that reach the same hex together share it, contested, and it earns no one anything', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(5, 3));
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  // A round of blows puts neither out.
  assert.equal(unitsAt(w, 4, 3).length, 2);
  assert.ok(isContested(w, H(4, 3)));
  assert.equal(territory.ownerAt(w, H(4, 3)), null, 'the hex keeps its owner');
  assert.ok(w.resource('EventLog').some((e) => e.type === 'Contested'));
});

test('a unit that puts out the other on a hex they meet on takes it', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(5, 3));
  nearlyOut(w, theirs);
  // It cannot strike back, so the test does not hang on who rolls better.
  const r = w.get(theirs, 'Robot');
  r.spec = { ...r.spec, armed: false };
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  for (let i = 0; i < 6 && w.has(theirs, 'Unit'); i++) {
    attackPhase(w);
    damagePhase(w);
  }
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.side), [0]);
  assert.equal(territory.ownerAt(w, H(4, 3)), 0);
});

test('robots strike in the order of their initiative: one put out first does not strike back', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(5, 3));
  for (const id of [mine, theirs]) nearlyOut(w, id);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [{ type: 'Move', unit: theirs, to: H(4, 3) }] });
  assert.equal(unitsAt(w, 4, 3).length, 1);
});

test('orders play out one step at a time: each faction\'s first order, then each one\'s second', () => {
  const w = facing();
  const a = putRobot(w, 0, H(2, 3));
  const b = putRobot(w, 0, H(3, 3));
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
  assert.deepEqual(phases, ['damage', 'income', 'upkeep', 'plan'], 'with no order left the robots take aim and strike, then income and upkeep');
  assert.equal(w.resource('Turn').round, 2);
});

test('a unit jumps anywhere in its province, and walks one hex beyond it', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 2));
  own(w, 1, 2, 0);
  playRound(w, { 0: [{ type: 'Move', unit: mine, to: H(4, 3) }], 1: [] });
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.side), [0], 'it jumped to (3,3) and walked to (4,3)');
  assert.equal(territory.ownerAt(w, H(4, 3)), 0, 'alone there, it takes the hex');
  assert.ok(w.resource('EventLog').some((e) => e.type === 'Moved'));
});

/** Puts asteroids beside `h`: the hex beyond it (away from the factions' west) becomes above land. */
function shade(w, h) {
  const east = { q: h.q + 1, r: h.r };
  w.get(territory.tileEntity(w, east), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
}

test('a robot that did not strike rolls to hide, better beside the asteroids; one that struck is seen', () => {
  const w = facing();
  const id = putRobot(w, 1, H(7, 2));
  const r = w.get(id, 'Robot');
  const share = () => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      stealth(w, 5);
      if (r.hidden) n++;
    }
    return n / 400;
  };
  const open = share();
  shade(w, H(7, 2));
  assert.ok(inCover(w, H(7, 2)) && COVER === 20);
  const covered = share();
  assert.ok(covered > open + 0.05, `${open} in the open, ${covered} beside the asteroids`);
  r.struck = 5;
  stealth(w, 5);
  assert.equal(r.hidden, false, 'it struck this round');
});

test('a hidden robot is seen from beside it, as far as the pilot\'s Locate Hidden finds, or by a side that noticed it', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(2, 3));
  const theirs = putRobot(w, 1, H(7, 2));
  w.get(theirs, 'Robot').hidden = true;
  const units = () => snapshot(w);
  const t = () => unitSnapshot(w, theirs);
  assert.ok(hides(w, 0, t(), units()), 'far off, it hides');
  assert.ok(!hides(w, 1, t(), units()), 'never from its own side');
  w.get(mine, 'HexPos').hex = H(6, 2);
  assert.ok(!hides(w, 0, t(), units()), 'beside it, it is found');
  w.get(mine, 'HexPos').hex = H(2, 3);
  w.get(theirs, 'Robot').seenBy = [0];
  assert.ok(!hides(w, 0, t(), units()), 'noticed, it is seen');
  assert.ok(hides(w, 2, t(), units()), 'but only by the side that noticed it');
  Object.assign(w.get(theirs, 'Robot'), { hidden: false, seenBy: [] });
  assert.ok(!hides(w, 0, t(), units()), 'not hidden, it is seen');
});

test('noticing one that hides, by the Rolemaster rules: Alertness always, Observation by what the robot did', () => {
  assert.equal(watching(false, false), 0, 'standing still, Observation counts whole');
  assert.equal(watching(true, false), -20, 'less after a move');
  assert.equal(watching(false, true), -40, 'and after a strike');
  assert.equal(watching(true, true), null, 'after both, only Alertness');

  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(6, 3));
  const t = w.get(theirs, 'Robot');
  const tries = (n = 3000) => {
    const seen = { Noticed: 0, Sensed: 0 };
    for (let i = 0; i < n; i++) {
      Object.assign(t, { hidden: true, seenBy: [] });
      for (const e of notice(w, 5)) if (e.side === 0) seen[e.type]++;
    }
    return { noticed: seen.Noticed / n, sensed: seen.Sensed / n };
  };
  const chance = noticing(w.get(mine, 'Robot'));
  const still = tries();
  assert.ok(Math.abs(still.noticed - chance.looking) < 0.03, `${still.noticed} seen, ${chance.looking} on the card`);
  assert.ok(still.sensed > 0, 'a lesser roll only tells that something hides');
  w.get(mine, 'HexPos').hex = H(0, 3);
  assert.ok(AWARE < 6);
  assert.deepEqual(tries(300), { noticed: 0, sensed: 0 }, 'not from further than 5 hexes');
});

test('a robot noticed is seen by that side until it hides again', () => {
  const w = facing();
  const theirs = putRobot(w, 1, H(7, 2));
  const t = w.get(theirs, 'Robot');
  Object.assign(t, { hidden: true, seenBy: [0] });
  stealth(w, 5);
  assert.deepEqual(t.seenBy, []);
});

test('striking from hiding adds the surprise, and gives the robot away', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  const r = w.get(id, 'Robot');
  const ob = () => percentile.figures({}, r)[0][1];
  const plain = ob();
  r.hidden = true;
  assert.equal(ob(), plain + SURPRISE);
  putRobot(w, 1, H(4, 3));
  attackPhase(w);
  damagePhase(w);
  assert.equal(r.hidden, false);
});

test('a blade reaches its own hex and the hexes beside it; a gun its range, with a line of sight', () => {
  const w = facing();
  const blade = putRobot(w, 0, H(3, 3));
  const gun = putRobot(w, 0, H(2, 3), 'Aquarius');
  const theirs = putRobot(w, 1, H(4, 3));
  const aims = () => attackPhase(w).filter((e) => e.type === 'Attacked');
  assert.deepEqual(aims().filter((e) => e.unit === blade).map((e) => e.melee), [true], 'beside it: the hammer');
  assert.deepEqual(aims().filter((e) => e.unit === gun).map((e) => e.melee), [false], 'two hexes off: the cannon');
  w.get(theirs, 'HexPos').hex = H(6, 3);
  assert.deepEqual(aims().filter((e) => e.unit === blade), [], 'three hexes off the hammer cannot reach');
  assert.equal(aims().filter((e) => e.unit === gun).length, 1, 'four hexes off the cannon still can');
});

test('the damage a robot takes stays from round to round', () => {
  const w = facing();
  putRobot(w, 0, H(4, 3));
  const theirs = putRobot(w, 1, H(5, 3));
  const worn = () => w.get(theirs, 'Robot').taken;
  for (let i = 0; i < 3 && worn() === 0; i++) {
    attackPhase(w);
    damagePhase(w);
  }
  const after = worn();
  assert.ok(after > 0, 'it was hit');
  attackPhase(w);
  damagePhase(w);
  assert.ok(!w.has(theirs, 'Unit') || worn() >= after, 'nothing heals by itself');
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

test('a shot needs a line of sight: higher ground between blocks it', () => {
  const w = facing();
  const gun = putRobot(w, 0, H(3, 3), 'Aquarius');
  putRobot(w, 1, H(5, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  assert.ok(!attackPhase(w).some((e) => e.unit === gun), 'the asteroid between them stops the shot');
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.LAND;
  assert.ok(attackPhase(w).some((e) => e.unit === gun), 'with open ground it shoots');
});

test('a walk the rules refuse when it plays out goes as far as it can and stops', () => {
  const w = facing();
  const walker = putRobot(w, 0, H(1, 2));
  own(w, 1, 2, 0);
  w.get(walker, 'Move').amount = 3;
  const to = H(5, 3);
  // Planned: jump to (3,3), the edge of the province (1 move), then walk (4,3), (5,3) (2 more).
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: walker, to } });
  // Before the walk plays out, a tower of yours appears on (5,3): the move is now Blocked.
  spawnUnit(w, 0, to, 'tower');
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  const events = applyCommand(w, { type: 'Step' });
  assert.ok(events.some((e) => e.type === 'Stopped'), 'the order is not skipped');
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [walker], 'it stops on the last hex it could enter');
  assert.equal(w.get(walker, 'Acted').acted, true);
});

test('a plan is made on what the faction knows: hidden robots are not on it', () => {
  const w = facing();
  const hidden = putRobot(w, 1, H(7, 1));
  w.get(hidden, 'Robot').hidden = true;
  assert.ok(!snapshot(projection(w, 0)).some((u) => u.entity === hidden), 'the plan leaves it out');
  assert.ok(snapshot(w).some((u) => u.entity === hidden), 'the game has it');
});

test('a plan grows the province: a unit that walks out alone takes the hex, and a later order jumps to it', () => {
  const w = facing();
  const a = putRobot(w, 0, H(3, 3));
  const b = putRobot(w, 0, H(2, 3));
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
  const a = putRobot(w, 0, H(3, 3));
  const b = putRobot(w, 0, H(2, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(4, 3) } }), (e) => e.code === 'TooFar');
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

test('a unit takes every hex it walks through, not only the one it ends on', () => {
  const w = facing();
  const a = putRobot(w, 0, H(3, 3));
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
  test(`two robots in a line move on behind each other, whichever is ordered first (${backFirst ? 'back' : 'front'} robot first)`, () => {
    const w = facing();
    // front on (3,3), back on (2,3): front walks (4,3), (5,3); back follows to (3,3), (4,3).
    const front = putRobot(w, 0, H(3, 3));
    const back = putRobot(w, 0, H(2, 3));
    const orders = [
      { type: 'Move', unit: front, to: H(5, 3) },
      { type: 'Move', unit: back, to: H(4, 3) },
    ];
    for (const order of backFirst ? orders.reverse() : orders) applyCommand(w, { type: 'Order', side: 0, order });
    const plan = projection(w, 0);
    assert.deepEqual(unitsAt(plan, 5, 3).map((u) => u.entity), [front], 'the plan shows the front robot at (5,3)');
    assert.deepEqual(unitsAt(plan, 4, 3).map((u) => u.entity), [back], 'and the back robot behind it');
    playRound(w, { 0: [], 1: [] });
    assert.deepEqual(unitsAt(w, 5, 3).map((u) => u.entity), [front]);
    assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [back]);
  });
}

test('a faction\'s units pass through one another: one walks through an ally that holds its ground', () => {
  const w = facing();
  const a = putRobot(w, 0, H(2, 3));
  const b = putRobot(w, 0, H(3, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.ok(ordersOf(w, 0)[0].path.some((h) => h.q === H(3, 3).q && h.r === H(3, 3).r), 'its path goes through the ally');
  playRound(w, { 0: [], 1: [] });
  assert.deepEqual(unitsAt(w, 4, 3).map((u) => u.entity), [a], 'it got through');
  assert.deepEqual(unitsAt(w, 3, 3).map((u) => u.entity), [b]);
});
