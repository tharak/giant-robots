// The alien parasites' turn (the code calls them zombies). They are a side of their own (ZOMBIES), not a
// faction: they hold no tiles. Once a round, after the rebels, every zombie steps onto one hex
// beside it, and then every haunted base turns one hex beside it.
//
// Where a zombie may step (zombieCanEnter): land, and never onto a unit immune to them (the tower, the
// haunted base), nor onto a unit of its own side. It never crosses a fence: a step crosses one when exactly one
// of the two hexes is inside a fence (a faction's, or a rebel base's own hex), or when either is and
// the two have different owners. A ladder zombie may cross, but only onto an empty hex or a base.
//
// Where it steps (bestStep): the hex beside it with the best score. A base scores 30, a faction's
// fighting unit 20, each less the zombies beside that hex; any other hex scores (10 less the
// zombies beside it) over its distance to the nearest faction base, at least 1. An empty hex
// farther from every base than the zombie's own scores 0, so a zombie never walks away from the
// bases. Ties are broken at random. A hex that scores 0 is never picked.
//
// What happens (zombieEnter): the parasite takes over a faction's fighting unit, robot and pilot, and stays
// where it is. The pilot may die in the assimilation (sim/robots.js assimilate): then the robot fights on with
// nothing of its pilot; if it lives, it fights as it did, turned. Either way the robot is a host: it steps as a
// parasite does, spreading it, and fights in the attack phase as any robot does; a base turns into a haunted base, keeping its coins, and its hex loses its owner; any
// other unit there (a rebel, a rebel base) is destroyed and the zombie moves in. A zombie never takes a
// tile for anyone. A ladder zombie that steps becomes a zombie again.
//
// A zombie with nowhere to step, that is blocked by a fence on its way to a base, becomes a
// ladder zombie. Ladder zombies act first, then zombies, nearest a base first.

import { compareHex, key, neighbors, sameHex } from '../core/hex.js';
import { FACTIONS, ZOMBIES } from './constants.js';
import { snapshot, setTier, setSide, placeUnit, removeUnit, spawnUnit, spawnHauntedBase } from './rules.js';
import { assimilate } from './robots.js';
import { UnitType } from './tier.js';
import { TERRAIN } from '../map/mapgen.js';
import { desert } from './roster.js';
import * as territory from './territory.js';

const ZOMBIE_KINDS = [UnitType.ZOMBIE, UnitType.LADDER_ZOMBIE, UnitType.HOST];

/**
 * Steps from every land hex to the nearest faction base, walking over land: 0 on a base. A hex
 * that can't reach one is missing (Infinity).
 */
export function baseDistances(world) {
  const dist = new Map();
  let frontier = world
    .query('HexPos', 'Base', 'Side')
    .filter((id) => world.get(id, 'Side').side < FACTIONS)
    .map((id) => world.get(id, 'HexPos').hex);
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

const unitAt = (world, h) => snapshot(world).find((u) => sameHex(u.hex, h)) ?? null;

/** A faction's fighting unit: one that moves and attacks. A zombie turns it into a zombie. */
const isFighter = (u) => u.side < FACTIONS && u.canMove.length > 0 && u.armed;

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
  const dist = baseDistances(world);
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
    world.get(occupant.entity, 'Coins').coins = 0;
    desert(world, occupant.entity, occupant.side);
    setSide(world, occupant.entity, ZOMBIES);
    setTier(world, occupant.entity, UnitType.HOST);
    const lives = assimilate(world, occupant.entity);
    events.push({ type: 'Zombified', hex: to, from, side: occupant.side, pilot: lives ? 'turned' : 'dead' });
  } else if (occupant?.tier === UnitType.BASE) {
    const coins = occupant.coins;
    removeUnit(world, occupant.entity);
    if (zombie !== null) removeUnit(world, zombie);
    territory.setOwner(world, to, null);
    spawnHauntedBase(world, to, coins);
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
      events.push({ type: 'ZombieMoved', hex: to, from });
    }
  }
  if (ladder) setTier(world, zombie, UnitType.ZOMBIE);
  return events;
}

/** One zombie's step. */
function zombieStep(world, id) {
  const from = world.get(id, 'HexPos').hex;
  const ladder = world.get(id, 'Unit').tier === UnitType.LADDER_ZOMBIE;
  const to = bestStep(world, from, ladder);
  if (to) return zombieEnter(world, id, from, to);
  if (ladder) return [];
  // Blocked: a fence stands between the zombie and a hex nearer a base, so it takes a ladder.
  const dist = baseDistances(world);
  if (neighbors(from).some((n) => far(dist, n) < far(dist, from) && crossesFence(world, from, n))) {
    setTier(world, id, UnitType.LADDER_ZOMBIE);
    return [{ type: 'Ladder', hex: from }];
  }
  return [];
}

/** The zombies' turn: ladder zombies, then zombies nearest a base first, then the haunted bases. */
export function zombiesAct(world) {
  const zombies = snapshot(world).filter((u) => u.side === ZOMBIES);
  if (zombies.length === 0) return [];
  const events = [];
  const dist = baseDistances(world);
  const ladders = zombies.filter((u) => u.tier === UnitType.LADDER_ZOMBIE).map((u) => u.entity);
  const walkers = zombies
    .filter((u) => u.tier === UnitType.ZOMBIE || u.tier === UnitType.HOST)
    .sort((a, b) => far(dist, a.hex) - far(dist, b.hex) || compareHex(a.hex, b.hex))
    .map((u) => u.entity);
  for (const id of [...ladders, ...walkers]) {
    if (!world.has(id, 'Unit')) continue;
    events.push(...zombieStep(world, id));
  }
  const haunted = world.query('HexPos', 'HauntedBase').map((id) => world.get(id, 'HexPos').hex).sort(compareHex);
  for (const h of haunted) {
    // A haunted base may turn a hex that leads away from the bases too.
    const to = bestStep(world, h, false, true);
    if (to) events.push(...zombieEnter(world, null, h, to));
  }
  return events;
}
