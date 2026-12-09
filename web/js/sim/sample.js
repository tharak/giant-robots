// The sample map: a base in the middle, and one island for each unit tier round it, the tower
// included. Each island is a disc of land of radius 2, the gaps between them are water (-1), and
// the outermost ring of the map is a +1 border. The canvas and the emoji view are both fed the
// session this file makes, so they show the same state.

import { within, distance, sameHex, DIRECTIONS } from '../core/hex.js';
import { openWorld } from './world.js';
import { spawnUnit } from './rules.js';
import * as territory from './territory.js';
import { ALL_TIERS } from './tier.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';
import { START_COINS } from './constants.js';

/** The faction that owns the sample base and its islands. */
export const SAMPLE_FACTION = 0;
/** Radius of each island, in hexes. */
const ISLAND_RADIUS = 2;
/**
 * Distance from the base to each unit island. Two islands of radius 2 with one hex of water
 * between them are six hexes apart.
 */
const ISLAND_SPACING = 6;
/** Radius of the map. Its outermost ring is the +1 border. */
const MAP_RADIUS = 10;
/** The units on the sample map, one on each unit island: the buy tiers, then the archer. */
const SAMPLE_UNITS = [...ALL_TIERS, 'archer'];
/** Unit islands: one for each unit on the map, in the corner directions round the base. */
const UNIT_ISLANDS = DIRECTIONS.slice(0, SAMPLE_UNITS.length).map((d) => ({
  q: d.q * ISLAND_SPACING,
  r: d.r * ISLAND_SPACING,
}));
const BASE = { q: 0, r: 0 };
/**
 * The bridge hex between the base and each unit island: the one hex of water between them, which
 * is land. It is halfway, so the spacing is even.
 */
const BRIDGES = UNIT_ISLANDS.map((i) => ({ q: i.q / 2, r: i.r / 2 }));

/** The sample world: the base, the islands with one unit each, the water and the border. */
export function sampleWorld() {
  const centres = [BASE, ...UNIT_ISLANDS];
  const tiles = within(BASE, MAP_RADIUS).map((hex) => ({ hex, level: levelAt(hex, centres) }));
  const world = openWorld(tiles, 1);
  for (const t of tiles) {
    if (t.level === LAND_LEVEL) territory.setOwner(world, t.hex, SAMPLE_FACTION);
  }
  world.insert(territory.tileEntity(world, BASE), 'Town', { coins: START_COINS });
  spawnUnit(world, SAMPLE_FACTION, BASE, 'base', false);
  SAMPLE_UNITS.forEach((tier, i) => spawnUnit(world, SAMPLE_FACTION, UNIT_ISLANDS[i], tier, false));
  return world;
}

/** The terrain at a hex: land on an island, the +1 border on the outermost ring, water between. */
function levelAt(hex, centres) {
  if (distance(hex, BASE) === MAP_RADIUS) return FOREST_LEVEL;
  if (centres.some((c) => distance(hex, c) <= ISLAND_RADIUS)) return LAND_LEVEL;
  if (BRIDGES.some((b) => sameHex(b, hex))) return LAND_LEVEL;
  return WATER_LEVEL;
}
