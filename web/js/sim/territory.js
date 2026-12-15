// Territory: who holds each tile, and provinces. A province is connected tiles of one owner.
// It knows only tiles: each tile's Owner names its faction, and its Fenced lists the fencing
// units that cover it (marked by the units themselves, see fence.js). A fence stands only on its
// side's own hexes (the rebels own none, so theirs stands anywhere), and keeps out every side but
// its own. Coins, and whether a province is alive, are the units' business (treasury.js).

import { compareHex, key, neighbors, toPixel } from '../core/hex.js';
import { REBELS } from './constants.js';
import { HEX_SIZE, TERRAIN } from '../map/mapgen.js';

/** @typedef {{owner: number, tiles: object[]}} Province */

export const tileEntity = (world, h) => world.resource('TileIndex').get(key(h));

export function ownerAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'Owner').owner;
}

/** Sets the owner of the tile at `h`. */
export function setOwner(world, h, owner) {
  const tile = tileEntity(world, h);
  if (tile === undefined) return;
  world.get(tile, 'Owner').owner = owner;
}

/**
 * What lies on the tile at `h`, from Konkr's maps, or null:
 * - 'nebula' (Konkr's swamp): it makes no coins, knights can't enter it, and no fence stands on it;
 * - 'mine' (Konkr's gold mine): it makes MINE_INCOME coins a turn, not one;
 * - 'derelict' (Konkr's town ruins, and its towns of no one): an abandoned mothership. Once a
 *   faction has captured it (taken its hex by a conquest), it is restored as that faction's
 *   mothership at the start of the faction's turn when nothing stands on it, with its coins.
 * Nothing can be built on any of them.
 */
export function featureAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : (world.get(tile, 'Feature')?.kind ?? null);
}

/** The coins the feature on `h` holds (a derelict's), 0 if none. */
export function featureCoins(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? 0 : (world.get(tile, 'Feature')?.coins ?? 0);
}

/** Puts the feature `kind` on the tile at `h`, holding `coins`; null takes it away. */
export function setFeature(world, h, kind, coins = 0) {
  const tile = tileEntity(world, h);
  if (tile === undefined) return;
  if (kind === null) world.remove(tile, 'Feature');
  else world.insert(tile, 'Feature', { kind, coins, captured: false });
}

/** Whether the derelict on `h` has been captured: taken by a conquest since the game began. */
export function isCaptured(world, h) {
  const tile = tileEntity(world, h);
  return tile !== undefined && Boolean(world.get(tile, 'Feature')?.captured);
}

/** Marks the feature on `h` as captured (a derelict taken by a conquest). */
export function markCaptured(world, h) {
  const tile = tileEntity(world, h);
  const feature = tile === undefined ? undefined : world.get(tile, 'Feature');
  if (feature) feature.captured = true;
}

/**
 * The coins lying loose on the tile at `h` (Konkr's coins on bare ground or on a gold mine): the
 * first faction's unit to stand there picks them up.
 */
export function lootAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? 0 : (world.get(tile, 'Loot')?.coins ?? 0);
}

/** Leaves `coins` loose on the tile at `h`; 0 clears it. */
export function setLoot(world, h, coins) {
  const tile = tileEntity(world, h);
  if (tile === undefined) return;
  if (coins > 0) world.insert(tile, 'Loot', { coins });
  else world.remove(tile, 'Loot');
}

/** The coins a gold mine makes each turn. */
export const MINE_INCOME = 8;

/** The coins the tile at `h` makes each turn for its owner: none in a nebula, MINE_INCOME on a mine, else one. */
export function tileIncome(world, h) {
  const feature = featureAt(world, h);
  return feature === 'nebula' ? 0 : feature === 'mine' ? MINE_INCOME : 1;
}

/** The sides whose fence stands on the tile at `h`: marks of the owner's side, or of the rebels. */
export function fenceSides(world, h) {
  const tile = tileEntity(world, h);
  if (tile === undefined) return [];
  // No fence stands in a nebula.
  if (world.get(tile, 'Feature')?.kind === 'nebula') return [];
  const owner = world.get(tile, 'Owner').owner;
  const sides = new Set();
  for (const m of world.get(tile, 'Fenced').by) if (m.side === REBELS || m.side === owner) sides.add(m.side);
  return [...sides].sort((a, b) => a - b);
}

