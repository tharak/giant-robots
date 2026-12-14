// Starting positions: three factions, each with a home region, a base holding coins,
// and two villagers. Everything else is neutral.

import { compareHex, distance, within, sameHex } from '../core/hex.js';
import { generate, TERRAIN } from '../map/mapgen.js';
import { starterMap, STARTER_SEED, HOMES, ISLAND_HOMES, REBEL_PATCH } from '../map/starter.js';
import { islandMap } from '../map/islands.js';
import { COLS, ROWS, START_COINS, START_UNITS, REBELS, ZOMBIES, NATURE } from './constants.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, spawnHauntedBase, PRESENT_COINS } from './rules.js';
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
 * with turn 1 of the player begun. Home region 1 goes to you, and homes 2 to 6 to the rivals.
 */
export function islandGame(island) {
  if (island.starter) return starter();
  const map = islandMap(island);
  const world = setUp(map, ISLAND_HOMES);
  for (const { hex, kind } of map.extras) {
    if (kind === 'rebel') spawnUnit(world, REBELS, hex, UnitType.REBEL, false);
    else if (kind === 'rebelBase') spawnRebelBase(world, hex, coinsAt(map, hex));
    else if (kind === 'hauntedBase') spawnHauntedBase(world, hex, coinsAt(map, hex));
    else spawnUnit(world, ZOMBIES, hex, kind, false);
  }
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

/**
 * Lays the factions onto `map`: each home region becomes a faction, the first the player's, with a
 * base and two villagers (fewer when the home has no room for two). A Konkr island (one whose map
 * has `units`) starts as in Konkr instead: its units where Konkr has them, and each base holding
 * the coins of its town. The bases start on the
 * map's `bases` in the home (a Konkr map's towns), every one of them, the villagers by the first;
 * a home with none gets one base on its middle hex. A home with no land is left out, and its
 * faction with it.
 */
function setUp(map, homes) {
  const world = openWorld(map.tiles, map.seed);
  homes.forEach((region, faction) => {
    if (!map.tiles.some((t) => t.region === region && t.terrain === TERRAIN.LAND)) return;
    for (const t of map.tiles) {
      if (t.region === region && t.terrain === TERRAIN.LAND) territory.setOwner(world, t.hex, faction);
    }
    const regionAt = (h) => map.tiles.find((t) => sameHex(t.hex, h))?.region;
    const given = (map.bases ?? []).filter((h) => regionAt(h) === region && territory.isLand(world, h));
    const bases = given.length ? given : [territory.regionCentreHex(map, region)];
    // A Konkr island's motherships hold the coins Konkr gives their towns; others start with START_COINS.
    for (const h of bases) spawnBase(world, faction, h, map.units ? coinsAt(map, h) : START_COINS);
    if (map.units) return;
    const base = bases[0];
    for (const spot of unitSpots(world, base, faction, START_UNITS)) {
      spawnUnit(world, faction, spot, UnitType.VILLAGER, false);
    }
  });
  // A Konkr island's units: each on its hex, its home's.
  for (const { hex, pawn } of map.units ?? []) {
    const owner = territory.ownerAt(world, hex);
    if (owner === null || !territory.isLand(world, hex) || snapshot(world).some((u) => sameHex(u.hex, hex))) continue;
    spawnUnit(world, owner, hex, UNIT_OF_PAWN[pawn], false);
  }
  // And what belongs to no one: chests, presents, bunnies, spawners and refuges, with their coins
  // (a bunny and a present hold the coins they are worth to whoever takes them).
  for (const { hex, pawn, coins } of map.things ?? []) {
    if (!territory.isLand(world, hex) || snapshot(world).some((u) => sameHex(u.hex, hex))) continue;
    const worth = pawn === 'bunny' || pawn === 'present' ? Math.max(coins, PRESENT_COINS) : coins;
    spawnUnit(world, NATURE, hex, THING_OF_PAWN[pawn], false, worth);
  }
  // A Konkr island is a save at the start of your first turn, its towns' coins already counted:
  // it starts there, with no income or upkeep run first (else units Konkr gives you more upkeep
  // for than your towns hold would rebel before you could move).
  if (!map.units) beginFaction(world, 0);
  return world;
}

/** The Konkr pawns an island's `units` hold, as this game's units. */
const UNIT_OF_PAWN = {
  villager: UnitType.VILLAGER,
  pikeman: UnitType.PIKEMAN,
  knight: UnitType.KNIGHT,
  hero: UnitType.HERO,
  castle: UnitType.TOWER,
  'unique-hero': UnitType.UNIQUE_HERO,
  'dread-knight': UnitType.DREAD_KNIGHT,
};

/** The Konkr pawns an island's `things` hold, as nature's units. */
const THING_OF_PAWN = { chest: UnitType.CHEST, present: UnitType.PRESENT, bunny: UnitType.BUNNY, spawner: UnitType.SPAWNER, refuge: UnitType.REFUGE };

/** The coins an island's map puts on `h`: 0 if none. */
function coinsAt(map, h) {
  return (map.coins ?? []).find((c) => sameHex(c.hex, h))?.count ?? 0;
}

/** Free land hexes near a base, closest first, for a faction's first units: up to `count`, as many as there are. */
function unitSpots(world, base, faction, count) {
  const taken = snapshot(world).map((u) => u.hex);
  const spots = within(base, 2)
    .filter((h) => !sameHex(h, base) && territory.ownerAt(world, h) === faction)
    .filter((h) => territory.isLand(world, h) && !taken.some((t) => sameHex(t, h)))
    .sort((a, b) => distance(a, base) - distance(b, base) || compareHex(a, b));
  return spots.slice(0, count);
}
