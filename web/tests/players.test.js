// Several people at one screen, taking turns (hot seat), and what a network game will rely on:
// the same seed and the same commands make the same game on every machine.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession, act, click, endTurn, undoLast, aiStep, playerTurn, held, seatName } from '../js/game/session.js';
import { header, finance } from '../js/game/text.js';
import { humans, setHumans } from '../js/sim/players.js';
import { applyCommand, outcome, winner, playOut } from '../js/sim/world.js';
import { skirmish } from '../js/sim/scenario.js';
import { snapshot, removeUnit } from '../js/sim/rules.js';

const turnSide = (s) => s.world.resource('Turn').side;
/** Runs the AI until a person's turn comes (or the game ends). */
function untilPerson(s) {
  for (let i = 0; i < 500 && !playerTurn(s) && s.outcome === 'ongoing'; i++) aiStep(s);
}

test('one player is faction 0, and the rest are the AI', () => {
  const s = newSession(1);
  assert.deepEqual(humans(s.world), [0]);
  assert.deepEqual(s.local, [0]);
  assert.equal(s.me, 0);
});

test('two players take faction 0 and the next faction, and the AI waits on both', () => {
  const s = newSession(1, null, 2);
  assert.equal(s.local.length, 2);
  assert.deepEqual(humans(s.world), s.local);
  endTurn(s);
  untilPerson(s);
  // Faction 0 then the second player: the AI plays nobody's turn but its own.
  assert.equal(turnSide(s), s.local[1]);
  assert.equal(s.me, s.local[1]);
  assert.equal(playerTurn(s), true);
  const before = s.history.length;
  aiStep(s);
  assert.equal(s.history.length, before, 'the AI does not move for a person');
  assert.match(header(s), /Player 2's turn/);
  assert.equal(seatName(s, s.local[0]), 'Player 1');
});

test('the second player picks up their own units, not the first player\'s', () => {
  const s = newSession(1, null, 2);
  endTurn(s);
  untilPerson(s);
  const theirs = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  const firsts = snapshot(s.world).find((u) => u.side === s.local[0]);
  click(s, firsts.hex);
  assert.equal(held(s), null);
  click(s, theirs.hex);
  assert.equal(held(s).unit, theirs.entity);
  assert.equal(finance(s.world, s.me).coins > 0, true);
});

test('a player can undo their own actions but not past another player\'s', () => {
  const s = newSession(1, null, 2);
  endTurn(s);
  untilPerson(s);
  const length = s.history.length;
  undoLast(s);
  assert.equal(s.history.length, length, 'player 1 ended their turn: player 2 cannot undo it');
  assert.equal(s.message, 'Nothing to undo.');
  endTurn(s);
  undoLast(s);
  assert.equal(s.history.length, length, 'player 2 takes back their own end of turn');
  assert.equal(turnSide(s), s.local[1]);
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

test('a player with no units left has no turn', () => {
  const world = skirmish(1);
  setHumans(world, [0, 1]);
  for (const u of snapshot(world)) if (u.side === 1) removeUnit(world, u.entity);
  applyCommand(world, { type: 'EndTurn' });
  assert.notEqual(world.resource('Turn').side, 1);
});

test('the same seed and the same commands make the same game: a network game can send only commands', () => {
  const a = skirmish(7);
  const b = skirmish(7);
  playOut(a);
  playOut(b);
  assert.deepEqual(snapshot(a), snapshot(b));
  assert.deepEqual(a.resource('EventLog'), b.resource('EventLog'));
  assert.deepEqual(a.resource('Turn'), b.resource('Turn'));
});

test('a game replayed from its record ends where it was', () => {
  const s = newSession(3, null, 2);
  for (let i = 0; i < 300 && s.outcome === 'ongoing' && s.world.resource('Turn').round < 4; i++) {
    if (playerTurn(s)) endTurn(s);
    else aiStep(s);
  }
  const copy = newSession(3, null, 2);
  for (const r of s.history) act(copy, r.cmd);
  assert.deepEqual(snapshot(copy.world), snapshot(s.world));
});
