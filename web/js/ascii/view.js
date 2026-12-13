// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, defenceMap } from '../sim/rules.js';
import { toOffset } from '../core/hex.js';
import { FACTIONS } from '../sim/constants.js';
import { fences } from '../sim/territory.js';
import { selectionMarks, heldPreview } from '../game/session.js';
import { baseLabel } from '../game/text.js';
import { TERRAIN } from '../map/mapgen.js';
import { UnitType, attackOf } from '../sim/tier.js';
import * as c from '../game/colours.js';

/** The emoji for each terrain. */
// Land shows no emoji: the hex is left empty.
const TERRAIN_EMOJI = { [TERRAIN.WATER]: '🌊', [TERRAIN.LAND]: '', [TERRAIN.MOUNTAIN]: '🏔️' };

/** The emoji for each kind of unit, the bases and the rebel included. Every rebel is a ninja. */
const UNIT = {
  [UnitType.BASE]: '🏠',
  [UnitType.VILLAGER]: '👨',
  [UnitType.PIKEMAN]: '\u{1F9D1}\u{200D}\u{1F33E}',
  [UnitType.KNIGHT]: '💂',
  [UnitType.HERO]: '🧙',
  [UnitType.TOWER]: '🏰',
  [UnitType.ARCHER]: '\u{1F9D1}\u{200D}\u{1F3A4}',
  [UnitType.REBEL]: '🥷',
  [UnitType.REBEL_BASE]: '\u{1F3DA}\u{FE0F}',
  [UnitType.UNIQUE_HERO]: '🤴',
  [UnitType.DREAD_KNIGHT]: '🦹',
  [UnitType.HAUNTED_BASE]: '🏯',
  [UnitType.BUNNY]: '🐇',
  [UnitType.CHEST]: '🧰',
  [UnitType.PRESENT]: '🎁',
  [UnitType.ZOMBIE]: '🧟',
  [UnitType.LADDER_ZOMBIE]: '🪜',
  [UnitType.GHOST]: '👻',
  [UnitType.GRAVE]: '🪦',
  [UnitType.SPAWNER]: '🌀',
  [UnitType.REFUGE]: '⛰️',
};

/** The picture of each kind of unit that has one, drawn in place of its emoji. */
const ART = (name) => new URL(`../../assets/units/${name}.png`, import.meta.url).href;
export const UNIT_IMAGE = {
  [UnitType.BASE]: ART('town'),
  [UnitType.VILLAGER]: ART('villager'),
  [UnitType.PIKEMAN]: ART('pikeman'),
  [UnitType.KNIGHT]: ART('knight'),
  [UnitType.HERO]: ART('hero'),
  [UnitType.TOWER]: ART('castle'),
  [UnitType.REBEL]: ART('bandit'),
  [UnitType.REBEL_BASE]: ART('bandit-camp'),
  [UnitType.UNIQUE_HERO]: ART('unique-hero'),
};

/** The atlas sprite of each kind of unit that has one; it is drawn before the image and the emoji. */
export const UNIT_SPRITE = {
  [UnitType.BASE]: 'pawns/town-1',
  [UnitType.VILLAGER]: 'pawns/villager',
  [UnitType.PIKEMAN]: 'pawns/pikeman',
  [UnitType.KNIGHT]: 'pawns/knight',
  [UnitType.HERO]: 'pawns/hero',
  [UnitType.TOWER]: 'pawns/castle',
  [UnitType.REBEL]: 'pawns/bandit',
  [UnitType.REBEL_BASE]: 'pawns/camp',
  [UnitType.UNIQUE_HERO]: 'pawns/unique-hero',
  [UnitType.DREAD_KNIGHT]: 'pawns/dread-knight',
  [UnitType.HAUNTED_BASE]: 'pawns/haunted-town',
  [UnitType.BUNNY]: 'pawns/rabbit',
  [UnitType.CHEST]: 'pawns/chest',
  [UnitType.PRESENT]: 'pawns/present',
  [UnitType.ZOMBIE]: 'pawns/zombie',
  [UnitType.LADDER_ZOMBIE]: 'pawns/ladder-zombie',
  [UnitType.GHOST]: 'pawns/ghost',
  [UnitType.GRAVE]: 'pawns/grave',
  [UnitType.SPAWNER]: 'pawns/spawner',
};

/** The emoji of the stack: a dagger for each point of attack, a shield for each point of defence. */
export const STAT = { attack: '\u{1F5E1}\u{FE0F}', defense: '\u{1F6E1}\u{FE0F}' };

