// Fences, marked by the units that make them. A unit that fences (Unit.fenced: the tower, the
// base, the rebel base) marks every tile within its defence range, whoever owns it, each time it
// is spawned, moves, changes tier or side, or is removed: the rules call markFence and clearFence
// whenever they change a unit. The tile keeps the marks in Fenced.by, and the unit keeps the hexes
// it marked in FenceMark, so it can take them back. Territory reads the marks (fenceSides): a mark
// counts only on its side's own hexes, so a hex changing owner needs no new marks.

import { within, key } from '../core/hex.js';
import { tileEntity } from './territory.js';
import { hasPerk } from './perks.js';

/** Whether unit `id` fences: its kind does (Unit.fenced), or it is a Warden (perks.js). */
const fences = (world, id) => Boolean(world.get(id, 'Unit')?.fenced) || hasPerk(world, id, 'warden');

/** Takes back every mark unit `id` made. */
export function clearFence(world, id) {
  const mark = world.get(id, 'FenceMark');
  if (!mark) return;
  for (const h of mark.hexes) {
    const fenced = world.get(tileEntity(world, h), 'Fenced');
    fenced.by = fenced.by.filter((m) => m.unit !== id);
  }
  world.remove(id, 'FenceMark');
}

/** Marks again the tiles unit `id` fences from where it stands now: none if it doesn't fence. */
export function markFence(world, id) {
  clearFence(world, id);
  if (!fences(world, id)) return;
  const side = world.get(id, 'Side').side;
  const hexes = within(world.get(id, 'HexPos').hex, world.get(id, 'Defense').range).filter((h) => tileEntity(world, h) !== undefined);
  for (const h of hexes) world.get(tileEntity(world, h), 'Fenced').by.push({ unit: id, side });
  world.insert(id, 'FenceMark', { hexes });
}

/**
 * The marks every tile should hold, worked out from scratch from the units: tile key -> sorted
 * "unit:side" strings. Tests compare it with the marks the units made as they went.
 */
export function expectedMarks(world) {
  const out = new Map();
  for (const id of world.query('HexPos', 'Unit', 'Defense', 'Side')) {
    if (!fences(world, id)) continue;
    for (const h of within(world.get(id, 'HexPos').hex, world.get(id, 'Defense').range)) {
      if (tileEntity(world, h) === undefined) continue;
      if (!out.has(key(h))) out.set(key(h), []);
      out.get(key(h)).push(`${id}:${world.get(id, 'Side').side}`);
    }
  }
  for (const list of out.values()) list.sort();
  return out;
}

/** The marks the tiles hold now, in the shape of expectedMarks. */
export function currentMarks(world) {
  const out = new Map();
  for (const tile of world.query('HexPos', 'Fenced')) {
    const by = world.get(tile, 'Fenced').by;
    if (by.length > 0) out.set(key(world.get(tile, 'HexPos').hex), by.map((m) => `${m.unit}:${m.side}`).sort());
  }
  return out;
}
