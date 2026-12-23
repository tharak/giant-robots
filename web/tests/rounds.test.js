// Every faction plans at once and the round plays out phase by phase (sim/orders.js): the orders
// move the units, then every robot strikes (sim/combat.js); and who hides and who notices (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot } from '../js/sim/rules.js';
import { projection, planning, ordersOf, carryOut } from '../js/sim/orders.js';
import { lineOfSight, hides, stealth, notice, AWARE } from '../js/sim/vision.js';
import { percentile, noticing, canHide, hiding, skillNow, reachOf, SURPRISE } from '../js/combat/percentile.js';
import { unitSnapshot, moveReach } from '../js/sim/rules.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key, line } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { GROUNDS } from '../js/map/ground.js';
import { explore } from '../js/combat/skills.js';
import { putRobot, nearlyOut, pool, steadySpec } from './robots.js';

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

test('of two units that step onto a hex together the one of higher initiative gets it; the other stops short', () => {
  const won = [0, 0];
  for (let seed = 1; seed <= 40; seed++) {
    const w = facing();
    w.resource('Dice').state = seed * 7919;
    const ids = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, H(5, 3))];
    playMoves(w, { 0: [{ type: 'Move', unit: ids[0], to: H(4, 3) }], 1: [{ type: 'Move', unit: ids[1], to: H(4, 3) }] });
    const [u, ...more] = unitsAt(w, 4, 3);
    assert.equal(more.length, 0, 'a hex holds one unit');
    won[u.side]++;
    assert.equal(territory.ownerAt(w, H(4, 3)), u.side);
    const other = ids[1 - u.side];
    assert.deepEqual(w.get(other, 'HexPos').hex, H(u.side ? 3 : 5, 3), 'the other stands where it was');
    const stop = w.resource('EventLog').find((e) => e.type === 'Stopped');
    assert.deepEqual([stop.unit, stop.why, stop.path.length], [other, 'met', 0]);
  }
  assert.ok(won[0] > 5 && won[1] > 5, `the same robots, so either may: ${won}`);
});

test('two units that would change places both stop, and so does one whose way is taken by one that stands', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  const theirs = putRobot(w, 1, H(4, 3));
  own(w, 4, 3, 1);
  // Each plans on the other gone: hidden from it.
  for (const id of [mine, theirs]) w.get(id, 'Robot').hidden = true;
  const orders = [{ type: 'Move', side: 0, unit: mine, to: H(4, 3), path: [H(4, 3)] }, { type: 'Move', side: 1, unit: theirs, to: H(3, 3), path: [H(3, 3)] }];
  w.setResource('Orders', [[orders[0]], [orders[1]], []]);
  for (let f = 0; f < 2; f++) applyCommand(w, { type: 'Ready', side: f });
  const stops = applyCommand(w, { type: 'Step' }).filter((e) => e.type === 'Stopped');
  assert.deepEqual(stops.map((e) => e.why), ['blocked', 'blocked']);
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

test('a robot runs as far as its moves go and sprints 2 hexes more on a roll; one that slips has spent its move', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 2));
  own(w, 1, 2, 0);
  w.get(mine, 'Move').amount = 2;
  const u = () => unitSnapshot(w, mine);
  const ways = moveReach(w, u());
  assert.deepEqual([ways.get(key(H(3, 2))).chance, ways.get(key(H(3, 2))).sure], [1, 2]);
  const far = ways.get(key(H(5, 2)));
  assert.deepEqual([far.chance, far.sure, far.path.length], [u().odds.sprint, 2, 4], 'the two last hexes take the roll');
  assert.equal(ways.get(key(H(6, 2))), undefined, 'and no further');
  let there = 0;
  const N = 300;
  for (let i = 0; i < N; i++) {
    const copy = w.clone();
    copy.resource('Dice').state = i * 104729;
    const [e] = carryOut(copy, { type: 'Move', side: 0, unit: mine, to: H(5, 2) });
    if (e.type === 'Moved') there++;
    else assert.deepEqual([e.why, e.to], ['sprint', far.path[1]], 'it only ran');
    assert.equal(copy.get(mine, 'Acted').acted, true);
  }
  assert.ok(Math.abs(there / N - far.chance) < 0.1, `${there / N}, ${far.chance} on the card`);
});

