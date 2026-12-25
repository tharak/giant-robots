// Initiative: every robot rolls it once, as a round begins, those in the pools too, and the units take their turns by it, from the
// highest to the lowest (round.js). The motherships go first, by their own rolls, so that a robot one sends out still has its turn in the round. The rolls
// are kept in the Initiative resource, `{ order, rolls }`: who comes first, and what each rolled.
//
// A robot is known by a name (`robotKey`) that is the same in the pool and on the map.

import { Mulberry32 } from '../core/rng.js';
import { percentile } from '../combat/percentile.js';

/** The name of the recruit `id` of `side`'s pool (roster.js), on the map or not. */
export const recruitKey = (side, id) => `r${side}:${id}`;

/** The name of the robot of the unit `id`. */
export function robotKey(world, id) {
  const recruit = world.get(id, 'Recruit');
  return recruit ? recruitKey(world.get(id, 'Side').side, recruit.id) : `u${id}`;
}

/** Everyone rolls for the round. The dice are the round's own, so the fighting's fall as they would without them. */
export function rollInitiative(world) {
  const round = world.resource('Turn').round;
  const dice = new Mulberry32(Math.imul((world.resource('Seed') ?? 0) ^ 0x2f6e2b1, 2246822519) + Math.imul(round, 2654435761));
  const rolls = {};
  for (const id of world.query('Robot', 'Side')) {
    const r = world.get(id, 'Robot');
    if (!r.wreck) rolls[robotKey(world, id)] = percentile.initiative(r, dice);
  }
  (world.resource('Roster') ?? []).forEach((list, side) => {
    for (const r of list) rolls[recruitKey(side, r.id)] ??= percentile.initiative(r, dice);
  });
  // Chance decides a tie, so no side comes first by habit.
  const lots = Object.fromEntries(Object.keys(rolls).map((key) => [key, dice.nextU32()]));
  const bases = new Set(world.query('Base', 'Robot').map((id) => robotKey(world, id)));
  const order = Object.keys(rolls).sort((a, b) => bases.has(b) - bases.has(a) || rolls[b] - rolls[a] || lots[b] - lots[a]);
  world.setResource('Initiative', { order, rolls });
}

/** The recruit `r`, new in `side`'s pool, rolls for the round under way, and has its place in it: after those who rolled as much. */
export function joinInitiative(world, side, r) {
  const now = world.resource('Initiative');
  if (!now) return;
  const key = recruitKey(side, r.id);
  const roll = percentile.initiative(r, new Mulberry32(Math.imul((world.resource('Seed') ?? 0) ^ 0x2f6e2b1, 2246822519) + Math.imul(world.resource('Turn').round, 2654435761) + now.order.length + 1));
  const bases = new Set(world.query('Base', 'Robot').map((id) => robotKey(world, id)));
  const at = now.order.findIndex((k) => !bases.has(k) && now.rolls[k] < roll);
  now.rolls[key] = roll;
  now.order.splice(at < 0 ? now.order.length : at, 0, key);
}

/** What the robot `key` rolled this round, or null if it did not. */
export const initiativeOf = (world, key) => world.resource('Initiative')?.rolls[key] ?? null;

/** The place of the robot `key` in the round, 0 for the first. One that did not roll comes after all who did. */
export function placeOf(world, key) {
  const at = world.resource('Initiative')?.order.indexOf(key) ?? -1;
  return at < 0 ? Infinity : at;
}

/** Orders two places, those of one place as they stand. */
export const byPlace = (a, b) => (a === b ? 0 : a - b);
