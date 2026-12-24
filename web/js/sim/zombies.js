// The alien parasites' turn (the code calls them zombies). They are a side of their own (ZOMBIES), not a
// faction: they hold no tiles. In its turn (round.js) a zombie steps onto one hex
// beside it, and a haunted base takes a robot or a hex. All of them act by zombieActs.
//
// They go to the nearest unit of any other side, but for those immune to them: towers, and wrecks, with no one in them.
//
// Where a zombie may step (zombieCanEnter): land, and never onto a unit immune to them, nor onto a unit of its own
// side. It never crosses a fence: a step crosses one when exactly one
// of the two hexes is inside a fence or when either is and
// the two have different owners. A ladder zombie may cross, but only onto an empty hex or a base.
//
// Where it steps (bestStep): the hex beside it with the best score. A base scores 30, another side's
// robot 20, each less the zombies beside that hex; any other hex scores (10 less the
// zombies beside it) over its distance to the nearest unit, at least 1. An empty hex
// farther from every unit than the zombie's own scores 0, so a zombie never walks away from them.
// Ties are broken at random. A hex that scores 0 is never picked.
//
// What happens (zombieEnter): the parasite takes over a robot, and its pilot, and stays
// where it is. The pilot may die in the assimilation (sim/robots.js assimilate): then the robot fights on with
// nothing of its pilot; if it lives, it fights as it did, turned. Either way the robot is a host: it steps as a
// parasite does, spreading it, and then strikes as any robot does; a base turns into a haunted base, keeping its coins, and its hex loses its owner; any
// other unit there (a scavenger) is destroyed and the zombie moves in. A zombie never takes a
// tile for anyone. A ladder zombie that steps becomes a zombie again.
//
// A haunted base that was a faction's takes that faction's robots, one a round (infect): first those still inside, which come
// out beside it as hosts, then those on the map, the nearest first. With none left it does nothing. One that was always the
// parasites' (the island Gravemoor has one) turns one hex beside it each round.
//
// A zombie with nowhere to step, that is blocked by a fence on its way to a unit, becomes a
// ladder zombie. Ladder zombies act first, then zombies, nearest a unit first.

import { compareHex, distance, key, neighbors, sameHex, within } from '../core/hex.js';
import { ZOMBIES } from './constants.js';
import { snapshot, standing, setTier, setSide, placeUnit, removeUnit, spawnUnit, spawnHauntedBase } from './rules.js';
import { assimilate } from './robots.js';
import { UnitType } from './tier.js';
import { TERRAIN } from '../map/mapgen.js';
import { desert, reserves, rosterOf } from './roster.js';
import * as territory from './territory.js';

const ZOMBIE_KINDS = [UnitType.ZOMBIE, UnitType.LADDER_ZOMBIE, UnitType.HOST];

/** Whether a zombie goes for `u`: any unit of another side it can take. */
const isPrey = (u) => u.side !== ZOMBIES && !u.immune;

/**
 * Steps from every land hex to the nearest unit a zombie goes for, walking over land: 0 where it stands. A hex
 * that can't reach one is missing (Infinity).
 */
export function preyDistances(world) {
  const dist = new Map();
  let frontier = snapshot(world).filter(isPrey).map((u) => u.hex);
  for (const h of frontier) dist.set(key(h), 0);
  for (let d = 1; frontier.length > 0; d++) {
    const next = [];
    for (const h of frontier) {
      for (const n of neighbors(h)) {
        if (dist.has(key(n)) || territory.terrainAt(world, n) !== TERRAIN.LAND) continue;
        dist.set(key(n), d);
        next.push(n);
      }
    }
    frontier = next;
  }
  return dist;
}

const far = (dist, h) => dist.get(key(h)) ?? Infinity;

/** Whether stepping from `from` to the hex beside it, `to`, crosses a fence. */
export function crossesFence(world, from, to) {
  const a = territory.isFenced(world, from);
  const b = territory.isFenced(world, to);
  return a !== b || ((a || b) && territory.ownerAt(world, from) !== territory.ownerAt(world, to));
}

const unitAt = (world, h) => standing(world).find((u) => sameHex(u.hex, h)) ?? null;

/** A robot of another side, off or not. A zombie turns it into a host. */
const isFighter = (u) => u.side !== ZOMBIES && u.tier === UnitType.ROBOT;

/** Whether a zombie (a ladder zombie when `ladder`) on `from` may step onto `to`, the hex beside it. */
export function zombieCanEnter(world, from, to, ladder) {
  if (territory.terrainAt(world, to) !== TERRAIN.LAND) return false;
  const occupant = unitAt(world, to);
  if (occupant?.immune || occupant?.side === ZOMBIES) return false;
  if (!crossesFence(world, from, to)) return true;
  return ladder && (!occupant || occupant.tier === UnitType.BASE);
}

/** The score of the step from `from` onto `to`; 0 when the zombie can't or won't step there. */
function stepScore(world, dist, from, to, ladder, mayWalkAway) {
  if (!zombieCanEnter(world, from, to, ladder)) return 0;
  const occupant = unitAt(world, to);
  const crowd = neighbors(to).filter((n) => {
    const u = unitAt(world, n);
    return u && ZOMBIE_KINDS.includes(u.tier);
  }).length;
  if (!occupant && far(dist, to) > far(dist, from) && !mayWalkAway) return 0;
  if (occupant?.tier === UnitType.BASE) return 30 - crowd;
  if (occupant && isFighter(occupant)) return 20 - crowd;
  return Math.max(1, (10 - crowd) / far(dist, to));
}

