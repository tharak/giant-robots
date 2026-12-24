// Questions the player asks of the world: where a unit can go, and where a robot of the pool can come out. Pure reads: each asks
// the rule's own check (sim/rules.js), which changes nothing, so the answers can never disagree with what the rules allow.

import { compareHex, sameHex, key } from '../core/hex.js';
import { unitSnapshot, moveReach, deploySpots, mayComeOut, basesOf } from '../sim/rules.js';

/** The unit of `side` standing on `h`, else a wreck of it there, if any. */
export function unitOf(world, h, side) {
  let wreck = null;
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    if (world.get(id, 'Side').side !== side || !sameHex(world.get(id, 'HexPos').hex, h)) continue;
    const u = unitSnapshot(world, id);
    if (u && !u.wreck) return u;
    wreck ??= u;
  }
  return wreck;
}

/** Where the unit `unit` can go this round, on foot (rules.js moveReach), by hex key. */
function reachOf(world, unit) {
  const u = unitSnapshot(world, unit);
  return !u || u.acted || u.off ? new Map() : moveReach(world, u);
}

/** Every hex the unit `unit` can go to this round. */
export const reachTargets = (world, unit) => [...reachOf(world, unit).values()].map((way) => way.hex).sort(compareHex);
/** The chance (0 to 1) that the unit `unit` gets to each hex it can go to, by hex key. */
export const chances = (world, unit) => new Map([...reachOf(world, unit)].map(([k, way]) => [k, way.chance]));

/** The way the unit `unit` goes to `h`: the hexes it goes through from where it stands (`points`), and how many of its steps take no roll (`sure`). Null when it can't go there. */
export function wayTo(world, unit, h) {
  const way = reachOf(world, unit).get(key(h));
  return way ? { points: [world.get(unit, 'HexPos').hex, ...way.path], sure: way.sure } : null;
}

/** Every hex `side` can send its recruit `recruit` (its id in the pool) out on. */
export function placementSpots(world, side, recruit) {
  return basesOf(world, side).flatMap((from) => {
    try {
      return deploySpots(world, side, from, mayComeOut(world, side, from, recruit));
    } catch {
      return [];
    }
  });
}
