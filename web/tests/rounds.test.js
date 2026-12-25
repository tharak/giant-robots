// The units take their turns one at a time, by initiative (sim/round.js): what one may do in its turn, and what that does at once
// (sim/combat.js); and who hides and who notices (sim/vision.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyCommand, playNext } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, unitSnapshot, moveReach } from '../js/sim/rules.js';
import { newRound, carryOut, known, strikable, turnNow, turnDone, aiCommand } from '../js/sim/round.js';
import { robotKey, recruitKey, rollInitiative, initiativeOf, placeOf } from '../js/sim/initiative.js';
import { skirmish } from '../js/sim/scenario.js';
import { lineOfSight, hides, stealth, notice, AWARE } from '../js/sim/vision.js';
import { percentile, hiding, skillNow, SURPRISE } from '../js/combat/percentile.js';
import { aimOf, strike, targetsOf } from '../js/sim/combat.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { GROUNDS } from '../js/map/ground.js';
import { explore, SEES, SENSES } from '../js/combat/skills.js';
import { ZOMBIES } from '../js/sim/constants.js';
import { board } from '../js/sim/robots.js';
import { rollPilot } from '../js/combat/hangar.js';
import { Mulberry32 } from '../js/core/rng.js';
import { putRobot, nearlyOut, pool, steadySpec, loaded, MAKES, SLIPS } from './robots.js';

const H = (c, r) => fromOffset(c, r);
const own = (w, c, r, side) => territory.setOwner(w, H(c, r), side);
const unitsAt = (w, c, r) => snapshot(w).filter((u) => u.hex.q === H(c, r).q && u.hex.r === H(c, r).r);

/** The robots `ids` act in this order this round. */
function inOrder(w, ...ids) {
  const order = ids.map((id) => robotKey(w, id));
  w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 30 - i])) });
}

/** The next piece of the round that plays by itself. */
const step = (w) => applyCommand(w, { type: 'Step' });
/** The unit `id` has its turn: only it is in the round's order. */
function turnOf(w, id) {
  w.setResource('Turn', newRound(1));
  inOrder(w, id);
  step(w);
  return w;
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

// ---------------------------------------------------------------- Whose turn it is

/** Three robots, `a` and `c` yours and `b` the rival's, whose turns come in that order. */
function three() {
  const w = facing();
  const [a, b, c] = [putRobot(w, 0, H(2, 3)), putRobot(w, 1, H(6, 3)), putRobot(w, 0, H(3, 3))];
  inOrder(w, a, b, c);
  return { w, a, b, c };
}

test('a round begins with no one\'s turn', () => {
  assert.equal(turnNow(three().w), null);
});

test('the one of the highest initiative has its turn first', () => {
  const { w, a } = three();
  step(w);
  assert.equal(turnNow(w).unit, a);
});

test('when a turn ends the next in the order has theirs, whatever its side', () => {
  const { w, a, b } = three();
  step(w);
  applyCommand(w, { type: 'Pass', side: 0, unit: a });
  step(w);
  assert.equal(turnNow(w).unit, b);
});

test('the round waits for the unit whose turn it is', () => {
  const { w } = three();
  step(w);
  assert.throws(() => step(w), (e) => e.code === 'Awaited');
});

test('a unit cannot move in the turn of another of its side', () => {
  const { w, c } = three();
  step(w);
  assert.throws(() => applyCommand(w, { type: 'Move', side: 0, unit: c, to: H(3, 2) }), (e) => e.code === 'NotItsTurn');
});

test('a side can do nothing in the turn of another side\'s unit', () => {
  const { w, b } = three();
  step(w);
  assert.throws(() => applyCommand(w, { type: 'Move', side: 1, unit: b, to: H(6, 2) }), (e) => e.code === 'NotYourTurn');
});

test('a unit has had its turn once that ends', () => {
  const { w, a } = three();
  step(w);
  applyCommand(w, { type: 'Pass', side: 0, unit: a });
  assert.equal(turnDone(w, a), true);
});

test('a unit has not had its turn while it lasts', () => {
  const { w, a } = three();
  step(w);
  assert.equal(turnDone(w, a), false);
});

test('a unit with nothing it can do is passed over', () => {
  const { w, a, b } = three();
  w.get(a, 'Move').amount = 0;
  step(w);
  assert.equal(turnNow(w).unit, b);
});

test('a wreck is passed over', () => {
  const { w, a, b } = three();
  w.get(a, 'Robot').wreck = true;
  step(w);
  assert.equal(turnNow(w).unit, b);
});

test('a stunned robot loses its turn', () => {
  const { w, a } = three();
  w.get(a, 'Robot').stun = 2;
  step(w);
  assert.equal(turnNow(w), null);
});

test('after the last turn comes the end of the round', () => {
  const w = facing();
  inOrder(w);
  step(w);
  assert.equal(w.resource('Turn').phase, 'end');
});

/** The phase after `phase`. */
function after(phase) {
  const w = facing();
  w.setResource('Turn', { ...newRound(1), phase });
  step(w);
  return w.resource('Turn');
}

test('after the end of a round comes the income', () => {
  assert.equal(after('end').phase, 'income');
});

test('after the income comes the upkeep', () => {
  assert.equal(after('income').phase, 'upkeep');
});

test('after the upkeep come the turns of the next round', () => {
  assert.deepEqual(after('upkeep'), newRound(2));
});

// ---------------------------------------------------------------- What a unit does in its turn

/** Your robot on (3,3), in its turn, and one of the rival's on `at`. */
function duel(at) {
  const w = facing();
  const [mine, foe] = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, at)];
  return { w: turnOf(w, mine), mine, foe };
}
const goes = (f, to) => applyCommand(f.w, { type: 'Move', side: 0, unit: f.mine, to });
const strikes = (f) => applyCommand(f.w, { type: 'Strike', side: 0, unit: f.mine, target: f.foe });

