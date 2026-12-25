// Energy. Every robot runs on what its core stores: each round it uses some, for its frame and its attachments
// (combat/percentile.js reachOf), and one with none left is off: it neither moves, strikes, parries nor looks around.
//
// Energy is made at the mothership, out of minerals: PER_MINERAL for each. In the upkeep it goes out to the cores of its
// side's units standing in its province within ENERGY_REACH hexes of it, and of every relay it reaches, which sends it on
// as far, and further with a pilot good at Signaling. It reaches those on water, mountains and the like too, which no side holds:
// first enough for the round to come, the nearest unit first, then until the cores are full. A mothership whose own relay is
// destroyed sends none. Whoever is further off, or in a province with no mothership, lives on its core until it runs dry.

import { compareHex, distance, key, sameHex } from '../core/hex.js';
import { ENERGY_REACH } from './constants.js';
import { hasWorking } from '../combat/robots.js';
import { snapshot } from './rules.js';
import { setEnergy } from './robots.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';

/** The energy a mineral makes. With what a robot uses (combat/robots.js FRAME_USES), it keeps armies small: most robots use more in a round than one can collect, 7, so a side runs about five. */
export const PER_MINERAL = 1;

/** Where energy goes out from in `province`, as { hex, reach }: its motherships whose relay works, and the relays among `units` it reaches, one after the other. */
export function sources(province, units) {
  const inside = new Set(province.tiles.map(key));
  const ours = units.filter((u) => u.side === province.owner && inside.has(key(u.hex)));
  const from = ours.filter((u) => u.tier === UnitType.BASE && hasWorking(u.robot, 'relay')).map((u) => ({ hex: u.hex, reach: ENERGY_REACH }));
  const relays = ours.filter((u) => u.sendsOn);
  for (let i = 0; i < from.length; i++) {
    for (const u of relays) if (!from.some((s) => sameHex(s.hex, u.hex)) && distance(from[i].hex, u.hex) <= from[i].reach) from.push({ hex: u.hex, reach: u.sendsOn });
  }
  return from;
}

/** Whether energy sent `from` (sources) reaches `h`. */
export const reaches = (from, h) => from.some((s) => distance(s.hex, h) <= s.reach);

/** The units energy from `province` reaches that use any, in it or on what no side can hold (water, mountains, space), the nearest to a mothership first, ties in hex order. */
function fed(world, province, units) {
  const from = sources(province, units);
  if (!from.length) return [];
  const inside = new Set(province.tiles.map(key));
  const bases = units.filter((u) => u.side === province.owner && u.tier === UnitType.BASE && inside.has(key(u.hex)));
  const far = (u) => Math.min(...bases.map((b) => distance(b.hex, u.hex)));
  return units
    .filter((u) => u.side === province.owner && u.uses > 0 && (inside.has(key(u.hex)) || !territory.isLand(world, u.hex)) && reaches(from, u.hex))
    .sort((x, y) => far(x) - far(y) || compareHex(x.hex, y.hex));
}

/** The minerals `province` turns into energy each round to keep the units it reaches going. */
export function provinceUse(world, province, units = snapshot(world)) {
  return Math.ceil(fed(world, province, units).reduce((sum, u) => sum + u.uses, 0) / PER_MINERAL);
}

/** The rounds `energy` lasts a unit that uses `uses` a round, the one it begins with it among them. */
export const lasts = (energy, uses) => (uses > 0 ? Math.ceil(energy / uses) : Infinity);

/** A round passes for the cores of `side`: each gives what its robot used. */
export function drain(world, side) {
  for (const u of snapshot(world)) if (u.side === side && u.uses > 0) setEnergy(world, u.entity, u.energy - u.uses);
}

/** `province` turns minerals into energy for the units it reaches (see the top of this file). */
export function feed(world, province) {
  const units = fed(world, province, snapshot(world));
  const now = new Map(units.map((u) => [u.entity, u.energy]));
  let left = treasury.treasuryOf(world, province);
  // `most`: up to where it is filled. A core takes a mineral's worth at a time, and wastes none but to last the round.
  const fill = (u, enough) => {
    let minerals = 0;
    while (left > 0 && !enough(now.get(u.entity))) {
      now.set(u.entity, Math.min(u.store, now.get(u.entity) + PER_MINERAL));
      left -= 1;
      minerals += 1;
    }
    if (minerals) treasury.spend(world, province, minerals, u.hex);
  };
  for (const u of units) fill(u, (energy) => energy >= u.uses);
  for (const u of units) fill(u, (energy) => energy + PER_MINERAL > u.store);
  for (const [id, energy] of now) setEnergy(world, id, energy);
}
