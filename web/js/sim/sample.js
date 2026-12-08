// A small sample world for the ASCII view: one faction, a base in the middle, one unit of each
// unit tier round it, then a ring of terrain at level -1 and another ring at level +1.

import { within, neighbors, distance } from '../core/hex.js';
import { openWorld } from './world.js';
import { spawnUnit } from './rules.js';
import * as territory from './territory.js';
import { ALL_TIERS } from './tier.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';
import { START_COINS } from './constants.js';

/** The faction that owns the sample base and its land. */
export const SAMPLE_FACTION = 0;

/** Radius of the land round the base, then the water ring, then the forest ring. */
const LAND_RADIUS = 1;
const WATER_RADIUS = 2;
const FOREST_RADIUS = 3;

/** The sample world: the base at the origin, the unit tiers round it, and the two terrain rings. */
export function sampleWorld() {
  const origin = { q: 0, r: 0 };
  const tiles = within(origin, FOREST_RADIUS).map((hex) => ({ hex, level: levelAt(distance(hex, origin)) }));
  const world = openWorld(tiles, 1);
  for (const t of tiles) {
    if (t.level === LAND_LEVEL) territory.setOwner(world, t.hex, SAMPLE_FACTION);
  }
  world.insert(territory.tileEntity(world, origin), 'Town', { coins: START_COINS });
  // The four unit tiers, one each, on four of the six hexes round the base. The tower is a
  // fixed building, so it is not placed.
  neighbors(origin).slice(0, 4).forEach((h, i) => spawnUnit(world, SAMPLE_FACTION, h, ALL_TIERS[i], false));
  return world;
}

/** The terrain level at `d` hexes from the base. */
function levelAt(d) {
  if (d <= LAND_RADIUS) return LAND_LEVEL;
  if (d <= WATER_RADIUS) return WATER_LEVEL;
  return FOREST_LEVEL;
}
