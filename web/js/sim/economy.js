// The start of a faction's turn. Each province earns a coin per tile and pays the
// upkeep of its units. If it can't, every unit in it rebels, and so does a unit cut
// off from its base, and a tower cut off this way is left behind as a rebel base. The
// base itself never rebels: it holds the province's coins. A
// tile with a rebel on it earns no coin. Each rebel mints a coin each round: it goes
// into the nearest rebel base, or pays for a first base where it stands. Then the rebel
// picks a random hex (its own or one beside it) and moves there if it can, or stays and takes its
// hex from its owner, and a base with enough coins spawns another rebel.

import { compareHex, neighbors, distance, sameHex, key } from '../core/hex.js';
import { REBELS, SPAWN_COST } from './constants.js';
import { snapshot, spawnUnit, makeRebelStats } from './rules.js';
import * as territory from './territory.js';

/**
 * The upkeep a province pays each turn: the Upkeep of every unit of its owner standing in it.
 * `units` is the snapshot to read, so a caller that already has one need not query again.
 */
export function provinceUpkeep(world, province, units = snapshot(world)) {
  const inside = new Set(province.tiles.map(key));
  return units.filter((u) => u.side === province.owner && inside.has(key(u.hex))).reduce((sum, u) => sum + u.upkeep, 0);
}

/** The coins a province earns each turn: one for each of its tiles with no rebel on it. */
export function provinceIncome(world, province, units = snapshot(world)) {
  const rebelHexes = new Set(units.filter((u) => u.side === REBELS).map((u) => key(u.hex)));
  return province.tiles.filter((t) => !rebelHexes.has(key(t))).length;
}

/** Income, upkeep and rebellion for `faction`, and fresh actions for its units. */
export function beginFaction(world, faction) {
  territory.assignBases(world);
  const events = [];

  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    if (territory.provinceOf(world, u.hex) === null) {
      if (u.tier === 'tower') {
        loseTower(world, u, events, 'CutOff');
      } else {
        // Cut off from every base: the unit turns rebel.
        makeRebel(world, u.entity);
        events.push({ type: 'Rebelled', hex: u.hex, cause: 'CutOff' });
      }
    }
  }

  for (const province of territory.provinces(world, faction)) {
    const inProvince = (u) => province.tiles.some((t) => sameHex(t, u.hex));
    const units = snapshot(world);
    const income = provinceIncome(world, province, units);
    const upkeep = provinceUpkeep(world, province, units);
    const budget = territory.coinsIn(world, province.bases) + income;
    let total;
    if (budget < upkeep) {
      // Can't pay: every unit in the province rebels. A tower becomes a rebel base instead, and
      // the base, which holds the province's coins (its Base component), stays.
      for (const u of snapshot(world)) {
        if (u.side !== faction || !inProvince(u) || world.has(u.entity, 'Base')) continue;
        if (u.tier === 'tower') {
          loseTower(world, u, events, 'Unpaid');
        } else {
          makeRebel(world, u.entity);
          events.push({ type: 'Rebelled', hex: u.hex, cause: 'Unpaid' });
        }
      }
      total = budget;
    } else {
      total = budget - upkeep;
    }
    setTreasury(world, province.bases, Math.max(total, 0));
    events.push({ type: 'Income', faction, coins: income });
  }

  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    world.get(u.entity, 'Acted').acted = false;
  }
  return events;
}

/** A tower that loses its province is removed and leaves a rebel base on its hex. */
function loseTower(world, unit, events, cause) {
  world.despawn(unit.entity);
  if (createRebelBase(world, unit.hex)) events.push({ type: 'RebelBaseCreated', hex: unit.hex, cause });
}

function makeRebel(world, unit) {
  world.get(unit, 'Side').side = REBELS;
  makeRebelStats(world, unit);
  world.get(unit, 'Acted').acted = false;
}

/**
 * The round's rebel turn. Each rebel, in creation order, mints one coin. The coin goes
 * into the nearest rebel base. If there is no base at all, the coin pays for one where the
 * rebel stands, if the tile allows it. Then the rebel picks a random hex among its own and the
 * six beside it. If it can move there it does; if not (its own hex, or one it can't enter) it
 * stays, and its hex loses its owner. Finally each base with enough coins spawns one rebel beside it.
 */
export function rebelsAct(world) {
  const events = [];
  const rebels = snapshot(world).filter((u) => u.side === REBELS);
  for (const r of rebels) {
    if (deposit(world, r.hex)) {
      events.push({ type: 'Minted', hex: r.hex });
    } else if (createRebelBase(world, r.hex)) {
      events.push({ type: 'RebelBaseCreated', hex: r.hex });
    }
    const step = randomStep(world, r.hex);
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
    const tile = territory.tileEntity(world, base);
    if (tile === undefined || world.get(tile, 'RebelBase').coins < SPAWN_COST) continue;
    const taken = snapshot(world).map((u) => u.hex);
    const spot = neighbors(base).find(
      (h) => territory.isLand(world, h) && !taken.some((t) => sameHex(t, h)),
    );
    if (spot) {
      world.get(tile, 'RebelBase').coins -= SPAWN_COST;
      spawnUnit(world, REBELS, spot, 'villager', false);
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

/** Creates a rebel base on a free land tile. Returns whether one was created. */
function createRebelBase(world, h) {
  if (!territory.isLand(world, h)) return false;
  const tile = territory.tileEntity(world, h);
  if (tile === undefined || world.has(tile, 'RebelBase')) return false;
  world.insert(tile, 'RebelBase', { coins: 0 });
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
  const tile = territory.tileEntity(world, best);
  if (tile === undefined) return false;
  world.get(tile, 'RebelBase').coins += 1;
  return true;
}

/**
 * A hex is fenced when it is a tower or rebel base, or beside one. Rebels can't move onto
 * a fenced hex.
 */
export function fenced(world, h) {
  const sources = [...snapshot(world).filter((u) => u.tier === 'tower').map((u) => u.hex), ...rebelBases(world)];
  return sources.some((s) => sameHex(s, h) || neighbors(s).some((n) => sameHex(n, h)));
}

/**
 * The rebel's move: one hex picked at random from its own and the six beside it. Returns the
 * picked hex when the rebel can move there (land, no unit, not fenced), or null when it stays:
 * it picked its own hex, or one it can't enter.
 */
function randomStep(world, from) {
  const options = [from, ...neighbors(from)];
  const pick = options[world.resource('Rng').range(0, options.length)];
  if (sameHex(pick, from)) return null;
  const occupied = snapshot(world).some((u) => sameHex(u.hex, pick));
  return territory.isLand(world, pick) && !occupied && !fenced(world, pick) ? pick : null;
}

/** The province's coins are kept in its bases: the first holds the total, the rest are emptied. */
function setTreasury(world, bases, total) {
  bases.forEach((h, i) => {
    const id = territory.baseAt(world, h);
    if (id !== undefined) world.get(id, 'Base').coins = i === 0 ? total : 0;
  });
}
