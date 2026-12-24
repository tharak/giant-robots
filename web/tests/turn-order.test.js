// What the player sees of the round's order, and the map as each of their robots finds it on its turn (game/turn-order.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession, act, heldTargets, roundOrder, acting, stepTime, glideTime, GLIDE_MS_PER_HEX } from '../js/game/session.js';
import { emojiHexes } from '../js/ascii/view.js';
import { cardOfUnit } from '../js/game/unit-card.js';
import { robotKey } from '../js/sim/initiative.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnBase } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, sameHex } from '../js/core/hex.js';
import { putRobot } from './robots.js';

const H = (c, r) => fromOffset(c, r);

/** A game: your robots `slow` on (3,3) and `fast` on (2,3), a rival's between them in the order, on (6,3). */
function game() {
  let ids;
  const build = () => {
    const w = blankWorld();
    spawnBase(w, 0, H(1, 3), 20);
    spawnBase(w, 1, H(7, 3), 20);
    for (const c of [1, 2, 3]) territory.setOwner(w, H(c, 3), 0);
    for (const c of [5, 6, 7]) territory.setOwner(w, H(c, 3), 1);
    ids = { slow: putRobot(w, 0, H(3, 3)), fast: putRobot(w, 0, H(2, 3)), foe: putRobot(w, 1, H(6, 3)) };
    const order = [ids.fast, ids.foe, ids.slow].map((id) => robotKey(w, id));
    w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 20 - i])) });
    return w;
  };
  const s = newSession(1, { build });
  return { s, ...ids };
}
const lit = (s, h) => heldTargets(s).some((t) => sameHex(t, h));

test('the order lists the robots of every side, the first to act first', () => {
  const { s, slow, fast, foe } = game();
  assert.deepEqual(roundOrder(s).map((o) => o.entity), [fast, foe, slow]);
});

test('the order counts from 1', () => {
  assert.deepEqual(roundOrder(game().s).map((o) => o.place), [1, 2, 3]);
});

test('a robot that hides from you leaves no gap in the order', () => {
  const { s, foe } = game();
  for (const w of [s.game, s.world]) w.get(foe, 'Robot').hidden = true;
  assert.deepEqual(roundOrder(s).map((o) => o.place), [1, 2]);
});

test('no order shows while the screen is handed over', () => {
  const { s } = game();
  s.handover = 0;
  assert.deepEqual(roundOrder(s), []);
});

test('the map numbers a robot by its place', () => {
  const { s, slow } = game();
  assert.equal(emojiHexes(s).cells.find((c) => c.entity === slow).turn, 3);
});

test('a unit\'s card tells its initiative', () => {
  const { s, fast } = game();
  assert.equal(cardOfUnit(s.world, fast).initiative, 20);
});

test('the hex a slower robot of yours leaves does not light up for a faster one', () => {
  const { s, slow, fast } = game();
  act(s, { type: 'Move', unit: slow, to: H(4, 3) });
  s.selected = fast;
  assert.equal(lit(s, H(3, 3)), false);
});

test('the hex a faster robot of yours leaves lights up for a slower one', () => {
  const { s, slow, fast } = game();
  act(s, { type: 'Move', unit: fast, to: H(2, 2) });
  s.selected = slow;
  assert.equal(lit(s, H(2, 3)), true);
});

/** `game`, in its move phase, your fast robot just walked `n` hexes. */
function walked(n, more = {}) {
  const g = game();
  g.s.game.resource('Turn').phase = 'move';
  const path = Array.from({ length: n }, (_, i) => H(2, 2 - i));
  g.s.world = g.s.game;
  g.s.lastEvents = [{ type: 'Step', step: 0 }, { type: 'Moved', unit: g.fast, path, from: H(2, 3), to: path.at(-1), ...more }];
  return g;
}

test('the robot that walks is the one acting', () => {
  const { s, fast } = walked(2);
  assert.equal(acting(s), fast);
});

test('a walk is over before the next robot sets out', () => {
  const { s } = walked(3);
  assert.ok(stepTime(s) >= 3 * glideTime(s));
});

test('a step you see nothing of takes no time', () => {
  const { s, foe } = walked(2);
  s.game.get(foe, 'Robot').hidden = true;
  s.lastEvents[1].unit = foe;
  assert.equal(stepTime(s), 0);
});

test('with many walks to show each goes faster', () => {
  const { s } = walked(2);
  s.game.setResource('Moves', Array.from({ length: 40 }, () => ({ path: Array(3).fill(H(2, 2)) })));
  assert.ok(glideTime(s) < GLIDE_MS_PER_HEX);
});
