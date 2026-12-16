// Coins. Every unit holds coins (its Coins component), and so does every hex (its HexCoins). A
// province's treasury is the coins of its owner's units standing in it, pooled: a province is
// alive while it has one of them, and cut off when it has none. At the start of a faction's turn
// each of its hexes makes a coin (economy.js), and its units collect them: a hex's coins go to its
// holder, the nearest unit of its province that defends it (within its defence range), ties to
// the one with the higher defence, then hex order. The coins of a hex no unit defends, or with a
// rebel or zombie on it, are gone after the upkeep (a rebel steals the one under it), so the hexes
// are empty while units move. Spending takes from the units nearest where the coins are spent first.

import { compareHex, distance, key, sameHex } from '../core/hex.js';
import * as territory from './territory.js';
import { hasPerk } from './perks.js';

/** The coins unit `id` holds: 0 for none. */
export function coinsOf(world, id) {
  return world.get(id, 'Coins')?.coins ?? 0;
}

/** The coins lying on the hex at `h`: 0 for none. */
export function hexCoinsAt(world, h) {
  const tile = territory.tileEntity(world, h);
  return tile === undefined ? 0 : (world.get(tile, 'HexCoins')?.coins ?? 0);
}

/** Puts `coins` on the hex at `h`, replacing what lay there. */
export function setHexCoins(world, h, coins) {
  const tile = territory.tileEntity(world, h);
  if (tile === undefined) return;
  if (world.has(tile, 'HexCoins')) world.get(tile, 'HexCoins').coins = coins;
  else world.insert(tile, 'HexCoins', { coins });
}

/** Takes the coins off the hex at `h` and returns them. */
export function takeHexCoins(world, h) {
  const coins = hexCoinsAt(world, h);
  if (coins > 0) setHexCoins(world, h, 0);
  return coins;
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

/** Whether a unit of another side (a rebel, a zombie) stands on `h`: then no one can collect its coins. */
function occupiedByOther(world, h, side) {
  return world.query('HexPos', 'Side', 'Unit').some((id) => sameHex(world.get(id, 'HexPos').hex, h) && world.get(id, 'Side').side !== side);
}

/**
 * The unit that holds the tile at `h`: the one that collects its coins. That is the nearest unit
 * of its province whose defence range reaches it. Null on a neutral or cut-off tile, one no unit
 * defends, or one with another side's unit on it.
 */
export function holderOf(world, h) {
  const province = territory.provinceOf(world, h);
  if (!province) return null;
  if (occupiedByOther(world, h, province.owner)) {
    // An Occupier collects the contested hex it stands on (perks.js).
    return holdersIn(world, province).find((id) => sameHex(world.get(id, 'HexPos').hex, h) && hasPerk(world, id, 'occupier')) ?? null;
  }
  // A Collector collects one hex further.
  const range = (id) => world.get(id, 'Defense').range + (hasPerk(world, id, 'collector') ? 1 : 0);
  const reach = holdersIn(world, province).filter((id) => distance(world.get(id, 'HexPos').hex, h) <= range(id));
  return nearest(world, reach, h)[0] ?? null;
}

/** The tiles of `province` whose coins a unit collects: those that have a holder. */
export function collectedTiles(world, province) {
  return province.tiles.filter((t) => holderOf(world, t) !== null);
}

/** Each of the province's units collects the coins on the hexes it holds. Returns the coins collected. */
export function collect(world, province) {
  let total = 0;
  for (const t of collectedTiles(world, province)) {
    const coins = hexCoinsAt(world, t);
    if (coins === 0) continue;
    world.get(holderOf(world, t), 'Coins').coins += takeHexCoins(world, t);
    total += coins;
  }
  return total;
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
