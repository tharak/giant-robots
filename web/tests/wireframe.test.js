// The map draws every robot and every mothership as a wireframe, each part coloured by its condition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireframe, baseWireframe } from '../js/combat/wireframe.js';
import { PART_IDS } from '../js/combat/robots.js';
import { ROBOTS } from '../js/combat/suits.js';

const partsOf = (svg) => [...svg.matchAll(/data-part="(\w+)" data-level="(\d)"/g)].map(([, p, l]) => [p, Number(l)]);

const DRAWN = [...ROBOTS, { name: 'Frame', makes: {} }].map(({ name, makes }) => [name, wireframe({ name, makes, main: 'drones', off: 'shield' })]);

test('a robot in each set, and a bare frame, is drawn with every part', () => {
  for (const [name, svg] of DRAWN) assert.deepEqual(partsOf(svg).map(([p]) => p).sort(), [...PART_IDS].sort(), name);
});

test('no wireframe has a number missing', () => {
  assert.deepEqual(DRAWN.filter(([, svg]) => /NaN|undefined/.test(svg)).map(([name]) => name), []);
});

test('each part is drawn as its own set has it', () => {
  const drawn = (makes) => Object.fromEntries([...wireframe({ name: '', makes, main: null, off: null }).matchAll(/data-part="(\w+)".*?<\/title>(.*?)<\/g>/g)].map(([, p, shape]) => [p, shape]));
  const [aries] = ROBOTS;
  const [whole, mixed] = [drawn(aries.makes), drawn({ ...aries.makes, armL: 'Cancer' })];
  assert.deepEqual(Object.keys(whole).filter((p) => whole[p] !== mixed[p]).sort(), ['armL', 'handL']);
});

test('the mothership is drawn with its robot parts, coloured by their condition', () => {
  const parts = Object.fromEntries(PART_IDS.map((p, i) => [p, i % 5]));
  assert.deepEqual(Object.fromEntries(partsOf(baseWireframe(parts))), parts);
});

test('a mothership whose condition is not known is drawn whole', () => {
  assert.ok(partsOf(baseWireframe()).every(([, l]) => l === 0));
});