test('a unit that moves is there at once', () => {
  const f = duel(H(6, 3));
  goes(f, H(4, 3));
  assert.equal(unitsAt(f.w, 4, 3)[0]?.entity, f.mine);
});

test('a unit that moved next to an enemy still has its turn: it may strike', () => {
  const f = duel(H(5, 3));
  goes(f, H(4, 3));
  assert.equal(turnNow(f.w).unit, f.mine);
});

test('the turn of a unit that moved with no enemy in reach ends', () => {
  const f = duel(H(6, 3));
  goes(f, H(4, 3));
  assert.equal(turnNow(f.w), null);
});

test('a unit moves once in its turn', () => {
  const f = duel(H(5, 3));
  goes(f, H(4, 3));
  assert.throws(() => goes(f, H(4, 2)), (e) => e.code === 'Acted');
});

test('a strike ends the turn', () => {
  const f = duel(H(4, 3));
  strikes(f);
  assert.equal(turnNow(f.w), null);
});

test('a unit cannot strike what it does not reach', () => {
  const f = duel(H(6, 3));
  assert.throws(() => strikes(f), (e) => e.code === 'NoTarget');
});

test('a robot that must defend itself cannot strike', () => {
  const f = duel(H(4, 3));
  turnNow(f.w).strikes = false;
  assert.throws(() => strikes(f), (e) => e.code === 'MustDefend');
});

test('what a strike puts out falls at once', () => {
  const f = duel(H(4, 3));
  nearlyOut(f.w, f.foe);
  f.w.setResource('Dice', loaded(MAKES));
  strikes(f);
  assert.ok(!f.w.has(f.foe, 'Unit') || f.w.get(f.foe, 'Robot').wreck);
});

