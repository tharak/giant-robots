// The player's actions on a live game: whose turn it is, moving, striking, deploying, skipping and replaying.
// These run the same code as the page, without the page.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  newSession as startSession,
  callRecruit,
  act,
  click,
  endTurn,
  aiStep,
  startReplay,
  clearSelection,
  playerTurn,
  deploying,
  held,
  heldTargets,
  heldPrey,
  preyAt,
  heldPreview,
  floating,
  drop,
  grab,
  wayOfHeld,
  draggable,
  canSkip,
  skip,
  skipDone,
  restart,
  stepTime,
  SKIP_STEP_MS,
  seatName,
} from '../js/game/session.js';
import { logHtml, header, panel } from '../js/game/text.js';
import { emojiHexes } from '../js/ascii/view.js';
import { sampleSession } from '../js/game/sample.js';
import { moveSampleUnit, freeLandHexes } from '../js/sim/sample.js';
import { placementSpots, reachTargets } from '../js/game/targets.js';
import { SCAVENGERS } from '../js/sim/constants.js';
import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { newRound } from '../js/sim/round.js';
import { robotKey } from '../js/sim/initiative.js';
import { snapshot, spawnBase, spawnUnit } from '../js/sim/rules.js';
import { named, wreck } from '../js/sim/robots.js';
import { refit } from '../js/combat/hangar.js';
import { reserves, POOL_SIZE } from '../js/sim/roster.js';
import * as territory from '../js/sim/territory.js';
import { treasuryOf } from '../js/sim/treasury.js';
import { fromOffset, distance, sameHex } from '../js/core/hex.js';
import { putRobot, pool, steadySpec } from './robots.js';

const H = (c, r) => fromOffset(c, r);

/**
 * A game: your mothership on (1,3) with a pool of three plain robots (p0 to p2), your robots `a` on (3,3) and `b` on (2,2), and a rival's
 * robot `foe` on `at`. The round's order is `order`, by those names and `ship` for your mothership. The first of them has its turn.
 */
function game({ at = H(5, 3), order = ['a', 'b', 'foe'], players = 1, change = () => {} } = {}) {
  let ids;
  const build = () => {
    const w = blankWorld();
    spawnBase(w, 0, H(1, 3), 20);
    spawnBase(w, 1, H(7, 3), 20);
    for (const c of [1, 2, 3]) territory.setOwner(w, H(c, 3), 0);
    for (const c of [6, 7]) territory.setOwner(w, H(c, 3), 1);
    pool(w, 0, 3);
    ids = { ship: w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0), a: putRobot(w, 0, H(3, 3)), b: putRobot(w, 0, H(2, 2)), foe: putRobot(w, 1, at) };
    const keys = order.map((name) => robotKey(w, ids[name]));
    w.setResource('Initiative', { order: keys, rolls: Object.fromEntries(keys.map((k, i) => [k, 20 - i])) });
    w.setResource('Turn', newRound(1));
    change(w, ids);
    if (order.length) applyCommand(w, { type: 'Step' });
    return w;
  };
  const s = startSession(1, { build }, players);
  return { s, ...ids, cellOf: (h) => emojiHexes(s).cells.find((c) => sameHex(c.h, h)) };
}
/** A game in your mothership's turn. */
const inPort = (more) => game({ order: ['ship', 'a', 'foe'], ...more });
/** The same, with a recruit held. */
function holding() {
  const f = inPort();
  callRecruit(f.s, 'p0');
  return f;
}
const hexOf = (s, id) => s.game.get(id, 'HexPos').hex;
const on = (s, h) => snapshot(s.world).find((u) => sameHex(u.hex, h));
const coinsOf = (s) => treasuryOf(s.world, territory.provinces(s.world, 0)[0]);

// ---------------------------------------------------------------- Whose turn it is

test('a new game has nothing on record', () => {
  assert.equal(game().s.history.length, 0);
});

test('in the turn of a unit of yours the game waits for you', () => {
  assert.equal(playerTurn(game().s), true);
});

test('in the turn of a rival\'s unit it does not', () => {
  assert.equal(playerTurn(game({ order: ['foe'] }).s), false);
});

test('the unit whose turn it is is picked up by itself', () => {
  const { s, a } = game();
  assert.equal(held(s).unit, a);
});

test('while it waits for you nothing plays by itself', () => {
  const { s } = game();
  aiStep(s);
  assert.equal(s.history.length, 0);
});

test('ending the turn passes it on', () => {
  const { s } = game();
  endTurn(s);
  assert.equal(playerTurn(s), false);
});

