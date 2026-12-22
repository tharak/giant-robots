// The start of a round for a faction. Each of its hexes makes a mineral, replacing any left on it from
// the last round (a hex with a zombie on it makes none, nor does a contested one). Its units then collect the minerals
// of the hexes they reach (treasury.js), and each province pays the upkeep of its units from its pooled
// minerals: the units nearest the mothership first, each if the minerals left cover it (a cheaper one
// further off may still be, past one they do not). The rest need supply and
// go a round on their supplies: as many rounds as the pilot's Survival gives (1, and 1 more a step),
// and past them they are out of supply, moving but unable to attack until supplied again. No unit deserts. A province
// with none of its owner's units is cut off: no one collects its minerals, and they are gone after the upkeep.
//
// Rebels. During each faction's upkeep a rebel steals the mineral on its hex: it goes into the nearest rebel base, or pays
// for a first base beside it. Once a round (rebelsAct) every rebel picks a random hex, its own or one beside it, and
// moves there if it can, or stays and takes its hex from its owner; and a base with enough minerals spawns another.

import { compareHex, neighbors, distance, sameHex, key } from '../core/hex.js';
import { REBELS, ZOMBIES, SPAWN_COST } from './constants.js';
import { isContested, snapshot, spawnUnit, spawnRebelBase, placeUnit } from './rules.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { repair, isHurt } from './robots.js';
import { healReserves } from './roster.js';

/**
 * The upkeep a province pays each turn: the Upkeep of every unit of its owner standing in it.
 * `units` is the snapshot to read, so a caller that already has one need not query again.
 */
export function provinceUpkeep(world, province, units = snapshot(world)) {
  const inside = new Set(province.tiles.map(key));
  return units.filter((u) => u.side === province.owner && inside.has(key(u.hex))).reduce((sum, u) => sum + u.upkeep, 0);
}

/**
 * The coins a province earns each turn: what each of its tiles a unit collects makes (one, none in
 * a nebula: territory.tileIncome), with no zombie on them. A province
 * with none of its owner's units collects nothing.
 */
export function provinceIncome(world, province) {
  if (!treasury.isAlive(world, province)) return 0;
  return treasury.collectedTiles(world, province).filter((t) => !zombieOn(world, t)).reduce((sum, t) => sum + territory.tileIncome(world, t), 0);
}

/** Whether a zombie stands on `h`: its hex makes no coin. */
function zombieOn(world, h) {
  return snapshot(world).some((u) => u.side === ZOMBIES && sameHex(u.hex, h));
}

/** Each hex `faction` owns makes its coins (territory.tileIncome); one with a zombie on it makes none, nor does a contested one. */
function makeCoins(world, faction) {
  for (const id of world.resource('TileIndex').values()) {
    if (world.get(id, 'Owner').owner !== faction) continue;
    const h = world.get(id, 'HexPos').hex;
    treasury.setHexCoins(world, h, zombieOn(world, h) || isContested(world, h) ? 0 : territory.tileIncome(world, h));
  }
}

/** The start of a round for `faction`: its income phase, then its upkeep phase. */
export function beginFaction(world, faction) {
  return [...incomePhase(world, faction), ...upkeepPhase(world, faction)];
}

/** The income phase of `faction`: each hex it holds makes its mineral, and each province's units collect those of the hexes they reach. */
export function incomePhase(world, faction) {
  const events = [];
  makeCoins(world, faction);
  for (const province of territory.provinces(world, faction)) {
    if (!treasury.isAlive(world, province)) continue;
    events.push({ type: 'Income', faction, coins: treasury.collect(world, province) });
  }
  return events;
}

/**
 * The upkeep phase of `faction` (a unit on a hex it does not hold is cut off: it loses communication
 * and stays put, rules.js isStranded); each province supplies its units, nearest the mothership first, while its
 * minerals cover them, a cheaper one further off past one they do not; the rest need supply and go a round on their supplies, past which they cannot attack (no unit deserts); a rebel steals the mineral left under it, the rest are gone; and its units may act again,
 * the robots at its motherships repaired (serviced).
 */
export function upkeepPhase(world, faction) {
  const events = [];
  for (const province of territory.provinces(world, faction)) {
    if (!treasury.isAlive(world, province)) continue;
    const inProvince = (u) => province.tiles.some((t) => sameHex(t, u.hex));
    const units = snapshot(world);
    const paying = units.filter((u) => u.side === faction && inProvince(u));
    // Supply goes out from the mothership: the units nearest it first (ties in hex order), each if what is left of the
    // province's minerals covers its upkeep. One it does not cover needs supply, and a cheaper one further off may still
    // be supplied. Needing supply, a unit goes a round on its own supplies, and past them is out of supply, moving but
    // unable to attack (rules.js fighting).
    const bases = paying.filter((u) => u.tier === UnitType.BASE).map((u) => u.hex);
    const fromBase = (u) => (bases.length ? Math.min(...bases.map((h) => distance(h, u.hex))) : 0);
    let left = treasury.treasuryOf(world, province);
    for (const u of [...paying].sort((x, y) => fromBase(x) - fromBase(y) || compareHex(x.hex, y.hex))) {
      if (u.upkeep <= left) {
        treasury.spend(world, province, u.upkeep, u.hex);
        left -= u.upkeep;
        if (u.unpaid) world.insert(u.entity, 'Supply', { unpaid: 0 });
        continue;
      }
      if (u.tier === UnitType.BASE) continue;
      const unpaid = u.unpaid + 1;
      world.insert(u.entity, 'Supply', { unpaid });
      events.push({ type: 'Unsupplied', unit: u.entity, hex: u.hex, side: faction, name: u.name, left: Math.max(0, u.supplies - unpaid) });
    }
  }

  // The coins no unit collected: a rebel steals the one under it, and the rest are gone, so the
  // hexes are empty while the units move.
  steal(world, faction, events);
  for (const id of world.resource('TileIndex').values()) {
    if (world.get(id, 'Owner').owner === faction) treasury.setHexCoins(world, world.get(id, 'HexPos').hex, 0);
  }

  for (const u of snapshot(world)) if (u.side === faction) world.get(u.entity, 'Acted').acted = false;
  events.push(...serviced(world, faction));
  return events;
}