test('a step above or below land takes a roll each, and one that slips stops before it, its move spent', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(3, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  const way = moveReach(w, unitSnapshot(w, mine)).get(key(H(4, 3)));
  assert.deepEqual([way.chance, way.sure, way.cost], [unitSnapshot(w, mine).odds.above, 0, 2]);
  const ends = { Moved: 0, Stopped: 0 };
  for (let i = 0; i < 100; i++) {
    const copy = w.clone();
    copy.resource('Dice').state = i * 104729;
    const [e] = carryOut(copy, { type: 'Move', side: 0, unit: mine, to: H(4, 3) });
    ends[e.type]++;
    if (e.type === 'Stopped') assert.deepEqual([e.why, e.path.length], ['above', 0]);
    assert.equal(copy.get(mine, 'Acted').acted, true);
  }
  assert.ok(ends.Moved > 0 && ends.Stopped > 0, JSON.stringify(ends));
  assert.deepEqual(unitsAt(projectionWith(w, mine, H(4, 3)), 4, 3).map((u) => u.entity), [mine], 'a plan takes every roll for made');
});

test('a robot deployed comes out beside the mothership and may walk on; only from there, and only onto a free hex', () => {
  const w = facing();
  pool(w, 0, 3);
  const deploy = (recruit, at, from = H(1, 3)) => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Deploy', from, at, recruit } });
  assert.throws(() => deploy('p0', H(2, 3), H(3, 3)), (e) => e.code === 'NoMothership');
  deploy('p0', H(2, 3));
  assert.throws(() => deploy('p1', H(2, 3)), (e) => e.code === 'Occupied');
  deploy('p1', H(4, 3));
  playMoves(w, { 0: [], 1: [] });
  const [beside, on] = [unitsAt(w, 2, 3)[0], unitsAt(w, 4, 3)[0]];
  assert.deepEqual([beside.side, beside.acted, on.side, on.acted], [0, false, 0, true], 'one that only comes out may still act');
  assert.equal(territory.ownerAt(w, H(4, 3)), 0);
});

/** Your plan with that move ordered. */
function projectionWith(w, unit, to) {
  const copy = w.clone();
  applyCommand(copy, { type: 'Order', side: 0, order: { type: 'Move', unit, to } });
  return projection(copy, 0);
}

/** Makes the ground of `h` `ground` (map/ground.js). */
const lay = (w, h, ground) => Object.assign(w.get(territory.tileEntity(w, h), 'TileTerrain'), { terrain: GROUNDS[ground].terrain, ground });

test('a robot hides, on a roll, only where its pilot is at home in what gives cover, or anywhere in camouflage', () => {
  const w = facing();
  const at = H(4, 3);
  const id = putRobot(w, 1, at);
  const r = w.get(id, 'Robot');
  /** The share of rounds it hides on `ground`, with 15 in `skill` and none in the other skills that serve to hide. */
  const share = (ground, skill, more = {}) => {
    lay(w, at, ground);
    const spec = steadySpec();
    const now = (name) => skillNow({ ...r, spec }, name);
    // What is on it is worth just what the skill lacks.
    const helps = { Climbing: 'grapple', Swimming: null, Stalking: null }[skill];
    r.spec = { ...spec, ...more, attachments: [...spec.attachments, ...(more.attachments ?? []), ...(helps ? [{ kind: helps, bonus: Math.max(0, 15 - now(skill)), on: 'onWaist' }] : [])] };
    let n = 0;
    for (let i = 0; i < 400; i++) {
      stealth(w, 5);
      if (r.hidden) n++;
    }
    return n / 400;
  };
  assert.equal(share('open'), 0, 'not in the open');
  assert.equal(share('space'), 0);
  const chance = hiding(r);
  assert.ok(Math.abs(share('asteroids', 'Climbing') - chance) < 0.08, 'among asteroids, as likely as the card says');
  assert.equal(canHide(r, GROUNDS.forest), reachOf(r).covers.stalk);
  assert.ok(share('open', null, { attachments: [{ kind: 'camouflage', bonus: 10, on: 'onBack' }] }) > 0, 'in camouflage, anywhere');
  r.struck = 5;
  stealth(w, 5);
  assert.equal(r.hidden, false, 'it struck this round');
});

test('what a pilot is at home in: a step of Climbing or Scaling, of Swimming, of Stalking', () => {
  const covers = (t) => explore((name) => t[name] ?? 0).covers;
  assert.deepEqual(covers({}), { climb: false, swim: false, stalk: false });
  assert.deepEqual(covers({ Scaling: 15, 'Flying/Gliding': 90 }), { climb: true, swim: false, stalk: false });
  assert.deepEqual(covers({ Swimming: 15, Stalking: 15 }), { climb: false, swim: true, stalk: true });
});

