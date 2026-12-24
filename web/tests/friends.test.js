// Playing with friends: messages in pieces (js/net/link.js), what the players are told (js/game/friends.js), and the session of
// such a game (js/game/session.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieces, gather } from '../js/net/link.js';
import { news } from '../js/game/friends.js';
import { onlineSession, seatPeople, seatName, act, aiStep, endTurn, hear, unheard, playerTurn, waitsForFriend, canSkip } from '../js/game/session.js';
import { header } from '../js/game/text.js';
import { sumOf } from '../js/net/save.js';
import { applyCommand } from '../js/sim/world.js';
import { newRound } from '../js/sim/round.js';
import { robotKey } from '../js/sim/initiative.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnBase } from '../js/sim/rules.js';
import { setHumans } from '../js/sim/players.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
import { putRobot } from './robots.js';

/** What comes out of `gather` for `list` of pieces. */
function gathered(list, most) {
  const out = [];
  const take = gather((m) => out.push(m), most);
  list.forEach(take);
  return out;
}
const LONG = { text: '€'.repeat(20_000) };

test('a long message comes together again', () => {
  assert.deepEqual(gathered(pieces(LONG)), [LONG]);
});

test('no piece is longer than a data channel takes', () => {
  assert.ok(pieces(LONG).every((p) => Buffer.byteLength(p) <= 16_300));
});

test('a message longer than the most taken is passed over', () => {
  assert.deepEqual(gathered(pieces(LONG), 6000), []);
});

test('what is no message is passed over', () => {
  assert.deepEqual(gathered(['.{', 7, ...pieces({ t: 'x' })]), [{ t: 'x' }]);
});

const person = (name, more = {}) => ({ name, side: 0, here: true, gone: false, out: false, ...more });
const [ana, bo] = [person('Ana'), person('Bo')];

test('the news tells who joins', () => {
  assert.equal(news([ana], [ana, bo]), 'Bo joins the game.');
});

test('the news tells who left', () => {
  assert.equal(news([ana, bo], [ana]), 'Bo left. The computer plays on for them.');
});

test('the news tells whose connection broke', () => {
  assert.match(news([ana, bo], [ana, person('Bo', { here: false })]), /Bo's connection broke/);
});

test('the news tells whom the computer plays on for', () => {
  assert.match(news([ana, person('Bo', { here: false })], [ana, person('Bo', { here: false, gone: true })]), /computer plays on for Bo/);
});

test('the news tells who is back', () => {
  assert.equal(news([ana, person('Bo', { here: false })], [ana, bo]), 'Bo is back.');
});

const H = (c, r) => fromOffset(c, r);
/** Bo's game with Ana, in the turn of `first`, after ten commands, and what he sent to the table: his robot is on (6,3), Ana's on (3,3). */
function game(first = 'Bo') {
  const w = blankWorld();
  for (const [side, c] of [[0, 1], [1, 8]]) {
    territory.setOwner(w, H(c, 3), side);
    spawnBase(w, side, H(c, 3), 20);
  }
  const [anas, bos] = [putRobot(w, 0, H(3, 3)), putRobot(w, 1, H(6, 3))];
  const order = (first === 'Bo' ? [bos, anas] : [anas, bos]).map((id) => robotKey(w, id));
  w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 20 - i])) });
  w.setResource('Turn', newRound(1));
  setHumans(w, [0, 1], { 0: 'Ana', 1: 'Bo' });
  applyCommand(w, { type: 'Step' });
  const sent = [];
  return { s: onlineSession(w, 1, (m) => sent.push(m), 10), sent, anas, bos };
}
const ANA_PASSES = (f) => ({ type: 'Pass', side: 0, unit: f.anas });

test('the screen shows the game of the one who plays at it', () => {
  assert.equal(game().s.me, 1);
});

test('a friend is called by their name', () => {
  assert.equal(seatName(game().s, 0), 'Ana');
});

