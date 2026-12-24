// Playing with friends: messages in pieces (js/net/link.js), what the players are told (js/game/friends.js), and the session of
// such a game (js/game/session.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieces, gather } from '../js/net/link.js';
import { news, waitedFor } from '../js/game/friends.js';
import { onlineSession, seatPeople, seatName, endTurn, undoLast, aiStep, act, canUndo, waitsForFriends, sendOrders } from '../js/game/session.js';
import { header } from '../js/game/text.js';
import { reachTargets } from '../js/game/targets.js';
import { skirmish } from '../js/sim/scenario.js';
import { snapshot } from '../js/sim/rules.js';
import { setHumans } from '../js/sim/players.js';
import { neighbors } from '../js/core/hex.js';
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

const person = (name, more = {}) => ({ name, side: 0, here: true, gone: false, ready: false, out: false, ...more });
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

test('the round waits for those who are not ready, but for yourself', () => {
  assert.deepEqual(waitedFor({ you: 0, people: [ana, bo, person('Cy', { ready: true })] }), ['Bo']);
});

test('the round does not wait for someone who is gone or out', () => {
  assert.deepEqual(waitedFor({ you: 0, people: [ana, person('Bo', { gone: true }), person('Cy', { out: true })] }), []);
});

const start = skirmish(1);
const base = snapshot(start).find((u) => u.side === 1).hex;
putRobot(start, 1, neighbors(base)[0]);
setHumans(start, [0, 1], { 0: 'Ana', 1: 'Bo' });
/** Bo's game with Ana, and what he sent to the table. */
function game() {
  const sent = [];
  const s = onlineSession(start.clone(), 1, (m) => sent.push(m));
  const move = () => {
    const u = snapshot(s.world).find((x) => x.side === 1 && x.canMove.length);
    act(s, { type: 'Move', unit: u.entity, to: reachTargets(s.world, u.entity)[0] });
  };
  return { s, sent, move };
}

test('the screen shows the game of the one who plays at it', () => {
  assert.equal(game().s.me, 1);
});

test('the screen is not handed over in a game with friends', () => {
  assert.equal(game().s.handover, null);
});

test('a friend is called by their name', () => {
  assert.equal(seatName(game().s, 0), 'Ana');
});

test('a friend who comes later is called by their name', () => {
  const { s } = game();
  seatPeople(s, [0, 1, 2], { 0: 'Ana', 1: 'Bo', 2: 'Cy' });
  assert.equal(seatName(s, 2), 'Cy');
});

test('ending the turn sends the orders given', () => {
  const { s, sent, move } = game();
  move();
  endTurn(s);
  assert.deepEqual([sent[0].t, sent[0].orders.length], ['ready', 1]);
});

test('an order not yet sent stays here', () => {
  const { sent, move } = game();
  move();
  assert.equal(sent.length, 0);
});

test('orders are sent again as they were given', () => {
  const { s, sent, move } = game();
  move();
  endTurn(s);
  sendOrders(s);
  assert.deepEqual(sent[1], sent[0]);
});

test('the end of the turn can be taken back while friends plan', () => {
  const { s } = game();
  endTurn(s);
  assert.equal(canUndo(s), true);
});

test('taking back the end of the turn tells the table', () => {
  const { s, sent } = game();
  endTurn(s);
  undoLast(s);
  assert.deepEqual(sent[1], { t: 'plan', round: 1 });
});

test('the AI does not play in a game with friends: its orders come from the table', () => {
  const { s } = game();
  endTurn(s);
  aiStep(s);
  assert.deepEqual(s.game.resource('Turn').ready, [1]);
});

test('the header names the friends waited for', () => {
  const { s } = game();
  s.online.waiting = ['Ana'];
  endTurn(s);
  assert.match(header(s), /Waiting for Ana/);
});

test('someone who ended their turn waits for friends', () => {
  const { s } = game();
  endTurn(s);
  assert.equal(waitsForFriends(s), true);
});

test('the round from the table takes the place of the orders given here', () => {
  const { s, move } = game();
  move();
  s.online.rounds.push([0, 1, 2].map((side) => ({ type: 'Ready', side })));
  aiStep(s);
  assert.deepEqual([s.game.resource('Turn').phase, s.game.resource('Orders')[1].length], ['move', 0]);
});
