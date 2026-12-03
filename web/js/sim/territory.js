// Territory: who holds each tile, and provinces. A province is connected tiles of one
// owner that hold a town. A tile cut off from every town goes neutral.

import { compareHex, key, neighbors, toPixel, distance } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { HEX_SIZE, isOpen } from '../map/mapgen.js';

/** @typedef {{owner: number, tiles: object[], towns: object[]}} Province */

export const tileEntity = (world, h) => world.resource('TileIndex').get(key(h));

export function ownerAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'Owner').owner;
}

export function setOwner(world, h, owner) {
  const tile = tileEntity(world, h);
  if (tile !== undefined) world.get(tile, 'Owner').owner = owner;
}

export function isLand(world, h) {
  const tile = tileEntity(world, h);
  return tile !== undefined && isOpen(world.get(tile, 'TileTerrain').terrain);
}

export function isTown(world, h) {
  const tile = tileEntity(world, h);
  return tile !== undefined && world.has(tile, 'Town');
}

/** Coins held by the given towns. */
export function coinsIn(world, towns) {
  let sum = 0;
  for (const h of towns) {
    const tile = tileEntity(world, h);
    if (tile !== undefined && world.has(tile, 'Town')) sum += world.get(tile, 'Town').coins;
  }
  return sum;
}

/** Hexes held by `faction`, in hex order. */
function ownedBy(world, faction) {
  const out = [];
  for (const tile of world.query('HexPos', 'Owner')) {
    if (world.get(tile, 'Owner').owner === faction) out.push(world.get(tile, 'HexPos').hex);
  }
  return out.sort(compareHex);
}

/** Connected groups of one faction's tiles that hold a town, in a stable order. */
export function provinces(world, faction) {
  const owned = ownedBy(world, faction);
  const ownedKeys = new Set(owned.map(key));
  const seen = new Set();
  const out = [];
  for (const start of owned) {
    if (seen.has(key(start))) continue;
    const tiles = [];
    const towns = [];
    const queue = [start];
    seen.add(key(start));
    for (let i = 0; i < queue.length; i++) {
      const h = queue[i];
      tiles.push(h);
      if (isTown(world, h)) towns.push(h);
      for (const n of neighbors(h)) {
        if (ownedKeys.has(key(n)) && !seen.has(key(n))) {
          seen.add(key(n));
          queue.push(n);
        }
      }
    }
    if (towns.length > 0) {
      tiles.sort(compareHex);
      towns.sort(compareHex);
      out.push({ owner: faction, tiles, towns });
    }
  }
  return out;
}

/** The province that holds `h`, if it is in one. */
export function provinceOf(world, h) {
  const faction = ownerAt(world, h);
  if (faction === null) return null;
  return provinces(world, faction).find((p) => p.tiles.some((t) => t.q === h.q && t.r === h.r)) ?? null;
}

/** Towns owned by each faction. Neutral towns don't count. */
export function townsPerFaction(world) {
  const counts = Array(FACTIONS).fill(0);
  for (const tile of world.query('Town', 'Owner')) {
    const f = world.get(tile, 'Owner').owner;
    if (f !== null && f < FACTIONS) counts[f] += 1;
  }
  return counts;
}

/** Tiles that no longer belong to a province go neutral. */
export function dissolveOrphans(world) {
  for (let faction = 0; faction < FACTIONS; faction++) {
    const kept = new Set();
    for (const p of provinces(world, faction)) for (const t of p.tiles) kept.add(key(t));
    for (const h of ownedBy(world, faction)) {
      if (!kept.has(key(h))) setOwner(world, h, null);
    }
  }
}

/** The two most distant land regions to start from, plus a third far from both. */
export function homeRegions(map) {
  const regions = new Map();
  for (const t of map.tiles) {
    if (!isOpen(t.terrain)) continue;
    if (!regions.has(t.region)) regions.set(t.region, []);
    regions.get(t.region).push(t.hex);
  }
  const centre = (hexes) => {
    let x = 0;
    let y = 0;
    for (const h of hexes) {
      const p = toPixel(h, HEX_SIZE);
      x += p.x;
      y += p.y;
    }
    return { x: x / hexes.length, y: y / hexes.length };
  };
  const big = [...regions.entries()]
    .filter(([, hexes]) => hexes.length >= 8)
    .map(([region, hexes]) => ({ region, c: centre(hexes) }))
    .sort((a, b) => a.c.x - b.c.x || a.region - b.region);
  if (big.length < 3) throw new Error('the map needs land in three regions');
  const left = big[0];
  const right = big[big.length - 1];
  let third = null;
  let thirdD = -Infinity;
  for (const b of big) {
    if (b.region === left.region || b.region === right.region) continue;
    const d = Math.min(distance2(b.c, left.c), distance2(b.c, right.c));
    // On a tie the lower region number wins, as in the Rust build.
    if (third === null || d > thirdD || (d === thirdD && b.region < third.region)) {
      third = b;
      thirdD = d;
    }
  }
  return [left.region, right.region, third.region];
}

/** Euclidean distance between two pixel points. */
function distance2(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The land hex of `region` nearest its centre: where a town goes. */
export function regionCentreHex(map, region) {
  const hexes = map.tiles.filter((t) => t.region === region && isOpen(t.terrain)).map((t) => t.hex);
  let x = 0;
  let y = 0;
  for (const h of hexes) {
    const p = toPixel(h, HEX_SIZE);
    x += p.x;
    y += p.y;
  }
  const c = { x: x / hexes.length, y: y / hexes.length };
  let best = hexes[0];
  let bestD = Infinity;
  for (const h of hexes) {
    const d = distance2(toPixel(h, HEX_SIZE), c);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}
