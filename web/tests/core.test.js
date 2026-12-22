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

test('the cheapest path goes around an obstacle', () => {
  const start = hex(0, 0);
  const goal = hex(2, 0);
  const blocked = hex(1, 0);
  const path = findPath(start, goal, 50, (h) => (sameHex(h, blocked) ? null : 1));
  assert.ok(path);
  assert.deepEqual(path[0], start);
  assert.deepEqual(path[path.length - 1], goal);
  assert.ok(!path.some((h) => sameHex(h, blocked)));
  assert.equal(path.length - 1, 3, 'the shortest way round takes three steps');
});

test('the same seed gives the same random numbers', () => {
  const a = new Mulberry32(42);
  const b = new Mulberry32(42);
  for (let i = 0; i < 100; i++) assert.equal(a.nextU32(), b.nextU32());
});

test('Park-Miller matches the reference sequence', () => {
  const r = new ParkMiller(1);
  assert.equal(r.nextRaw(), 16807);
  assert.equal(r.nextRaw(), 282475249);
});

test('Park-Miller floats stay in the unit range', () => {
  const r = new ParkMiller(42);
  for (let i = 0; i < 10000; i++) {
    const f = r.nextFloat();
    assert.ok(f >= 0 && f <= 1);
  }
});

test('the same seed makes the same map, and different seeds differ', () => {
  const a = generate(7, 24, 16);
  const b = generate(7, 24, 16);
  assert.deepEqual(a.tiles, b.tiles);
  assert.notDeepEqual(generate(1, 24, 16).tiles, generate(2, 24, 16).tiles);
});

test('most seeds give at least a third of the map as open land', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const m = generate(seed, 24, 16);
    const land = m.tiles.filter((t) => t.terrain === TERRAIN.LAND).length;
    assert.ok(land * 3 > m.tiles.length, `seed ${seed}: open ${land} of ${m.tiles.length}`);
  }
});

test('a map is an island with land inside', () => {
  const m = generate(99, 24, 16);
  assert.equal(m.tiles.length, 24 * 16);
  const land = m.tiles.filter((t) => t.terrain === TERRAIN.LAND).length;
  assert.ok(land > m.tiles.length / 3, `too little open land: ${land}`);
  assert.ok(land < m.tiles.length, 'no water at all');
  assert.ok(m.tiles.some((t) => t.terrain === TERRAIN.BELOW_LAND));
});

test('UnitType names every unit in the table, and every row has the same keys: a robot, a body to fight with, or neither', () => {
  assert.deepEqual(Object.values(UnitType).sort(), Object.keys(TIERS).sort());
  for (const [t, row] of Object.entries(TIERS)) {
    for (const k of ['unitName', 'zone', 'price', 'upkeep', 'fenced', 'move', 'immune']) assert.ok(k in row, `${t} has ${k}`);
    assert.ok(!(row.robot && row.body), `${t} is a robot or a body, not both`);
  }
});

test('a tower and the motherships and bases stay where they are; everything else walks', () => {
  for (const t of Object.values(UnitType)) {
    const stays = ['tower', 'base', 'rebelBase', 'hauntedBase'].includes(t);
    assert.deepEqual(unitComponents(t).Move.terrains, stays ? [] : [TERRAIN.LAND], t);
  }
});

test('a tower has a thick hull and a cannon, and costs 20 and 2 a round', () => {
  const { body, price, upkeep } = TIERS.tower;
  assert.deepEqual([body.weapon, body.hull, price, upkeep], ['cannon', 100, 20, 2]);
});

test('only the tower, the mothership and the rebel base fence', () => {
  for (const [t, row] of Object.entries(TIERS)) assert.equal(row.fenced, ['tower', 'base', 'rebelBase'].includes(t), t);
});

test('a world keeps components per entity and queries in creation order', () => {
  const w = new World();
  const a = w.spawn({ Pos: { x: 1 }, Tag: {} });
  const b = w.spawn({ Pos: { x: 2 } });
  const c = w.spawn({ Pos: { x: 3 }, Tag: {} });
  assert.deepEqual(w.query('Pos', 'Tag'), [a, c]);
  w.despawn(a);
  assert.deepEqual(w.query('Pos'), [b, c]);
  assert.equal(w.get(b, 'Pos').x, 2);
  assert.ok(!w.has(a, 'Pos'));
});

test('neighbours are six distinct hexes', () => {
  const ns = neighbors(hex(3, -2));
  assert.equal(new Set(ns.map((h) => `${h.q},${h.r}`)).size, 6);
});
