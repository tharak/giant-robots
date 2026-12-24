// The parts of a wreck, which a robot that stops on it puts on (sim/loot.js), and what the player is told of them.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase } from '../js/sim/rules.js';
import { wreck, named, mendedEnough } from '../js/sim/robots.js';
import { carryOut, newRound } from '../js/sim/round.js';
import { finds, freeSlots, partsOn } from '../js/sim/loot.js';
import { SCAVENGERS } from '../js/sim/constants.js';
import { refit } from '../js/combat/hangar.js';
import { DESTROYED, weaponOf } from '../js/combat/robots.js';
import { nextCommand } from '../js/sim/ai.js';
import { cardOfUnit, cardHtml } from '../js/game/unit-card.js';
import { describe } from '../js/game/text.js';
import { emojiHexes } from '../js/ascii/view.js';
import { viewSession } from '../js/game/sample.js';
import { fromOffset, sameHex } from '../js/core/hex.js';
import * as territory from '../js/sim/territory.js';
import { steadySpec, pool, loaded, MAKES } from './robots.js';

const H = (c, r) => fromOffset(c, r);
const HEAD = { slot: 'head', bonus: 10, kind: null, make: 'Leo' };
const ARM = { slot: 'armL', bonus: 5, kind: null, make: 'Aries' };
const attachment = (kind, bonus = 10) => ({ slot: 'attachment', bonus, kind, make: null });

/** Your robot on (2,3) with the slots in `mine` changed, and a wreck of the rival's on (3,3) (or of `side`) with `theirs` on it; `change(w, robot, lying)` last. */
function field({ mine = { head: null }, theirs = { head: HEAD }, side = 1, change = () => {} } = {}) {
  const w = blankWorld();
  w.setResource('Dice', loaded(MAKES));
  spawnBase(w, 0, H(0, 0), 20);
  spawnBase(w, 1, H(8, 6), 20);
  const put = (of, h, spec) => spawnUnit(w, of, h, 'robot', false, 0, { spec: named(spec) });
  const id = put(0, H(2, 3), refit(steadySpec(), mine));
  const lying = put(side, H(3, 3), refit(steadySpec('Pisces'), theirs));
  wreck(w, lying);
  const robot = w.get(id, 'Robot');
  change(w, robot, w.get(lying, 'Robot'));
  return { w, id, lying, robot, left: w.get(lying, 'Robot') };
}
/** The same after it walked to `to`: the events too. */
function after(options, to = H(3, 3)) {
  const f = field(options);
  return { ...f, events: carryOut(f.w, { type: 'Move', side: 0, unit: f.id, to }) };
}
const at = (f, on) => f.robot.spec.attachments.find((a) => a.on === on)?.kind;

test('a robot that stops on a wreck puts on a body part it has a free slot for', () => {
  assert.equal(after().robot.spec.equipped.head, HEAD);
});

test('a part put on is gone from the wreck', () => {
  assert.equal(after().left.spec.makes.head, null);
});

test('a robot that walks over a wreck takes nothing', () => {
  assert.equal(after({}, H(4, 3)).robot.spec.makes.head, null);
});

test('a robot with something in the slot takes no body part', () => {
  assert.equal(after({ mine: {} }).robot.spec.makes.head, 'Taurus');
});

test('a slot whose part is destroyed has room for another', () => {
  assert.equal(after({ mine: {}, change: (w, r) => { r.parts.head = DESTROYED; } }).robot.spec.makes.head, 'Leo');
});

test('a part put on in place of a destroyed one works', () => {
  assert.equal(after({ mine: {}, change: (w, r) => { r.parts.head = DESTROYED; } }).robot.parts.head, 0);
});

test('a part put on keeps its wear', () => {
  assert.equal(after({ change: (w, r, left) => { left.parts.head = 2; } }).robot.parts.head, 2);
});

test('a part that is destroyed is not taken', () => {
  assert.equal(after({ change: (w, r, left) => { left.parts.head = DESTROYED; } }).robot.spec.makes.head, null);
});

test('an arm comes with its hand', () => {
  assert.equal(after({ mine: { armL: null }, theirs: { armL: ARM }, change: (w, r, left) => { left.parts.handL = 1; } }).robot.parts.handL, 1);
});

test('an attachment goes on a free mount of its size', () => {
  assert.equal(at(after({ mine: {}, theirs: { onHead: attachment('sensor') } }), 'onHead'), 'sensor');
});

test('an attachment goes on another mount than the one it was on, when that is taken', () => {
  const f = after({ mine: { onArmR: attachment('hammer'), onArmL: attachment('gyro') }, theirs: { onArmL: attachment('grapple') } });
  assert.equal(f.robot.spec.attachments.find((a) => a.kind === 'grapple').on, 'onChest');
});

test('an attachment with no mount of its size free stays', () => {
  assert.equal(at(after({ mine: { onBack: attachment('cargo') }, theirs: { onBack: attachment('jetpack') } }), 'onBack'), 'cargo');
});

test('no attachment goes on a part that is destroyed', () => {
  assert.equal(at(after({ mine: {}, theirs: { onHead: attachment('sensor') }, change: (w, r) => { r.parts.head = DESTROYED; } }), 'onHead'), undefined);
});

test('an attachment no better than its own of that kind stays', () => {
  assert.equal(at(after({ mine: { onArmL: attachment('gyro', 10) }, theirs: { onChest: attachment('gyro', 10) } }), 'onChest'), undefined);
});

test('a better attachment than its own of that kind is taken', () => {
  assert.equal(after({ mine: { onArmL: attachment('gyro', 5) }, theirs: { onChest: attachment('gyro', 10) } }).robot.spec.attachments.filter((a) => a.kind === 'gyro').length, 2);
});