/** What each emoji and colour of the emoji map stands for, for its legend: an emoji or a colour swatch, and a label. */
export const EMOJI_LEGEND = [
  { swatch: c.FACTION_COLOURS[0], label: 'Your tiles' },
  ...c.FACTION_COLOURS.slice(1).map((swatch, i) => ({ swatch, label: `Faction ${i + 1} tiles` })),
  { swatch: c.REBEL, label: 'A rebel or rebel base stands here' },
  { swatch: c.REACH, label: 'A hex one of your units can take this turn' },
  { swatch: c.HIGHLIGHT, label: 'Ring: where the unit you hold (picked up or bought) can go' },
  { swatch: c.FENCE, label: 'Fence: the line around the hexes a tower, base or rebel base defends. Other owners\' units can\'t step in' },
  { emoji: '', label: 'A dimmed hex: its unit has acted' },
  { emoji: '10+3', label: "Under a base: its coins, and the turn's change" },
  { emoji: UNIT[UnitType.BASE], image: UNIT_IMAGE[UnitType.BASE], sprite: UNIT_SPRITE[UnitType.BASE], label: 'Base' },
  { emoji: UNIT[UnitType.VILLAGER], image: UNIT_IMAGE[UnitType.VILLAGER], sprite: UNIT_SPRITE[UnitType.VILLAGER], label: 'Villager' },
  { emoji: UNIT[UnitType.PIKEMAN], image: UNIT_IMAGE[UnitType.PIKEMAN], sprite: UNIT_SPRITE[UnitType.PIKEMAN], label: 'Pikeman' },
  { emoji: UNIT[UnitType.KNIGHT], image: UNIT_IMAGE[UnitType.KNIGHT], sprite: UNIT_SPRITE[UnitType.KNIGHT], label: 'Knight' },
  { emoji: UNIT[UnitType.HERO], image: UNIT_IMAGE[UnitType.HERO], sprite: UNIT_SPRITE[UnitType.HERO], label: 'Hero' },
  { emoji: UNIT[UnitType.TOWER], image: UNIT_IMAGE[UnitType.TOWER], sprite: UNIT_SPRITE[UnitType.TOWER], label: 'Tower' },
  { emoji: UNIT[UnitType.ARCHER], image: UNIT_IMAGE[UnitType.ARCHER], sprite: UNIT_SPRITE[UnitType.ARCHER], label: 'Archer' },
  { emoji: UNIT[UnitType.REBEL], image: UNIT_IMAGE[UnitType.REBEL], sprite: UNIT_SPRITE[UnitType.REBEL], label: 'Rebel' },
  { emoji: UNIT[UnitType.REBEL_BASE], image: UNIT_IMAGE[UnitType.REBEL_BASE], sprite: UNIT_SPRITE[UnitType.REBEL_BASE], label: 'Rebel base' },
  { swatch: c.WATER, label: 'Water: 🌊 on blue' },
  { swatch: c.MOUNTAIN, label: 'Mountain: 🏔️ on brown' },
  { emoji: '', label: 'Land: no emoji' },
  { emoji: STAT.attack, label: 'Attack: one dagger for each point' },
  { emoji: STAT.defense, label: 'Defence: one shield for each point' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, image, sprite, attack, defense, label, owner, rebel, acted, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `rebel` and `acted` describe the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `held` marks the hex the
 * held unit is drawn on, under the pointer, and `lifted` the hex it was picked up from. `fences` lists the
 * indexes of the fences (territory.fences) the tile is in: a tile can be in one fence per side.
 * `sprite` names the unit's sprite in the atlas and `image` is the URL of its picture; the first
 * there is is drawn in place of the emoji.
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
    const terrain = world.get(id, 'TileTerrain').terrain;
    put(h, { emoji: TERRAIN_EMOJI[terrain] ?? UNKNOWN, image: null, sprite: null, terrain, attack: 0, defense: 0, label: null, owner, rebel: false, acted: false, mark: null, fences: [] });
  }
  for (const u of snapshot(world)) {
    if (faction !== null && u.side !== faction) continue;
    const label = world.has(u.entity, 'Base')
      ? baseLabel(world, u.entity)
      : world.has(u.entity, 'RebelBase') || world.has(u.entity, 'HauntedBase')
        ? String(u.coins)
        : null;
    const emoji = UNIT[u.tier] ?? UNKNOWN;
    put(u.hex, { emoji, image: UNIT_IMAGE[u.tier] ?? null, sprite: UNIT_SPRITE[u.tier] ?? null, attack: u.attack, defense: u.defense, label, rebel: u.side >= FACTIONS, acted: u.acted });
  }
  fences(world).forEach(({ hexes }, i) => {
    for (const h of hexes) {
      const cell = cells.get(`${h.q},${h.r}`);
      if (cell) cell.fences = [...cell.fences, i];
    }
  });
  const marks = selectionMarks(s);
  // The reach skips the playing side's own hexes: it marks only where the unit would take ground.
  const side = world.resource('Turn').side;
  for (const h of marks.reach) {
    const cell = cells.get(`${h.q},${h.r}`);
    if (cell && cell.owner !== side) put(h, { mark: 'reach' });
  }
  for (const h of marks.rings) if (cells.has(`${h.q},${h.r}`)) put(h, { mark: 'ring' });
  // The held unit follows the pointer: it is drawn on the hovered hex it would go to, and faded
  // on the hex it was picked up from (a bought unit has none).
  const preview = faction === null ? heldPreview(s) : null;
  if (preview && cells.has(`${preview.at.q},${preview.at.r}`)) {
    if (preview.from && cells.has(`${preview.from.q},${preview.from.r}`)) put(preview.from, { lifted: true });
    put(preview.at, { emoji: UNIT[preview.tier] ?? UNKNOWN, image: UNIT_IMAGE[preview.tier] ?? null, sprite: UNIT_SPRITE[preview.tier] ?? null, attack: attackOf(preview.tier), held: true });
  }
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
