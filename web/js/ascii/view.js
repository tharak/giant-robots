// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// only, so it shows whatever the model holds at the time. It draws one faction: that faction's
// base, its units by kind, and the terrain under them. This module works out where each emoji
// goes; the app draws the hexes.

import { snapshot } from '../sim/rules.js';
import { attackOf, defenseOf } from '../sim/tier.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';

/** The emoji for the ground at each level. */
// Land shows no emoji: the hex is left empty.
const TERRAIN = { [WATER_LEVEL]: '🌊', [LAND_LEVEL]: '', [FOREST_LEVEL]: '🏔️' };

/** The emoji for each kind of unit, and for the base. */
const UNIT = {
  base: '🏠',
  villager: '👨',
  pikeman: '\u{1F9D1}\u{200D}\u{1F33E}',
  knight: '💂',
  hero: '🧙',
  tower: '🏰',
  archer: '🥷',
};

/** The emoji of the stack: a dagger for each point of attack, a shield for each point of defence. */
export const STAT = { attack: '\u{1F5E1}\u{FE0F}', defense: '\u{1F6E1}\u{FE0F}' };

/** What each emoji of the emoji map stands for, for its legend: the emoji and a label. */
export const EMOJI_LEGEND = [
  { emoji: UNIT.base, label: 'Base' },
  { emoji: UNIT.villager, label: 'Villager' },
  { emoji: UNIT.pikeman, label: 'Pikeman' },
  { emoji: UNIT.knight, label: 'Knight' },
  { emoji: UNIT.hero, label: 'Hero' },
  { emoji: UNIT.tower, label: 'Tower' },
  { emoji: UNIT.archer, label: 'Archer' },
  { emoji: TERRAIN[WATER_LEVEL], label: 'Water (level -1)' },
  { emoji: TERRAIN[FOREST_LEVEL], label: 'Mountain (level 1)' },
  { emoji: '', label: 'Land (level 0): no emoji' },
  { emoji: STAT.attack, label: 'Attack: one dagger for each point' },
  { emoji: STAT.defense, label: 'Defence: one shield for each point' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map for `faction` in the session `s`. Each cell is { h, col, row, odd, emoji, attack, defense }: `h` is
 * its hex, and `col` and
 * `row` count from the top left of the map, and `odd` says the row is shifted half a hex (odd-r).
 * `key` lists the emoji that stand for each kind of hex.
 */
export function emojiHexes(s, faction) {
  const world = s.world;
  const cells = new Map();
  const put = (h, emoji, tier = null) => cells.set(`${h.q},${h.r}`, {
    h,
    emoji,
    attack: tier ? attackOf(tier) : 0,
    defense: tier ? defenseOf(tier) : 0,
  });
  for (const id of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(id, 'HexPos').hex;
    put(h, TERRAIN[world.get(id, 'TileTerrain').level] ?? UNKNOWN);
  }
  for (const id of world.query('HexPos', 'Town', 'Owner')) {
    if (world.get(id, 'Owner').owner === faction) put(world.get(id, 'HexPos').hex, UNIT.base, 'base');
  }
  for (const u of snapshot(world)) {
    if (u.side === faction) put(u.hex, UNIT[u.tier] ?? UNKNOWN, u.tier);
  }
  return layout([...cells.values()]);
}

/** The emoji of the key, under the map: the base and the units, the water and the mountains, then the stack. */
export const KEY = [
  Object.values(UNIT).join(' '),
  [TERRAIN[WATER_LEVEL], TERRAIN[FOREST_LEVEL]].join(' '),
  [STAT.attack, STAT.defense].join(' '),
];

/** Places each cell on the odd-r grid: a row's hexes start at its column, odd rows shifted half a hex. */
function layout(cells) {
  if (cells.length === 0) return { cells: [], cols: 0, rows: 0, odd: false };
  const col = ({ h }) => h.q + (h.r - (h.r & 1)) / 2;
  const minC = Math.min(...cells.map(col));
  const maxC = Math.max(...cells.map(col));
  const minR = Math.min(...cells.map(({ h }) => h.r));
  const maxR = Math.max(...cells.map(({ h }) => h.r));
  // The canvas has y pointing up, so the highest row is drawn first to match it.
  const out = cells.map(({ h, emoji, attack, defense }) => ({
    h,
    col: col({ h }) - minC,
    row: maxR - h.r,
    odd: (h.r & 1) === 1,
    emoji,
    attack,
    defense,
  }));
  return { cells: out, cols: maxC - minC + 1, rows: maxR - minR + 1, odd: out.some((c) => c.odd) };
}