/** The level of a pilot of level 1 who puts out a unit of `tier`, or a robot of its own level. */
function levelAfter(tier = null) {
  const f = duel(H(4, 3));
  if (tier) f.w.despawn(f.foe);
  const foe = tier ? spawnUnit(f.w, ZOMBIES, H(4, 3), tier) : f.foe;
  // The pilot of the other tests never learns.
  board(f.w, f.mine, rollPilot(new Mulberry32(1)));
  nearlyOut(f.w, foe);
  f.w.setResource('Dice', loaded(MAKES));
  strike(f.w, f.mine, foe);
  assert.ok(!f.w.has(foe, 'Unit') || f.w.get(foe, 'Robot').wreck, 'it is out');
  return f.w.get(f.mine, 'Robot').spec.pilot.level;
}

test('a pilot of level 1 who beats another alone goes up to level 2', () => {
  assert.equal(levelAfter(), 2);
});

test('a parasite put out is not worth a level', () => {
  assert.equal(levelAfter('zombie'), 1);
});

test('one that ends its turn without a strike parries with all it has', () => {
  const f = duel(H(4, 3));
  applyCommand(f.w, { type: 'Pass', side: 0, unit: f.mine });
  assert.equal(f.w.get(f.mine, 'Robot').parry, 50);
});

test('the enemies a unit could strike from a hex it can go to are those in reach from there', () => {
  const f = duel(H(5, 3));
  assert.deepEqual(strikable(f.w, H(4, 3)).map((u) => u.entity), [f.foe]);
});

test('a command that is refused leaves the turn as it was', () => {
  const f = duel(H(6, 3));
  try { goes(f, H(6, 3)); } catch { /* refused */ }
  assert.deepEqual([turnNow(f.w).unit, f.w.get(f.mine, 'Acted').acted], [f.mine, false]);
});

test('a faction cannot move another faction\'s unit', () => {
  const w = facing();
  assert.throws(() => carryOut(w, { type: 'Move', side: 0, unit: putRobot(w, 1, H(5, 3)), to: H(4, 3) }), (e) => e.code === 'NotYours');
});

test('a side knows nothing of a robot that hides from it', () => {
  const w = facing();
  const id = putRobot(w, 1, H(7, 1));
  w.get(id, 'Robot').hidden = true;
  assert.equal(known(w, 0).has(id, 'Unit'), false);
});

test('a side that nothing hides from knows the game as it is', () => {
  const w = facing();
  putRobot(w, 1, H(7, 1));
  assert.equal(known(w, 0), w);
});

test('a robot that hides in the way stops the one that walks into it', () => {
  const w = facing();
  const mine = putRobot(w, 0, H(1, 1));
  w.get(putRobot(w, 1, H(4, 1)), 'Robot').hidden = true;
  const e = carryOut(w, { type: 'Move', side: 0, unit: mine, to: H(4, 1) })[0];
  assert.deepEqual([e.type, e.why, e.to], ['Stopped', 'blocked', H(3, 1)]);
});

// ---------------------------------------------------------------- What plays by itself

test('the computer strikes an enemy in reach when it has nothing better', () => {
  const f = duel(H(4, 3));
  f.w.get(f.mine, 'Acted').acted = true;
  assert.deepEqual(aiCommand(f.w), { type: 'Strike', side: 0, unit: f.mine, target: f.foe });
});

test('the computer ends the turn of a unit with nothing left to do', () => {
  const f = duel(H(6, 3));
  f.w.get(f.mine, 'Acted').acted = true;
  assert.deepEqual(aiCommand(f.w), { type: 'Pass', side: 0, unit: f.mine });
});

test('with no one\'s turn on, what plays next is a step', () => {
  assert.deepEqual(playNext(three().w).cmd, { type: 'Step' });
});

test('in the turn of a faction\'s unit, what plays next is a command of its side', () => {
  const { w } = three();
  step(w);
  assert.equal(playNext(w).cmd.side, 0);
});

// ---------------------------------------------------------------- Walking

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

// ---------------------------------------------------------------- Deploying