test('a friend who comes later is called by their name', () => {
  const { s } = game();
  seatPeople(s, [0, 1, 2], { 0: 'Ana', 1: 'Bo', 2: 'Cy' });
  assert.equal(seatName(s, 2), 'Cy');
});

test('in the turn of your unit the game waits for you', () => {
  assert.equal(playerTurn(game().s), true);
});

test('the header calls it your turn', () => {
  assert.match(header(game().s), /Your turn/);
});

test('in the turn of a friend\'s unit you wait for them', () => {
  assert.equal(waitsForFriend(game('Ana').s), true);
});

test('the header names the friend waited for', () => {
  assert.match(header(game('Ana').s), /Waiting for Ana/);
});

test('while you wait for a friend there is nothing to skip', () => {
  assert.equal(canSkip(game('Ana').s), false);
});

test('what you do is done here at once', () => {
  const { s, bos } = game();
  act(s, { type: 'Move', unit: bos, to: H(6, 2) });
  assert.deepEqual(s.game.get(bos, 'HexPos').hex, H(6, 2));
});

test('what you do is sent to the table, with its number', () => {
  const { s, sent, bos } = game();
  endTurn(s);
  assert.deepEqual(sent, [{ t: 'act', n: 10, cmd: { type: 'Pass', unit: bos, side: 1 } }]);
});

test('a command the rules refuse is not sent', () => {
  const { s, sent, anas } = game();
  act(s, { type: 'Pass', unit: anas });
  act(s, { type: 'Move', unit: anas, to: H(3, 2) });
  assert.ok(!sent.some((m) => m.cmd.type === 'Move'));
});

test('nothing plays here by itself: it comes from the table', () => {
  const { s } = game();
  endTurn(s);
  aiStep(s);
  assert.equal(s.history.length, 1);
});

test('a command from the table is played', () => {
  const f = game('Ana');
  hear(f.s, { n: 10, commands: [ANA_PASSES(f)] });
  aiStep(f.s);
  assert.deepEqual(f.s.history.map((r) => r.cmd), [ANA_PASSES(f)]);
});

test('your own command, back from the table, is not played again', () => {
  const { s, bos } = game();
  endTurn(s);
  hear(s, { n: 10, commands: [{ type: 'Pass', side: 1, unit: bos }] });
  assert.equal(s.online.queue.length, 0);
});

test('while commands of the table wait to be played you can do nothing', () => {
  const f = game();
  hear(f.s, { n: 10, commands: [ANA_PASSES(f)] });
  assert.equal(playerTurn(f.s), false);
});

/** Bo's game after a command of Ana's that came with a number, `sum` of the game after it. */
function summed(sum) {
  const f = game('Ana');
  const after = f.s.game.clone();
  applyCommand(after, ANA_PASSES(f));
  hear(f.s, { n: 10, commands: [ANA_PASSES(f)], sum: sum(after) });
  aiStep(f.s);
  return f;
}

test('a game that is the table\'s goes on', () => {
  assert.deepEqual(summed(sumOf).sent, []);
});

test('a game that is not the table\'s any more asks for that', () => {
  assert.deepEqual(summed(() => 1).sent, [{ t: 'apart' }]);
});

test('a command that is not the next one asks for the game too', () => {
  const f = game('Ana');
  hear(f.s, { n: 12, commands: [ANA_PASSES(f)] });
  aiStep(f.s);
  assert.deepEqual(f.sent, [{ t: 'apart' }]);
});

test('one that waits for the game anew plays nothing', () => {
  const f = summed(() => 1);
  hear(f.s, { n: 11, commands: [{ type: 'Step' }] });
  assert.equal(f.s.online.queue.length, 0);
});

test('the commands the table has not heard of are those given since', () => {
  const { s, bos } = game();
  endTurn(s);
  assert.deepEqual(unheard(s, 10), [{ type: 'Pass', unit: bos, side: 1 }]);
});

test('a table that has heard them all is told none', () => {
  const { s } = game();
  endTurn(s);
  assert.deepEqual(unheard(s, 11), []);
});
