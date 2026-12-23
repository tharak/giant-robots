// Several people at one screen, every faction planning at once (sim/orders.js), and what a network
// game will rely on: the same seed and the same commands make the same game on every machine.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession as startSession, act, click, endTurn, undoLast, aiStep, playerTurn, held, seatName, takeOver, covered } from '../js/game/session.js';
import { header } from '../js/game/text.js';
import { reachTargets } from '../js/game/targets.js';
import { humans, setHumans } from '../js/sim/players.js';
import { applyCommand, outcome, winner } from '../js/sim/world.js';
import { skirmish } from '../js/sim/scenario.js';
import { snapshot, removeUnit } from '../js/sim/rules.js';
import { isReady, planning } from '../js/sim/orders.js';
import * as territory from '../js/sim/territory.js';
import { neighbors } from '../js/core/hex.js';
import { putRobot } from './robots.js';

/** A game on the random map of `seed`, each faction with a robot out beside its mothership. */
function build(seed) {
  const w = skirmish(seed);
  for (const u of snapshot(w).filter((x) => w.has(x.entity, 'Base'))) putRobot(w, u.side, neighbors(u.hex).find((h) => territory.isLand(w, h) && territory.ownerAt(w, h) === u.side));
  return w;
}
const made = new Map();
/** A copy of the game of `seed`, which is made once. */
const gameOf = (seed) => (made.get(seed) ?? made.set(seed, build(seed)).get(seed)).clone();
const newSession = (seed, players = 1) => startSession(seed, { build: () => gameOf(seed) }, players);

/** Runs the clock until the round is over and the next one is being planned (or the game ends). */
function untilNextRound(s) {
  const round = s.game.resource('Turn').round;
  for (let i = 0; i < 2000 && s.game.resource('Turn').round === round && s.outcome === 'ongoing'; i++) aiStep(s);
}

/** Two people at one screen, up to: the first handed the screen (1), done (2), the second handed the screen (3). */
function pair(stage = 0) {
  const s = newSession(1, 2);
  if (stage > 0) takeOver(s);
  if (stage > 1) endTurn(s);
  if (stage > 2) takeOver(s);
  return s;
}

test('one player is faction 0, the rest are the AI', () => {
  assert.deepEqual(humans(newSession(1).game), [0]);
});

test('one player has the screen at once', () => {
  assert.equal(playerTurn(newSession(1)), true);
});

test('two players are two factions people play', () => {
  const s = pair();
  assert.deepEqual([humans(s.game), s.local.length], [s.local, 2]);
});

test('with two players the screen waits to be handed to the first', () => {
  const s = pair();
  assert.deepEqual([s.handover, playerTurn(s)], [s.local[0], false]);
});

test('the map is hidden while the screen is handed over', () => {
  assert.equal(covered(pair()), true);
});

test('a player who takes the screen plans', () => {
  assert.equal(playerTurn(pair(1)), true);
});

test('the header says whose orders it waits for', () => {
  assert.deepEqual([1, 3].map((n) => header(pair(n)).match(/Player \d: give your orders/)?.[0]), ['Player 1: give your orders', 'Player 2: give your orders']);
});

test('the seats have names', () => {
  const s = pair();
  assert.deepEqual(s.local.map((f) => seatName(s, f)), ['Player 1', 'Player 2']);
});

test('when the first player is done the screen goes to the second', () => {
  const s = pair(2);
  assert.deepEqual([s.me, s.handover], [s.local[1], s.local[1]]);
});

test('nothing plays out until the second player is ready', () => {
  const s = pair(3);
  for (let i = 0; i < 20; i++) aiStep(s);
  assert.equal(planning(s.game), true);
});

test('the next round starts with the first player', () => {
  const s = pair(3);
  endTurn(s);
  untilNextRound(s);
  assert.deepEqual([s.game.resource('Turn').round, s.handover], [2, s.local[0]]);
});

test('the second player picks up their own units', () => {
  const s = pair(3);
  const own = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  click(s, own.hex);
  assert.equal(held(s).unit, own.entity);
});

test('the second player does not pick up the first player\'s units', () => {
  const s = pair(3);
  // From the game itself: hidden ones are not on this player's plan.
  click(s, snapshot(s.game).find((u) => u.side === s.local[0]).hex);
  assert.equal(held(s), null);
});

test('a player takes back their own order', () => {
  const s = pair(1);
  const unit = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  act(s, { type: 'Move', unit: unit.entity, to: reachTargets(s.world, unit.entity)[0] });
  undoLast(s);
  assert.equal(s.history.length, 0);
});

test('a player cannot take back another\'s end of turn', () => {
  const s = pair(3);
  undoLast(s);
  assert.equal(isReady(s.game, s.local[0]), true);
});

/** A game of two people, after the factions `out` lost everything. */
function without(...out) {
  const world = skirmish(1);
  setHumans(world, [0, 1]);
  for (const u of snapshot(world)) if (out.includes(u.side)) removeUnit(world, u.entity);
  return world;
}

test('with two people the game goes on while both have units', () => {
  assert.equal(outcome(without(2)), 'ongoing');
});

test('the last one standing wins', () => {
  assert.equal(winner(without(0, 2)), 1);
});

/** Whether a game without faction 1 still plans once `sides` are ready. */
function waits(...sides) {
  const world = without(1);
  for (const side of sides) applyCommand(world, { type: 'Ready', side });
  return planning(world);
}

test('the round waits for every faction still in the game', () => {
  assert.equal(waits(0), true);
});

test('the round does not wait for a faction that is out', () => {
  assert.equal(waits(0, 2), false);
});

test('a round replayed from its record ends where it was', () => {
  const s = newSession(3);
  endTurn(s);
  untilNextRound(s);
  const copy = newSession(3);
  for (const r of s.history) applyCommand(copy.game, r.cmd);
  assert.deepEqual(snapshot(copy.game), snapshot(s.game));
});
