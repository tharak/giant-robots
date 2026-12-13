// The first rival AI, kept to compare the current one with (web/tools/ai-test-maps.mjs). Each
// step it buys a unit when it can keep its income ahead of upkeep, or makes the best conquest
// open to an unused unit. It plays nothing else.

import { compareHex, distance, neighbors, sameHex } from '../core/hex.js';
import { MAX_UNITS } from './constants.js';
import { snapshot, canConquer, checkMove } from './rules.js';
import { FACTIONS } from './constants.js';
import { CommandError } from './errors.js';
import { upkeepOf, priceOf, UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { provinceUpkeep } from './economy.js';

/** The next useful command for `side`, or null when it has nothing more to do. */
export function nextCommand(world, side) {
  const buy = buyIfAble(world, side);
  if (buy) return buy;
  const units = snapshot(world).filter((u) => u.side === side && !u.acted && u.canMove.length > 0);
  for (const u of units) {
    const to = bestConquest(world, u);
    if (to) return { type: 'Move', unit: u.entity, to };
  }
  return null;
}

/** A rebel or zombie inside the unit's own province that it can kill, or null. */
function pestToKill(world, u) {
  const province = territory.provinceOf(world, u.hex);
  if (!province) return null;
  const pests = snapshot(world)
    .filter((o) => o.side >= FACTIONS && province.tiles.some((t) => sameHex(t, o.hex)))
    .map((o) => o.hex)
    .sort(compareHex);
  for (const h of pests) {
    try {
      checkMove(world, u.entity, h);
      return h;
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return null;
}

/**
 * The best tile this unit may take: bases first, then a rebel or zombie inside its own province,
 * then rivals, then neutral ground.
 */
function bestConquest(world, u) {
  const province = territory.provinceOf(world, u.hex);
  if (!province) return null;
  const pest = pestToKill(world, u);
  const seen = new Map();
  for (const t of province.tiles) {
    for (const h of neighbors(t)) {
      if (territory.ownerAt(world, h) !== u.side && territory.isLand(world, h)) seen.set(`${h.q},${h.r}`, h);
    }
  }
  const candidates = [...seen.values()].sort(compareHex);
  let best = pest;
  let bestScore = pest ? 20 : -Infinity;
  for (const h of candidates) {
    try {
      canConquer(world, u.entity, h);
    } catch (e) {
      if (e instanceof CommandError) continue;
      throw e;
    }
    const score = treasury.isBase(world, h) ? 30 : territory.ownerAt(world, h) !== null ? 10 : 5;
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

function buyIfAble(world, side) {
  const all = snapshot(world);
  // The base is a unit, but not one of the army the cap counts.
  if (all.filter((u) => u.side === side && u.upkeep > 0).length >= MAX_UNITS) return null;
  for (const province of territory.provinces(world, side)) {
    if (!treasury.isAlive(world, province)) continue;
    const income = province.tiles.length;
    const upkeep = provinceUpkeep(world, province, all);
    const coins = treasury.treasuryOf(world, province);
    for (const tier of [UnitType.PIKEMAN, UnitType.VILLAGER]) {
      if (coins < priceOf(tier) || income - upkeep - upkeepOf(tier) < 0) continue;
      const at = freeTile(world, province, all);
      if (at) return { type: 'Buy', from: province.tiles[0], tier, at };
    }
  }
  return null;
}

/** A free land tile in the province, nearest its richest unit first. */
function freeTile(world, province, units) {
  const holders = treasury.holdersIn(world, province);
  const richest = holders.reduce((best, id) => (treasury.coinsOf(world, id) > treasury.coinsOf(world, best) ? id : best), holders[0]);
  const from = world.get(richest, 'HexPos').hex;
  const tiles = [...province.tiles].sort((a, b) => distance(a, from) - distance(b, from) || compareHex(a, b));
  return (
    tiles.find(
      (h) =>
        territory.isLand(world, h) &&
        !units.some((u) => sameHex(u.hex, h)),
    ) ?? null
  );
}
