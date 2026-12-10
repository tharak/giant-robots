// The start of a faction's turn. Each province earns a coin per tile and pays the
// upkeep of its units. If it can't, every unit in it rebels, and a tower is left behind as a
// rebel base. A province with no base (cut off) has no treasury: 0 coins and no income, so
// it can pay no upkeep and its units rebel the same way. The
// base itself never rebels: it holds the province's coins. A
// tile with a rebel on it earns no coin. Each rebel mints a coin each round: it goes
// into the nearest rebel base, or pays for a first base where it stands. Then the rebel
// picks a random hex (its own or one beside it) and moves there if it can, or stays and takes its
// hex from its owner, and a base with enough coins spawns another rebel.

import { compareHex, neighbors, distance, sameHex, key } from '../core/hex.js';
import { FACTIONS, REBELS, SPAWN_COST } from './constants.js';
import { snapshot, spawnUnit, spawnRebelBase, setTier } from './rules.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';

/**
 * The upkeep a province pays each turn: the Upkeep of every unit of its owner standing in it.
 * `units` is the snapshot to read, so a caller that already has one need not query again.
 */
export function provinceUpkeep(world, province, units = snapshot(world)) {
  const inside = new Set(province.tiles.map(key));
  return units.filter((u) => u.side === province.owner && inside.has(key(u.hex))).reduce((sum, u) => sum + u.upkeep, 0);
}

/**
 * The coins a province earns each turn: one for each of its tiles with no rebel or zombie on it. A
 * province with no base has nowhere to keep them, so it earns nothing.
 */
export function provinceIncome(world, province, units = snapshot(world)) {
  if (!territory.hasBase(province)) return 0;
  const rebelHexes = new Set(units.filter((u) => u.side >= FACTIONS).map((u) => key(u.hex)));
  return province.tiles.filter((t) => !rebelHexes.has(key(t))).length;
}

/** Income, upkeep and rebellion for `faction`, and fresh actions for its units. */
export function beginFaction(world, faction) {
  territory.assignBases(world);
  const events = [];

  // A unit on a tile its side doesn't hold is in none of its provinces: it rebels, cut off.
  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    if (territory.ownerAt(world, u.hex) !== faction) rebel(world, u, events, 'CutOff');
  }

  for (const province of territory.provinces(world, faction)) {
    const inProvince = (u) => province.tiles.some((t) => sameHex(t, u.hex));
    const units = snapshot(world);
    const income = provinceIncome(world, province, units);
    const upkeep = provinceUpkeep(world, province, units);
    const budget = territory.coinsIn(world, province.bases) + income;
    let total;
    if (budget < upkeep) {
      // Can't pay: every unit in the province rebels, each as its rebelsAs says.
      for (const u of snapshot(world)) {
        if (u.side === faction && inProvince(u)) rebel(world, u, events, territory.hasBase(province) ? 'Unpaid' : 'CutOff');
      }
      total = budget;
    } else {
      total = budget - upkeep;
    }
    setTreasury(world, province.bases, Math.max(total, 0));
    if (territory.hasBase(province)) events.push({ type: 'Income', faction, coins: income });
  }

  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    world.get(u.entity, 'Acted').acted = false;
  }
  return events;
}

/**
 * The unit `u` rebels, as its rebelsAs says: it becomes a rebel, or is removed and leaves a rebel
 * base on its hex (the tower). A unit whose rebelsAs is NONE (the base) never rebels.
 */
function rebel(world, u, events, cause) {
  if (u.rebelsAs === UnitType.REBEL_BASE) {
    world.despawn(u.entity);
    if (createRebelBase(world, u.hex)) events.push({ type: 'RebelBaseCreated', hex: u.hex, cause });
  } else if (u.rebelsAs !== UnitType.NONE) {
    world.get(u.entity, 'Side').side = REBELS;
    setTier(world, u.entity, u.rebelsAs);
    world.get(u.entity, 'Acted').acted = false;
    events.push({ type: 'Rebelled', hex: u.hex, cause });
  }
}

/**
 * The round's rebel turn. Each rebel, in creation order, mints one coin. The coin goes
 * into the nearest rebel base. If there is no base at all, the coin pays for one on the first free
 * land hex beside the rebel, in hex order. The rebel base is a rebel unit too, but it never acts. Then the rebel picks a random hex among its own and the
 * six beside it. If it can move there it does; if not (its own hex, or one it can't enter) it
 * stays, and its hex loses its owner. Finally each base with enough coins spawns one rebel beside it.
 */
