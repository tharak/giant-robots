// Starting positions: three factions, each with a home region, a town holding coins,
// and two villagers. Everything else is neutral.

import { compareHex, distance, within, sameHex } from '../core/hex.js';
import { generate } from '../map/mapgen.js';
import { COLS, ROWS, START_COINS, START_UNITS } from './constants.js';
import { snapshot, spawnUnit } from './rules.js';
import { beginFaction } from './economy.js';
import { openWorld } from './world.js';
import * as territory from './territory.js';

/** A fresh game for `seed`, with turn 1 of the player begun. */
export function skirmish(seed) {
  const map = generate(seed, COLS, ROWS);
  const world = openWorld(map.tiles, seed);
  const homes = territory.homeRegions(map);
  homes.forEach((region, faction) => {
    for (const t of map.tiles) {
      if (t.region === region && t.terrain === 'land') territory.setOwner(world, t.hex, faction);
    }
    const town = territory.regionCentreHex(map, region);
    const tile = territory.tileEntity(world, town);
    world.insert(tile, 'Town', { coins: START_COINS });
    for (const spot of unitSpots(world, town, faction, START_UNITS)) {
      spawnUnit(world, faction, spot, 'villager', false);
    }
  });
  beginFaction(world, 0);
  return world;
}

/** Free land hexes near a town, closest first, for a faction's first units. */
function unitSpots(world, town, faction, count) {
  const taken = snapshot(world).map((u) => u.hex);
  const spots = within(town, 2)
    .filter((h) => !sameHex(h, town) && territory.ownerAt(world, h) === faction)
    .filter((h) => territory.isLand(world, h) && !taken.some((t) => sameHex(t, h)))
    .sort((a, b) => distance(a, town) - distance(b, town) || compareHex(a, b));
  const picked = spots.slice(0, count);
  if (picked.length !== count) throw new Error('home region too small for its first units');
  return picked;
}
