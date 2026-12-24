// The grid of the robots you can deploy (js/game/pool.js): what it shows, and what holds a robot back.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldBack, listed, poolHtml } from '../js/game/pool.js';
import { newSession } from '../js/game/session.js';
import { esc } from '../js/game/unit-card.js';
import { pool } from './robots.js';

/** A new game with a pool of `n` plain robots for you. */
function game(n) {
  const s = newSession(7);
  pool(s.game, 0, n);
  s.world = s.game;
  return s;
}

test('the grid has a button for each robot in the mothership', () => {
  assert.equal(poolHtml(game(3)).match(/data-recruit=/g).length, 3);
});

test('the grid names each robot', () => {
  const s = game(1);
  assert.ok(poolHtml(s).includes(`<span>${esc(listed(s.world, 0)[0].spec.called)}</span>`));
});

test('the robot being deployed is marked in the grid', () => {
  const s = game(2);
  s.recruit = listed(s.world, 0)[1].id;
  assert.match(poolHtml(s), /pool-robot placing" data-recruit="p1"/);
});

test('an empty mothership says so in place of the grid', () => {
  assert.ok(!poolHtml(game(0)).includes('pool-grid'));
});

test('nothing holds back a robot whose pilot is fit', () => {
  const s = game(1);
  assert.equal(heldBack(s.world, 0, listed(s.world, 0)[0]), null);
});
