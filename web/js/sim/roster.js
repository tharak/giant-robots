// Pools. Every faction starts a game with POOL_SIZE robots in its mothership, made as the hangar makes a start (combat/hangar.js rollSquad): as many pilots by chance, and
// 20 parts by chance shared out among their frames (armyPool), dealt anew for every game (scenario.js startWorld). The mothership deploys them when it
// will, at no price, while it has the minerals to keep them all going a round (rules.js canPower), and for each that comes out a new one by chance takes its place (resupply). A robot put out is a wreck on the map (robots.js wreck): it comes back only if it is
// repaired. One gone for good, blown up or taken (salvage.js), leaves its pilot `afoot`: in the pool with no robot, healing a turn each
// round, until its side takes a robot it can get into, or the mothership builds it a new one of the same build, for REBUILD_ENERGY (rules.js checkDeploy).
//
// Nothing caps how many robots a side has on the map but the energy they use. The hangar's battles are fought with its squads alone: no new robots come (no Supply).
//
// The game holds every faction's pool in the Roster resource (one list per side), and in Supply { deal, made } what new robots are rolled from and how many each side has had, so the seed, the deal, the Players and
// the commands are the whole game. A recruit is { id, spec, out, afoot }: `spec` is its robot (sim/robots.js) and pilot, `out` says it is on the
// map, where its unit carries a Recruit component { id }.

import { rollSquad, rollRobot, rollPilot, seat, heal, fit, NAMES, START } from '../combat/hangar.js';
import { named, pilotOf } from './robots.js';
import { joinInitiative } from './initiative.js';
import { Mulberry32 } from '../core/rng.js';
import { FACTIONS } from './constants.js';

/** How many robots wait in each faction's mothership. */
export const POOL_SIZE = START.frames;

/** The energy a new robot for a pilot afoot takes. */
export const REBUILD_ENERGY = 40;

/** The dice for the robot number `n` of `side` in the deal `deal`; the first ones are rolled together, from those of number 0. */
const diceFor = (deal, side, n) => new Mulberry32([side, n].reduce((seed, x) => Math.imul(seed ^ (x + 1000), 2654435761) >>> 0, (deal >>> 0) ^ 0x51ed270b));
const recruitOf = (side, n, spec) => ({ id: `r${side}-${n}`, spec: named(spec), out: false });

/** The robots `side` starts a game with, no two pilots of one name. The same `deal` gives the same ones. */
export const armyPool = (deal, side) => rollSquad(diceFor(deal, side, 0)).map((spec, n) => recruitOf(side, n, spec));

/** Gives every side of `playing` the robots it starts with, from the number `deal`, and new ones for those it deploys. */
export function dealPools(world, deal, playing) {
  const pools = Array.from({ length: FACTIONS }, (_, side) => (playing.includes(side) ? armyPool(deal, side) : []));
  world.setResource('Roster', pools);
  world.setResource('Supply', { deal, made: pools.map((list) => list.length) });
}

/** A new robot by chance comes into `side`'s pool, no other pilot there having its name, and rolls its initiative for the round. None does in a game with no Supply. */
export function resupply(world, side) {
  const supply = world.resource('Supply');
  if (!supply) return;
  const n = supply.made[side]++;
  const rng = diceFor(supply.deal, side, n);
  const recruit = recruitOf(side, n, rollRobot(rng, 1, freeName(world, side, rng)));
  rosterOf(world, side).push(recruit);
  joinInitiative(world, side, recruit);
}

/** A pilot's name by chance that no one in `side`'s pool has, while there is one. */
function freeName(world, side, rng) {
  const names = NAMES.filter((n) => !rosterOf(world, side).some((r) => r.spec.pilot.name === n));
  return (names.length ? names : NAMES)[rng.range(0, names.length || NAMES.length)];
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
  return rollPilot(rng, freeName(world, side, rng));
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
