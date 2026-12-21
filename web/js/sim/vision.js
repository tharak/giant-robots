// What each faction can see. There is no fog of war: every hex is in sight. What hides a robot is its
// pilot's stealth (stealth): at the end of each round every robot that did not strike rolls to hide, an
// open-ended d100 + its Hiding, past 100, with COVER more on or beside the asteroids (above-land terrain,
// mapgen.js TERRAIN.ABOVE_LAND). A hidden robot is unseen by a faction until one of its units comes
// within 1 hex of it, and as many more as its pilot's Locate Hidden finds, with a line of sight (hides).
// It strikes from hiding with the surprise bonus (combat/percentile.js SURPRISE), and is seen again.
// Terrain stands at levels (below land -1, land 0, above land 1): a hex higher than the hex a
// unit stands on blocks its sight of what lies beyond, and a unit standing high looks over
// everything lower.
//
// Sight is worked out once a round, after the damage phase (sim/orders.js): refreshSight keeps what
// each faction sees in the Sight resource, and that is what it sees until the next round's damage
// phase. The lab's battles (lab/field.js) still use the old shadows (shadowHexes).

import { within, line, key, distance } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { TERRAIN } from '../map/mapgen.js';
import * as territory from './territory.js';
import { moveReach, unitSnapshot } from './rules.js';
import { listen } from './robots.js';
import { openEnded, mapTotal } from '../combat/percentile.js';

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
 * Whether `t` (a snapshot) hides from `side`: it is hidden (stealth), and none of `side`'s units among `units` is
 * within 1 hex of it and as many more as its pilot's Locate Hidden finds, with a line of sight to it.
 */
export function hides(world, side, t, units) {
  if (!t.hidden || t.side === side) return false;
  return !units.some((u) => u.side === side && distance(u.hex, t.hex) <= 1 + (u.finds ?? 0) && lineOfSight(world, u.hex, t.hex));
}

/** What the asteroids add to a roll to hide on or beside them: cover. */
export const COVER = 20;

/** Whether `h` is on or beside the asteroids (above land). */
export const inCover = (world, h) => within(h, 1).some((n) => level(world, n) === TERRAIN.ABOVE_LAND);

/**
 * The end of a round's fighting: every robot with a pilot (or a parasite's host) that did not strike in `round` rolls
 * to hide: an open-ended d100 + its Hiding (mapTotal), + COVER on or beside the asteroids; past 100 it is hidden
 * until it strikes or the next roll fails. One that struck is seen. Units with no robot, towers and parasites never hide.
 */
export function stealth(world, round) {
  const rng = world.resource('Dice');
  for (const id of world.query('Robot', 'HexPos')) {
    const r = world.get(id, 'Robot');
    if (r.spec.crew === false && !r.spec.host) {
      r.hidden = false;
      continue;
    }
    if (r.struck === round) {
      r.hidden = false;
      continue;
    }
    const h = world.get(id, 'HexPos').hex;
    r.hidden = openEnded(rng) + mapTotal(r, 'Hiding') + (inCover(world, h) ? COVER : 0) > 100;
  }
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

/** The hexes the factions `sides` see now, as keys: every hex. What hides is a robot, not a hex (hides). */
export function visibleHexes(world, sides) {
  const out = new Set();
  for (const id of world.resource('TileIndex')?.values() ?? []) out.add(key(world.get(id, 'HexPos').hex));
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