/** The robot `recruit` of your pool comes out of the mothership on `from` onto `at`, whoever's turn it is. */
const deploys = (w, at, recruit = 'p0', from = H(1, 3)) => carryOut(w, { type: 'Deploy', side: 0, from, at, recruit });
/** Your mothership with `n` robots in it. */
function withPool(n = 2) {
  const w = facing();
  pool(w, 0, n);
  return w;
}
/** The same, in the mothership's turn, and its unit. */
function motherships(n) {
  const w = withPool(n);
  const ship = w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0);
  return { w: turnOf(w, ship), ship };
}
/** In that turn, `recruit` is sent out on `at`. */
const sends = (w, at, recruit) => applyCommand(w, { type: 'Deploy', side: 0, from: H(1, 3), at, recruit });

test('a robot is deployed only from a mothership', () => {
  assert.throws(() => deploys(withPool(), H(2, 3), 'p0', H(3, 3)), (e) => e.code === 'NoMothership');
});

test('a robot is deployed only onto a free hex', () => {
  const w = withPool();
  deploys(w, H(2, 3));
  assert.throws(() => deploys(w, H(2, 3), 'p1'), (e) => e.code === 'Occupied');
});

test('a robot comes out beside its mothership, no further', () => {
  assert.throws(() => deploys(withPool(), H(3, 3)), (e) => e.code === 'TooFar');
});

test('a robot that came out may still act', () => {
  const w = withPool();
  deploys(w, H(2, 3));
  assert.equal(unitsAt(w, 2, 3)[0].acted, false);
});

test('a mothership with more robots to send out keeps its turn', () => {
  const { w, ship } = motherships(2);
  sends(w, H(2, 3), 'p0');
  assert.equal(turnNow(w).unit, ship);
});

test('the turn of a mothership ends with the last robot of its pool', () => {
  const { w } = motherships(1);
  sends(w, H(2, 3), 'p0');
  assert.equal(turnNow(w), null);
});

test('a mothership with no robot to send out is passed over', () => {
  const { w } = motherships(0);
  assert.equal(turnNow(w), null);
});

test('a robot comes out only in the turn of its mothership', () => {
  const w = withPool();
  turnOf(w, putRobot(w, 0, H(3, 3)));
  assert.throws(() => sends(w, H(2, 3), 'p0'), (e) => e.code === 'NotItsTurn');
});

test('a robot that came out has its own turn later in the round', () => {
  const w = withPool(1);
  const ship = w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0);
  const [k, u] = [robotKey(w, ship), recruitKey(0, 'p0')];
  w.setResource('Initiative', { order: [k, u], rolls: { [k]: 20, [u]: 5 } });
  step(w);
  sends(w, H(2, 3), 'p0');
  step(w);
  assert.equal(turnNow(w)?.unit, unitsAt(w, 2, 3)[0].entity);
});

// ---------------------------------------------------------------- Hiding and noticing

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
  const mine = putRobot(w, 0, H(3, 3));
  w.get(mine, 'Robot').hidden = true;
  strike(w, mine, putRobot(w, 1, H(4, 3)));
  assert.equal(w.get(mine, 'Robot').hidden, false);
});

/** Whether your robot `frame` on (2,3) would strike a rival on `at`, with one of your own on `friend`. */
function aims(frame, at, friend = null) {
  const w = facing();
  const id = putRobot(w, 0, H(2, 3), frame);
  const foe = putRobot(w, 1, at);
  if (friend) putRobot(w, 0, friend);
  return aimOf(w, id) === foe;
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
  w.setResource('Turn', { ...newRound(1), phase: 'end' });
  step(w);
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
  assert.equal(aimOf(w, gun), null);
});

/** A robot of yours walks two hexes on, through a hex no one holds. */
function through() {
  const w = facing();
  const [walked] = carryOut(w, { type: 'Move', side: 0, unit: putRobot(w, 0, H(3, 3)), to: H(5, 3) });
  return { w, passed: walked.path[0] };
}

