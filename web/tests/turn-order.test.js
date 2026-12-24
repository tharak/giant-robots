// What the player sees of the round's order (game/turn-order.js), and how long each piece of it stays on screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession, roundOrder, acting, stepTime, glideTime, GLIDE_MS_PER_HEX, STRIKE_MS } from '../js/game/session.js';
import { emojiHexes } from '../js/ascii/view.js';
import { cardOfUnit } from '../js/game/unit-card.js';
import { robotKey } from '../js/sim/initiative.js';
import { applyCommand } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnBase } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset } from '../js/core/hex.js';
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

test('no order shows once the turns are over', () => {
  const { s } = game();
  s.game.resource('Turn').phase = 'end';
  assert.deepEqual(roundOrder(s), []);
});

test('the order says who has had their turn', () => {
  const { s, fast } = game();
  applyCommand(s.game, { type: 'Step' });
  applyCommand(s.game, { type: 'Pass', side: 0, unit: fast });
  assert.deepEqual(roundOrder(s).map((o) => o.done), [true, false, false]);
});

test('the one whose turn it is has not had it yet', () => {
  const { s } = game();
  applyCommand(s.game, { type: 'Step' });
  assert.equal(roundOrder(s)[0].done, false);
});

test('the map numbers a robot by its place', () => {
  const { s, slow } = game();
  assert.equal(emojiHexes(s).cells.find((c) => c.entity === slow).turn, 3);
});

test('the map marks the hex of the unit whose turn it is, and no other', () => {
  const { s, fast } = game();
  applyCommand(s.game, { type: 'Step' });
  assert.deepEqual(emojiHexes(s).cells.filter((c) => c.acting).map((c) => c.entity), [fast]);
});

test('a unit\'s card tells its initiative', () => {
  const { s, fast } = game();
  assert.equal(cardOfUnit(s.world, fast).initiative, 20);
});

test('the one whose turn it is is the one acting', () => {
  const { s, fast } = game();
  applyCommand(s.game, { type: 'Step' });
  assert.equal(acting(s), fast);
});

/** `game`, your fast robot just walked `n` hexes. */
function walked(n, more = {}) {
  const g = game();
  const path = Array.from({ length: n }, (_, i) => H(2, 2 - i));
  g.s.lastEvents = [{ type: 'Moved', unit: g.fast, path, from: H(2, 3), to: path.at(-1), ...more }];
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
  Object.assign(s.lastEvents[0], { unit: foe, hidden: true });
  assert.equal(stepTime(s), 0);
});

test('with many units on the map each walks faster', () => {
  const { s } = game();
  for (let c = 0; c < 9; c++) for (const r of [0, 1, 5, 6]) putRobot(s.game, 0, H(c, r));
  assert.ok(glideTime(s) < GLIDE_MS_PER_HEX);
});

test('that a turn begins takes no time to show', () => {
  const { s, foe } = game();
  s.lastEvents = [{ type: 'Turn', unit: foe }];
  assert.equal(stepTime(s), 0);
});

test('a strike stays on screen long enough to read', () => {
  const { s, fast, foe } = game();
  s.lastEvents = [{ type: 'Fought', unit: fast, target: foe }];
  assert.equal(stepTime(s), STRIKE_MS);
});

test('the step of a parasite stays on screen until it is there', () => {
  const { s, foe } = game();
  s.lastEvents = [{ type: 'ZombieMoved', unit: foe, path: [H(6, 2)], from: H(6, 3) }];
  assert.ok(stepTime(s) > glideTime(s));
});
