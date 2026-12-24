// A world as text and back (js/net/save.js), and the number two browsers compare.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saved, restored, sumOf } from '../js/net/save.js';
import { skirmish } from '../js/sim/scenario.js';
import { snapshot } from '../js/sim/rules.js';
import { setHumans } from '../js/sim/players.js';
import { World } from '../js/ecs/world.js';
import { neighbors } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const made = skirmish(1);
const robot = putRobot(made, 0, neighbors(snapshot(made)[0].hex)[0]);
/** A world with one resource, there and back. */
const through = (value) => {
  const w = new World();
  w.setResource('It', value);
  return restored(saved(w)).resource('It');
};

test('a world comes back the same', () => {
  assert.equal(saved(restored(saved(made))), saved(made));
});

test('a robot comes back as one that can be copied', () => {
  assert.equal(typeof restored(saved(made)).get(robot, 'Robot').clone, 'function');
});

test('the dice come back at the same point', () => {
  assert.equal(restored(saved(made)).resource('Dice').nextU32(), made.clone().resource('Dice').nextU32());
});

test('a number without end comes back', () => {
  assert.equal(through(Infinity), Infinity);
});

test('what is undefined comes back undefined', () => {
  assert.deepEqual(Object.keys(through({ a: undefined })), ['a']);
});

test('two copies of a game have the same number', () => {
  assert.equal(sumOf(restored(saved(made))), sumOf(made));
});

test('a game with one point of damage more has another number', () => {
  const w = made.clone();
  w.get(robot, 'Robot').taken += 1;
  assert.notEqual(sumOf(w), sumOf(made));
});

test('the number of a game does not depend on who plays', () => {
  const w = made.clone();
  setHumans(w, [0, 1], { 1: 'Bo' });
  assert.equal(sumOf(w), sumOf(made));
});
