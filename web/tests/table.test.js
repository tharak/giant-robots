// The host's table (js/net/table.js): who sits where, and when a round plays. The factions have no robots, so a round is short.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Table, cleanName, cleanOrder } from '../js/net/table.js';
import { skirmish } from '../js/sim/scenario.js';
import { FACTIONS } from '../js/sim/constants.js';
import { snapshot, removeUnit } from '../js/sim/rules.js';

const empty = skirmish(1);
for (const side of Array(FACTIONS).keys()) empty.resource('Roster')[side] = [];
/** The map without the faction `side`. */
function without(side) {
  const w = empty.clone();
  for (const u of snapshot(w)) if (u.side === side) removeUnit(w, u.entity);
  return w;
}
const MAP = { name: 'Three', make: () => empty.clone() };
const TWO = { name: 'Two', make: () => without(2) };

/** A table with `names` at it, on a map of three seats. `got[name]` lists what each was sent; `wait()` lets what waits happen. */
function table(...names) {
  const waiting = [];
  const t = new Table({ build: 'v1', later: (fn, ms) => waiting.push({ fn, ms }) });
  t.choose(MAP);
  const got = {};
  const ids = {};
  const sends = {};
  const come = (name, more = {}) => {
    got[name] ??= [];
    sends[name] = (m) => got[name].push(m);
    ids[name] = t.join({ name, token: `t-${name}`, build: 'v1', ...more }, sends[name]);
    return ids[name];
  };
  for (const name of names) come(name);
  const of = (name, type) => got[name].filter((m) => m.t === type);
  const ready = (name, more = {}) => t.receive(ids[name], { t: 'ready', round: t.round, orders: [], sum: t.sum, ...more });
  const wait = (most = 0) => {
    for (let i = 0; i < waiting.length; i++) if (waiting[i].ms <= most) waiting.splice(i--, 1)[0].fn();
  };
  return { t, got, ids, sends, come, of, ready, wait, sides: () => t.people.map((p) => p.side) };
}
/** A game of Ana and Bo that has begun, the AI's plan for the third faction made. */
function playing() {
  const x = table('Ana', 'Bo');
  x.t.start();
  x.wait();
  return x;
}
const FOREVER = Infinity;

test('people get the seats in the order they come', () => {
  assert.deepEqual(table('Ana', 'Bo').sides(), [0, 1]);
});

test('someone who leaves before the game gives up their seat to the next', () => {
  const x = table('Ana', 'Bo', 'Cy');
  x.t.leave(x.ids.Bo);
  assert.deepEqual(x.sides(), [0, 1]);
});

test('a second person of the same name gets a number', () => {
  const x = table('Ana');
  x.t.join({ name: 'Ana', token: 'other', build: 'v1' }, () => {});
  assert.equal(x.t.people[1].name, 'Ana 2');
});

test('a name is made fit to show', () => {
  assert.equal(cleanName('  Bo\n\u0007 the  Great and Terrible '), 'Bo the Great and');
});

test('someone with no name is a player', () => {
  assert.equal(cleanName({}), 'Player');
});

test('a page of another version is refused', () => {
  assert.equal(table('Ana').come('Bo', { build: 'v0' }), null);
});

test('one more than the map seats is refused', () => {
  assert.equal(table('Ana', 'Bo', 'Cy').come('Dee'), null);
});

test('a map with too few seats cannot be started', () => {
  const x = table('Ana', 'Bo', 'Cy');
  x.t.choose(TWO);
  assert.equal(x.t.canStart(), false);
});

test('each gets the game with their own side', () => {
  const x = playing();
  assert.deepEqual(['Ana', 'Bo'].map((n) => x.of(n, 'game')[0].side), [0, 1]);
});

test('the round waits for everyone', () => {
  const x = playing();
  x.ready('Ana');
  assert.equal(x.t.round, 1);
});

