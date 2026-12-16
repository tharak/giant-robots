// Rosters. Every unit a faction buys is a recruit: a unit with a name and a past (its tier, the
// stats it bought, its perks and its service record, perks.js), kept in its faction's roster. A
// new recruit picks its first perk from three drawn for it (freshRecruit). Besides buying new ones,
// a faction calls in the recruits of its roster it has from earlier games, paying each one's
// price. The game holds every faction's roster in the Roster resource (one list per side, or null
// for a side that buys plain units as before), so the seed, the Players, the rosters and the
// commands are still the whole game.
//
// A game with rosters starts with each faction's mothership alone, holding the price of the units
// it would have started with (scenario.js withRosters). Each recruit called in is `out`; its unit
// carries a Recruit component {id, name}. After the game (debrief) every recruit of the faction's
// that is still its own comes back as it is, the new ones with them; one that died, or rebelled,
// is gone for good: death is permanent.
//
// The people's rosters are kept between games (game/roster-store.js), each starting empty; a
// rival's starts empty in each game.

import { UnitType, TIERS } from './tier.js';
import { costOf } from './cost.js';
import { freshService, drawOffer, RANK_UPKEEP } from './perks.js';
import { Mulberry32 } from '../core/rng.js';
import { FACTIONS } from './constants.js';

/** How many recruits a new roster has. */
export const ROSTER_SIZE = 6;

/** The names recruits are given. */
const NAMES = [
  'Atlas', 'Bastion', 'Cinder', 'Dynamo', 'Echo', 'Flint', 'Gauntlet', 'Halcyon', 'Ion', 'Jolt',
  'Kestrel', 'Lancer', 'Meridian', 'Nova', 'Onyx', 'Piston', 'Quasar', 'Rivet', 'Sable', 'Titan',
  'Umbra', 'Vector', 'Warden', 'Xenon', 'Yonder', 'Zephyr', 'Anvil', 'Bolt', 'Cobalt', 'Drift',
];

/**
 * The generator a recruit bought by `side` on `at` in `round` is drawn with: from the game's seed,
 * those and the roster's size alone, so the faction's plan and the move phase draw the same name and perks.
 */
function recruitRng(world, side, at, round) {
  let h = Math.imul((world.resource('Seed') ?? 1) ^ 0x9e3779b9, 2654435761);
  // The roster's size too: the plan and the move phase buy the same recruits in the same order.
  for (const n of [side, round, at.q, at.r, rosterOf(world, side).length]) h = Math.imul(h ^ (n + 0x7f4a7c15), 2246822519) >>> 0;
  return new Mulberry32(h);
}

/**
 * A new recruit of `tier`, bought by `side` on `at` this round: a name, and three perks to pick its
 * first from (an offer, perks.js), drawn with recruitRng.
 */
export function freshRecruit(world, side, tier, at) {
  const rng = recruitRng(world, side, at, world.resource('Turn')?.round ?? 0);
  const offer = drawOffer(rng);
  const taken = rosterOf(world, side).map((r) => r.name);
  const free = NAMES.filter((n) => !taken.includes(n));
  const names = free.length ? free : NAMES;
  return { id: `r${rng.range(0, 2 ** 30).toString(36)}`, name: names[rng.range(0, names.length)], tier, stats: null, perks: [], service: { ...freshService(), offers: [offer] } };
}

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

/**
 * The rosters a game starts with: `mine[i]` for the person at `seats[i]` (their kept roster), and an
 * empty one for every other faction.
 */
export function gameRosters(seats, mine) {
  return Array.from({ length: FACTIONS }, (_, side) => {
    const i = seats.indexOf(side);
    return i >= 0 ? (mine[i] ?? []) : [];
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
 * `side`'s roster after the game the world `world` holds at its end: a recruit never called in is as
 * it was; one called in or bought this game and still `side`'s comes back as it is now (its tier,
 * the stats it bought, its perks and record); one that died or rebelled is gone. With `won`, a new
 * recruit joins, drawn with `rng`. Returns the new roster and the names of the fallen.
 */
export function debrief(world, side, won, rng) {
  const units = new Map();
  for (const id of world.query('Recruit', 'Side', 'Unit')) {
    if (world.get(id, 'Side').side === side) units.set(world.get(id, 'Recruit').id, id);
  }
  const out = [];
  const fallen = [];
  for (const { out: called, ...r } of rosterOf(world, side)) {
    if (!called) {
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
