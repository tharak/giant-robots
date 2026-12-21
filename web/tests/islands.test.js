// The islands of the menu: each builds a fair start, its homes are joined by land, and a game on
// it ends.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_GAME } from './ai-games.js';
import { ISLANDS, islandMap, islandById, mapRows, islandProblems } from '../js/map/islands.js';
import { islandGame } from '../js/sim/scenario.js';
import { playOut, basesPerFaction } from '../js/sim/world.js';
import { snapshot } from '../js/sim/rules.js';
import { currentMarks, expectedMarks } from '../js/sim/fence.js';
import { key, neighbors } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { FACTIONS, ZOMBIES, START_UNITS } from '../js/sim/constants.js';

/** The home regions (1 to 6) the island draws. */
const homesOf = (island) => [...new Set(islandMap(island).tiles.map((t) => t.region).filter((r) => r > 0))].sort();

ISLANDS.forEach((island, i) => {
  const ours = island.source === undefined;

  test(`${island.name}: each home starts with a base on each of its towns (one when it has none), and Konkr's units and coins or its first villagers`, () => {
    const world = islandGame(island);
    const homes = homesOf(island);
    const map = islandMap(island);
    const regionAt = (h) => map.tiles.find((t) => t.hex.q === h.q && t.hex.r === h.r)?.region;
    const towns = (home) => (map.bases ?? []).filter((h) => regionAt(h) === home).length;
    const expected = Array.from({ length: FACTIONS }, (_, f) => (homes.includes(f + 1) ? Math.max(1, towns(f + 1)) : 0));
    assert.deepEqual(basesPerFaction(world), expected);
    if (map.units) {
      // A Konkr island starts as Konkr's does: its homes' units where Konkr has them, and each
      // mothership with the coins on its town.
      const at = (h) => `${h.q},${h.r}`;
      const army = snapshot(world).filter((u) => u.side < FACTIONS && !world.has(u.entity, 'Base'));
      assert.deepEqual(army.map((u) => at(u.hex)).sort(), map.units.map((u) => at(u.hex)).sort());
      for (const u of snapshot(world).filter((x) => world.has(x.entity, 'Base'))) {
        const given = map.coins.find((c) => at(c.hex) === at(u.hex))?.count ?? 0;
        assert.equal(u.coins, given, `coins at ${at(u.hex)}`);
      }
    } else {
      for (let f = 0; f < FACTIONS; f++) {
        const villagers = snapshot(world).filter((u) => u.side === f && u.tier === 'villager').length;
        // Our islands give every home room for its START_UNITS.
        if (ours) assert.equal(villagers, expected[f] ? START_UNITS : 0, `faction ${f}`);
        else assert.ok(villagers <= expected[f] * START_UNITS, `faction ${f}`);
      }
    }
    if (ours) assert.deepEqual(homes, [1, 2, 3], 'our islands have three homes');
  });

  // A whole game on each of our islands, and on every 8th of Konkr's (there are a few hundred).
  if (ours || i % 8 === 0) {
    test(`${island.name}: a game played by the AI on every side ends, with every fence marked`, AI_GAME, () => {
      const world = islandGame(island);
      const result = playOut(world);
      assert.notEqual(result.outcome, 'ongoing');
      // The units marked their fences as they went: the marks match what they make from scratch.
      assert.deepEqual(currentMarks(world), expectedMarks(world));
    });
  }

  // Konkr's levels may put homes on islands of their own.
  if (!ours) return;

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
});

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
  ]);
  assert.deepEqual(islandProblems({ name: 'x', rows: ['..2..', '..3..'] }), ['home 1 (yours) needs at least one hex']);
  assert.deepEqual(islandProblems({ name: 'x', rows: ['..1..', '.....'] }), ['it needs at least one rival home (2 to 6)']);
});