test('after your turn the next of yours in the order is picked up', () => {
  const { s, b } = game();
  endTurn(s);
  aiStep(s);
  assert.equal(held(s).unit, b);
});

test('in a rival\'s turn the computer plays', () => {
  const { s } = game({ order: ['foe'] });
  aiStep(s);
  assert.equal(s.history[0].side, 1);
});

test('the header says whose turn it is, and what it can do', () => {
  assert.match(header(game().s), /Round 1 \| Your turn, .*: move, or end its turn/);
});

test('the header says so when it can strike too', () => {
  assert.match(header(game({ at: H(4, 3) }).s), /move or strike/);
});

test('the header tells a rival\'s turn', () => {
  assert.match(header(game({ order: ['foe'] }).s), /Faction 1\) acts/);
});

test('a unit that has had its turn is dimmed', () => {
  const { s, cellOf } = game();
  endTurn(s);
  assert.equal(cellOf(H(3, 3)).acted, true);
});

test('a unit whose turn is to come is not dimmed', () => {
  assert.equal(game().cellOf(H(2, 2)).acted, false);
});

// ---------------------------------------------------------------- Moving

test('a unit in its turn can go where its moves take it', () => {
  const { s, a } = game();
  assert.deepEqual(heldTargets(s), reachTargets(s.game, a));
});

test('the hexes it can go to are ringed', () => {
  assert.equal(game().cellOf(H(3, 2)).mark, 'ring');
});

test('a click on one of them sends it there at once', () => {
  const { s, a } = game();
  click(s, H(3, 2));
  assert.deepEqual(hexOf(s, a), H(3, 2));
});

test('a move is one command on record', () => {
  const { s, a } = game();
  click(s, H(3, 2));
  assert.deepEqual(s.history.map((r) => r.cmd), [{ type: 'Move', unit: a, to: H(3, 2), side: 0 }]);
});

test('a click where it cannot go does nothing', () => {
  const { s } = game();
  click(s, H(8, 6));
  assert.equal(s.history.length, 0);
});

test('a click where it cannot go keeps it picked up', () => {
  const { s, a } = game();
  click(s, H(8, 6));
  assert.equal(held(s).unit, a);
});

test('a click on another unit of yours shows that one', () => {
  const { s, b } = game();
  click(s, H(2, 2));
  assert.deepEqual([s.selected, s.looks], [b, b]);
});

test('while you look at another unit nothing is held', () => {
  const { s } = game();
  click(s, H(2, 2));
  assert.equal(held(s), null);
});

test('letting go goes back to the unit whose turn it is', () => {
  const { s, a } = game();
  click(s, H(2, 2));
  clearSelection(s);
  assert.equal(held(s).unit, a);
});

test('only the unit whose turn it is can be dragged', () => {
  const { s } = game();
  assert.deepEqual([draggable(s, H(3, 3)), draggable(s, H(2, 2))], [true, false]);
});

test('a unit that has moved cannot be dragged', () => {
  const { s, a } = game({ at: H(4, 3) });
  s.game.get(a, 'Acted').acted = true;
  assert.equal(draggable(s, H(3, 3)), false);
});

test('dropping it on a hex it can go to moves it', () => {
  const { s, a } = game();
  grab(s);
  drop(s, H(3, 2));
  assert.deepEqual(hexOf(s, a), H(3, 2));
});

test('dropping it where it cannot go moves nothing', () => {
  const { s } = game();
  grab(s);
  drop(s, H(8, 6));
  assert.equal(s.history.length, 0);
});

test('a unit carried floats under the finger', () => {
  const { s, a } = game();
  s.carried = true;
  assert.equal(floating(s).unit, a);
});

test('a unit not carried does not float: it is shown on the hex pointed at', () => {
  const { s, a } = game();
  s.hover = H(3, 2);
  assert.deepEqual([floating(s), heldPreview(s).unit, heldPreview(s).at], [null, a, H(3, 2)]);
});

test('no preview shows where it cannot go', () => {
  const { s } = game();
  s.hover = H(8, 6);
  assert.equal(heldPreview(s), null);
});

test('the way of the held unit goes from its hex to the one asked for', () => {
  const { points } = wayOfHeld(game().s, H(3, 1));
  assert.deepEqual([points[0], points.at(-1)], [H(3, 3), H(3, 1)]);
});

test('there is no way where the held unit cannot go', () => {
  assert.equal(wayOfHeld(game().s, H(8, 6)), null);
});