test('a forest costs two moves, one for a pilot good at Stalking, and blocks the sight of what is behind it', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  lay(w, H(4, 3), 'forest');
  const cost = () => moveReach(w, unitSnapshot(w, id)).get(key(H(4, 3)));
  assert.deepEqual([cost().cost, cost().chance], [explore((name) => skillNow(w.get(id, 'Robot'), name)).costs.forest, 1]);
  assert.deepEqual([14, 15].map((n) => explore(() => n).costs.forest), [2, 1]);
  assert.equal(lineOfSight(w, H(3, 3), H(4, 3)), true);
  assert.equal(lineOfSight(w, H(3, 3), H(5, 3)), false);
  assert.equal(lineOfSight(w, H(4, 3), H(6, 3)), true, 'out of the forest it sees well');
});

test('a hidden robot is seen from beside it, or by a side that noticed it', () => {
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
  w.get(mine, 'HexPos').hex = H(5, 2);
  assert.ok(hides(w, 0, t(), units()), 'two hexes off, it is not');
  w.get(theirs, 'Robot').seenBy = [0];
  assert.ok(!hides(w, 0, t(), units()), 'noticed, it is seen');
  assert.ok(hides(w, 2, t(), units()), 'but only by the side that noticed it');
  Object.assign(w.get(theirs, 'Robot'), { hidden: false, seenBy: [] });
  assert.ok(!hides(w, 0, t(), units()), 'not hidden, it is seen');
});

test('noticing one that hides: Observation every round, whatever the robot did, and Locate Hidden to find one it only senses', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 1));
  const theirs = putRobot(w, 1, H(7, 1));
  const t = w.get(theirs, 'Robot');
  const tries = (n = 4000) => {
    const seen = { Noticed: 0, Sensed: 0 };
    for (let i = 0; i < n; i++) {
      Object.assign(t, { hidden: true, seenBy: [] });
      for (const e of notice(w)) if (e.side === 0) seen[e.type]++;
    }
    return { noticed: seen.Noticed / n, sensed: seen.Sensed / n };
  };
  // Alone: the mothership sees nothing.
  const chance = noticing(w.get(mine, 'Robot'));
  const still = tries();
  assert.ok(Math.abs(still.noticed - chance) < 0.03, `${still.noticed} seen, ${chance} on the card`);
  assert.ok(still.sensed > 0, 'a lesser roll may only tell that something hides');
  w.get(mine, 'Acted').acted = true;
  w.get(mine, 'Robot').struck = 5;
  assert.ok(Math.abs(tries().noticed - chance) < 0.03, 'the same after a move and a strike');
  w.get(theirs, 'HexPos').hex = { q: H(1, 1).q + AWARE + 1, r: H(1, 1).r };
  assert.deepEqual(tries(300), { noticed: 0, sensed: 0 }, 'not from further than it can');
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

test('a blade reaches the hexes beside it; a gun its range, with a line of sight', () => {
  const w = facing();
  const blade = putRobot(w, 0, H(3, 3));
  const gun = putRobot(w, 0, H(2, 3), 'Aquarius');
  const theirs = putRobot(w, 1, H(4, 3));
  const aims = () => attackPhase(w).filter((e) => e.type === 'Attacked');
  assert.deepEqual(aims().filter((e) => e.unit === blade).map((e) => e.melee), [true], 'beside it: the hammer');
  assert.deepEqual(aims().filter((e) => e.unit === gun), [], 'its own robot stands in the line of the cannon');
  w.get(blade, 'HexPos').hex = H(3, 2);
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

test('a walk whose way is blocked when it plays out goes as far as it can and stops', () => {
  const w = facing();
  const walker = putRobot(w, 0, H(3, 3));
  const to = H(5, 3);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: walker, to } });
  const [near] = ordersOf(w, 0)[0].path;
  // Before the walk plays out, a tower of yours appears on (5,3).
  spawnUnit(w, 0, to, 'tower');
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  const stop = applyCommand(w, { type: 'Step' }).find((e) => e.type === 'Stopped');
  assert.deepEqual([stop.why, stop.path], ['blocked', [near]], 'the order is not skipped');
  assert.deepEqual(w.get(walker, 'HexPos').hex, near, 'it stops on the last hex it could enter');
  assert.equal(w.get(walker, 'Acted').acted, true);
});

