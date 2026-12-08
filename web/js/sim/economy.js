// The start of a faction's turn. Each province earns a coin per tile and pays the
// upkeep of its units. If it can't, every unit in it rebels, and so does a unit cut
// off from its town, and a tower cut off this way is left behind as a rebel base. A
// tile with a rebel on it earns no coin. Each rebel mints a coin each round: it goes
// into the nearest rebel base, or pays for a first base where it stands. Then the rebel
// moves to a random empty hex, and a base with enough coins spawns another rebel.

import { compareHex, neighbors, distance, sameHex } from '../core/hex.js';
import { REBELS, SPAWN_COST } from './constants.js';
import { upkeepOf } from './tier.js';
import { snapshot, spawnUnit } from './rules.js';
import * as territory from './territory.js';

/** The coins the hex `h` earns each turn: one for a tile in a province, none with a rebel on it. */
export function incomeAt(world, h) {
  if (territory.provinceOf(world, h) === null) return 0;
  return snapshot(world).some((u) => u.side === REBELS && sameHex(u.hex, h)) ? 0 : 1;
}

/** Income, upkeep and rebellion for `faction`, and fresh actions for its units. */
export function beginFaction(world, faction) {
  territory.dissolveOrphans(world);
  const events = [];

  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    if (territory.provinceOf(world, u.hex) === null) {
      if (u.tier === 'tower') {
        loseTower(world, u, events, 'CutOff');
      } else {
        // Cut off from its base: the unit turns rebel.
        makeRebel(world, u.entity);
        events.push({ type: 'Rebelled', hex: u.hex, cause: 'CutOff' });
      }
    }
  }

  for (const province of territory.provinces(world, faction)) {
    const inProvince = (u) => province.tiles.some((t) => sameHex(t, u.hex));
    // A tile with a rebel on it earns nothing.
    const income = province.tiles.filter((t) => !snapshot(world).some((u) => u.side === REBELS && sameHex(u.hex, t)))
      .length;
    const upkeep = snapshot(world)
      .filter((u) => u.side === faction && inProvince(u))
      .reduce((sum, u) => sum + upkeepOf(u.tier), 0);
    const budget = territory.coinsIn(world, province.towns) + income;
    let total;
    if (budget < upkeep) {
      // Can't pay: every unit in the province rebels. A tower becomes a rebel base instead.
      for (const u of snapshot(world)) {
        if (u.side !== faction || !inProvince(u)) continue;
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
    setTreasury(world, province.towns, Math.max(total, 0));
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
  if (createBase(world, unit.hex)) events.push({ type: 'RebelBaseCreated', hex: unit.hex, cause });
}

function makeRebel(world, unit) {
  world.get(unit, 'Side').side = REBELS;
  world.get(unit, 'Acted').acted = false;
}

/**
 * The round's rebel turn. Each rebel, in creation order, mints one coin. The coin goes
 * into the nearest rebel base. If there is no base at all, the coin pays for one where the
 * rebel stands, if the tile allows it. Then the rebel moves to a random empty neighbouring
 * land hex. Finally each base with enough coins spawns one rebel beside it.
 */
export function rebelsAct(world) {
  const events = [];
  const rebels = snapshot(world).filter((u) => u.side === REBELS);
  for (const r of rebels) {
    if (deposit(world, r.hex)) {
      events.push({ type: 'Minted', hex: r.hex });
    } else if (createBase(world, r.hex)) {
      events.push({ type: 'RebelBaseCreated', hex: r.hex });
    }
    const step = randomEmptyStep(world, r.hex);
    if (step) world.get(r.entity, 'HexPos').hex = step;
  }

  for (const base of bases(world)) {
    const tile = territory.tileEntity(world, base);
    if (tile === undefined || world.get(tile, 'RebelBase').coins < SPAWN_COST) continue;
    const taken = snapshot(world).map((u) => u.hex);
    const spot = neighbors(base).find(
      (h) => territory.isLand(world, h) && !territory.isTown(world, h) && !taken.some((t) => sameHex(t, h)),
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
function bases(world) {
  return world
    .query('HexPos', 'RebelBase')
    .map((id) => world.get(id, 'HexPos').hex)
    .sort(compareHex);
}

/** Creates a rebel base on a free land tile. Returns whether one was created. */
function createBase(world, h) {
  if (!territory.isLand(world, h) || territory.isTown(world, h)) return false;
  const tile = territory.tileEntity(world, h);
  if (tile === undefined || world.has(tile, 'RebelBase')) return false;
  world.insert(tile, 'RebelBase', { coins: 0 });
  return true;
}

/** Puts a coin into the rebel base nearest `h`. Returns false when there is no base. */
function deposit(world, h) {
  const list = bases(world);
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
  const sources = [...snapshot(world).filter((u) => u.tier === 'tower').map((u) => u.hex), ...bases(world)];
  return sources.some((s) => sameHex(s, h) || neighbors(s).some((n) => sameHex(n, h)));
}

/** A random neighbouring land hex with no unit on it and not fenced, or null when there is none. */
function randomEmptyStep(world, from) {
  const occupied = snapshot(world).map((u) => u.hex);
  const free = neighbors(from).filter(
    (h) => territory.isLand(world, h) && !occupied.some((o) => sameHex(o, h)) && !fenced(world, h),
  );
  if (free.length === 0) return null;
  return free[world.resource('Rng').range(0, free.length)];
}

/** The province's coins are kept in its towns: the first holds the total, the rest are emptied. */
function setTreasury(world, towns, total) {
  towns.forEach((h, i) => {
    const tile = territory.tileEntity(world, h);
    if (tile !== undefined) world.get(tile, 'Town').coins = i === 0 ? total : 0;
  });
}
