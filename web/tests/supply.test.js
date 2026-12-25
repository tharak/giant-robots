// The robots that wait in a mothership (sim/roster.js): those a game starts with, and the new one that comes for each deployed.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { fieldGame, startWorld } from '../js/sim/scenario.js';
import { snapshot, deploySpots } from '../js/sim/rules.js';
import { carryOut } from '../js/sim/round.js';
import { applyCommand } from '../js/sim/world.js';
import { armyPool, afoot, lose, reserves, rosterOf } from '../js/sim/roster.js';
import { initiativeOf, placeOf, recruitKey, robotKey } from '../js/sim/initiative.js';
import { restored, saved } from '../js/net/save.js';
import { ISLANDS } from '../js/map/islands.js';
import { steadySpec } from './robots.js';

const names = (list) => list.map((r) => r.spec.called);
const home = (w) => snapshot(w).find((u) => u.side === 0 && u.tier === 'base');
/** The first robot in the mothership, or `r`, comes out. Returns its unit. */
function deploy(w, r = reserves(w, 0)[0]) {
  const from = home(w).hex;
  return carryOut(w, { type: 'Deploy', side: 0, from, at: deploySpots(w, 0, from, r)[0], recruit: r.id })[0].unit;
}
const game = (deal = 5) => startWorld(1, ISLANDS[1], deal);

test('a side starts with the same three robots from the same deal', () => {
  assert.deepEqual(armyPool(7, 0), armyPool(7, 0));
});

test('a side starts with other robots from another deal', () => {
  assert.notDeepEqual(names(armyPool(7, 0)), names(armyPool(8, 0)));
});

test('two sides start with different robots', () => {
  assert.notDeepEqual(names(armyPool(7, 0)), names(armyPool(7, 1)));
});

test('three robots wait in the mothership after one is deployed', () => {
  const w = game();
  deploy(w);
  assert.equal(reserves(w, 0).length, 3);
});

test('the two that were not deployed stay', () => {
  const w = game();
  const [, ...others] = names(reserves(w, 0));
  deploy(w);
  assert.deepEqual(names(reserves(w, 0)).slice(0, 2), others);
});

test('the robot that comes for one deployed is a new one', () => {
  const w = game();
  const before = names(rosterOf(w, 0));
  deploy(w);
  assert.ok(!before.includes(names(reserves(w, 0)).at(-1)));
});

test('each deployment brings another robot', () => {
  const w = game();
  deploy(w);
  const first = reserves(w, 0).at(-1).spec;
  deploy(w);
  assert.notDeepEqual(reserves(w, 0).at(-1).spec, first);
});

test('no two recruits of a side have one id', () => {
  const w = game();
  deploy(w);
  deploy(w);
  const ids = rosterOf(w, 0).map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('no two pilots of a side have one name', () => {
  const w = game();
  deploy(w);
  deploy(w);
  const pilots = rosterOf(w, 0).map((r) => r.spec.pilot.name);
  assert.equal(new Set(pilots).size, pilots.length);
});

test('a deployment brings a rival no robot', () => {
  const w = game();
  const before = rosterOf(w, 1).length;
  deploy(w);
  assert.equal(rosterOf(w, 1).length, before);
});

test('a robot built again for a pilot afoot brings no new one', () => {
  const w = game();
  lose(w, deploy(w));
  w.get(home(w).entity, 'Coins').coins = 500;
  const before = rosterOf(w, 0).length;
  deploy(w, afoot(w, 0)[0]);
  assert.equal(rosterOf(w, 0).length, before);
});

test('a new robot has rolled its initiative', () => {
  const w = game();
  deploy(w);
  assert.notEqual(initiativeOf(w, recruitKey(0, reserves(w, 0).at(-1).id)), null);
});

test('a new robot comes after the motherships in the round', () => {
  const w = game();
  deploy(w);
  assert.ok(placeOf(w, recruitKey(0, reserves(w, 0).at(-1).id)) > placeOf(w, robotKey(w, home(w).entity)));
});

test('the round stays in the order of the rolls when a new robot joins it', () => {
  const w = game();
  deploy(w);
  const { order, rolls } = w.resource('Initiative');
  const all = order.filter((k) => k.startsWith('r')).map((k) => rolls[k]);
  assert.deepEqual(all, [...all].sort((a, b) => b - a));
});

test('a new robot deployed at once has its turn in the same round', () => {
  const w = game();
  deploy(w);
  const id = deploy(w, reserves(w, 0).at(-1));
  let turns = 0;
  while (w.resource('Turn').round === 1) {
    const { now } = w.resource('Turn');
    turns += now?.unit === id ? 1 : 0;
    applyCommand(w, now ? { type: 'Pass', side: now.side } : { type: 'Step' });
  }
  assert.equal(turns, 1);
});

test('a game sent to a friend brings the same new robot', () => {
  const w = game();
  const sent = restored(saved(w));
  deploy(w);
  deploy(sent);
  assert.deepEqual(names(reserves(sent, 0)), names(reserves(w, 0)));
});

test("no new robot comes in the hangar's battles", () => {
  const w = fieldGame(3, [[steadySpec(), steadySpec()], [steadySpec()]]);
  deploy(w);
  assert.equal(rosterOf(w, 0).length, 2);
});