test('the best of two parts for one slot is taken', () => {
  const better = { ...HEAD, bonus: 20, make: 'Virgo' };
  const f = field();
  wreck(f.w, spawnUnit(f.w, 1, H(3, 3), 'robot', false, 0, { spec: named(refit(steadySpec('Pisces'), { head: better })) }));
  carryOut(f.w, { type: 'Move', side: 0, unit: f.id, to: H(3, 3) });
  assert.equal(f.robot.spec.makes.head, 'Virgo');
});

test('the core stays in the wreck', () => {
  assert.ok(partsOn(field({ theirs: { head: HEAD } }).left).every(([slot]) => slot !== 'core'));
});

test('a wreck with a part gone can still be mended', () => {
  const { left } = after();
  left.taken = 0;
  assert.ok(mendedEnough(left));
});

test('a robot puts on the parts of a wreck of its own side', () => {
  assert.equal(after({ side: 0 }).robot.spec.makes.head, 'Leo');
});

test('a chest with a bonus adds to the hull of the robot that puts it on', () => {
  const chest = { slot: 'chest', bonus: 20, kind: null, make: 'Leo' };
  const f = field({ mine: { chest: null }, theirs: { chest } });
  const before = f.robot.build.hull;
  carryOut(f.w, { type: 'Move', side: 0, unit: f.id, to: H(3, 3) });
  assert.equal(f.robot.build.hull - before, 20);
});

test('a robot with no weapon fights with the one it finds', () => {
  assert.equal(weaponOf(after({ mine: { ...Object.fromEntries(steadySpec().attachments.map((a) => [a.on, null])) }, theirs: { onBack: attachment('rifle') } }).robot).name, 'rifle');
});

test('a robot keeps its name with another chest on', () => {
  const chest = { slot: 'chest', bonus: 0, kind: null, make: 'Leo' };
  assert.equal(after({ mine: { chest: null }, theirs: { chest } }).robot.spec.called, "Test's Taurus");
});

test('a medium attachment put on uses energy', () => {
  const f = field({ mine: {}, theirs: { onChest: attachment('gyro') } });
  const before = f.w.get(f.id, 'Energy').uses;
  carryOut(f.w, { type: 'Move', side: 0, unit: f.id, to: H(3, 3) });
  assert.equal(f.w.get(f.id, 'Energy').uses - before, 1);
});

test('a robot that comes out of the mothership onto a wreck puts on its parts', () => {
  const f = field();
  pool(f.w, 0, 1);
  Object.assign(f.w.resource('Roster')[0][0], { spec: named(refit(steadySpec(), { head: null })) });
  for (const h of [H(0, 0), H(1, 0)]) territory.setOwner(f.w, h, 0);
  f.w.get(f.lying, 'HexPos').hex = H(1, 0);
  const [{ unit }] = carryOut(f.w, { type: 'Deploy', side: 0, from: H(0, 0), at: H(1, 0), recruit: 'p0' });
  assert.equal(f.w.get(unit, 'Robot').spec.makes.head, 'Leo');
});

test('what a robot would find is told before it goes', () => {
  const f = field();
  assert.deepEqual(finds(f.w, f.id, H(3, 3)), [HEAD]);
});

test('asking what a robot would find changes nothing', () => {
  const f = field();
  finds(f.w, f.id, H(3, 3));
  assert.equal(f.robot.spec.makes.head, null);
});

test('a robot scavengers drive takes no parts', () => {
  const f = field();
  f.w.get(f.id, 'Side').side = SCAVENGERS;
  assert.deepEqual(finds(f.w, f.id, H(3, 3)), []);
});

test('the free slots of a robot are those of its body with nothing in them and its empty mounts', () => {
  const full = { onHead: attachment('horn'), onArmR: attachment('hammer'), onChest: attachment('gyro'), onWaist: attachment('relay'), onLegR: attachment('repair'), onLegL: attachment('grapple'), onBack: attachment('cargo') };
  assert.deepEqual(freeSlots(field({ mine: { ...full, waist: null, onArmL: null } }).robot), ['waist', 'onArmL']);
});

test('the log tells what a robot puts on, and whose it was', () => {
  const { events } = after();
  assert.match(describe(events.filter((e) => e.type === 'PickedUp')), /^Test's Taurus puts on parts of Test's Pisces: Mane crest/);
});

test('the map says how many parts a robot has found', () => {
  const f = after();
  const cell = emojiHexes({ ...viewSession(f.w), lastEvents: f.events }).cells.find((c) => sameHex(c.h, H(3, 3)));
  assert.deepEqual(cell.floats.map((x) => x.text), ['+1 part']);
});

/** The card of the unit `id` of `f`, its pilot with no experience. */
function cardOf(f, id) {
  const r = f.w.get(id, 'Robot');
  r.spec = { ...r.spec, pilot: { ...r.spec.pilot, xp: 0 } };
  return cardHtml(cardOfUnit(f.w, id));
}

test('the card of a wreck lists the parts to take', () => {
  const f = field();
  assert.match(cardOf(f, f.lying), /Parts to take[^:]*: Mane crest/);
});

test('the card of a robot lists its free slots', () => {
  const f = field();
  assert.match(cardOf(f, f.id), /Free slots: head/);
});

test('the computer stops on a rival\'s wreck that has parts for its robot', () => {
  const f = field({ theirs: { head: { ...HEAD, bonus: 25 }, onHead: attachment('sensor', 25) } });
  f.w.setResource('Turn', newRound(1));
  const cmd = nextCommand(f.w, 0, { only: f.id });
  assert.ok(sameHex(cmd.to, H(3, 3)));
});
