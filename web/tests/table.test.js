// The host's table (js/net/table.js): who sits where, whose turn it waits for, and what it sends to whom.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Table, cleanName, cleanCommand } from '../js/net/table.js';
import { sumOf, restored } from '../js/net/save.js';
import { blankWorld } from '../js/sim/examples.js';
import { newRound, turnNow } from '../js/sim/round.js';
import { robotKey } from '../js/sim/initiative.js';
import { spawnBase, snapshot, removeUnit } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const H = (c, r) => fromOffset(c, r);
/** A map of three factions, a mothership and a robot each: `units` are the robots, whose turns come in the order of the sides. */
const units = [];
const begun = (() => {
  const w = blankWorld();
  for (const [side, [c, r]] of [[1, 1], [7, 1], [4, 6]].entries()) {
    territory.setOwner(w, H(c, r), side);
    spawnBase(w, side, H(c, r), 20);
    units.push(putRobot(w, side, H(c, r === 6 ? 5 : 2)));
  }
  const order = units.map((id) => robotKey(w, id));
  w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 20 - i])) });
  w.setResource('Turn', newRound(1));
  return w;
})();
/** The map without the faction `side`. */
function without(side) {
  const w = begun.clone();
  for (const u of snapshot(w)) if (u.side === side) removeUnit(w, u.entity);
  return w;
}
const MAP = { name: 'Three', make: () => begun.clone() };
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
  const acts = (name, cmd, n = t.n) => t.receive(ids[name], { t: 'act', n, cmd });
  /** Once: what is put off by at most `most` ms. */
  const wait = (most = 0) => {
    for (const w of waiting.splice(0)) if (w.ms <= most) w.fn(); else waiting.push(w);
  };
  /** Whose unit the table waits for, by name. */
  const waitsFor = () => t.awaited()?.name ?? null;
  return { t, got, ids, sends, come, of, acts, wait, waitsFor, sides: () => t.people.map((p) => p.side) };
}
/** A game of Ana and Bo that has begun: it waits for Ana's unit. The AI plays the third faction. */
function playing() {
  const x = table('Ana', 'Bo');
  x.t.start();
  x.wait();
  return x;
}
const FOREVER = Infinity;
const PASS = { type: 'Pass', unit: units[0] };
const MOVE = { type: 'Move', unit: units[0], to: H(2, 2) };
/** The same, after Ana's turn: it waits for Bo's unit. */
function bosTurn() {
  const x = playing();
  x.acts('Ana', PASS);
  x.wait();
  return x;
}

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

test('the game waits for the one whose unit has its turn', () => {
  assert.equal(playing().waitsFor(), 'Ana');
});

test('after a turn it waits for the next person\'s unit', () => {
  assert.equal(bosTurn().waitsFor(), 'Bo');
});

test('a command is done at the table', () => {
  const x = playing();
  x.acts('Ana', MOVE);
  assert.deepEqual(x.t.world.get(units[0], 'HexPos').hex, H(2, 2));
});

test('a command is sent to everyone, with its number', () => {
  const x = playing();
  const { n } = x.t;
  x.acts('Ana', PASS);
  assert.deepEqual(['Ana', 'Bo'].map((name) => x.of(name, 'do').at(-1)), Array(2).fill({ t: 'do', n, commands: [{ ...PASS, side: 0 }] }));
});

test('what the table plays by itself is sent too', () => {
  assert.deepEqual(playing().of('Bo', 'do').flatMap((m) => m.commands), [{ type: 'Step' }]);
});

test('the table plays the turns of the AI by itself', () => {
  const x = bosTurn();
  x.acts('Bo', { type: 'Pass', unit: units[1] });
  x.wait();
  assert.ok(x.of('Ana', 'do').at(-1).commands.some((c) => c.side === 2));
});

test('as a round begins the number of the game is sent with it', () => {
  const x = playing();
  x.t.world.setResource('Turn', { ...newRound(1), phase: 'upkeep' });
  x.t.goOn();
  x.wait();
  assert.equal(x.of('Bo', 'do').at(-1).sum, sumOf(x.t.world));
});

