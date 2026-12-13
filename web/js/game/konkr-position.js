// A Konkr save as a game position: not only its map (konkr-map.js) but its towns, castles, units,
// coins, who owns each hex and whose turn it is. Used to play our
// rival AI on Konkr's own test maps for its AI (web/tools/ai-test-maps.mjs).
//
// What maps to what:
//   town -> base, castle -> tower, villager / pikeman / knight / hero -> the unit of that name,
//   bandit -> rebel, camp -> rebel base, coins on a town or camp -> that base's coins.
//   Konkr faction f becomes our faction (its home number - 1, see konkrHomes): you are 0.
// The turn is the faction whose turn the save is in, with its income already in its towns, so no
// economy runs here: the hexes hold no coins, as after the turn's collecting. Every unit is ready
// to act: Konkr's test saves mark most of the tested faction's units as having acted, yet ask
// what they should do, so the save is played as the start of that faction's turn.

import { konkrToIsland, konkrHomes } from './konkr-map.js';
import { islandMap } from '../map/islands.js';
import { openWorld } from '../sim/world.js';
import { spawnUnit, spawnBase, spawnRebelBase } from '../sim/rules.js';
import { REBELS } from '../sim/constants.js';
import { UnitType } from '../sim/tier.js';
import * as territory from '../sim/territory.js';
import { fromOffset } from '../core/hex.js';

const UNIT_OF_PAWN = {
  villager: UnitType.VILLAGER,
  pikeman: UnitType.PIKEMAN,
  knight: UnitType.KNIGHT,
  hero: UnitType.HERO,
  castle: UnitType.TOWER,
};

/** Our faction for Konkr faction id `konkrId` in `state`, or null for one with no home (no land). */
export function sideOfKonkr(state, konkrId) {
  const home = konkrHomes(state).get(konkrId);
  return home === undefined ? null : home - 1;
}

/**
 * The position in the Konkr state `state`, as { world, side, notes }: `side` is our faction whose
 * turn it is, and `notes` lists what could not be brought over. The turn is Konkr faction
 * `konkrFaction`'s, by default the one the save is in.
 */
export function konkrPosition(state, konkrFaction = state.currentPhase?.faction ?? 1) {
  const island = konkrToIsland(state);
  const map = islandMap({ ...island, id: 'konkr-position' });
  const world = openWorld(map.tiles, map.seed);
  const lines = island.rows.length;
  const hexOf = (id) => fromOffset(id % 100, lines - 1 - Math.floor(id / 100));
  const homes = konkrHomes(state);
  const ours = (f) => (homes.has(f) ? homes.get(f) - 1 : null);
  const notes = [...island.notes.filter((n) => !n.startsWith('left out'))];

  // Who owns each hex.
  const factionOf = new Map();
  for (const f of state.factions) for (const r of f.regions ?? []) factionOf.set(r, f.id);
  for (const region of state.regions) {
    const side = ours(factionOf.get(region.id) ?? 0);
    if (side === null) continue;
    for (const id of region.hexes) territory.setOwner(world, hexOf(id), side);
  }

  const coinsAt = new Map(state.pawns.filter((p) => p.type === 'coins').map((p) => [p.hex, p.count ?? 0]));
  const skipped = new Map();
  for (const p of state.pawns) {
    const h = hexOf(p.hex);
    const owner = territory.ownerAt(world, h);
    if (p.type === 'forest' || p.type === 'coins') continue;
    if (p.type === 'town' && owner !== null) spawnBase(world, owner, h, coinsAt.get(p.hex) ?? 0);
    else if (p.type === 'camp') spawnRebelBase(world, h, coinsAt.get(p.hex) ?? 0);
    else if (p.type === 'bandit') spawnUnit(world, REBELS, h, UnitType.REBEL, false);
    else if (UNIT_OF_PAWN[p.type] && owner !== null) spawnUnit(world, owner, h, UNIT_OF_PAWN[p.type], false);
    else skipped.set(p.type, (skipped.get(p.type) ?? 0) + 1);
  }
  // The pawns the island already placed as map letters (bandits, camps, zombies) came in above.
  if (skipped.size) notes.push(`left out: ${[...skipped].map(([t, n]) => `${n} ${t}`).join(', ')}`);

  const side = ours(konkrFaction) ?? 0;
  world.setResource('Turn', { side, round: state.currentPhase?.turnNumber ?? 1 });
  return { world, side, notes };
}