/**
 * Whether the tile at `h` is fenced against `side`: a fence of any other side covers it. A fence
 * never keeps out its own side. With no side given, whether any fence covers it.
 */
export function isFenced(world, h, side = null) {
  return fenceSides(world, h).some((s) => s !== side);
}

/** Whether a fence of `side` itself covers the tile at `h`: a hex within its own walls. */
export function fencedBy(world, h, side) {
  return fenceSides(world, h).includes(side);
}

/** The terrain of the tile at `h`, or null off the map. */
export function terrainAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'TileTerrain').terrain;
}

/** Whether the tile at `h` is land: where units stand, are bought and spawn. */
export function isLand(world, h) {
  return terrainAt(world, h) === TERRAIN.LAND;
}

/** Whether a unit that can move onto the terrains `canMove` may enter the tile at `h`. */
export function canEnter(world, h, canMove) {
  return canMove.includes(terrainAt(world, h));
}

/** Hexes held by `faction`, in hex order. */
function ownedBy(world, faction) {
  const out = [];
  for (const tile of world.query('HexPos', 'Owner')) {
    if (world.get(tile, 'Owner').owner === faction) out.push(world.get(tile, 'HexPos').hex);
  }
  return out.sort(compareHex);
}

/**
 * Splits `hexes` into groups of connected hexes (each hex joined to the ones beside it), in a
 * stable order: groups by their first hex, each group's hexes in hex order.
 */
export function connectedGroups(hexes) {
  const sorted = [...hexes].sort(compareHex);
  const keys = new Set(sorted.map(key));
  const seen = new Set();
  const out = [];
  for (const start of sorted) {
    if (seen.has(key(start))) continue;
    const group = [];
    const queue = [start];
    seen.add(key(start));
    for (let i = 0; i < queue.length; i++) {
      const h = queue[i];
      group.push(h);
      for (const n of neighbors(h)) {
        if (keys.has(key(n)) && !seen.has(key(n))) {
          seen.add(key(n));
          queue.push(n);
        }
      }
    }
    out.push(group.sort(compareHex));
  }
  return out;
}

/** Connected groups of one faction's tiles, in a stable order. */
export function provinces(world, faction) {
  return connectedGroups(ownedBy(world, faction)).map((tiles) => ({ owner: faction, tiles }));
}

/**
 * The fences: for each side, the connected groups of the tiles it fences, found as provinces are.
 * Each is { side, hexes }, by side and then in a stable order. One fence is drawn around each.
 */
export function fences(world) {
  const bySide = new Map();
  for (const t of world.query('HexPos', 'Fenced')) {
    const h = world.get(t, 'HexPos').hex;
    for (const side of fenceSides(world, h)) {
      if (!bySide.has(side)) bySide.set(side, []);
      bySide.get(side).push(h);
    }
  }
  return [...bySide.keys()].sort((a, b) => a - b).flatMap((side) => connectedGroups(bySide.get(side)).map((hexes) => ({ side, hexes })));
}

/** The province that holds `h`: null on a neutral tile. */
export function provinceOf(world, h) {
  const faction = ownerAt(world, h);
  if (faction === null) return null;
  return provinces(world, faction).find((p) => p.tiles.some((t) => t.q === h.q && t.r === h.r)) ?? null;
}

/** The two most distant land regions to start from, plus a third far from both. */
export function homeRegions(map) {
  const regions = new Map();
  for (const t of map.tiles) {
    if (t.terrain !== TERRAIN.LAND) continue;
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

/**
 * Squared distance between two pixel points: only ever compared, and exact in every browser (Math.hypot
 * may round differently from one engine to another, and the map must be the same on every machine).
 */
function distance2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** The land hex of `region` nearest its centre: where a base goes. */
export function regionCentreHex(map, region) {
  const hexes = map.tiles.filter((t) => t.region === region && t.terrain === TERRAIN.LAND).map((t) => t.hex);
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