test('someone whose unit does not have its turn can do nothing', () => {
  const x = playing();
  const { n } = x.t;
  x.acts('Bo', { type: 'Pass', unit: units[1] });
  assert.equal(x.t.n, n);
});

test('no one can give a command in the name of another', () => {
  const x = playing();
  x.acts('Bo', { ...PASS, side: 0 });
  assert.equal(turnNow(x.t.world).unit, units[0]);
});

test('a command that makes no sense is none', () => {
  assert.equal(cleanCommand({ type: 'Move', unit: 1, to: { q: 'x', r: 0 } }, 0), null);
});

test('no one can send a step of the round', () => {
  assert.equal(cleanCommand({ type: 'Step' }, 0), null);
});

test('a command is kept with nothing in it but what a command has', () => {
  assert.deepEqual(cleanCommand({ type: 'Move', side: 1, unit: 1, to: { q: 1, r: 0, z: 9 }, path: [] }, 0), { type: 'Move', side: 0, unit: 1, to: { q: 1, r: 0 } });
});

test('someone whose command the rules refuse is sent the game anew', () => {
  const x = playing();
  x.acts('Ana', { type: 'Move', unit: units[0], to: { q: 900, r: 900 } });
  assert.equal(x.of('Ana', 'game').at(-1).anew, true);
});

test('a command the rules refuse is sent to no one', () => {
  const x = playing();
  const { length } = x.of('Bo', 'do');
  x.acts('Ana', { type: 'Move', unit: units[0], to: { q: 900, r: 900 } });
  assert.equal(x.of('Bo', 'do').length, length);
});

test('commands sent before the game came anew are passed over', () => {
  const x = playing();
  x.acts('Ana', { type: 'Move', unit: units[0], to: { q: 900, r: 900 } });
  x.acts('Ana', PASS, x.t.n + 1);
  assert.equal(x.of('Ana', 'game').length, 2);
});

test('someone whose game is not the table\'s any more is sent it anew', () => {
  const x = playing();
  x.t.receive(x.ids.Bo, { t: 'apart' });
  assert.equal(x.of('Bo', 'game').at(-1).anew, true);
});

test('the game sent anew is the table\'s, as it stands', () => {
  const x = playing();
  x.t.receive(x.ids.Bo, { t: 'apart' });
  assert.equal(sumOf(restored(x.of('Bo', 'game').at(-1).world)), sumOf(x.t.world));
});

test('someone whose game keeps going apart is refused', () => {
  const x = playing();
  for (let i = 0; i < 5; i++) x.t.receive(x.ids.Bo, { t: 'apart' });
  assert.equal(x.of('Bo', 'refused').length, 1);
});

test('someone who comes back has their seat again', () => {
  const x = playing();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.come('Bo');
  assert.deepEqual(x.sides(), [0, 1]);
});

test('someone who comes back is sent the game as it stands', () => {
  const x = bosTurn();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.come('Bo');
  assert.equal(x.of('Bo', 'game').at(-1).n, x.t.n);
});

test('the end of a connection already replaced changes nothing', () => {
  const x = playing();
  const old = x.sends.Bo;
  x.come('Bo');
  x.t.lost(x.ids.Bo, old);
  assert.equal(x.t.people[1].here, true);
});

test('the others wait a while for someone whose connection broke', () => {
  const x = bosTurn();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.wait();
  assert.equal(x.waitsFor(), 'Bo');
});

test('the computer plays on for someone who does not come back', () => {
  const x = bosTurn();
  x.t.lost(x.ids.Bo, x.sends.Bo);
  x.wait(FOREVER);
  assert.equal(x.waitsFor(), null);
});

test('the computer plays on at once for someone who leaves', () => {
  const x = bosTurn();
  x.t.receive(x.ids.Bo, { t: 'bye' });
  x.wait();
  assert.ok(x.of('Ana', 'do').at(-1).commands.some((c) => c.side === 1));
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
