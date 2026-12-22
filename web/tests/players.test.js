// Several people at one screen, every faction planning at once (sim/orders.js), and what a network
// game will rely on: the same seed and the same commands make the same game on every machine.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiTest } from './ai-games.js';

import { newSession as startSession, act, click, endTurn, undoLast, aiStep, playerTurn, held, seatName, takeOver, covered } from '../js/game/session.js';
import { header, finance } from '../js/game/text.js';
import { reachTargets } from '../js/game/targets.js';
import { humans, setHumans } from '../js/sim/players.js';
import { applyCommand, outcome, winner, playOut } from '../js/sim/world.js';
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
const newSession = (seed, players = 1) => startSession(seed, { build: () => build(seed) }, players);

/** Runs the clock until the round is over and the next one is being planned (or the game ends). */
function untilNextRound(s) {
  const round = s.game.resource('Turn').round;
  for (let i = 0; i < 2000 && s.game.resource('Turn').round === round && s.outcome === 'ongoing'; i++) aiStep(s);
}

test('one player is faction 0, the rest are the AI, and the screen is theirs at once', () => {
  const s = newSession(1);
  assert.deepEqual(humans(s.game), [0]);
  assert.deepEqual(s.local, [0]);
  assert.equal(s.me, 0);
  assert.equal(s.handover, null);
  assert.equal(playerTurn(s), true);
});

test('two players plan in turn at one screen, the map hidden between them, then every order plays out', () => {
  const s = newSession(1, 2);
  assert.equal(s.local.length, 2);
  assert.deepEqual(humans(s.game), s.local);
  // The screen waits to be handed to player 1, and shows nothing until it is.
  assert.equal(s.handover, s.local[0]);
  assert.equal(covered(s), true);
  assert.equal(playerTurn(s), false);
  takeOver(s);
  assert.equal(playerTurn(s), true);
  assert.match(header(s), /Player 1: give your orders/);
  endTurn(s);
  assert.equal(s.me, s.local[1]);
  assert.equal(s.handover, s.local[1]);
  // The AI plans its sides meanwhile, but nothing plays out until player 2 is ready.
  for (let i = 0; i < 20; i++) aiStep(s);
  assert.equal(planning(s.game), true);
  takeOver(s);
  assert.match(header(s), /Player 2: give your orders/);
  assert.equal(seatName(s, s.local[0]), 'Player 1');
  endTurn(s);
  untilNextRound(s);
  assert.equal(s.game.resource('Turn').round, 2);
  assert.equal(s.me, s.local[0], 'the next round starts with player 1');
  assert.equal(s.handover, s.local[0]);
});

test('the second player picks up their own units, not the first player\'s', () => {
  const s = newSession(1, 2);
  takeOver(s);
  endTurn(s);
  takeOver(s);
  const theirs = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  // The first player's units, from the game itself: hidden ones are not on this player's plan.
  const firsts = snapshot(s.game).find((u) => u.side === s.local[0]);
  click(s, firsts.hex);
  assert.equal(held(s), null);
  click(s, theirs.hex);
  assert.equal(held(s).unit, theirs.entity);
  assert.equal(finance(s.world, s.me).coins > 0, true);
});

test('a player takes back their own orders, and their end of turn while the others plan, but no one else\'s', () => {
  const s = newSession(1, 2);
  takeOver(s);
  const unit = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  const to = reachTargets(s.world, unit.entity)[0];
  assert.ok(act(s, { type: 'Move', unit: unit.entity, to }));
  const length = s.history.length;
  undoLast(s);
  assert.equal(s.history.length, length - 1, 'player 1 takes back the move');
  endTurn(s);
  takeOver(s);
  const before = s.history.length;
  undoLast(s);
  assert.equal(s.history.length, before, 'player 2 cannot take back player 1\'s end of turn');
  assert.equal(isReady(s.game, s.local[0]), true);
});

test('with two people the game goes on while both have units, and the last one standing wins', () => {
  const world = skirmish(1);
  setHumans(world, [0, 1]);
  for (const u of snapshot(world)) if (u.side >= 2 && u.side < 6) removeUnit(world, u.entity);
  assert.equal(outcome(world), 'ongoing');
  for (const u of snapshot(world)) if (u.side === 0) removeUnit(world, u.entity);
  assert.equal(outcome(world), 'won');
  assert.equal(winner(world), 1);
});

test('the round waits for every faction still in the game, and none that is out', () => {
  const world = skirmish(1);
  for (const u of snapshot(world)) if (u.side === 1) removeUnit(world, u.entity);
  applyCommand(world, { type: 'Ready', side: 0 });
  assert.equal(planning(world), true);
  for (let f = 2; f < 6; f++) if (snapshot(world).some((u) => u.side === f)) applyCommand(world, { type: 'Ready', side: f });
  assert.equal(planning(world), false, 'faction 1 is out, so it is not waited for');
});

aiTest('the same seed and the same commands make the same game: a network game can send only commands', 2, () => {
  const a = skirmish(7);
  const b = skirmish(7);
  playOut(a);
  playOut(b);
  assert.deepEqual(snapshot(a), snapshot(b));
  assert.deepEqual(a.resource('EventLog'), b.resource('EventLog'));
  assert.deepEqual(a.resource('Turn'), b.resource('Turn'));
});

test('a game replayed from its record ends where it was', () => {
  const s = newSession(3);
  for (let i = 0; i < 3 && s.outcome === 'ongoing'; i++) {
    endTurn(s);
    untilNextRound(s);
  }
  const copy = newSession(3);
  for (const r of s.history) applyCommand(copy.game, r.cmd);
  assert.deepEqual(snapshot(copy.game), snapshot(s.game));
});