test('the hex of a robot that hides from you is lit as any other: nothing gives it away', () => {
  const { s, foe } = game({ at: H(4, 2), change: (w, ids) => { w.get(ids.a, 'HexPos').hex = H(2, 4); w.get(ids.foe, 'Robot').hidden = true; } });
  assert.ok(heldTargets(s).some((h) => sameHex(h, hexOf(s, foe))));
});

/** A game after a command for a unit that is not there. */
function refused() {
  const { s } = game();
  return { s, ok: act(s, { type: 'Move', unit: 999999, to: H(3, 2) }) };
}

test('a refused command says so', () => {
  assert.equal(refused().ok, false);
});

test('a refused command reports why', () => {
  assert.match(refused().s.message, /Can't do that: it is another unit's turn/);
});

test('a refused command is not on record', () => {
  assert.equal(refused().s.history.length, 0);
});

// ---------------------------------------------------------------- Striking

test('an enemy in reach is one the unit can strike', () => {
  const { s, foe } = game({ at: H(4, 3) });
  assert.deepEqual(heldPrey(s).map((t) => t.entity), [foe]);
});

test('an enemy it can strike has a border of its own', () => {
  assert.equal(game({ at: H(4, 3) }).cellOf(H(4, 3)).mark, 'prey');
});

test('a click on it strikes it', () => {
  const { s, a, foe } = game({ at: H(4, 3) });
  click(s, H(4, 3));
  assert.deepEqual(s.history[0].cmd, { type: 'Strike', unit: a, target: foe, side: 0 });
});

test('an enemy out of reach is no one to strike', () => {
  assert.equal(preyAt(game().s, H(5, 3)), null);
});

test('pointing at a hex shows whom the unit could strike from there', () => {
  const { s, foe } = game();
  s.hover = H(4, 3);
  assert.deepEqual(heldPrey(s).map((t) => t.entity), [foe]);
});

test('the panel leaves the unit whose turn it is to its card', () => {
  assert.doesNotMatch(panel(game().s), /\(yours\)/);
});

test('the scavengers are called what they are', () => {
  assert.equal(seatName(game().s, SCAVENGERS), 'Scavengers');
});

test('the panel tells the odds of a strike pointed at', () => {
  const { s } = game({ at: H(4, 3) });
  s.hover = H(4, 3);
  assert.match(panel(s), /Click to strike .*: \d+% to hit/);
});

// ---------------------------------------------------------------- Deploying

test('in the mothership\'s turn you may deploy', () => {
  assert.equal(deploying(inPort().s), true);
});

test('in the turn of a robot you may not', () => {
  assert.equal(deploying(game().s), false);
});

test('calling a recruit holds it', () => {
  assert.equal(holding().s.recruit, 'p0');
});

