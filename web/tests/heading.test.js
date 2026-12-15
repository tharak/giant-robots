// A ship faces the way it last moved: the sim records the heading, the view picks its image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/ecs/world.js';
import { placeUnit } from '../js/sim/rules.js';
import { shipSprite } from '../js/ascii/view.js';

/** The heading of a unit at (0, 0) moved one hex by (q, r). */
function headingAfter(q, r) {
  const w = new World();
  const id = w.spawn({ HexPos: { hex: { q: 0, r: 0 } } });
  // The bare entity has no side for the fence to follow, which is fine here.
  try {
    placeUnit(w, id, { q, r });
  } catch {
    /* fence bookkeeping on a bare entity */
  }
  return w.get(id, 'Heading').degrees;
}

test('a moved ship faces the way it went, in each of the six directions', () => {
  const cases = [
    [1, 0, 0],
    [1, -1, 2],
    [0, -1, 4],
    [-1, 0, 6],
    [-1, 1, 8],
    [0, 1, 10],
  ];
  for (const [q, r, k] of cases) assert.equal(shipSprite('3d/knight', headingAfter(q, r)), `3d/ships/knight-g3-${k}`);
});

test('a ship that has not moved faces the bottom right; a base never turns', () => {
  assert.equal(shipSprite('3d/villager', null), '3d/ships/villager-g1-11');
  // One gun for each point of attack, within what is rendered; the rebels' ship has none.
  assert.equal(shipSprite('3d/villager', null, 4), '3d/ships/villager-g4-11');
  assert.equal(shipSprite('3d/hero', null, 9), '3d/ships/hero-g6-11');
  assert.equal(shipSprite('3d/bandit', null, 1), '3d/ships/bandit-11');
  assert.equal(shipSprite('3d/town-1', 90), '3d/town-1');
  assert.equal(shipSprite(null, 0), null);
});
