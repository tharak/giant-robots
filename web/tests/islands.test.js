// The islands of the menu: each builds a fair start, its homes are joined by land, and a game on
// it ends.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, islandMap, islandById, mapRows, islandProblems } from '../js/map/islands.js';
import { islandGame } from '../js/sim/scenario.js';
import { playOut } from '../js/sim/world.js';
import { snapshot } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { key, neighbors } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { FACTIONS, ZOMBIES } from '../js/sim/constants.js';

for (const island of ISLANDS) {
  test(`${island.name}: three factions start with a base and two units`, () => {
    const world = islandGame(island);
    assert.deepEqual(territory.basesPerFaction(world), [1, 1, 1]);
    for (let f = 0; f < FACTIONS; f++) {
      assert.equal(snapshot(world).filter((u) => u.side === f && u.tier === 'villager').length, 2, `faction ${f}`);
    }
  });

  test(`${island.name}: every home can reach the others over land`, () => {
    const map = islandMap(island);
    const land = new Set(map.tiles.filter((t) => t.terrain === TERRAIN.LAND).map((t) => key(t.hex)));
    const homes = [1, 2, 3].map((r) => map.tiles.find((t) => t.region === r).hex);
    const seen = new Set([key(homes[0])]);
    const queue = [homes[0]];
    while (queue.length) {
      for (const n of neighbors(queue.shift())) {
        if (land.has(key(n)) && !seen.has(key(n))) {
          seen.add(key(n));
          queue.push(n);
        }
      }
    }
    for (const h of homes) assert.ok(seen.has(key(h)), `home at ${key(h)} is cut off by water`);
  });

  test(`${island.name}: a game played by the AI on every side ends`, () => {
    const result = playOut(islandGame(island));
    assert.notEqual(result.outcome, 'ongoing');
  });
}

test('Gravemoor starts with zombies and a haunted base', () => {
  const world = islandGame(islandById('gravemoor'));
  const zombies = snapshot(world).filter((u) => u.side === ZOMBIES);
  assert.deepEqual(zombies.map((u) => u.tier).sort(), ['hauntedBase', 'zombie', 'zombie', 'zombie', 'zombie']);
});

test('every island turns into rows of text and back unchanged, as a map in rows does', () => {
  for (const island of ISLANDS) {
    const rows = mapRows(islandMap(island));
    assert.deepEqual(islandProblems({ name: island.name, rows }), [], island.id);
    const again = islandMap({ id: 'copy', rows });
    const fields = (m) => m.tiles.map((t) => `${key(t.hex)}:${t.terrain}:${t.region}`).join(' ');
    assert.equal(fields(again), fields(islandMap(island)), island.id);
    assert.deepEqual(again.extras, islandMap(island).extras, island.id);
    if (!island.starter) assert.deepEqual(rows, island.rows, island.id);
  }
});

test('a map with unknown letters or a missing home is refused, with the reasons', () => {
  assert.deepEqual(islandProblems({ name: 'x', rows: ['..1..', '.X2..'] }), [
    'unknown letters: X',
    'home 1 needs at least 3 hexes (it has 1)',
    'home 2 needs at least 3 hexes (it has 1)',
    'home 3 needs at least 3 hexes (it has 0)',
  ]);
});