/**
 * The round at the base for `faction`: its robots standing beside one of its motherships, and the mothership and its
 * towers themselves, are whole again if no one fought them this round, and their pilots heal a turn; so do the pilots back
 * in its pool. Returns the events.
 */
function serviced(world, faction) {
  const events = [];
  const round = world.resource('Turn')?.round ?? 0;
  const units = snapshot(world).filter((u) => u.side === faction);
  const bases = units.filter((u) => u.tier === UnitType.BASE);
  for (const u of units) {
    if (u.robot.fought === round || !isHurt(u.robot)) continue;
    if (u.canMove.length > 0 && !bases.some((b) => distance(b.hex, u.hex) <= REPAIR_RANGE)) continue;
    repair(world, u.entity);
    events.push({ type: 'Repaired', unit: u.entity, hex: u.hex, side: faction, name: u.name ?? u.unitName });
  }
  healReserves(world, faction);
  return events;
}
/** How far from a mothership a robot is repaired and its pilot healed. */
export const REPAIR_RANGE = 1;

/**
 * Each rebel, in creation order, standing on a hex of `faction` steals the coin its owner made
 * there and couldn't collect. It goes into the nearest rebel base. If there is no base at all, it
 * pays for one on the first free land hex beside the rebel, in hex order.
 */
function steal(world, faction, events) {
  for (const r of snapshot(world).filter((u) => u.side === REBELS && u.canMove.length > 0)) {
    if (territory.ownerAt(world, r.hex) !== faction) continue;
    const stolen = treasury.hexCoinsAt(world, r.hex);
    if (stolen > 0 && deposit(world, r.hex, stolen)) {
      treasury.takeHexCoins(world, r.hex);
      events.push({ type: 'Stole', hex: r.hex, coins: stolen });
    } else if (stolen > 0) {
      // A hex holds one unit, so the rebel base goes beside the rebel.
      const spot = [...neighbors(r.hex)].sort(compareHex).find((h) => free(world, h));
      // The new rebel base fences its own hex (it keeps out every side but the rebels).
      if (spot && createRebelBase(world, spot, stolen - 1)) {
        treasury.takeHexCoins(world, r.hex);
        events.push({ type: 'Stole', hex: r.hex, coins: stolen }, { type: 'RebelBaseCreated', hex: spot });
      }
    }
  }
}

/**
 * The round's rebel turn. (Rebels steal during each faction's upkeep: see steal.) The rebel base
 * is a rebel unit too, but it never acts. Each rebel, in creation order, picks a random hex among its own and the
 * six beside it. If it can move there it does; if not (its own hex, or one it can't enter) it
 * stays, and its hex loses its owner. Finally each base with enough coins spawns one rebel beside it.
 */
export function rebelsAct(world) {
  const events = [];
  const rebels = snapshot(world).filter((u) => u.side === REBELS && u.canMove.length > 0);
  for (const r of rebels) {
    const step = randomStep(world, r);
    if (step) {
      placeUnit(world, r.entity, step);
    } else if (territory.ownerAt(world, r.hex) !== null) {
      // A rebel that stays put takes its hex from whoever owned it.
      territory.setOwner(world, r.hex, null);
      events.push({ type: 'RebelUnowned', hex: r.hex });
    }
  }

  for (const base of rebelBases(world)) {
    const id = rebelBaseAt(world, base);
    if (world.get(id, 'Coins').coins < SPAWN_COST) continue;
    const spot = neighbors(base).find((h) => free(world, h));
    if (spot) {
      world.get(id, 'Coins').coins -= SPAWN_COST;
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

/** Creates a rebel base (a rebel unit holding `coins`) on a free land hex. Returns whether one was created. */
function createRebelBase(world, h, coins = 0) {
  if (!free(world, h)) return false;
  spawnRebelBase(world, h, coins);
  return true;
}

/** Puts `coins` into the rebel base nearest `h`. Returns false when there is no base. */
function deposit(world, h, coins = 1) {
  const list = rebelBases(world);
  if (list.length === 0) return false;
  let best = list[0];
  for (const b of list) {
    const db = distance(b, h);
    const dbest = distance(best, h);
    if (db < dbest || (db === dbest && compareHex(b, best) < 0)) best = b;
  }
  world.get(rebelBaseAt(world, best), 'Coins').coins += coins;
  return true;
}

/**
 * The rebel's move: one hex picked at random from its own and the six beside it. Returns it when the rebel can move
 * there (a terrain it moves on, no unit, not fenced against rebels), or null when it stays.
 */
function randomStep(world, r) {
  const options = [r.hex, ...neighbors(r.hex)];
  const pick = options[world.resource('Rng').range(0, options.length)];
  const occupied = snapshot(world).some((u) => sameHex(u.hex, pick));
  return territory.canEnter(world, pick, r.canMove) && !occupied && !territory.isFenced(world, pick, REBELS) ? pick : null;
}
