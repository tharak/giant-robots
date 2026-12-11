// Coins. Every unit holds coins (its Coins component). A province's treasury is the coins of
// its owner's units standing in it, pooled: a province is alive while it has one of them, and cut
// off when it has none, so it earns nothing. Each turn each tile's coin goes to its holder: the
// nearest of those units, ties to the one with the higher defence, then hex order. Spending takes
// from the units nearest where the coins are spent first, with the same ties.

import { compareHex, distance, key, sameHex } from '../core/hex.js';
import * as territory from './territory.js';

/** The coins unit `id` holds: 0 for none. */
export function coinsOf(world, id) {
  return world.get(id, 'Coins')?.coins ?? 0;
}

/** The units of the province's owner standing in it, in entity order: its coin holders. */
export function holdersIn(world, province) {
  if (!province) return [];
  const inside = new Set(province.tiles.map(key));
  return world
    .query('HexPos', 'Side', 'Unit', 'Coins')
    .filter((id) => world.get(id, 'Side').side === province.owner && inside.has(key(world.get(id, 'HexPos').hex)));
}

/** Whether the province has a unit of its owner in it: a treasury to earn into and pay from. */
export function isAlive(world, province) {
  return holdersIn(world, province).length > 0;
}

/** Whether the tile at `h` is owned but in a province with none of its owner's units: cut off. */
export function isCutOff(world, h) {
  return territory.ownerAt(world, h) !== null && !isAlive(world, territory.provinceOf(world, h));
}

/** The coins the province holds: the sum of its holders' coins. */
export function treasuryOf(world, province) {
  return holdersIn(world, province).reduce((sum, id) => sum + coinsOf(world, id), 0);
}

/** `ids` sorted nearest `h` first, ties to the higher defence, then hex order. */
function nearest(world, ids, h) {
  const at = (id) => world.get(id, 'HexPos').hex;
  const defence = (id) => world.get(id, 'Defense').value;
  return [...ids].sort((a, b) => distance(at(a), h) - distance(at(b), h) || defence(b) - defence(a) || compareHex(at(a), at(b)));
}

/** The unit that holds the tile at `h`: the one its coin goes to. Null on a neutral or cut-off tile. */
export function holderOf(world, h) {
  return nearest(world, holdersIn(world, territory.provinceOf(world, h)), h)[0] ?? null;
}

/** Gives one coin from each of `tiles` (tiles of `province`) to its holder. Returns the coins paid. */
export function payIncome(world, province, tiles) {
  const holders = holdersIn(world, province);
  if (holders.length === 0) return 0;
  for (const t of tiles) world.get(nearest(world, holders, t)[0], 'Coins').coins += 1;
  return tiles.length;
}

/** Gives `coins` to the province's holder nearest `at`. Returns false when it has none to take them. */
export function give(world, province, coins, at) {
  const id = nearest(world, holdersIn(world, province), at)[0];
  if (id === undefined) return false;
  world.get(id, 'Coins').coins += coins;
  return true;
}

/** Takes `amount` coins from the province's holders, nearest `at` first. */
export function spend(world, province, amount, at) {
  let left = amount;
  for (const id of nearest(world, holdersIn(world, province), at)) {
    const c = world.get(id, 'Coins');
    const take = Math.min(c.coins, left);
    c.coins -= take;
    left -= take;
  }
}

/** The base unit standing on `h`, or undefined. */
export function baseAt(world, h) {
  return world.query('HexPos', 'Base').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
}

/** Whether a base stands on `h`. */
export function isBase(world, h) {
  return baseAt(world, h) !== undefined;
}
