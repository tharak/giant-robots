// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, defenceMap } from '../sim/rules.js';
import { toOffset } from '../core/hex.js';
import { REBELS } from '../sim/constants.js';
import { REBEL_BASE } from '../sim/tier.js';
import { fences } from '../sim/territory.js';
import { selectionMarks } from '../game/session.js';
import { baseLabel } from '../game/text.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';
import * as c from '../game/colours.js';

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
  archer: '\u{1F9D1}\u{200D}\u{1F3A4}',
};

/** Every rebel is a ninja, whatever unit it was; a rebel base is a derelict house. */
const REBEL_UNIT = '🥷';
const REBEL_BASE_EMOJI = '\u{1F3DA}\u{FE0F}';

/** The emoji of the stack: a dagger for each point of attack, a shield for each point of defence. */
export const STAT = { attack: '\u{1F5E1}\u{FE0F}', defense: '\u{1F6E1}\u{FE0F}' };

/** What each emoji and colour of the emoji map stands for, for its legend: an emoji or a colour swatch, and a label. */
export const EMOJI_LEGEND = [
  { swatch: c.FACTION_COLOURS[0], label: 'Your tiles' },
  { swatch: c.FACTION_COLOURS[1], label: 'Faction 1 tiles' },
  { swatch: c.FACTION_COLOURS[2], label: 'Faction 2 tiles' },
  { swatch: c.REBEL, label: 'A rebel or rebel base stands here' },
  { swatch: c.REACH, label: 'Where the selected unit can go' },
  { swatch: c.HIGHLIGHT, label: 'Ring: the selection, or where a bought unit can go' },
  { swatch: c.FENCE, label: 'Fence: the line around the hexes a tower, base or rebel base defends. Other owners\' units can\'t step in' },
  { emoji: '', label: 'A dimmed hex: its unit has acted' },
  { emoji: '10+3', label: "Under a base: its coins, and the turn's change" },
  { emoji: UNIT.base, label: 'Base' },
  { emoji: UNIT.villager, label: 'Villager' },
  { emoji: UNIT.pikeman, label: 'Pikeman' },
  { emoji: UNIT.knight, label: 'Knight' },
  { emoji: UNIT.hero, label: 'Hero' },
  { emoji: UNIT.tower, label: 'Tower' },
  { emoji: UNIT.archer, label: 'Archer' },
  { emoji: REBEL_UNIT, label: 'Rebel' },
  { emoji: REBEL_BASE_EMOJI, label: 'Rebel base' },
  { emoji: TERRAIN[WATER_LEVEL], label: 'Water (level -1)' },
  { emoji: TERRAIN[FOREST_LEVEL], label: 'Mountain (level 1)' },
  { emoji: '', label: 'Land (level 0): no emoji' },
  { emoji: STAT.attack, label: 'Attack: one dagger for each point' },
  { emoji: STAT.defense, label: 'Defence: one shield for each point' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, attack, defense, label, owner, rebel, acted, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `rebel` and `acted` describe the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `fences` lists the
 * indexes of the fences (territory.fences) the tile is in: a tile can be in one fence per side.
 * The legend of the emoji view is in EMOJI_LEGEND.
 */
export function emojiHexes(s, faction = null) {
  const world = s.world;
  const cells = new Map();
  const put = (h, fields) => {
    const k = `${h.q},${h.r}`;
    cells.set(k, { ...cells.get(k), h, ...fields });
  };
  for (const id of world.query('HexPos', 'TileTerrain', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    put(h, { emoji: TERRAIN[world.get(id, 'TileTerrain').level] ?? UNKNOWN, attack: 0, defense: 0, label: null, owner, rebel: false, acted: false, mark: null, fences: [] });
    if (world.has(id, 'RebelBase')) put(h, { emoji: REBEL_BASE_EMOJI, attack: REBEL_BASE.attack, defense: REBEL_BASE.defense, label: String(world.get(id, 'RebelBase').coins), rebel: true });
  }
  for (const u of snapshot(world)) {
    if (faction !== null && u.side !== faction) continue;
    const label = world.has(u.entity, 'Base') ? baseLabel(world, u.entity) : null;
    const emoji = u.side === REBELS ? REBEL_UNIT : UNIT[u.tier] ?? UNKNOWN;
    put(u.hex, { emoji, attack: u.attack, defense: u.defense, label, rebel: u.side === REBELS, acted: u.acted });
  }
  fences(world).forEach(({ hexes }, i) => {
    for (const h of hexes) {
      const cell = cells.get(`${h.q},${h.r}`);
      if (cell) cell.fences = [...cell.fences, i];
    }
  });
  const marks = selectionMarks(s);
  for (const h of marks.reach) if (cells.has(`${h.q},${h.r}`)) put(h, { mark: 'reach' });
  for (const h of marks.rings) if (cells.has(`${h.q},${h.r}`)) put(h, { mark: 'ring' });
  // The shields of the defended tiles: a tile keeps its terrain emoji and shows its defence.
  for (const { hex, count } of defenceMap(world)) {
    const cell = cells.get(`${hex.q},${hex.r}`);
    if (cell) cell.defense = count;
  }
  return layout([...cells.values()]);
}

/** Places each cell on the odd-r grid: a row's hexes start at its column, odd rows shifted half a hex. */
function layout(cells) {
  if (cells.length === 0) return { cells: [], cols: 0, rows: 0, odd: false };
  const col = ({ h }) => toOffset(h).col;
  const minC = Math.min(...cells.map(col));
  const maxC = Math.max(...cells.map(col));
  const minR = Math.min(...cells.map(({ h }) => h.r));
  const maxR = Math.max(...cells.map(({ h }) => h.r));
  // The world's y points up, so the highest row is drawn first.
  const out = cells.map((c) => ({
    ...c,
    col: col(c) - minC,
    row: maxR - c.h.r,
    odd: (c.h.r & 1) === 1,
  }));
  return { cells: out, cols: maxC - minC + 1, rows: maxR - minR + 1, odd: out.some((c) => c.odd) };
}
