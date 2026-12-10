// The rival faction. Each step it buys a unit when it can keep its income ahead of
// upkeep, or makes the best conquest open to an unused unit. It plays nothing else yet.

import { compareHex, distance, neighbors, sameHex } from '../core/hex.js';
import { MAX_UNITS } from './constants.js';
import { snapshot, canConquer, checkMove } from './rules.js';
import { FACTIONS } from './constants.js';
import { CommandError } from './errors.js';
import { upkeepOf, priceOf, UnitType } from './tier.js';
import * as territory from './territory.js';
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
    const score = territory.isBase(world, h) ? 30 : territory.ownerAt(world, h) !== null ? 10 : 5;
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
  const bases = world
    .query('HexPos', 'Base', 'Side')
    .filter((id) => world.get(id, 'Side').side === side)
    .map((id) => world.get(id, 'HexPos').hex)
    .sort(compareHex);
  for (const base of bases) {
    const province = territory.provinceOf(world, base);
    if (!province) continue;
    const income = province.tiles.length;
    const upkeep = provinceUpkeep(world, province, all);
    const treasury = territory.coinsIn(world, province.bases);
    for (const tier of [UnitType.PIKEMAN, UnitType.VILLAGER]) {
      if (treasury < priceOf(tier) || income - upkeep - upkeepOf(tier) < 0) continue;
      const at = freeTile(world, province, all);
      if (at) return { type: 'Buy', base, tier, at };
    }
  }
  return null;
}

/** A free land tile in the province, nearest the base first. */
function freeTile(world, province, units) {
  const base = province.bases[0];
  const tiles = [...province.tiles].sort((a, b) => distance(a, base) - distance(b, base) || compareHex(a, b));
  return (
    tiles.find(
      (h) =>
        territory.isLand(world, h) &&
        !units.some((u) => sameHex(u.hex, h)),
    ) ?? null
  );
}
