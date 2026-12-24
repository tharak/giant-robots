// Several people at one screen: the screen shows the side whose unit has its turn (js/game/session.js), and who is still in the game.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession, act, endTurn, aiStep, playerTurn, held, seatName, watchers, draggable } from '../js/game/session.js';
import { header } from '../js/game/text.js';
import { humans, setHumans } from '../js/sim/players.js';
import { applyCommand, outcome, winner } from '../js/sim/world.js';
import { newRound } from '../js/sim/round.js';
import { robotKey } from '../js/sim/initiative.js';
import { blankWorld } from '../js/sim/examples.js';
import { skirmish } from '../js/sim/scenario.js';
import { snapshot, spawnBase, removeUnit } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const H = (c, r) => fromOffset(c, r);

/** A game of `players` people on a map of two factions, each with a mothership and a robot: `one` on (3,3), whose turn it is, and `two` on (6,3), next. */
function game(players = 2) {
  let ids;
  const build = () => {
    const w = blankWorld();
    spawnBase(w, 0, H(1, 3), 20);
    spawnBase(w, 1, H(8, 3), 20);
    territory.setOwner(w, H(1, 3), 0);
    territory.setOwner(w, H(8, 3), 1);
    ids = { one: putRobot(w, 0, H(3, 3)), two: putRobot(w, 1, H(6, 3)) };
    const order = [ids.one, ids.two].map((id) => robotKey(w, id));
    w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 20 - i])) });
    w.setResource('Turn', newRound(1));
    applyCommand(w, { type: 'Step' });
    return w;
  };
  return { s: newSession(1, { build }, players), ...ids };
}
/** The same, in the second player's turn. */
function second() {
  const f = game();
  endTurn(f.s);
  aiStep(f.s);
  return f;
}

test('one player is faction 0, the rest are the AI', () => {
  assert.deepEqual(humans(game(1).s.game), [0]);
});

test('two players are two factions people play', () => {
  const { s } = game();
  assert.deepEqual([humans(s.game), s.local], [[0, 1], [0, 1]]);
});

test('a map seats no more people than it has factions', () => {
  assert.equal(game(4).s.local.length, 2);
});

test('the seats have names', () => {
  const { s } = game();
  assert.deepEqual(s.local.map((f) => seatName(s, f)), ['Player 1', 'Player 2']);
});

test('the header says whose turn it is', () => {
  assert.match(header(game().s), /Player 1's turn/);
});

test('in the turn of the second player\'s unit the screen is theirs', () => {
  assert.equal(second().s.me, 1);
});

test('the second player finds their unit picked up', () => {
  const { s, two } = second();
  assert.equal(held(s).unit, two);
});

test('the computer does not play for the second player', () => {
  assert.equal(playerTurn(second().s), true);
});

test('with one player the computer plays for the second faction', () => {
  const { s } = game(1);
  endTurn(s);
  aiStep(s);
  assert.equal(playerTurn(s), false);
});

test('the second player cannot move the first player\'s unit', () => {
  const { s, one } = second();
  assert.equal(act(s, { type: 'Move', unit: one, to: H(3, 2) }), false);
});

test('the second player cannot drag the first player\'s unit', () => {
  assert.equal(draggable(second().s, H(3, 3)), false);
});

test('in a player\'s turn the screen shows what that one sees', () => {
  assert.deepEqual(watchers(second().s), [1]);
});

test('while no player has the turn the screen shows what all of them see', () => {
  const { s } = game();
  endTurn(s);
  assert.deepEqual(watchers(s), [0, 1]);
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
