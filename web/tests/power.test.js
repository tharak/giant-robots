// What a side can keep going: a robot comes out only while the minerals can power it with the others (sim/rules.js canPower), and the money the screen shows (game/text.js finance).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankWorld } from '../js/sim/examples.js';
import { canPower, powerNeeded, spawnBase, spawnUnit } from '../js/sim/rules.js';
import { applyCommand } from '../js/sim/world.js';
import { carryOut } from '../js/sim/round.js';
import { mapFigures, setEnergy, wreck } from '../js/sim/robots.js';
import { reserves } from '../js/sim/roster.js';
import { startWorld } from '../js/sim/scenario.js';
import { ISLANDS } from '../js/map/islands.js';
import { PER_MINERAL } from '../js/sim/energy.js';
import { finance, logHtml } from '../js/game/text.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
import { pool, putRobot, steadySpec } from './robots.js';

const H = (c, r) => fromOffset(c, r);
/** The minerals the steady robot takes a round. */
const ONE = mapFigures(steadySpec()).energy.uses / PER_MINERAL;

/** Your mothership on (1,3) with `minerals`, the land to (7,3) yours, and one steady robot in it. */
function field(minerals) {
  const w = blankWorld();
  for (let c = 1; c <= 7; c++) territory.setOwner(w, H(c, 3), 0);
  spawnBase(w, 0, H(1, 3), minerals);
  pool(w);
  return w;
}
const called = (w) => reserves(w, 0)[0];
const can = (w) => canPower(w, 0, H(1, 3), called(w));
const send = (w) => carryOut(w, { type: 'Deploy', side: 0, from: H(1, 3), at: H(2, 3), recruit: called(w).id });

test('a robot comes out when the minerals power it for a round', () => {
  assert.equal(can(field(ONE)), true);
});

test('a robot is refused with a mineral too few to power it', () => {
  assert.throws(() => send(field(ONE - 1)), (e) => e.code === 'Power');
});

test('powering a robot takes no minerals as it comes out', () => {
  const w = field(ONE);
  send(w);
  assert.equal(finance(w).coins, ONE);
});

test('the robots on the map count for what one more takes', () => {
  const w = field(0);
  putRobot(w, 0, H(4, 3));
  assert.equal(powerNeeded(w, 0, called(w)), 2 * ONE);
});

test('a robot too far off to be fed counts too', () => {
  const w = field(0);
  putRobot(w, 0, H(7, 3));
  assert.equal(powerNeeded(w, 0, called(w)), 2 * ONE);
});

test('a robot that is off does not count', () => {
  const w = field(0);
  setEnergy(w, putRobot(w, 0, H(4, 3)), 0);
  assert.equal(powerNeeded(w, 0, called(w)), ONE);
});

test('a wreck does not count', () => {
  const w = field(0);
  wreck(w, putRobot(w, 0, H(4, 3)));
  assert.equal(powerNeeded(w, 0, called(w)), ONE);
});

test("a rival's robots do not count", () => {
  const w = field(0);
  spawnUnit(w, 1, H(4, 3), 'robot', false, 0, { spec: steadySpec() });
  assert.equal(powerNeeded(w, 0, called(w)), ONE);
});

/** Steps `w` until something of `type` happens in the round, and returns it, or null. */
function first(w, type) {
  const { round } = w.resource('Turn');
  while (w.resource('Turn').round === round) {
    const { now } = w.resource('Turn');
    const e = applyCommand(w, now ? { type: 'Pass', side: now.side } : { type: 'Step' }).find((x) => x.type === type);
    if (e) return e;
  }
  return null;
}
/** The starter island, your mothership with `minerals`. */
function island(minerals) {
  const w = startWorld(1, ISLANDS[0], 5);
  w.get(w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0), 'Coins').coins = minerals;
  return w;
}

test('a mothership passed over for want of minerals says what one more robot takes', () => {
  const w = island(0);
  assert.equal(first(w, 'Unpowered').needs, Math.min(...reserves(w, 0).map((r) => powerNeeded(w, 0, r))));
});

test('a mothership with minerals enough has its turn', () => {
  assert.equal(first(island(100), 'Unpowered'), null);
});

test('the log tells it to its own side alone', () => {
  const w = island(0);
  first(w, 'Unpowered');
  assert.ok(!logHtml(w, [1]).includes('No robot can be deployed'));
});

test('the three robots a side starts with can come out at once', () => {
  const all = Array.from({ length: 40 }, (_, deal) => {
    const w = startWorld(1, ISLANDS[0], deal);
    return reserves(w, 0).reduce((sum, r) => sum + mapFigures(r.spec).energy.uses, 0) / PER_MINERAL <= finance(w).coins;
  });
  assert.ok(all.every(Boolean));
});

test('the money for next round counts only the hexes your units collect from', () => {
  // The mothership reaches (1,3) and (2,3) of the seven.
  assert.equal(finance(field(10)).next, 12);
});
