// Starting positions: each faction with a home region, a mothership holding minerals on it, and a pool of robots to
// deploy (roster.js). Everything else is neutral.

import { sameHex } from '../core/hex.js';
import { generate, TERRAIN } from '../map/mapgen.js';
import { asPlanet, onPlanet } from '../map/ground.js';
import { evenStarts, startIn } from '../map/even-starts.js';
import { formulaMap } from '../map/formulas.js';
import { starterMap, STARTER_SEED, HOMES, ISLAND_HOMES } from '../map/starter.js';
import { islandMap } from '../map/islands.js';
import { COLS, ROWS, START_COINS, ZOMBIES, FACTIONS } from './constants.js';
import { armyPool } from './roster.js';
import { named } from './robots.js';
import { spawnUnit, spawnBase, spawnHauntedBase } from './rules.js';
import { UnitType } from './tier.js';
import { beginFaction } from './economy.js';
import { openWorld } from './world.js';
import { factionsPlaying } from './round.js';
import { rollInitiative } from './initiative.js';
import * as territory from './territory.js';

/**
 * A fresh game: on `island` when it is given (an entry of ISLANDS, or `{ formula, seed }`), else on the map of `seed` (skirmish). `deal`, a number, is what
 * the robots are rolled from (anyDeal), so that a map does not always have the same ones; without it, the map's own seed.
 */
export function startWorld(seed, island = null, deal = null) {
  const world = island?.formula ? formulaGame(island.formula, island.seed ?? 1) : island ? islandGame(island) : skirmish(seed);
  if (deal !== null) dealPools(world, deal);
  return world;
}
/** A deal by chance, for a new game. The one thing about a game that no seed tells: the world that is made with it holds its robots, and that is what friends are sent (net/table.js). */
export const anyDeal = () => Math.floor(Math.random() * 2 ** 32);

/** Rolls the pool of every faction in the game from the number `deal` (roster.js armyPool), and then who acts first. */
function dealPools(world, deal) {
  const playing = factionsPlaying(world);
  world.setResource('Roster', Array.from({ length: FACTIONS }, (_, side) => (playing.includes(side) ? armyPool(deal, side) : [])));
  rollInitiative(world);
}

/**
 * A fresh game for `seed`. Seed STARTER_SEED is the fixed
 * starter map; any other seed makes a random map, `cols` by `rows` hexes (skirmishMap).
 */
export function skirmish(seed, cols = COLS, rows = ROWS) {
  if (seed === STARTER_SEED) return starter();
  const map = skirmishMap(seed, cols, rows);
  return setUp(map, map.homes);
}

/**
 * The random map of `seed`: its terrain from the generator (map/mapgen.js), and three equal starts
 * (map/even-starts.js), one in each of the home regions territory.homeRegions picks. Every start
 * has the same land, so the same minerals and income: only the terrain is left to chance. Every other seed is a planet
 * (map/ground.js onPlanet).
 */
export function skirmishMap(seed, cols = COLS, rows = ROWS) {
  const map = generate(seed, cols, rows);
  const bases = [];
  for (const region of territory.homeRegions(map)) {
    const b = startIn(map, region, bases);
    if (!b) throw new Error('the map has no room for a start');
    bases.push(b);
  }
  return landed(seed, evenStarts(map, bases));
}

/** The random `map` of `seed` as it lies: on a planet, or in space. */
const landed = (seed, map) => (onPlanet(seed) ? asPlanet(map) : map);

/** A fresh game on the map formula `id` draws for `seed` (map/formulas.js). */
export function formulaGame(id, seed = 1) {
  const map = formulaMap(id, seed);
  return setUp(map, map.homes);
}

/** A fresh game on `island` (an entry of ISLANDS). Home region 1 goes to you, and homes 2 to 6 to the rivals. */
export function islandGame(island) {
  if (island.starter) return starter();
  return setUp(islandMap(island), ISLAND_HOMES);
}

/** The fixed starter map. */
export const starter = () => setUp(starterMap(), HOMES);

/**
 * Lays the factions onto `map`: each home region becomes a faction, the first the player's, with a
 * mothership: on the one of the map's `bases` in the home, or on its middle hex. A home with no land is left out,
 * and its faction with it. Then come the map's `extras`: zombies and their bases.
 *
 * Each faction's pool is its list in `squads` (robot specs), or without them one rolled for the battle (roster.js armyPool).
 * Every faction's first income and upkeep run before the first turn.
 */
function setUp(map, homes, squads = null) {
  const world = openWorld(map.tiles, map.seed);
  homes.forEach((region, faction) => {
    const home = map.tiles.filter((t) => t.region === region && t.terrain === TERRAIN.LAND).map((t) => t.hex);
    if (home.length === 0) return;
    for (const h of home) territory.setOwner(world, h, faction);
    const given = (map.bases ?? []).find((b) => home.some((h) => sameHex(h, b)));
    spawnBase(world, faction, given ?? territory.regionCentreHex(map, region), START_COINS);
  });
  for (const { hex, kind } of map.extras ?? []) {
    if (kind === UnitType.HAUNTED_BASE) spawnHauntedBase(world, hex, 0);
    else spawnUnit(world, ZOMBIES, hex, kind);
  }
  const playing = factionsPlaying(world);
  // Before the pools: no round has passed for their pilots to heal in.
  for (const f of playing) beginFaction(world, f);
  if (!squads) dealPools(world, map.seed);
  else {
    world.setResource('Roster', Array.from({ length: FACTIONS }, (_, side) => (squads[side] ?? []).map((spec, i) => ({ id: `c${side}-${i}`, spec: named(spec), out: false }))));
    rollInitiative(world);
  }
  return world;
}

/** The size of a campaign's battlefield (fieldGame): smaller than a game's map, for two squads. */
export const FIELD_COLS = 20;
export const FIELD_ROWS = 14;

/**
 * A battle of the hangar's campaign (lab/campaign.js): a game like any other, on a small random map of `seed` with two
 * factions, the westmost and eastmost homes, each with its mothership. Each side's pool is its squad (`squads[side]`,
 * robot specs as hangar.js squad gives them), deployed from the mothership as in a game. A map with too little land
 * for two homes is passed over for the next.
 */
export function fieldGame(seed, squads) {
  for (let n = 0; ; n++) {
    let map;
    try {
      const raw = generate(seed + 100003 * n, FIELD_COLS, FIELD_ROWS);
      const regions = territory.homeRegions(raw);
      const bases = [];
      for (const region of [regions[0], regions[1]]) bases.push(startIn(raw, region, bases));
      if (bases.some((b) => !b)) continue;
      map = landed(seed, evenStarts(raw, bases));
    } catch {
      continue;
    }
    return setUp(map, map.homes, squads);
  }
}