test('a plan is made on what the faction knows: hidden robots are not on it', () => {
  const w = facing();
  const hidden = putRobot(w, 1, H(7, 1));
  w.get(hidden, 'Robot').hidden = true;
  assert.ok(!snapshot(projection(w, 0)).some((u) => u.entity === hidden), 'the plan leaves it out');
  assert.ok(snapshot(w).some((u) => u.entity === hidden), 'the game has it');
});

test('a plan grows the province: a unit that walks out takes the hex, and a later order may follow it', () => {
  const w = facing();
  const a = putRobot(w, 0, H(3, 3));
  const b = putRobot(w, 0, H(2, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.equal(territory.ownerAt(projection(w, 0), H(4, 3)), 0, 'the plan shows (4,3) yours');
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(4, 4) } });
  applyCommand(w, { type: 'Ready', side: 0 });
  applyCommand(w, { type: 'Ready', side: 1 });
  applyCommand(w, { type: 'Step' });
  assert.equal(territory.ownerAt(w, H(4, 3)), 0, 'taken in the move phase, after the step');
  applyCommand(w, { type: 'Step' });
  assert.deepEqual(unitsAt(w, 4, 4).map((u) => u.entity), [b], 'the second order played as planned');
});

test('a hex an ally was ordered to is taken', () => {
  const w = facing();
  const a = putRobot(w, 0, H(3, 3));
  const b = putRobot(w, 0, H(2, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: b, to: H(4, 3) } }), (e) => e.code === 'Blocked');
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

test('two robots in a line move on behind each other, the front one ordered first', () => {
  const w = facing();
  const front = putRobot(w, 0, H(3, 3));
  const back = putRobot(w, 0, H(2, 3));
  const give = (unit, to) => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit, to } });
  assert.throws(() => give(back, H(3, 3)), (e) => e.code === 'Blocked', 'the front one still stands there');
  give(front, H(5, 3));
  give(back, H(4, 3));
  playMoves(w, { 0: [], 1: [] });
  assert.deepEqual([unitsAt(w, 5, 3)[0].entity, unitsAt(w, 4, 3)[0].entity], [front, back]);
});

test('units walk round one another, their own side\'s too', () => {
  const w = facing();
  const a = putRobot(w, 0, H(2, 3));
  putRobot(w, 0, H(3, 3));
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: a, to: H(4, 3) } });
  const { path } = ordersOf(w, 0)[0];
  assert.equal(path.length, 3, 'a hex more than straight on');
  assert.ok(!path.some((h) => key(h) === key(H(3, 3))));
});

test('a shot goes for the first robot on its line, its own side\'s included; a miss flies on, a hit or a parry stops it', () => {
  const w = facing();
  const gun = putRobot(w, 0, H(1, 1), 'Sagittarius');
  const first = putRobot(w, 1, H(3, 1));
  const second = putRobot(w, 1, H(5, 1));
  const aimed = () => attackPhase(w).filter((e) => e.type === 'Attacked' && e.unit === gun).map((e) => e.hex);
  assert.deepEqual(aimed(), [H(3, 1)], 'the second stands behind the first');
  // One of its own in the line: no shot at the one behind it.
  w.get(first, 'Side').side = 0;
  assert.ok(!aimed().some((h) => key(h) === key(H(5, 1))));
  w.get(first, 'Side').side = 1;
  // Of many shots, those that miss the first are rolled again against the second, and no others.
  const shots = [0, 0];
  const n = (id) => (id === first ? 0 : 1);
  for (let i = 0; i < 150; i++) {
    for (const id of [first, second]) Object.assign(w.get(id, 'Robot'), { taken: 0, stun: 0, wounds: 0, parts: Object.fromEntries(Object.keys(w.get(id, 'Robot').parts).map((p) => [p, 0])), pierced: {} });
    w.get(gun, 'Robot').down = false;
    attackPhase(w);
    const fired = damagePhase(w).filter((e) => e.type === 'Fought' && e.unit === gun && e.target !== undefined);
    const by = fired.map((e) => n(e.target));
    assert.ok(by.length <= 2 && by[0] === 0, 'the first is always the first');
    shots[0]++;
    if (by.length === 2) {
      shots[1]++;
      assert.ok(fired[0].tone === 'miss' && !fired[0].parried, 'only a miss flies on');
    }
    if ([first, second, gun].some((id) => !w.has(id, 'Unit') || w.get(id, 'Robot').wreck)) break;
  }
  assert.ok(shots[1] > 0 && shots[1] < shots[0], `${shots}`);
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
