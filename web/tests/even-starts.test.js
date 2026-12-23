import { test } from 'node:test';
import assert from 'node:assert/strict';

import { skirmish, formulaGame } from '../js/sim/scenario.js';
import { FORMULAS, formulaMap, LAND_TARGET } from '../js/map/formulas.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { START_RADIUS } from '../js/map/even-starts.js';
import { within, key, hex } from '../js/core/hex.js';
import * as territory from '../js/sim/territory.js';

/** Each faction's land and its mothership's minerals at the start. */
function starts(world) {
  return [0, 1, 2].map((f) => {
    const base = world.query('Base', 'Side').find((id) => world.get(id, 'Side').side === f);
    const land = world.query('HexPos', 'Owner').filter((id) => world.get(id, 'Owner').owner === f).length;
    return { land, coins: world.get(base, 'Coins').coins };
  });
}

const SEEDS = [3, 9, 21, 330837, 24154, 438123];

test('every start of a random map has the same land and minerals', () => {
  for (const seed of SEEDS) {
    const s = starts(skirmish(seed));
    assert.deepEqual(s, Array(3).fill(s[0]), `seed ${seed}`);
  }
});

test('a start is its mothership and the hexes round it', () => {
  assert.equal(starts(skirmish(3))[0].land, within(hex(0, 0), START_RADIUS).length);
});

/** `h` turned by 120 degrees about the middle of the map. */
const turn = (h) => hex(h.r, -h.q - h.r);

test('every formula map is the same from each start: a turn of 120 degrees maps it onto itself', () => {
  for (const f of FORMULAS) {
    const map = formulaMap(f.id, 1);
    const at = new Map(map.tiles.map((t) => [key(t.hex), t.terrain]));
    for (const t of map.tiles) assert.equal(at.get(key(turn(t.hex))), t.terrain, `${f.id} at ${key(t.hex)}`);
  }
});

test('the starts of a formula map are one, turned', () => {
  for (const f of FORMULAS) {
    const { bases } = formulaMap(f.id, 1);
    assert.deepEqual(bases.slice(1), [turn(bases[0]), turn(turn(bases[0]))], f.id);
  }
});

test('a formula map has about as much land as it aims for', () => {
  for (const f of FORMULAS) {
    const land = formulaMap(f.id, 1).tiles.filter((t) => t.terrain === TERRAIN.LAND).length;
    assert.ok(land > LAND_TARGET * 0.7 && land < LAND_TARGET * 1.7, `${f.id} has ${land} land hexes`);
  }
});

test('a formula game seats three equal starts', () => {
  for (const f of FORMULAS) {
    const s = starts(formulaGame(f.id, 1));
    assert.deepEqual(s, Array(3).fill(s[0]), f.id);
  }
});

test('the starts of a formula map are joined by land', () => {
  for (const f of FORMULAS) {
    const w = formulaGame(f.id, 1);
    const map = formulaMap(f.id, 1);
    const land = new Set(map.tiles.filter((t) => territory.isLand(w, t.hex)).map((t) => key(t.hex)));
    const seen = new Set([key(map.bases[0])]);
    const queue = [map.bases[0]];
    for (let i = 0; i < queue.length; i++) {
      for (const n of within(queue[i], 1)) if (land.has(key(n)) && !seen.has(key(n))) seen.add(key(n)) && queue.push(n);
    }
    for (const b of map.bases) assert.ok(seen.has(key(b)), `${f.id}: start ${key(b)} is joined`);
  }
});