export function rebelsAct(world) {
  const events = [];
  const rebels = snapshot(world).filter((u) => u.side === REBELS && u.canMove.length > 0);
  territory.markFenced(world);
  for (const r of rebels) {
    if (deposit(world, r.hex)) {
      events.push({ type: 'Minted', hex: r.hex });
    } else {
      // A hex holds one unit, so the rebel base goes beside the rebel.
      const spot = [...neighbors(r.hex)].sort(compareHex).find((h) => free(world, h));
      if (spot && createRebelBase(world, spot)) {
        events.push({ type: 'RebelBaseCreated', hex: spot });
        // The new rebel base fences its own hex (it keeps out every side but the rebels).
        territory.markFenced(world);
      }
    }
    const step = randomStep(world, r);
    if (step) {
      world.get(r.entity, 'HexPos').hex = step;
    } else if (territory.ownerAt(world, r.hex) !== null) {
      // A rebel that stays put takes its hex from whoever owned it.
      territory.setOwner(world, r.hex, null);
      events.push({ type: 'RebelUnowned', hex: r.hex });
    }
  }
  if (events.some((e) => e.type === 'RebelUnowned')) territory.assignBases(world);

  for (const base of rebelBases(world)) {
    const id = rebelBaseAt(world, base);
    if (world.get(id, 'RebelBase').coins < SPAWN_COST) continue;
    const spot = neighbors(base).find((h) => free(world, h));
    if (spot) {
      world.get(id, 'RebelBase').coins -= SPAWN_COST;
      spawnUnit(world, REBELS, spot, UnitType.REBEL, false);
      events.push({ type: 'RebelSpawned', hex: spot });
    }
  }
  return events;
}

/** Every rebel base, in hex order. */
function rebelBases(world) {
  return world
    .query('HexPos', 'RebelBase')
    .map((id) => world.get(id, 'HexPos').hex)
    .sort(compareHex);
}

/** The rebel base unit on `h`, or undefined. */
function rebelBaseAt(world, h) {
  return world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
}

/** Whether `h` is land with no unit on it. */
function free(world, h) {
  return territory.isLand(world, h) && !snapshot(world).some((u) => sameHex(u.hex, h));
}

/** Creates a rebel base (a rebel unit with 0 coins) on a free land hex. Returns whether one was created. */
function createRebelBase(world, h) {
  if (!free(world, h)) return false;
  spawnRebelBase(world, h, 0);
  return true;
}

/** Puts a coin into the rebel base nearest `h`. Returns false when there is no base. */
function deposit(world, h) {
  const list = rebelBases(world);
  if (list.length === 0) return false;
  let best = list[0];
  for (const b of list) {
    const db = distance(b, h);
    const dbest = distance(best, h);
    if (db < dbest || (db === dbest && compareHex(b, best) < 0)) best = b;
  }
  world.get(rebelBaseAt(world, best), 'RebelBase').coins += 1;
  return true;
}

/** Whether the hex is fenced against `side` (its tile's Fenced): a fence of another side covers it. */
export const fenced = territory.isFenced;

/**
 * The rebel's move: one hex picked at random from its own and the six beside it. Returns the
 * picked hex when the rebel can move there (a terrain in its canMove, no unit, not fenced against
 * rebels), or null when it stays:
 * it picked its own hex, or one it can't enter.
 */
function randomStep(world, r) {
  const from = r.hex;
  const options = [from, ...neighbors(from)];
  const pick = options[world.resource('Rng').range(0, options.length)];
  if (sameHex(pick, from)) return null;
  const occupied = snapshot(world).some((u) => sameHex(u.hex, pick));
  return territory.canEnter(world, pick, r.canMove) && !occupied && !fenced(world, pick, REBELS) ? pick : null;
}

/** The province's coins are kept in its bases: the first holds the total, the rest are emptied. */
function setTreasury(world, bases, total) {
  bases.forEach((h, i) => {
    const id = territory.baseAt(world, h);
    if (id !== undefined) world.get(id, 'Base').coins = i === 0 ? total : 0;
  });
}
