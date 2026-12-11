// Starting positions: three factions, each with a home region, a base holding coins,
// and two villagers. Everything else is neutral.

import { compareHex, distance, within, sameHex } from '../core/hex.js';
import { generate, TERRAIN } from '../map/mapgen.js';
import { starterMap, STARTER_SEED, HOMES, REBEL_PATCH } from '../map/starter.js';
import { islandMap } from '../map/islands.js';
import { COLS, ROWS, START_COINS, START_UNITS, REBELS, ZOMBIES } from './constants.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, spawnHauntedBase } from './rules.js';
import { UnitType } from './tier.js';
import { beginFaction } from './economy.js';
import { openWorld } from './world.js';
import * as territory from './territory.js';

/**
 * A fresh game for `seed`, with turn 1 of the player begun. Seed STARTER_SEED is the fixed
 * starter map; any other seed makes a random map.
 */
export function skirmish(seed) {
  if (seed === STARTER_SEED) return starter();
  const map = generate(seed, COLS, ROWS);
  return setUp(map, territory.homeRegions(map));
}

/**
 * A fresh game on `island` (an entry of ISLANDS, or a map imported from Konkr in the same shape),
 * with turn 1 of the player begun. Home regions 1 to 3 go to you and the two rivals.
 */
export function islandGame(island) {
  if (island.starter) return starter();
  const map = islandMap(island);
  const world = setUp(map, HOMES);
  for (const { hex, kind } of map.extras) {
    if (kind === 'rebel') spawnUnit(world, REBELS, hex, UnitType.REBEL, false);
    else if (kind === 'rebelBase') spawnRebelBase(world, hex, 0);
    else if (kind === 'hauntedBase') spawnHauntedBase(world, hex, 0);
    else spawnUnit(world, ZOMBIES, hex, kind, false);
  }
  territory.assignBases(world);
  return world;
}

/**
 * A fresh game: on `island` when it is given (or the world its `build` makes, for a tutorial
 * lesson), else on the map of `seed` (see skirmish).
 */
export function startWorld(seed, island = null) {
  // A tutorial lesson builds its own world.
  if (island?.build) return island.build();
  return island ? islandGame(island) : skirmish(seed);
}

/** The fixed starter map, with a small rebel patch on neutral ground. */
export function starter() {
  const map = starterMap();
  const world = setUp(map, HOMES);
  const { villager, base } = REBEL_PATCH;
  spawnUnit(world, REBELS, villager, UnitType.REBEL, false);
  spawnRebelBase(world, base, 0);
  return world;
}

/** Lays the factions onto `map`: each home region becomes a faction, with a base and two villagers. */
function setUp(map, homes) {
  const world = openWorld(map.tiles, map.seed);
  homes.forEach((region, faction) => {
    for (const t of map.tiles) {
      if (t.region === region && t.terrain === TERRAIN.LAND) territory.setOwner(world, t.hex, faction);
    }
    const base = territory.regionCentreHex(map, region);
    spawnBase(world, faction, base, START_COINS);
    territory.assignBases(world);
    for (const spot of unitSpots(world, base, faction, START_UNITS)) {
      spawnUnit(world, faction, spot, UnitType.VILLAGER, false);
    }
  });
  beginFaction(world, 0);
  return world;
}

/** Free land hexes near a base, closest first, for a faction's first units. */
function unitSpots(world, base, faction, count) {
  const taken = snapshot(world).map((u) => u.hex);
  const spots = within(base, 2)
    .filter((h) => !sameHex(h, base) && territory.ownerAt(world, h) === faction)
    .filter((h) => territory.isLand(world, h) && !taken.some((t) => sameHex(t, h)))
    .sort((a, b) => distance(a, base) - distance(b, base) || compareHex(a, b));
  const picked = spots.slice(0, count);
  if (picked.length !== count) throw new Error('home region too small for its first units');
  return picked;
}
