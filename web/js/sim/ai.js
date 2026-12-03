// The rival faction. Each step it buys a unit when it can keep its income ahead of
// upkeep, or makes the best conquest open to an unused unit. It plays nothing else yet.

import { compareHex, distance, neighbors, sameHex } from '../core/hex.js';
import { MAX_UNITS } from './constants.js';
import { snapshot, canConquer } from './rules.js';
import { CommandError } from './errors.js';
import { upkeepOf, priceOf, isFixed } from './tier.js';
import * as territory from './territory.js';

/** The next useful command for `side`, or null when it has nothing more to do. */
export function nextCommand(world, side) {
  const buy = buyIfAble(world, side);
  if (buy) return buy;
  const units = snapshot(world).filter((u) => u.side === side && !u.acted && !isFixed(u.tier));
  for (const u of units) {
    const to = bestConquest(world, u);
    if (to) return { type: 'Move', unit: u.entity, to };
  }
  return null;
}

/** The best tile this unit may take: towns first, then rivals, then neutral ground. */
function bestConquest(world, u) {
  const province = territory.provinceOf(world, u.hex);
  if (!province) return null;
  const seen = new Map();
  for (const t of province.tiles) {
    for (const h of neighbors(t)) {
      if (territory.ownerAt(world, h) !== u.side && territory.isLand(world, h)) seen.set(`${h.q},${h.r}`, h);
    }
  }
  const candidates = [...seen.values()].sort(compareHex);
  let best = null;
  let bestScore = -Infinity;
  for (const h of candidates) {
    try {
      canConquer(world, u.entity, h);
    } catch (e) {
      if (e instanceof CommandError) continue;
      throw e;
    }
    const score = territory.isTown(world, h) ? 30 : territory.ownerAt(world, h) !== null ? 10 : 5;
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

function buyIfAble(world, side) {
  const all = snapshot(world);
  if (all.filter((u) => u.side === side).length >= MAX_UNITS) return null;
  const towns = world
    .query('HexPos', 'Town')
    .map((id) => world.get(id, 'HexPos').hex)
    .filter((h) => territory.ownerAt(world, h) === side)
    .sort(compareHex);
  for (const town of towns) {
    const province = territory.provinceOf(world, town);
    if (!province) continue;
    const income = province.tiles.length;
    const upkeep = all
      .filter((u) => u.side === side && province.tiles.some((t) => sameHex(t, u.hex)))
      .reduce((sum, u) => sum + upkeepOf(u.tier), 0);
    const treasury = territory.coinsIn(world, province.towns);
    for (const tier of ['pikeman', 'villager']) {
      if (treasury < priceOf(tier) || income - upkeep - upkeepOf(tier) < 0) continue;
      const at = freeTile(world, province, all);
      if (at) return { type: 'Buy', town, tier, at };
    }
  }
  return null;
}

/** A free land tile in the province, nearest the town first. */
function freeTile(world, province, units) {
  const town = province.towns[0];
  const tiles = [...province.tiles].sort((a, b) => distance(a, town) - distance(b, town) || compareHex(a, b));
  return (
    tiles.find(
      (h) =>
        !sameHex(h, town) &&
        !territory.isTown(world, h) &&
        territory.isLand(world, h) &&
        !units.some((u) => sameHex(u.hex, h)),
    ) ?? null
  );
}