/** The hex beside `from` a zombie steps onto, or null. Ties go to a random one of the best. */
export function bestStep(world, from, ladder, mayWalkAway = false) {
  const dist = preyDistances(world);
  const scored = neighbors(from).map((h) => ({ h, score: stepScore(world, dist, from, h, ladder, mayWalkAway) }));
  const top = Math.max(0, ...scored.map((s) => s.score));
  if (top === 0) return null;
  const best = scored.filter((s) => s.score === top).map((s) => s.h);
  return best.length === 1 ? best[0] : best[world.resource('Rng').range(0, best.length)];
}

/**
 * What happens on `to` when a zombie reaches it from `from`: the zombie with entity `zombie`, or a
 * new one made by a haunted base when `zombie` is null. Returns the events.
 */
export function zombieEnter(world, zombie, from, to) {
  const occupant = unitAt(world, to);
  const ladder = zombie !== null && world.get(zombie, 'Unit').tier === UnitType.LADDER_ZOMBIE;
  const events = [];
  if (occupant && isFighter(occupant)) {
    events.push(infested(world, occupant, from));
  } else if (occupant?.tier === UnitType.BASE) {
    const coins = occupant.coins;
    removeUnit(world, occupant.entity);
    if (zombie !== null) removeUnit(world, zombie);
    territory.setOwner(world, to, null);
    spawnHauntedBase(world, to, coins, occupant.side);
    events.push({ type: 'Haunted', hex: to, from, coins });
    return events;
  } else {
    if (occupant) {
      removeUnit(world, occupant.entity);
      events.push({ type: 'Overrun', hex: to });
    }
    if (zombie === null) {
      spawnUnit(world, ZOMBIES, to, UnitType.ZOMBIE, false);
      events.push({ type: 'ZombieSpawned', hex: to, from });
    } else {
      placeUnit(world, zombie, to);
      events.push({ type: 'ZombieMoved', unit: zombie, side: ZOMBIES, hex: to, from, to, path: [to], hidden: world.get(zombie, 'Robot').hidden });
    }
  }
  if (ladder) setTier(world, zombie, UnitType.ZOMBIE);
  return events;
}

/** The parasite, from `from`, takes over the robot of the unit `u` and its pilot. Returns the event. */
function infested(world, u, from) {
  world.get(u.entity, 'Coins').coins = 0;
  desert(world, u.entity, u.side);
  setSide(world, u.entity, ZOMBIES);
  setTier(world, u.entity, UnitType.HOST);
  const lives = assimilate(world, u.entity);
  return { type: 'Zombified', hex: u.hex, from, side: u.side, pilot: lives ? 'turned' : 'dead' };
}

/** The haunted base on `h`, once `side`'s, takes one more of its robots (see the top of this file). Returns the events. */
function infect(world, h, side) {
  const [inside] = reserves(world, side);
  if (inside) {
    const taken = new Set(standing(world).map((u) => key(u.hex)));
    const [out] = within(h, 3).filter((n) => territory.isLand(world, n) && !taken.has(key(n))).sort((a, b) => distance(a, h) - distance(b, h) || compareHex(a, b));
    if (!out) return [];
    const id = spawnUnit(world, ZOMBIES, out, UnitType.HOST, false, 0, { spec: inside.spec });
    const list = rosterOf(world, side);
    list.splice(list.indexOf(inside), 1);
    const lives = assimilate(world, id);
    return [{ type: 'Zombified', hex: out, from: h, side, pilot: lives ? 'turned' : 'dead' }];
  }
  const [next] = snapshot(world).filter((u) => u.side === side && isFighter(u) && !u.wreck).sort((a, b) => distance(a.hex, h) - distance(b.hex, h) || compareHex(a.hex, b.hex));
  return next ? [infested(world, next, h)] : [];
}

/** One zombie's step. */
function zombieStep(world, id) {
  const from = world.get(id, 'HexPos').hex;
  const ladder = world.get(id, 'Unit').tier === UnitType.LADDER_ZOMBIE;
  const to = bestStep(world, from, ladder);
  if (to) return zombieEnter(world, id, from, to);
  if (ladder) return [];
  // Blocked: a fence stands between the zombie and a hex nearer a base, so it takes a ladder.
  const dist = preyDistances(world);
  if (neighbors(from).some((n) => far(dist, n) < far(dist, from) && crossesFence(world, from, n))) {
    setTier(world, id, UnitType.LADDER_ZOMBIE);
    return [{ type: 'Ladder', hex: from }];
  }
  return [];
}

/** The turn of the unit `id` of theirs: a zombie, of any kind, or a haunted base. Returns the events. */
export function zombieActs(world, id) {
  const { tier } = world.get(id, 'Unit');
  if (ZOMBIE_KINDS.includes(tier)) return zombieStep(world, id);
  if (!world.has(id, 'HauntedBase')) return [];
  const h = world.get(id, 'HexPos').hex;
  const { of } = world.get(id, 'HauntedBase');
  if (of !== null) return infect(world, h, of);
  // A haunted base may turn a hex that leads away from the bases too.
  const to = bestStep(world, h, false, true);
  return to ? zombieEnter(world, null, h, to) : [];
}

/** All of them act once: ladder zombies, then zombies nearest a base first, then the haunted bases. For the examples (examples.js). */
export function zombiesAct(world) {
  const dist = preyDistances(world);
  const rank = (u) => (u.tier === UnitType.LADDER_ZOMBIE ? 0 : ZOMBIE_KINDS.includes(u.tier) ? 1 : 2);
  return standing(world)
    .filter((u) => u.side === ZOMBIES)
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 && far(dist, a.hex) - far(dist, b.hex)) || compareHex(a.hex, b.hex))
    .flatMap((u) => (world.has(u.entity, 'Unit') ? zombieActs(world, u.entity) : []));
}
