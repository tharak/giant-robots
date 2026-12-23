// The islands of the menu: each builds a fair start, its homes are joined by land, and a game on
// it ends.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiTest } from './ai-games.js';
import { ISLANDS, islandMap } from '../js/map/islands.js';
import { islandGame } from '../js/sim/scenario.js';
import { playOut, basesPerFaction } from '../js/sim/world.js';
import { snapshot } from '../js/sim/rules.js';
import { currentMarks, expectedMarks } from '../js/sim/fence.js';
import { key, neighbors } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { FACTIONS, ZOMBIES } from '../js/sim/constants.js';

/** The home regions (1 to 6) the island draws. */
const homesOf = (island) => [...new Set(islandMap(island).tiles.map((t) => t.region).filter((r) => r > 0))].sort();

for (const island of ISLANDS) {
  test(`${island.name}: three homes, each with a mothership and nothing else out`, () => {
    const world = islandGame(island);
    const homes = homesOf(island);
    assert.deepEqual(homes, [1, 2, 3]);
    assert.deepEqual(basesPerFaction(world), Array.from({ length: FACTIONS }, (_, f) => (homes.includes(f + 1) ? 1 : 0)));
    assert.equal(snapshot(world).filter((u) => u.side < FACTIONS).length, homes.length);
  });

  aiTest(`${island.name}: a game played by the AI on every side ends, with every fence marked`, 1, () => {
    const world = islandGame(island);
    const result = playOut(world);
    assert.notEqual(result.outcome, 'ongoing');
    // The units marked their fences as they went: the marks match what they make from scratch.
    assert.deepEqual(currentMarks(world), expectedMarks(world));
  });

  test(`${island.name}: every home can reach the others over land`, () => {
    const map = islandMap(island);
    const land = new Set(map.tiles.filter((t) => t.terrain === TERRAIN.LAND).map((t) => key(t.hex)));
    const homes = homesOf(island).map((r) => map.tiles.find((t) => t.region === r).hex);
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
}

test('Gravemoor starts with zombies and a haunted base', () => {
  const world = islandGame(ISLANDS.find((i) => i.id === 'gravemoor'));
  const zombies = snapshot(world).filter((u) => u.side === ZOMBIES);
  assert.deepEqual(zombies.map((u) => u.tier).sort(), ['hauntedBase', 'zombie', 'zombie', 'zombie', 'zombie']);
});

test('a map drawn in letters: the terrains, the homes, a nebula, and an unknown letter refused', () => {
  const { tiles } = islandMap({ id: 'x', rows: ['~^n', '12.'] });
  assert.deepEqual(tiles.map((t) => [t.terrain, t.region, t.ground === 'nebula']), [
    [TERRAIN.LAND, 1, false], [TERRAIN.LAND, 2, false], [TERRAIN.LAND, 0, false],
    [TERRAIN.BELOW_LAND, 0, false], [TERRAIN.ABOVE_LAND, 0, false], [TERRAIN.LAND, 0, true],
  ]);
  assert.throws(() => islandMap({ id: 'x', rows: ['1X2'] }), /unknown map letter X/);
});
