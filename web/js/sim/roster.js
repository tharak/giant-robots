// Pools. In a battle every faction has a pool of POOL_SIZE robots, each rolled whole: a pilot, a frame and
// its parts (armyPool). It deploys them for minerals, and buys no units otherwise (rules.js checkBuy). A
// robot put out is lost to the battle, but its pilot ejects and comes back to the pool, unless it died in
// a reactor's blast. There it heals a turn each round, by the hangar's rules, and once it is fit it can be
// deployed again, for the price of a robot like the one it had.
//
// The game holds every faction's pool in the Roster resource (one list per side, or null for a side
// that buys plain units, as in the tutorial), so the seed, the Players and the commands are the whole
// game. A recruit is { id, tier, spec, out }: `spec` is its robot (sim/robots.js), `out` says it is on the
// map, where its unit carries a Recruit component { id }.

import { UnitType } from './tier.js';
import { rollRobot, seat, heal, fit, NAMES } from '../combat/hangar.js';
import { named, pilotOf, robotPrice } from './robots.js';
import { Mulberry32 } from '../core/rng.js';

/** How many recruits each faction's pool holds at the start of a battle. */
export const POOL_SIZE = 12;

/** The pool of `side` for a battle on the map of `seed`, no two pilots of one name. The same seed gives the same pools. */
export function armyPool(seed, side, size = POOL_SIZE) {
  const rng = new Mulberry32(Math.imul((seed >>> 0) ^ 0x51ed270b, 2246822519) + side * 2654435761 + 11);
  const names = [...NAMES];
  return Array.from({ length: size }, (_, i) => {
    const [name] = names.splice(rng.range(0, names.length), 1);
    return { id: `r${side}-${i}`, tier: UnitType.VILLAGER, spec: named(rollRobot(rng, 1, name)) };
  });
}

/** Whether `side` deploys its units from a pool (else it buys them). */
export function isRostered(world, side) {
  return Array.isArray(world.resource('Roster')?.[side]);
}

/** `side`'s pool in the game, those on the map too, or an empty list. */
export function rosterOf(world, side) {
  return world.resource('Roster')?.[side] ?? [];
}

/** `side`'s recruits not on the map, in order: the ones who can fight first. */
export function reserves(world, side) {
  const home = rosterOf(world, side).filter((r) => !r.out);
  return [...home.filter((r) => fit(r.spec.pilot)), ...home.filter((r) => !fit(r.spec.pilot))];
}

/** `side`'s recruit `id` when it is not on the map, else null. */
export function reserveRecruit(world, side, id) {
  return rosterOf(world, side).find((r) => !r.out && r.id === id) ?? null;
}

/** What deploying `recruit` costs. */
export const recruitPrice = (recruit) => robotPrice(recruit.spec);

/** The robot of the unit `id` is out: its pilot goes back to the pool of its side, with its injuries. One who died leaves it. */
export function comeHome(world, id) {
  const recruit = world.get(id, 'Recruit');
  const side = world.get(id, 'Side').side;
  if (!recruit || !isRostered(world, side)) return;
  const list = rosterOf(world, side);
  const at = list.findIndex((r) => r.id === recruit.id);
  if (at < 0) return;
  const r = world.get(id, 'Robot');
  if (r.fate === 'lost') list.splice(at, 1);
  else list[at] = { ...list[at], out: false, spec: seat(r.spec, pilotOf(world.resource('Dice'), r)) };
}

/** The unit `id` has gone over to the rebels, robot and pilot: its recruit leaves the pool of `side`. */
export function desert(world, id, side) {
  const recruit = world.get(id, 'Recruit');
  if (!recruit) return;
  world.remove(id, 'Recruit');
  const list = rosterOf(world, side);
  const at = list.findIndex((r) => r.id === recruit.id);
  if (at >= 0) list.splice(at, 1);
}

/** A round passes for the pilots of `side` that are not on the map: they heal a turn. */
export function healReserves(world, side) {
  for (const r of rosterOf(world, side)) if (!r.out && r.spec.pilot.injuries?.length) r.spec = seat(r.spec, heal(r.spec.pilot));
}
