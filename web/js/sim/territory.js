// Territory: who holds each tile, and provinces. A province is connected tiles of one
// owner. A province with no base is cut off: it has no treasury, so it keeps no coins and earns
// nothing, and the units in it can't be paid. The base is a unit (tier 'base') with a Base component that holds the
// province's coins. Each tile's Owner names its faction and the base that holds it: the nearest
// base of its province (assignBases). A cut-off tile keeps its last base until that base is gone.
// Each tile's Fenced lists the sides whose fencing units (Unit.fenced) defend it
// (markFenced). A fence stands only on its side's own hexes, and keeps out every side but its own.

import { compareHex, key, neighbors, toPixel, distance, sameHex, within } from '../core/hex.js';
import { FACTIONS, REBELS } from './constants.js';
import { HEX_SIZE, TERRAIN } from '../map/mapgen.js';

/** @typedef {{owner: number, tiles: object[], bases: object[]}} Province */

export const tileEntity = (world, h) => world.resource('TileIndex').get(key(h));

export function ownerAt(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'Owner').owner;
}

/** Sets the owner of the tile at `h`. A tile that changes faction has no base until assignBases runs. */
export function setOwner(world, h, owner) {
  const tile = tileEntity(world, h);
  if (tile === undefined) return;
  const o = world.get(tile, 'Owner');
  if (o.owner !== owner) o.base = null;
  o.owner = owner;
}

/** The base entity that holds the tile at `h`, or null. */
export function baseOf(world, h) {
  const tile = tileEntity(world, h);
  return tile === undefined ? null : world.get(tile, 'Owner').base ?? null;
}

/**
 * Points every tile's Owner at its base: the nearest base of its province, ties to the first in
 * hex order. A tile in a province with no base keeps its last base while that base stands, else it has none.
 */
export function assignBases(world) {
  const assigned = new Set();
  for (let faction = 0; faction < FACTIONS; faction++) {
    for (const p of provinces(world, faction)) {
      if (!hasBase(p)) continue;
      const bases = p.bases.map((h) => ({ hex: h, id: baseAt(world, h) }));
      for (const t of p.tiles) {
        const nearest = bases.reduce((best, b) => (distance(b.hex, t) < distance(best.hex, t) ? b : best));
        world.get(tileEntity(world, t), 'Owner').base = nearest.id;
        assigned.add(key(t));
      }
    }
  }
  for (const tile of world.query('HexPos', 'Owner')) {
    const o = world.get(tile, 'Owner');
    if (assigned.has(key(world.get(tile, 'HexPos').hex))) continue;
    if (o.owner === null || (o.base != null && !world.has(o.base, 'Base'))) o.base = null;
  }
  markFenced(world);
}

/**
 * Whether the tile at `h` is fenced against `side`: a fence of any other side covers it. A fence
 * never keeps out its own side. With no side given, whether any fence covers it.
 */
export function isFenced(world, h, side = null) {
  const tile = tileEntity(world, h);
  return tile !== undefined && world.get(tile, 'Fenced').sides.some((s) => s !== side);
}

/**
 * Sets every tile's Fenced: the sides that fence it. A unit that fences (Unit.fenced: the tower
 * and the base) fences every hex it defends, the hexes within its defence range, that its side
 * owns. The rebel base fences its own hex (range 0): the rebels own no hexes, so the hex under it
 * counts as theirs.
 */
export function markFenced(world) {
  const sources = [];
  for (const id of world.query('HexPos', 'Unit', 'Defense', 'Side')) {
    if (world.get(id, 'Unit').fenced) sources.push({ hex: world.get(id, 'HexPos').hex, range: world.get(id, 'Defense').range, side: world.get(id, 'Side').side });
  }
  const sides = new Map();
  for (const s of sources) {
    for (const h of within(s.hex, s.range)) {
      // A fence stands only on its side's own hexes.
      if (s.side !== REBELS && ownerAt(world, h) !== s.side) continue;
      if (!sides.has(key(h))) sides.set(key(h), new Set());
      sides.get(key(h)).add(s.side);
    }
  }
  for (const tile of world.query('HexPos', 'Fenced')) {
    world.get(tile, 'Fenced').sides = [...(sides.get(key(world.get(tile, 'HexPos').hex)) ?? [])].sort((a, b) => a - b);
  }
}

/** The base unit standing on `h`, or undefined. */
export function baseAt(world, h) {
  return world.query('HexPos', 'Base').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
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

export function isBase(world, h) {
  return baseAt(world, h) !== undefined;
}

/** Coins held by the bases on the given hexes. */
export function coinsIn(world, bases) {
  let sum = 0;
  for (const h of bases) {
    const base = baseAt(world, h);
    if (base !== undefined) sum += world.get(base, 'Base').coins;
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

/** Connected groups of one faction's tiles, with the bases among them (none if cut off), in a stable order. */
export function provinces(world, faction) {
  return connectedGroups(ownedBy(world, faction)).map((tiles) => ({ owner: faction, tiles, bases: tiles.filter((h) => isBase(world, h)) }));
}

/** Whether `province` has a base: a treasury to earn into and pay from. False for none. */
export function hasBase(province) {
  return province != null && province.bases.length > 0;
}

/** Whether the tile at `h` is owned but in a province with no base: cut off. */
export function isCutOff(world, h) {
  return ownerAt(world, h) !== null && !hasBase(provinceOf(world, h));
}

/** Whether a fence of `side` itself covers the tile at `h`: a hex within its own walls. */
export function fencedBy(world, h, side) {
  const tile = tileEntity(world, h);
  return tile !== undefined && world.get(tile, 'Fenced').sides.includes(side);
}

/**
 * The fences: for each side, the connected groups of the tiles it fences, found as provinces are.
 * Each is { side, hexes }, by side and then in a stable order. One fence is drawn around each.
 */
export function fences(world) {
  const bySide = new Map();
  for (const t of world.query('HexPos', 'Fenced')) {
    for (const side of world.get(t, 'Fenced').sides) {
      if (!bySide.has(side)) bySide.set(side, []);
      bySide.get(side).push(world.get(t, 'HexPos').hex);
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

/** Bases owned by each faction. Neutral bases don't count. */
/** Whether `faction` is still in the game: it has a base or a unit. */
export function inGame(world, faction) {
  return world.query('Side').some((id) => world.get(id, 'Side').side === faction);
}

export function basesPerFaction(world) {
  const counts = Array(FACTIONS).fill(0);
  for (const id of world.query('Base', 'Side')) {
    const f = world.get(id, 'Side').side;
    if (f !== null && f < FACTIONS) counts[f] += 1;
  }
  return counts;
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

/** Euclidean distance between two pixel points. */
function distance2(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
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
