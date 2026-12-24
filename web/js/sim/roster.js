// Pools. In a battle every faction has a pool of POOL_SIZE robots, each rolled whole and dealt anew for every game (scenario.js startWorld): a pilot, a core and
// its parts, with some slots left empty (armyPool); MENDERS of them at least carry a repair arm, and RELAYS a relay. They start in the mothership, and it deploys them when it
// will, at no price (rules.js checkDeploy). A robot put out is a wreck on the map (robots.js wreck): it comes back only if it is
// repaired. One gone for good, blown up or taken (salvage.js), leaves its pilot `afoot`: in the pool with no robot, healing a turn each
// round, until its side takes a robot it can get into, or the mothership builds it a new one of the same build, for REBUILD_ENERGY (rules.js checkDeploy).
//
// Nothing caps how many robots a side has on the map but its pool and the energy they use.
//
// The game holds every faction's pool in the Roster resource (one list per side), so the seed, the deal, the Players and
// the commands are the whole game. A recruit is { id, spec, out, afoot }: `spec` is its robot (sim/robots.js) and pilot, `out` says it is on the
// map, where its unit carries a Recruit component { id }.

import { rollRobot, rollPilot, seat, heal, fit, NAMES } from '../combat/hangar.js';
import { named, pilotOf } from './robots.js';
import { Mulberry32 } from '../core/rng.js';

/** How many recruits each faction's pool holds at the start of a battle. */
export const POOL_SIZE = 12;
/** How many of them carry a repair arm at least. */
export const MENDERS = 3;
/** And how many others a relay, to carry energy further than the mothership does. */
export const RELAYS = 3;

/** The energy a new robot for a pilot afoot takes. */
export const REBUILD_ENERGY = 80;

/** The pool of `side` for a battle, no two pilots of one name. The same `seed`, the deal of the game, gives the same pools. */
export function armyPool(seed, side, size = POOL_SIZE) {
  const rng = new Mulberry32(Math.imul((seed >>> 0) ^ 0x51ed270b, 2246822519) + side * 2654435761 + 11);
  const names = [...NAMES];
  return Array.from({ length: size }, (_, i) => {
    const [name] = names.splice(rng.range(0, names.length), 1);
    return { id: `r${side}-${i}`, spec: named(rollRobot(rng, 1, name, i < MENDERS ? ['repair'] : i < MENDERS + RELAYS ? ['relay'] : [])), out: false };
  });
}

/** `side`'s pool in the game, those on the map too, or an empty list. */
export function rosterOf(world, side) {
  return world.resource('Roster')?.[side] ?? [];
}

/** `side`'s recruits in the mothership, robot and all, in order: the ones who can fight first. */
export function reserves(world, side) {
  const home = rosterOf(world, side).filter((r) => !r.out && !r.afoot);
  return [...home.filter((r) => fit(r.spec.pilot)), ...home.filter((r) => !fit(r.spec.pilot))];
}

/** `side`'s pilots with no robot, in order: the ones who can fight first. */
export function afoot(world, side) {
  const free = rosterOf(world, side).filter((r) => r.afoot);
  return [...free.filter((r) => fit(r.spec.pilot)), ...free.filter((r) => !fit(r.spec.pilot))];
}

/** `side`'s recruit `id` when it is not on the map, its robot there or to be built (`afoot`), else null. */
export function reserveRecruit(world, side, id) {
  return rosterOf(world, side).find((r) => !r.out && r.id === id) ?? null;
}

/** The side of the unit `id` loses its robot for good: its pilot is back in the pool, afoot, with its injuries. One who died leaves it. */
export function lose(world, id) {
  const recruit = world.get(id, 'Recruit');
  if (!recruit) return;
  world.remove(id, 'Recruit');
  const list = rosterOf(world, world.get(id, 'Side').side);
  const at = list.findIndex((r) => r.id === recruit.id);
  if (at < 0) return;
  const r = world.get(id, 'Robot');
  if (r.fate === 'lost') list.splice(at, 1);
  else list[at] = { ...list[at], out: false, afoot: true, spec: seat(r.spec, pilotOf(world.resource('Dice'), r)) };
}

/** `side` takes the robot of the unit `id` into its pool. Returns its pilot: one afoot, the first who can fight before the others, or a new one. */
export function enlist(world, id, side) {
  const list = rosterOf(world, side);
  const [one] = afoot(world, side);
  const pilot = one?.spec.pilot ?? newPilot(world, side);
  const recruit = one ?? { id: `t${side}-${id}-${world.resource('Turn')?.round ?? 0}`, spec: null };
  Object.assign(recruit, { out: true, afoot: false, spec: named(seat(world.get(id, 'Robot').spec, pilot)) });
  if (!one && world.resource('Roster')) list.push(recruit);
  world.insert(id, 'Recruit', { id: recruit.id });
  return pilot;
}

/** A pilot of level 1, by chance, none in `side`'s pool having its name. */
export function newPilot(world, side) {
  const rng = new Mulberry32(world.resource('Rng').nextU32());
  const names = NAMES.filter((n) => !rosterOf(world, side).some((r) => r.spec.pilot.name === n));
  return rollPilot(rng, (names.length ? names : NAMES)[rng.range(0, names.length || NAMES.length)]);
}

/** The parasites took the unit `id`, robot and pilot (zombies.js): its recruit leaves the pool of `side`. */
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