test('no one is sent the orders of another before the round plays', () => {
  const x = playing();
  x.ready('Ana', { orders: [{ type: 'Move', unit: 77, to: { q: 1, r: 1 } }] });
  assert.ok(!JSON.stringify(x.got.Bo.slice(1)).includes('"unit":77'));
});

test('the round plays when everyone is ready', () => {
  const x = playing();
  x.ready('Ana');
  x.ready('Bo');
  assert.equal(x.t.round, 2);
});

test('a round that played is sent with everyone ready in it', () => {
  const x = playing();
  x.ready('Ana');
  x.ready('Bo');
  assert.deepEqual(x.of('Bo', 'round')[0].commands.map((c) => [c.type, c.side]), [['Ready', 0], ['Ready', 1], ['Ready', 2]]);
});

test('the round waits for the AI too', () => {
  const x = table('Ana', 'Bo');
  x.t.start();
  x.ready('Ana');
  x.ready('Bo');
  assert.equal(x.t.round, 1);
});

test('orders can be taken back while others plan', () => {
  const x = playing();
  x.ready('Ana');
  x.t.receive(x.ids.Ana, { t: 'plan', round: 1 });
  x.ready('Bo');
  assert.equal(x.t.round, 1);
});

test('orders for another round are passed over', () => {
  const x = playing();
  x.ready('Ana', { round: 2 });
  assert.equal(x.t.people[0].orders, null);
});

test('an order that makes no sense is passed over', () => {
  assert.equal(cleanOrder({ type: 'Move', unit: 1, to: { q: 'x', r: 0 } }), null);
});

test('an order is kept with nothing in it but what an order has', () => {
  assert.deepEqual(cleanOrder({ type: 'Move', unit: 1, to: { q: 1, r: 0, z: 9 }, path: [] }), { type: 'Move', unit: 1, to: { q: 1, r: 0 } });
});

test('an order the rules refuse does not stop the round', () => {
  const x = playing();
  x.ready('Ana', { orders: [{ type: 'Move', unit: 999, to: { q: 900, r: 900 } }] });
  x.ready('Bo');
  assert.equal(x.t.round, 2);
});

test('someone whose game differs is sent it again', () => {
  const x = playing();
  x.ready('Bo', { sum: 1 });
  assert.equal(x.of('Bo', 'game').length, 2);
});

test('someone whose game keeps differing is refused', () => {
  const x = playing();
  for (let i = 0; i < 3; i++) x.ready('Bo', { sum: 1 });
  assert.equal(x.of('Bo', 'refused').length, 1);
});

test('someone who comes back has their seat again', () => {
  const x = playing();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.come('Bo');
  assert.deepEqual(x.sides(), [0, 1]);
});

test('someone who comes back is sent the orders they gave', () => {
  const x = playing();
  x.ready('Bo');
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.come('Bo');
  assert.deepEqual(x.of('Bo', 'game').at(-1).orders, []);
});

test('the end of a connection already replaced changes nothing', () => {
  const x = playing();
  const old = x.sends.Bo;
  x.come('Bo');
  x.t.lost(x.ids.Bo, old);
  assert.equal(x.t.people[1].here, true);
});

test('the others wait a while for someone whose connection broke', () => {
  const x = playing();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.ready('Ana');
  x.wait();
  assert.equal(x.t.round, 1);
});

test('the computer plays on for someone who does not come back', () => {
  const x = playing();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.ready('Ana');
  x.wait(FOREVER);
  assert.equal(x.t.round, 2);
});

test('the computer plays on at once for someone who leaves', () => {
  const x = playing();
  x.ready('Ana');
  x.t.receive(x.ids.Bo, { t: 'bye' });
  x.wait();
  assert.equal(x.t.round, 2);
});

test('someone who comes during a game takes a faction of the AI', () => {
  const x = playing();
  x.come('Cy');
  assert.equal(x.of('Cy', 'game')[0].side, 2);
});

test('playing again takes everyone back to before the game', () => {
  const x = playing();
  x.t.again();
  assert.equal(x.of('Bo', 'seats').at(-1).phase, 'lobby');
});
