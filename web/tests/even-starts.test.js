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

test('every start of a random map has the same land and minerals', () => {
  const ring = within(hex(0, 0), START_RADIUS).length;
  for (const seed of [3, 9, 21, 330837, 24154, 438123]) {
    const s = starts(skirmish(seed));
    assert.equal(s.length, 3, `seed ${seed} seats three`);
    for (const x of s) assert.deepEqual(x, s[0], `seed ${seed}: ${JSON.stringify(s)}`);
    assert.equal(s[0].land, ring, 'a start is its mothership and the hexes round it');
  }
});

test('every formula map is the same from each start: a turn of 120 degrees maps it onto itself', () => {
  const turn = (h) => hex(h.r, -h.q - h.r);
  for (const f of FORMULAS) {
    const map = formulaMap(f.id, 1);
    const at = new Map(map.tiles.map((t) => [key(t.hex), t.terrain]));
    for (const t of map.tiles) assert.equal(at.get(key(turn(t.hex))), t.terrain, `${f.id} at ${key(t.hex)}`);
    assert.deepEqual(map.bases.slice(1), [turn(map.bases[0]), turn(turn(map.bases[0]))], `${f.id}: the starts are one turned`);
    const land = map.tiles.filter((t) => t.terrain === TERRAIN.LAND).length;
    assert.ok(land > LAND_TARGET * 0.7 && land < LAND_TARGET * 1.7, `${f.id} has ${land} land hexes`);
  }
});

test('a formula game seats three equal starts, and their land joins up', () => {
  for (const f of FORMULAS) {
    const w = formulaGame(f.id, 1);
    const s = starts(w);
    for (const x of s) assert.deepEqual(x, s[0], f.id);
    // The three homes are reachable from one another over land.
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