test('calling a recruit in the turn of a robot says when it can come out', () => {
  const { s } = game();
  callRecruit(s, 'p0');
  assert.match(s.message, /mothership's turn/);
});

test('a recruit held is told as such', () => {
  const { unit, recruit, from } = held(holding().s);
  assert.deepEqual([unit, recruit, from], [null, 'p0', null]);
});

test('a recruit held can go beside the mothership', () => {
  const { s } = holding();
  assert.deepEqual(heldTargets(s), placementSpots(s.world, 0, 'p0'));
});

test('no recruit goes further than beside the mothership', () => {
  assert.ok(heldTargets(holding().s).every((h) => distance(h, H(1, 3)) === 1));
});

test('a recruit held floats under the pointer', () => {
  const { s } = holding();
  assert.deepEqual(floating(s), held(s));
});

test('a click on a lit hex sends it out there at once', () => {
  const { s } = holding();
  click(s, H(1, 2));
  assert.equal(on(s, H(1, 2)).name, steadySpec().called);
});

test('a recruit sent out is no longer held', () => {
  const { s } = holding();
  click(s, H(1, 2));
  assert.equal(s.recruit, null);
});

test('a recruit costs no minerals', () => {
  const { s } = holding();
  const before = coinsOf(s);
  click(s, H(1, 2));
  assert.equal(coinsOf(s), before);
});

test('after one robot the mothership may send another', () => {
  const { s, ship } = holding();
  s.game.get(ship, 'Coins').coins = 100;
  click(s, H(1, 2));
  assert.equal(deploying(s), true);
});

test('a robot sent out is out of the pool', () => {
  const { s } = holding();
  click(s, H(1, 2));
  assert.ok(!reserves(s.world, 0).some((r) => r.id === 'p0'));
});

test('clicking a hex a recruit cannot go to lets it go', () => {
  const { s } = holding();
  click(s, H(8, 6));
  assert.equal(s.recruit, null);
});

test('clicking a hex a recruit cannot go to deploys nothing', () => {
  const { s } = holding();
  click(s, H(8, 6));
  assert.equal(s.history.length, 0);
});

test('letting go drops a held recruit', () => {
  const { s } = holding();
  clearSelection(s);
  assert.equal(s.recruit, null);
});

test('a battle starts with no robots out', () => {
  const s = startSession(9);
  assert.equal(snapshot(s.world).filter((u) => u.side === 0 && !s.world.has(u.entity, 'Base')).length, 0);
});

test('a battle starts with the whole pool in the mothership', () => {
  const s = startSession(9);
  assert.equal(reserves(s.world, s.me).length, POOL_SIZE);
});

// ---------------------------------------------------------------- Skipping and replaying

test('while a rival acts you can skip', () => {
  assert.equal(canSkip(game({ order: ['foe'] }).s), true);
});

test('in your own turn there is nothing to skip', () => {
  assert.equal(canSkip(game().s), false);
});

test('during a skip each step is short', () => {
  const { s } = game({ order: ['foe', 'a'] });
  skip(s);
  assert.equal(stepTime(s), SKIP_STEP_MS);
});

test('a step in which a robot puts parts on stays longer than one in which it only walks', () => {
  const { s, foe } = game({ order: ['foe', 'a'] });
  const walk = { type: 'Moved', unit: foe, path: [H(4, 3)] };
  const time = (events) => stepTime({ ...s, lastEvents: events });
  assert.ok(time([walk, { type: 'PickedUp', unit: foe }]) > time([walk]));
});

test('a skip is not done while a rival acts', () => {
  const { s } = game({ order: ['foe', 'a'] });
  skip(s);
  assert.equal(skipDone(s), false);
});

test('a skip is done when a unit of yours has its turn', () => {
  const { s } = game();
  s.fast = { replay: false };
  assert.equal(skipDone(s), true);
});

/** A game whose first round, of one move, is over: the next has begun. */
function roundOver() {
  const f = game({ order: ['b'], change: (w, ids) => { w.get(ids.a, 'Move').amount = 0; } });
  click(f.s, H(2, 1));
  while (f.s.game.resource('Turn').round === 1) aiStep(f.s);
  return f;
}

test('with no round over there is nothing to replay', () => {
  const { s } = game();
  startReplay(s);
  assert.deepEqual([s.replay, s.message], [null, 'Nothing to replay yet.']);
});

test('a replay starts from the last round as it began', () => {
  const { s, b } = roundOver();
  startReplay(s);
  assert.deepEqual(s.world.get(b, 'HexPos').hex, H(2, 2));
});

test('a replay plays the round\'s commands again, one at a time', () => {
  const { s, b } = roundOver();
  startReplay(s);
  aiStep(s);
  assert.deepEqual(s.world.get(b, 'HexPos').hex, H(2, 1));
});

test('a replay leaves the game as it is', () => {
  const { s } = roundOver();
  const n = s.history.length;
  startReplay(s);
  aiStep(s);
  assert.equal(s.history.length, n);
});

test('a replay ends by itself, back at the game', () => {
  const { s } = roundOver();
  startReplay(s);
  while (s.replay) aiStep(s);
  assert.deepEqual([s.message, s.world], ['Replay finished.', s.game]);
});

test('a restart begins the game anew', () => {
  const { s, a } = game();
  click(s, H(3, 2));
  restart(s);
  assert.deepEqual([s.history.length, hexOf(s, a)], [0, H(3, 3)]);
});

/** The names of your robots in a new game on the starter map, dealt from `deal`. */
const dealt = (deal) => startSession(1, null, 1, deal).game.resource('Roster')[0].map((r) => r.spec.called);

test('a game has the robots of its deal', () => {
  assert.notDeepEqual(dealt(5), dealt(6));
});

test('the same deal gives the same robots', () => {
  assert.deepEqual(dealt(5), dealt(5));
});

test('a restart deals other robots', () => {
  const s = startSession(1, null, 1, 5);
  restart(s, 6);
  assert.deepEqual(s.game.resource('Roster')[0].map((r) => r.spec.called), dealt(6));
});

test('pointing at a wreck tells what the robot would put on there', () => {
  const { s } = game();
  const id = spawnUnit(s.game, 1, H(4, 3), 'robot', false, 0, { spec: named(refit(steadySpec(), { onHead: { slot: 'attachment', bonus: 10, kind: 'sensor', make: null } })) });
  wreck(s.game, id);
  s.hover = H(4, 3);
  assert.match(panel(s), /It puts on what it finds there: Sensor \+10/);
});

// ---------------------------------------------------------------- The log

/** The log of a game in which `events` happened, as you read it, or as anyone does with `all`. */
function logOf(events, all = false) {
  const { s } = game();
  s.game.resource('EventLog').push(...events);
  return logHtml(s.game, ...(all ? [] : [[0]])).replace(/<[^>]*>/g, '');
}
const INCOMES = [{ type: 'Income', faction: 0, coins: 7 }, { type: 'Income', faction: 1, coins: 9 }];
const walked = (hidden) => logOf([{ type: 'Moved', side: 1, to: { q: 5, r: 5 }, hidden }]);

test('the log tells your income', () => {
  assert.match(logOf(INCOMES), /collects 7/);
});

test('the log keeps a rival\'s income to itself', () => {
  assert.doesNotMatch(logOf(INCOMES), /collects 9/);
});

test('the log tells a rival\'s move', () => {
  assert.match(walked(false), /5,5/);
});

test('the log keeps the move of a hidden robot to itself', () => {
  assert.doesNotMatch(walked(true), /5,5/);
});

test('the log says whom you noticed', () => {
  assert.match(logOf([{ type: 'Noticed', side: 0, name: 'A', what: 'B', hex: { q: 1, r: 2 } }]), /A sees B, which was hiding at 1,2/);
});

test('the log keeps what a rival noticed to itself', () => {
  assert.doesNotMatch(logOf([{ type: 'Sensed', side: 1, name: 'C', hex: { q: 3, r: 4 } }]), /3,4/);
});

test('the log of a finished game, with no one watching, tells everything', () => {
  assert.match(logOf(INCOMES, true), /collects 9/);
});

// ---------------------------------------------------------------- What the map shows

/** A game in which the rival's robot hides, noticed by `seenBy`. */
const ambush = (seenBy = []) => game({ change: (w, { foe }) => Object.assign(w.get(foe, 'Robot'), { hidden: true, seenBy }) });

test('an enemy that hides is not drawn', () => {
  assert.equal(ambush().cellOf(H(5, 3)).entity, undefined);
});

test('an enemy that hides is drawn once you noticed it', () => {
  const { cellOf, foe } = ambush([0]);
  assert.equal(cellOf(H(5, 3)).entity, foe);
});

test('the turn of an enemy that hides is not told', () => {
  const { s } = game({ order: ['foe'], change: (w, { foe }) => { w.get(foe, 'Robot').hidden = true; } });
  assert.match(header(s), /The others take their turns/);
});

test('the sample does not move a unit that cannot move', () => {
  const { world } = sampleSession();
  const tower = snapshot(world).find((u) => u.canMove.length === 0 && u.side < 6);
  assert.equal(moveSampleUnit(world, tower.entity, freeLandHexes(world)[0]), false);
});

/** Your robot beside a rival's, and the hex map after the first has struck the second: `event` adds to what the log says of it. */
function struck(event = {}, robot = () => {}) {
  const { s, a: mine, foe } = game({ at: H(4, 3) });
  const [from, to] = [H(3, 3), H(4, 3)];
  robot(s.world, mine);
  s.lastEvents = [{ type: 'Fought', unit: mine, target: foe, hex: to, tone: 'hit', ...event }];
  return { mine, foe, from, to, strikes: emojiHexes(s).strikes };
}

test('a blow is shown from the one who strikes to the one struck', () => {
  const { mine, foe, from, to, strikes } = struck();
  assert.deepEqual(strikes.map(({ unit, target, from: a, to: b }) => [unit, target, a, b]), [[mine, foe, from, to]]);
});

test('a blow is shown with the weapon of the one who strikes', () => {
  assert.equal(struck({}, (w, id) => { w.get(id, 'Robot').spec = steadySpec('Aquarius'); }).strikes[0].weapon, 'cannon');
});

test('a blow that misses is shown as a miss', () => {
  assert.equal(struck({ tone: 'miss' }).strikes[0].miss, true);
});

test('a map where no one has struck shows no blow', () => {
  assert.deepEqual(emojiHexes(game().s).strikes, []);
});

test('a unit that walked glides along its way', () => {
  const { s, a, cellOf } = game();
  click(s, H(3, 1));
  assert.deepEqual(cellOf(H(3, 1)).glides.find((g) => g.unit === a).points.at(-1), H(3, 1));
});
