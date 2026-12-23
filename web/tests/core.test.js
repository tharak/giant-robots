// Hex maths, seeded random numbers, the map generator and the table of units.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hex, distance, fromOffset, toPixel, fromPixel, within, findPath, neighbors, sameHex } from '../js/core/hex.js';
import { ParkMiller, Mulberry32 } from '../js/core/rng.js';
import { generate, HEX_SIZE, TERRAIN } from '../js/map/mapgen.js';
import { TIERS, UnitType, unitComponents } from '../js/sim/tier.js';
import { World } from '../js/ecs/world.js';

test('rings around a hex grow by six per step', () => {
  const origin = hex(0, 0);
  for (let r = 0; r <= 4; r++) {
    const ring = within(origin, r).filter((h) => distance(h, origin) === r);
    assert.equal(ring.length, r === 0 ? 1 : 6 * r);
  }
});

test('a pixel maps back to the hex it came from', () => {
  for (let col = 0; col < 10; col++) {
    for (let row = 0; row < 8; row++) {
      const h = fromOffset(col, row);
      assert.deepEqual(fromPixel(toPixel(h, HEX_SIZE), HEX_SIZE), h);
    }
  }
});

test('the cheapest path goes from start to goal around an obstacle', () => {
  const [start, blocked, goal] = [hex(0, 0), hex(1, 0), hex(2, 0)];
  const path = findPath(start, goal, 50, (h) => (sameHex(h, blocked) ? null : 1));
  assert.deepEqual([path[0], path.at(-1), path.length - 1, path.some((h) => sameHex(h, blocked))], [start, goal, 3, false]);
});

test('the same seed gives the same random numbers', () => {
  const draw = () => { const r = new Mulberry32(42); return Array.from({ length: 100 }, () => r.nextU32()); };
  assert.deepEqual(draw(), draw());
});

test('Park-Miller matches the reference sequence', () => {
  const r = new ParkMiller(1);
  assert.deepEqual([r.nextRaw(), r.nextRaw()], [16807, 282475249]);
});

test('Park-Miller floats stay in the unit range', () => {
  const r = new ParkMiller(42);
  for (let i = 0; i < 10000; i++) {
    const f = r.nextFloat();
    assert.ok(f >= 0 && f <= 1);
  }
});

test('the same seed makes the same map', () => {
  assert.deepEqual(generate(7, 24, 16).tiles, generate(7, 24, 16).tiles);
});

test('different seeds make different maps', () => {
  assert.notDeepEqual(generate(1, 24, 16).tiles, generate(2, 24, 16).tiles);
});

test('most seeds give at least a third of the map as open land', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const m = generate(seed, 24, 16);
    const land = m.tiles.filter((t) => t.terrain === TERRAIN.LAND).length;
    assert.ok(land * 3 > m.tiles.length, `seed ${seed}: open ${land} of ${m.tiles.length}`);
  }
});

test('a map has the size asked for', () => {
  assert.equal(generate(99, 24, 16).tiles.length, 24 * 16);
});

test('a map has water', () => {
  assert.ok(generate(99, 24, 16).tiles.some((t) => t.terrain === TERRAIN.BELOW_LAND));
});

test('UnitType names every unit in the table', () => {
  assert.deepEqual(Object.values(UnitType).sort(), Object.keys(TIERS).sort());
});

test('every unit in the table has the same keys', () => {
  for (const [t, row] of Object.entries(TIERS)) for (const k of ['unitName', 'zone', 'worth', 'uses', 'fenced', 'move', 'immune']) assert.ok(k in row, `${t} has ${k}`);
});

test('no unit has both a robot and a body to fight with', () => {
  assert.deepEqual(Object.keys(TIERS).filter((t) => TIERS[t].robot && TIERS[t].body), []);
});

test('towers, motherships and bases stay where they are, and everything else walks', () => {
  const stays = Object.values(UnitType).filter((t) => unitComponents(t).Move.terrains.length === 0);
  assert.deepEqual(stays.sort(), ['base', 'hauntedBase', 'tower']);
});

test('a tower has a thick hull and a cannon, and uses 8 energy a round', () => {
  const { body, worth, uses } = TIERS.tower;
  assert.deepEqual([body.weapon, body.hull, worth, uses], ['cannon', 100, 20, 8]);
});

test('only the tower and the mothership fence', () => {
  assert.deepEqual(Object.keys(TIERS).filter((t) => TIERS[t].fenced).sort(), ['base', 'tower']);
});

/** A world with three entities at 1, 2 and 3, the first and last tagged. */
function three() {
  const w = new World();
  const ids = [w.spawn({ Pos: { x: 1 }, Tag: {} }), w.spawn({ Pos: { x: 2 } }), w.spawn({ Pos: { x: 3 }, Tag: {} })];
  return { w, ids };
}

test('a world keeps components per entity', () => {
  const { w, ids } = three();
  assert.deepEqual(ids.map((id) => w.get(id, 'Pos').x), [1, 2, 3]);
});

test('a query finds who has every component, in creation order', () => {
  const { w, ids } = three();
  assert.deepEqual(w.query('Pos', 'Tag'), [ids[0], ids[2]]);
});

test('an entity that is despawned is gone', () => {
  const { w, ids } = three();
  w.despawn(ids[0]);
  assert.deepEqual([w.query('Pos'), w.has(ids[0], 'Pos')], [ids.slice(1), false]);
});

test('neighbours are six distinct hexes', () => {
  const ns = neighbors(hex(3, -2));
  assert.equal(new Set(ns.map((h) => `${h.q},${h.r}`)).size, 6);
});
