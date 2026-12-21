// Hex maths, seeded random numbers, the map generator and the tier table.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hex, distance, fromOffset, toPixel, fromPixel, within, findPath, neighbors, sameHex } from '../js/core/hex.js';
import { ParkMiller, Mulberry32 } from '../js/core/rng.js';
import { generate, HEX_SIZE, TERRAIN } from '../js/map/mapgen.js';
import { LADDER, TIERS, priceOf, upkeepOf, canMoveTier, rebelsAsTier, UnitType, KONKR_UNITS } from '../js/sim/tier.js';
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

test('each robot bought plain on the ladder has a pilot of a higher level, and costs more', () => {
  assert.deepEqual(LADDER.map((t) => TIERS[t].robot), [1, 4, 8, 18]);
  for (let i = 1; i < LADDER.length; i++) {
    const lo = LADDER[i - 1];
    const hi = LADDER[i];
    assert.ok(priceOf(hi) > priceOf(lo));
    assert.ok(upkeepOf(hi) > upkeepOf(lo));
  }
});

test('UnitType names every unit in the table, and NONE', () => {
  assert.deepEqual(Object.values(UnitType).filter((t) => t !== UnitType.NONE).sort(), Object.keys(TIERS).sort());
  for (const row of Object.values(TIERS)) {
    assert.ok(Object.values(UnitType).includes(row.rebelsAs), 'rebelsAs is a UnitType');
    assert.equal(typeof row.unitName, 'string');
  }
});

test('units differ only in their parameters: every row has the same keys, and a robot or a body to fight with, or neither', () => {
  const keys = ['unitName', 'zone', 'vision', 'price', 'upkeep', 'fenced', 'move', 'rebelsAs', 'resistances'];
  for (const [t, row] of Object.entries(TIERS)) {
    for (const k of keys) assert.ok(k in row, `${t} has ${k}`);
    assert.ok(!(row.robot && row.body), `${t} is a robot or a body, not both`);
  }
});

/** The game's own units: every row of the table but the ones added from Konkr's list. */
const OWN_TIERS = Object.keys(TIERS).filter((t) => !KONKR_UNITS.includes(t));

test("Konkr's units are rows of the table, none for sale but the present, and only the loyal hero never rebels among its fighters", () => {
  for (const t of KONKR_UNITS) assert.ok(TIERS[t], t);
  assert.deepEqual(KONKR_UNITS.filter((t) => TIERS[t].price > 0), [UnitType.PRESENT]);
  assert.equal(rebelsAsTier(UnitType.UNIQUE_HERO), UnitType.NONE, 'the loyal hero never rebels');
  assert.equal(rebelsAsTier(UnitType.DREAD_KNIGHT), UnitType.REBEL);
  assert.equal(TIERS[UnitType.REFUGE].body ?? null, null, 'nothing strikes a refuge');
  const resist = Object.keys(TIERS).filter((t) => TIERS[t].resistances.includes('zombie')).sort();
  assert.deepEqual(resist, ['dreadKnight', 'hauntedBase', 'refuge', 'spawner', 'tower', 'uniqueHero'], 'the units zombies never enter');
});

test('every unit moves on land, but the tower, the base and the rebel base move nowhere', () => {
  for (const t of OWN_TIERS) assert.deepEqual(canMoveTier(t), ['tower', 'base', 'rebelBase'].includes(t) ? [] : [TERRAIN.LAND], t);
});

test('a unit rebels as a rebel, the tower as a rebel base, and the bases and rebels never rebel', () => {
  for (const t of OWN_TIERS) {
    const want = t === 'tower' ? UnitType.REBEL_BASE : ['base', 'rebelBase', 'rebel', 'host'].includes(t) ? UnitType.NONE : UnitType.REBEL;
    assert.equal(rebelsAsTier(t), want, t);
  }
  assert.equal(TIERS.rebel.upkeep, 0, 'a rebel costs no upkeep');
});

test('a tower cannot move, has a thick hull and a cannon, and costs 20 and 2 a round', () => {
  assert.deepEqual(canMoveTier('tower'), []);
  assert.deepEqual(canMoveTier('hero'), [TERRAIN.LAND]);
  assert.deepEqual([TIERS.tower.body.weapon, TIERS.tower.body.hull], ['cannon', 100]);
  assert.deepEqual([priceOf('tower'), upkeepOf('tower')], [20, 2]);
});

test('only the tower, the base and the rebel base fence; a rebel does not', () => {
  assert.equal(TIERS.rebel.fenced, false);
  for (const [t, row] of Object.entries(TIERS)) assert.equal(row.fenced, ['tower', 'base', 'rebelBase'].includes(t), t);
  assert.deepEqual(TIERS.rebelBase.move.terrains, []);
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
