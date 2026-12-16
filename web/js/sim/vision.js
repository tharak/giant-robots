// Fog of war: what each faction can see. A faction sees every hex it holds (its provinces lift the
// fog), every hex its units could move to this round (rules.js moveReach), and every hex within a
// unit's vision range (visionRange) that the unit has a line of sight to. Terrain stands at levels
// (below land -1, land 0, above land 1, mapgen.js TERRAIN): a hex higher than the hex a unit stands
// on blocks its sight of what lies beyond, and a unit standing high looks over everything lower. A
// hex out of sight is still drawn, its terrain and owner, but not what stands on it.
//
// The fog lifts once a round, after the damage phase (sim/orders.js): refreshSight keeps what each
// faction sees in the Sight resource, and that is what it sees until the next round's damage phase.
// A unit that walks into the fog sees what is there only then.

import { within, line, key } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import * as territory from './territory.js';
import { moveReach, unitSnapshot } from './rules.js';
import { hasPerk } from './perks.js';

/** How much further than its shield a unit sees: for now every unit sees its defence range plus this. */
export const VISION_BEYOND_SHIELD = 2;

/** How far the unit `id` sees: its Vision (tier.js), or for a unit made without one, its defence range plus VISION_BEYOND_SHIELD. */
export function visionRange(world, id) {
  const base = world.get(id, 'Vision')?.range ?? (world.get(id, 'Defense')?.range ?? 0) + VISION_BEYOND_SHIELD;
  // Eagle eye sees one hex further (perks.js).
  return base + (hasPerk(world, id, 'eagleEye') ? 1 : 0);
}

/** The terrain level of `h`, or null off the map. */
function level(world, h) {
  const tile = territory.tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'TileTerrain').terrain;
}

/**
 * Whether a unit on `from` has a line of sight to `to`: no hex strictly between them stands higher
 * than `from`. The hex `to` itself may be higher: you see the wall, not what is behind it.
 */
export function lineOfSight(world, from, to) {
  const eye = level(world, from) ?? 0;
  const path = line(from, to);
  for (let i = 1; i < path.length - 1; i++) {
    const l = level(world, path[i]);
    if (l !== null && l > eye) return false;
  }
  return true;
}

/** The hexes the unit `id` sees, as keys. */
export function seenBy(world, id) {
  return seenFrom(world, id, world.get(id, 'HexPos').hex);
}

/** The hexes the unit `id` would see from `from`, as keys. A Sensor array sees over higher ground. */
export function seenFrom(world, id, from) {
  const over = hasPerk(world, id, 'sensorArray');
  const out = new Set();
  for (const h of within(from, visionRange(world, id))) {
    if (level(world, h) !== null && (over || lineOfSight(world, from, h))) out.add(key(h));
  }
  return out;
}

/**
 * The Spotters (perks.js) show what they see as they move: what each sees from where it stands now
 * is added to its faction's kept sight (the Sight resource), without waiting for the damage phase.
 */
export function spotterSight(world) {
  const kept = world.resource('Sight');
  if (!kept) return;
  for (const id of world.query('HexPos', 'Unit', 'Side', 'Perks')) {
    const side = world.get(id, 'Side').side;
    if (side >= FACTIONS || !hasPerk(world, id, 'spotter')) continue;
    const seen = new Set(kept[side] ?? []);
    const before = seen.size;
    for (const k of seenBy(world, id)) seen.add(k);
    if (seen.size !== before) kept[side] = [...seen].sort();
  }
}

/** The hexes the factions `sides` see now, as keys: the hexes they hold, and all their units see or could move to. */
export function visibleHexes(world, sides) {
  const out = new Set();
  for (const id of world.resource('TileIndex')?.values() ?? []) {
    if (sides.includes(world.get(id, 'Owner').owner)) out.add(key(world.get(id, 'HexPos').hex));
  }
  for (const id of world.query('HexPos', 'Unit', 'Side', 'Defense')) {
    const side = world.get(id, 'Side').side;
    if (side >= FACTIONS || !sides.includes(side)) continue;
    for (const k of seenBy(world, id)) out.add(k);
    const u = unitSnapshot(world, id);
    if (u) for (const k of moveReach(world, u).keys()) out.add(k);
  }
  return out;
}

/** Works out what every faction sees now and keeps it (the Sight resource) until the next time. */
export function refreshSight(world) {
  world.setResource('Sight', Array.from({ length: FACTIONS }, (_, f) => [...visibleHexes(world, [f])].sort()));
}

/**
 * What the factions `sides` see this round, as keys: what refreshSight kept, or, in a world that
 * keeps none (a rule example), what they see now.
 */
export function sightOf(world, sides) {
  const kept = world.resource('Sight');
  if (!kept) return visibleHexes(world, sides);
  return new Set(sides.flatMap((f) => kept[f] ?? []));
}