test('a unit takes the hexes it walks through', () => {
  const { w, passed } = through();
  assert.equal(territory.ownerAt(w, passed), 0);
});

test('a unit takes the hex it ends on', () => {
  assert.equal(territory.ownerAt(through().w, H(5, 3)), 0);
});

test('units walk round one another, their own side\'s too', () => {
  const w = facing();
  const a = putRobot(w, 0, H(2, 3));
  putRobot(w, 0, H(3, 3));
  const [walked] = carryOut(w, { type: 'Move', side: 0, unit: a, to: H(4, 3) });
  assert.ok(!walked.path.some((h) => key(h) === key(H(3, 3))));
});

/** A gun of yours on (1,1), and two robots of the rival's in its line. */
function lineUp() {
  const w = facing();
  return { w, gun: putRobot(w, 0, H(1, 1), 'Sagittarius'), first: putRobot(w, 1, H(3, 1)), second: putRobot(w, 1, H(5, 1)) };
}
/** Whom the shot of the gun is rolled against, one after the other, with dice that roll `rolls`. */
function shotAt(...rolls) {
  const f = lineUp();
  f.w.setResource('Dice', loaded(...rolls));
  const targets = strike(f.w, f.gun, f.first).filter((e) => e.type === 'Fought' && e.unit === f.gun && e.target !== null).map((e) => (e.target === f.first ? 'first' : 'second'));
  return [...new Set(targets)];
}

test('a gun aims at the first robot on its line', () => {
  const { w, gun, first, second } = lineUp();
  assert.deepEqual(targetsOf(w, unitSnapshot(w, gun), snapshot(w)).map((t) => t.entity).filter((id) => id === first || id === second), [first]);
});

test('a shot that hits stops', () => {
  assert.deepEqual(shotAt(MAKES), ['first']);
});

test('a shot that misses flies on to the next', () => {
  // 5 and under rolls again, and takes that away.
  assert.deepEqual(shotAt(5, 60), ['first', 'second']);
});

test('drones fly over whatever stands between', () => {
  const w = facing();
  const spec = steadySpec('Aquarius');
  const drones = spawnUnit(w, 0, H(2, 3), 'robot', false, 0, { spec: { ...spec, attachments: spec.attachments.map((a) => (a.kind === 'cannon' ? { ...a, kind: 'drones' } : a)) } });
  putRobot(w, 0, H(3, 3));
  w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain').terrain = TERRAIN.ABOVE_LAND;
  const foe = putRobot(w, 1, H(5, 3));
  assert.equal(aimOf(w, drones), foe);
});

// ---------------------------------------------------------------- Initiative

test('a game starts with every recruit\'s initiative rolled', () => {
  const w = skirmish(3);
  assert.ok(w.resource('Roster')[0].every((r) => initiativeOf(w, recruitKey(0, r.id)) !== null));
});

test('a new round rolls anew', () => {
  const w = facing();
  const id = putRobot(w, 0, H(3, 3));
  w.setResource('Initiative', { order: [robotKey(w, id)], rolls: { [robotKey(w, id)]: 99 } });
  w.setResource('Turn', { ...newRound(1), phase: 'upkeep' });
  step(w);
  assert.notEqual(initiativeOf(w, robotKey(w, id)), 99);
});

/** The keys of the round's order on a real map, the motherships' and the others'. */
function ranks() {
  const w = skirmish(3);
  const { order, rolls } = w.resource('Initiative');
  const ships = new Set(w.query('Base', 'Robot').map((id) => robotKey(w, id)));
  return { order, rolls, ships };
}

test('the motherships come first in the order', () => {
  const { order, ships } = ranks();
  assert.ok(order.slice(0, ships.size).every((k) => ships.has(k)));
});

test('after them the order goes from the highest roll to the lowest', () => {
  const { order, rolls, ships } = ranks();
  const others = order.slice(ships.size).map((k) => rolls[k]);
  assert.deepEqual(others, [...others].sort((a, b) => b - a));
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
