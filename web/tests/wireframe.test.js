// The map draws every robot and every mothership as a wireframe, each part coloured by its condition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireframe, baseWireframe } from '../js/combat/wireframe.js';
import { PART_IDS } from '../js/combat/robots.js';
import { ROBOTS } from '../js/combat/suits.js';

const partsOf = (svg) => [...svg.matchAll(/data-part="(\w+)" data-level="(\d)"/g)].map(([, p, l]) => [p, Number(l)]);

test('a robot in each set has a wireframe with every part, and so has a bare frame', () => {
  for (const { name, makes } of [...ROBOTS, { name: 'Frame', makes: {} }]) {
    const svg = wireframe({ name, makes, main: 'drones', off: 'shield' });
    assert.deepEqual(partsOf(svg).map(([p]) => p).sort(), [...PART_IDS].sort(), name);
    assert.ok(!/NaN|undefined/.test(svg), name);
  }
});

test('each part is drawn as its own set has it', () => {
  const drawn = (makes) => Object.fromEntries([...wireframe({ name: '', makes, main: null, off: null }).matchAll(/data-part="(\w+)".*?<\/title>(.*?)<\/g>/g)].map(([, p, shape]) => [p, shape]));
  const [aries] = ROBOTS;
  const [whole, mixed] = [drawn(aries.makes), drawn({ ...aries.makes, armL: 'Cancer' })];
  assert.deepEqual(Object.keys(whole).filter((p) => whole[p] !== mixed[p]).sort(), ['armL', 'handL']);
});

test('the mothership has a wireframe with a part for each of its robot parts, coloured by their condition', () => {
  const parts = Object.fromEntries(PART_IDS.map((p, i) => [p, i % 5]));
  const drawn = Object.fromEntries(partsOf(baseWireframe(parts)));
  assert.deepEqual(drawn, parts);
  // Unknown conditions draw every part whole.
  assert.ok(partsOf(baseWireframe()).every(([, l]) => l === 0));
});
