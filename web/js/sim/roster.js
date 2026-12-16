// Rosters. A faction no longer buys new units: it calls in the units of its roster, its recruits,
// paying each one's price. A recruit is a unit with a name and a past: its tier, the stats it
// bought, its perks and its service record (perks.js). The game holds every faction's roster in
// the Roster resource (one list per side, or null for a side that buys as before), so the seed,
// the Players, the rosters and the commands are still the whole game.
//
// A faction's first units (scenario.js) are its first recruits. Each recruit called in is `out`;
// its unit carries a Recruit component {id, name}. After the game (debrief) a recruit that came
// back keeps what it became, and one that died, or rebelled, is gone for good: death is permanent.
//
// The player's roster is kept between games (game/roster-store.js); a rival's is made fresh for
// each game from the seed, the way a new player's is (newRoster).

import { UnitType, TIERS } from './tier.js';
import { costOf } from './cost.js';
import { freshService, drawOffer, RANK_UPKEEP } from './perks.js';
import { Mulberry32 } from '../core/rng.js';
import { FACTIONS } from './constants.js';

/** How many recruits a new roster has. */
export const ROSTER_SIZE = 6;
/** The fewest recruits a roster starts a game with: new ones join to make it up. */
export const ROSTER_MIN = 4;

/** The names recruits are given. */
const NAMES = [
  'Atlas', 'Bastion', 'Cinder', 'Dynamo', 'Echo', 'Flint', 'Gauntlet', 'Halcyon', 'Ion', 'Jolt',
  'Kestrel', 'Lancer', 'Meridian', 'Nova', 'Onyx', 'Piston', 'Quasar', 'Rivet', 'Sable', 'Titan',
  'Umbra', 'Vector', 'Warden', 'Xenon', 'Yonder', 'Zephyr', 'Anvil', 'Bolt', 'Cobalt', 'Drift',
];

/** A random generator for a fresh roster: from `seed`, or from the clock. */
export function rosterRng(seed = Date.now()) {
  return new Mulberry32(Math.imul(seed >>> 0, 2246822519) + 7);
}

/**
 * A new recruit, drawn with `rng`: mostly a 1/1, sometimes a 2/2, half of them with a perk.
 * `taken`: the names already in the roster, which it avoids while it can.
 */
export function newRecruit(rng, taken = []) {
  const free = NAMES.filter((n) => !taken.includes(n));
  const names = free.length ? free : NAMES;
  const tier = rng.range(0, 10) < 7 ? UnitType.VILLAGER : UnitType.PIKEMAN;
  const perks = rng.range(0, 2) === 0 ? drawOffer(rng).slice(0, 1) : [];
  return { id: `r${rng.range(0, 2 ** 30).toString(36)}`, name: names[rng.range(0, names.length)], tier, stats: null, perks, service: freshService() };
}

/** A new roster of `size` recruits, drawn with `rng`. */
export function newRoster(rng, size = ROSTER_SIZE) {
  const out = [];
  while (out.length < size) out.push(newRecruit(rng, out.map((r) => r.name)));
  return out;
}

/** `roster` made up to ROSTER_MIN with new recruits drawn with `rng`. */
export function toppedUp(roster, rng) {
  const out = [...roster];
  while (out.length < ROSTER_MIN) out.push(newRecruit(rng, out.map((r) => r.name)));
  return out;
}

/**
 * The rosters a game starts with: `mine` for the first of `seats` (the people), and for every other
 * faction a new roster drawn from the game's `seed`, the same for everyone who plays that seed.
 */
export function gameRosters(seed, seats, mine) {
  return Array.from({ length: FACTIONS }, (_, side) => {
    if (mine && side === seats[0]) return mine;
    return newRoster(rosterRng(Math.imul(seed >>> 0, 31) + side * 977 + 1));
  });
}

/** Whether `side` calls in its units from a roster (else it buys them, as before). */
export function isRostered(world, side) {
  return Array.isArray(world.resource('Roster')?.[side]);
}

/** `side`'s roster in the game, or an empty list. */
export function rosterOf(world, side) {
  return world.resource('Roster')?.[side] ?? [];
}

/** `side`'s recruits not yet called in, in roster order. */
export function reserves(world, side) {
  return rosterOf(world, side).filter((r) => !r.out);
}

/** `side`'s recruit `id` when it is still in reserve, else null. */
export function reserveRecruit(world, side, id) {
  return reserves(world, side).find((r) => r.id === id) ?? null;
}

/** The stats of `recruit`: its tier's, raised by what it bought. */
export function recruitStats(recruit) {
  const t = TIERS[recruit.tier];
  const s = recruit.stats ?? {};
  return {
    attack: Math.max(t.attack, s.attack ?? 0),
    defense: Math.max(t.defense, s.defense ?? 0),
    attackRange: Math.max(t.attackRange, s.attackRange ?? 0),
    defenseRange: Math.max(t.defenseRange, s.defenseRange ?? 0),
    resistances: [...new Set([...t.resistances, ...(s.resistances ?? [])])],
    canMove: t.move.terrains,
  };
}

/** What calling in `recruit` costs: the price of its stats (cost.js costOf). */
export function recruitPrice(recruit) {
  return costOf(recruitStats(recruit)).price;
}

/** The upkeep `recruit` will cost each round once called in: its stats', plus its rank's. */
export function recruitUpkeep(recruit) {
  return costOf(recruitStats(recruit)).upkeep + (recruit.service?.rank ?? 0) * RANK_UPKEEP;
}

/**
 * `roster` after a game, for `side`, with what the world `world` holds at its end: a recruit never
 * called in is as it was; one called in and still `side`'s comes back as it is now (its tier, the
 * stats it bought, its perks and record); one that died or rebelled is gone. With `won`, a new
 * recruit joins, drawn with `rng`. Returns the new roster and the names of the fallen.
 */
export function debrief(world, side, roster, won, rng) {
  const inGame = new Map(rosterOf(world, side).map((r) => [r.id, r]));
  const units = new Map();
  for (const id of world.query('Recruit', 'Side', 'Unit')) {
    if (world.get(id, 'Side').side === side) units.set(world.get(id, 'Recruit').id, id);
  }
  const out = [];
  const fallen = [];
  for (const r of roster) {
    if (!inGame.get(r.id)?.out) {
      out.push(r);
      continue;
    }
    const id = units.get(r.id);
    if (id === undefined) {
      fallen.push(r.name);
      continue;
    }
    const attack = world.get(id, 'Attack');
    const defense = world.get(id, 'Defense');
    out.push({
      ...r,
      tier: world.get(id, 'Unit').tier,
      stats: { attack: attack.value, defense: defense.value, attackRange: attack.range, defenseRange: defense.range, resistances: [...world.get(id, 'Unit').resistances] },
      perks: [...(world.get(id, 'Perks')?.list ?? [])],
      // A once-a-game perk (Last stand, Evasive) is ready again next game.
      service: { ...structuredClone(world.get(id, 'Service') ?? r.service ?? freshService()), spent: [] },
    });
  }
  if (won) out.push(newRecruit(rng, out.map((r) => r.name)));
  return { roster: out, fallen };
}
