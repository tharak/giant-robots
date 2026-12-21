// The map draws every robot and every mothership as a wireframe, each part coloured by its condition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireframe, baseWireframe } from '../js/combat/wireframe.js';
import { ROBOTS, PART_IDS } from '../js/combat/robots.js';

const partsOf = (svg) => [...svg.matchAll(/data-part="(\w+)" data-level="(\d)"/g)].map(([, p, l]) => [p, Number(l)]);

test('each of the six frames has a wireframe with every part', () => {
  for (const { name } of ROBOTS) {
    const drawn = partsOf(wireframe({ name, main: null, off: null })).map(([p]) => p);
    assert.deepEqual([...drawn].sort(), [...PART_IDS].sort(), name);
  }
});

test('the mothership has a wireframe with a part for each of its robot parts, coloured by their condition', () => {
  const parts = Object.fromEntries(PART_IDS.map((p, i) => [p, i % 5]));
  const drawn = Object.fromEntries(partsOf(baseWireframe(parts)));
  assert.deepEqual(drawn, parts);
  // Unknown conditions draw every part whole.
  assert.ok(partsOf(baseWireframe()).every(([, l]) => l === 0));
});
