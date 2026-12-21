// What each faction can see. There is no fog of war: every hex is in sight, but for the hexes in
// shadow. Above-land terrain (mapgen.js TERRAIN.ABOVE_LAND) casts a shadow over the hexes beside it
// (shadowHexes), and what stands in a shadow is hidden from a faction unless it holds the hex or
// one of its units sees it: within the unit's vision range (visionRange), with a line of sight to
// it. A pilot good at Hiding is found only from nearer still (hides). Terrain stands at levels (below land -1, land 0, above land 1): a hex higher than the hex a
// unit stands on blocks its sight of what lies beyond, and a unit standing high looks over
// everything lower. A hidden hex is still drawn, its terrain and owner, but not what stands on it.
//
// Sight is worked out once a round, after the damage phase (sim/orders.js): refreshSight keeps what
// each faction sees in the Sight resource, and that is what it sees until the next round's damage
// phase. A unit that walks up to a shadow sees what is in it only then.

import { within, line, key, distance } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { TERRAIN } from '../map/mapgen.js';
import * as territory from './territory.js';
import { moveReach, unitSnapshot } from './rules.js';
import { listen } from './robots.js';

/** How far the unit `id` sees: as its pilot reads the sensor (sim/robots.js), or a body's own. */
export const visionRange = (world, id) => world.get(id, 'Vision')?.range ?? 0;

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

/** The hexes the unit `id` would see from `from`, as keys. */
export function seenFrom(world, id, from) {
  const out = new Set();
  for (const h of within(from, visionRange(world, id))) {
    if (level(world, h) !== null && lineOfSight(world, from, h)) out.add(key(h));
  }
  return out;
}

/**
 * Whether `t` (a snapshot) hides from `side`: its pilot is good at Hiding, it stands in a shadow on ground that
 * is not `side`'s, and none of `side`'s units among `units` stands beside it, or sees it with its sight short by what `t`
 * hides, less what its own pilot finds (Locate Hidden). Whether its hex is in sight at all is another matter (sightOf).
 */
export function hides(world, side, t, units) {
  if (!t.hidden || t.side === side || !shadowHexes(world).has(key(t.hex)) || territory.ownerAt(world, t.hex) === side) return false;
  return !units.some((u) => {
    if (u.side !== side) return false;
    const d = distance(u.hex, t.hex);
    return d <= 1 || (d <= u.vision - Math.max(0, t.hidden - u.finds) && lineOfSight(world, u.hex, t.hex));
  });
}

/**
 * The hexes in shadow, as keys: every hex beside an above-land hex that is not above land itself.
 * The terrain never changes, so they are worked out once and kept (the Shadow resource).
 */
export function shadowHexes(world) {
  const kept = world.resource('Shadow');
  if (kept) return kept;
  const out = new Set();
  const tiles = [...(world.resource('TileIndex')?.values() ?? [])];
  for (const id of tiles) {
    if (world.get(id, 'TileTerrain').terrain !== TERRAIN.ABOVE_LAND) continue;
    for (const n of within(world.get(id, 'HexPos').hex, 1)) {
      const l = level(world, n);
      if (l !== null && l !== TERRAIN.ABOVE_LAND) out.add(key(n));
    }
  }
  world.setResource('Shadow', out);
  return out;
}

/**
 * The hexes the factions `sides` see now, as keys: every hex out of shadow and, in shadow, the hexes
 * they hold, and those their units see or could move to.
 */
export function visibleHexes(world, sides) {
  const shadow = shadowHexes(world);
  const out = new Set();
  for (const id of world.resource('TileIndex')?.values() ?? []) {
    const k = key(world.get(id, 'HexPos').hex);
    if (!shadow.has(k)) out.add(k);
  }
  for (const id of world.resource('TileIndex')?.values() ?? []) {
    if (sides.includes(world.get(id, 'Owner').owner)) out.add(key(world.get(id, 'HexPos').hex));
  }
  for (const id of world.query('HexPos', 'Unit', 'Side', 'Vision')) {
    const side = world.get(id, 'Side').side;
    if (side >= FACTIONS || !sides.includes(side)) continue;
    for (const k of seenBy(world, id)) out.add(k);
    const u = unitSnapshot(world, id);
    if (u) for (const k of moveReach(world, u).keys()) out.add(k);
  }
  return out;
}

/** The pilots listen for what their sensors pick up, then what every faction sees now is worked out and kept (the Sight resource) until the next time. */
export function refreshSight(world) {
  listen(world);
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
