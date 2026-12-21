// A robot faces the way it last moved: the sim records the heading, the view picks its drawing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/ecs/world.js';
import { placeUnit } from '../js/sim/rules.js';
import { robotSprite } from '../js/ascii/view.js';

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

test('a robot faces left after moving left, right after moving right, and right before it moves', () => {
  const cases = [
    [1, 0, 'r'],
    [1, -1, 'r'],
    [0, -1, 'l'],
    [-1, 0, 'l'],
    [-1, 1, 'l'],
    [0, 1, 'r'],
  ];
  for (const [q, r, side] of cases) assert.equal(robotSprite('Atlas', headingAfter(q, r)), `3d/robots/knight-${side}`, `${q},${r}`);
  assert.equal(robotSprite('Vector', null), '3d/robots/villager-r');
});

test('each of the six frames has a drawing', () => {
  for (const frame of ['Vector', 'Cinder', 'Bastion', 'Atlas', 'Lancer', 'Titan']) assert.match(robotSprite(frame, 0), /^3d\/robots\/[a-z-]+-r$/);
});
