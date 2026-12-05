// The start of a faction's turn. Each province earns a coin per tile and pays the
// upkeep of its units. If it can't, every unit in it rebels, and so does a unit cut
// off from its town. A tile with a rebel on it earns no coin. Rebels roam to random
// coin-earning tiles, and each one makes a coin for the nearest rebel base. A rebel
// outside any rebel area founds a base, and a base with enough coins spawns another rebel.

import { compareHex, key, neighbors, distance, sameHex, findPath } from '../core/hex.js';
import { BASE_AREA, FACTIONS, REBELS, SPAWN_COST } from './constants.js';
import { upkeepOf } from './tier.js';
import { snapshot, spawnUnit } from './rules.js';
import * as territory from './territory.js';

/** Income, upkeep and rebellion for `faction`, and fresh actions for its units. */
export function beginFaction(world, faction) {
  territory.dissolveOrphans(world);
  const events = [];

  for (const u of snapshot(world).filter((u) => u.side === faction)) {
    if (territory.provinceOf(world, u.hex) === null) {
      // Cut off from its base: the unit turns rebel.
      makeRebel(world, u.entity);
      events.push({ type: 'Rebelled', hex: u.hex, cause: 'CutOff' });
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
      // Can't pay: every unit in the province rebels.
      for (const u of snapshot(world)) {
        if (u.side === faction && inProvince(u)) {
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

function makeRebel(world, unit) {
  world.get(unit, 'Side').side = REBELS;
  world.get(unit, 'Acted').acted = false;
  world.remove(unit, 'RebelGoal');
}

/**
 * The round's rebel turn. Each rebel outside every rebel area founds a base where it
 * stands. Each rebel makes one coin for the nearest base, then walks toward a random
 * coin tile. Finally each base with enough coins spawns one rebel beside it.
 */
export function rebelsAct(world) {
  const events = [];
  const rebels = snapshot(world).filter((u) => u.side === REBELS);
  for (const r of rebels) {
    if (!inBaseArea(world, r.hex) && foundBase(world, r.hex)) {
      events.push({ type: 'RebelBaseFounded', hex: r.hex });
    }
    if (deposit(world, r.hex)) events.push({ type: 'Minted', hex: r.hex });
    const current = world.get(r.entity, 'RebelGoal')?.goal ?? null;
    const goal =
      current && !sameHex(current, r.hex) && isCoinTile(world, current) ? current : randomCoinTile(world, r.hex);
    const step = goal ? stepToward(world, r.hex, goal) : null;
    if (step) {
      setGoal(world, r.entity, goal);
      if (!snapshot(world).some((u) => sameHex(u.hex, step))) {
        world.get(r.entity, 'HexPos').hex = step;
      }
    } else {
      setGoal(world, r.entity, null);
    }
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

function inBaseArea(world, h) {
  return bases(world).some((b) => distance(b, h) <= BASE_AREA);
}

/** Founds a rebel base on a free land tile. Returns whether one was founded. */
function foundBase(world, h) {
  if (!territory.isLand(world, h) || territory.isTown(world, h)) return false;
  const tile = territory.tileEntity(world, h);
  if (tile === undefined || world.has(tile, 'RebelBase')) return false;
  world.insert(tile, 'RebelBase', { coins: 0 });
  return true;
}

/** Makes a coin for the rebel base nearest `h`. Returns whether there was a base to take it. */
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

function isCoinTile(world, h) {
  return territory.isLand(world, h) && territory.provinceOf(world, h) !== null;
}

/** A random tile that earns coins, other than `avoid`. */
function randomCoinTile(world, avoid) {
  const seen = new Map();
  for (let f = 0; f < FACTIONS; f++) {
    for (const p of territory.provinces(world, f)) {
      for (const t of p.tiles) seen.set(key(t), t);
    }
  }
  const tiles = [...seen.values()].sort(compareHex).filter((h) => !sameHex(h, avoid));
  if (tiles.length === 0) return null;
  return tiles[world.resource('Rng').range(0, tiles.length)];
}

/** The first step on the cheapest land path from `from` to `target`. */
function stepToward(world, from, target) {
  const path = findPath(from, target, 400, (h) => (territory.isLand(world, h) ? 1 : null));
  return path && path.length > 1 ? path[1] : null;
}

function setGoal(world, unit, goal) {
  world.insert(unit, 'RebelGoal', { goal });
}

/** The province's coins are kept in its towns: the first holds the total, the rest are emptied. */
function setTreasury(world, towns, total) {
  towns.forEach((h, i) => {
    const tile = territory.tileEntity(world, h);
    if (tile !== undefined) world.get(tile, 'Town').coins = i === 0 ? total : 0;
  });
}
