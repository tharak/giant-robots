// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, defenceMap, headingBetween, MANA_TO_SUMMON } from '../sim/rules.js';
import { toOffset, sameHex } from '../core/hex.js';
import { preloadSprites } from './sprites.js';
import { FACTIONS, NATURE } from '../sim/constants.js';
import { fences, featureAt, lootAt } from '../sim/territory.js';
import { selectionMarks, heldPreview, floating } from '../game/session.js';
import { baseLabel } from '../game/text.js';
import { TERRAIN } from '../map/mapgen.js';
import { UnitType, attackOf } from '../sim/tier.js';
import * as c from '../game/colours.js';

/** The emoji for each terrain. */
// Land shows no emoji: the hex is left empty.
const TERRAIN_EMOJI = { [TERRAIN.BELOW_LAND]: '🌊', [TERRAIN.LAND]: '', [TERRAIN.ABOVE_LAND]: '🏔️' };

/** The emoji for each kind of unit, the bases and the rebel included. Every rebel is a ninja. */
const UNIT = {
  [UnitType.BASE]: '🛸',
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
  [UnitType.CHEST]: '💎',
  [UnitType.PRESENT]: '🔹',
  [UnitType.ZOMBIE]: '🧟',
  [UnitType.LADDER_ZOMBIE]: '🪜',
  [UnitType.GHOST]: '👻',
  [UnitType.GRAVE]: '🪦',
  [UnitType.SPAWNER]: '🌀',
  [UnitType.REFUGE]: '⛰️',
};

/** The sprite of each kind of unit that has one (web/assets/sprites); a unit without one shows its emoji. */
/**
 * The units that are ships: they fly level, rendered facing SHIP_HEADINGS ways, 360/SHIP_HEADINGS
 * degrees apart from east towards north (3d/ships/<name>-<k>).
 */
const SHIPS = new Set(['villager', 'pikeman', 'knight', 'hero', 'bandit', 'unique-hero', 'dread-knight']);
const SHIP_HEADINGS = 12;
/** A ship that has not moved yet faces the bottom right, as in the legend. */
const SHIP_START = SHIP_HEADINGS - 1;

// Every ship's every heading, loaded at the start: a held ship turns as the pointer moves.
preloadSprites(['3d/mothership', '3d/mothership-paint']);
preloadSprites([...SHIPS].flatMap((name) => Array.from({ length: SHIP_HEADINGS }, (_, k) => [`3d/ships/${name}-${k}`, ...(name === 'bandit' ? [] : [`3d/ships/${name}-${k}-paint`])]).flat()));

/** Whether `sprite` is a ship a faction flies, painted its colour through `<sprite>-paint` (the rebels' is not). */
export const isPaintedShip = (sprite) => sprite === '3d/mothership' || (Boolean(sprite?.startsWith('3d/ships/')) && !sprite.startsWith('3d/ships/bandit-'));

/** The sprite of the unit drawn as `sprite`, turned to `heading` degrees when it is a ship. */
export function shipSprite(sprite, heading) {
  const name = sprite?.startsWith('3d/') ? sprite.slice(3) : null;
  if (!SHIPS.has(name)) return sprite ?? null;
  const step = 360 / SHIP_HEADINGS;
  const k = heading === null ? SHIP_START : (((Math.round(heading / step)) % SHIP_HEADINGS) + SHIP_HEADINGS) % SHIP_HEADINGS;
  return `3d/ships/${name}-${k}`;
}

// The units' 3D renders (tools/render_units_3d.py), one frame and scale for all: see render.js.
export const UNIT_SPRITE = {
  [UnitType.BASE]: '3d/mothership',
  [UnitType.VILLAGER]: '3d/villager',
  [UnitType.PIKEMAN]: '3d/pikeman',
  [UnitType.KNIGHT]: '3d/knight',
  [UnitType.HERO]: '3d/hero',
  [UnitType.TOWER]: '3d/castle',
  [UnitType.REBEL]: '3d/bandit',
  [UnitType.REBEL_BASE]: '3d/camp',
  [UnitType.UNIQUE_HERO]: '3d/unique-hero',
  [UnitType.DREAD_KNIGHT]: '3d/dread-knight',
  [UnitType.HAUNTED_BASE]: '3d/haunted-town',
  [UnitType.BUNNY]: '3d/rabbit',
  [UnitType.CHEST]: '3d/chest',
  [UnitType.PRESENT]: '3d/present',
  [UnitType.ZOMBIE]: '3d/zombie',
  [UnitType.LADDER_ZOMBIE]: '3d/ladder-zombie',
  [UnitType.GHOST]: '3d/ghost',
  [UnitType.GRAVE]: '3d/grave',
  [UnitType.SPAWNER]: '3d/spawner',
  // A refuge (Konkr's): a knot of rock no unit gets through.
  [UnitType.REFUGE]: '3d/terrain/cluster-3',
};

/** The emoji of the stack: a dagger for each point of attack, a shield for each point of defence. */
export const STAT = { attack: '\u{1F5E1}\u{FE0F}', defense: '\u{1F6E1}\u{FE0F}' };

/** What each emoji and colour of the emoji map stands for, for its legend: an emoji or a colour swatch, and a label. */
export const EMOJI_LEGEND = [
  { swatch: c.FACTION_COLOURS[0], label: 'Your tiles: your provinces, each one outline' },
  ...c.FACTION_COLOURS.slice(1).map((swatch, i) => ({ swatch, label: `Faction ${i + 1} tiles` })),
  { swatch: c.REACH, label: 'A hex one of your units can take this turn' },
  { swatch: c.HIGHLIGHT, label: 'Ring: where the unit you hold (picked up or bought) can go' },
  { swatch: c.FACTION_COLOURS[0], belt: true, label: 'Shield: a dome of small hexagons a ship projects over the hexes it defends, out to the middle of the farthest, one row for each point of its defence, in its side\'s colour. It blinks when it stops a move. Shields never cross: a side\'s shields that meet are one belt round them all, as high as the strongest; two sides\' shields that meet stand against each other. Like fences, shields stay on their side\'s own hexes' },
  { swatch: c.FACTION_ACTED[0], belt: true, label: 'Fence: a darker belt with rounded corners round the hexes a tower, mothership or rebel base defends, as high as the strongest defence in it. It is the shield of everything inside; other owners\' units can\'t step in' },
  { emoji: '', label: 'A dimmed hex: its unit has acted' },
  { emoji: '10+3', label: "Under a mothership: its minerals, and the turn's change" },
  { emoji: '✦4', label: "After a necromancers' mothership's minerals: its mana; at 6 it summons a dread knight (✦✦: its knight is out)" },
  { emoji: '🔷10', label: 'Minerals lying loose: the first unit to stand on the hex picks them up' },
  { emoji: UNIT[UnitType.BASE], sprite: UNIT_SPRITE[UnitType.BASE], label: 'Mothership' },
  { emoji: UNIT[UnitType.VILLAGER], sprite: UNIT_SPRITE[UnitType.VILLAGER], label: 'Villager' },
  { emoji: UNIT[UnitType.PIKEMAN], sprite: UNIT_SPRITE[UnitType.PIKEMAN], label: 'Pikeman' },
  { emoji: UNIT[UnitType.KNIGHT], sprite: UNIT_SPRITE[UnitType.KNIGHT], label: 'Knight' },
  { emoji: UNIT[UnitType.HERO], sprite: UNIT_SPRITE[UnitType.HERO], label: 'Hero' },
  { emoji: UNIT[UnitType.TOWER], sprite: UNIT_SPRITE[UnitType.TOWER], label: 'Tower' },
  { emoji: UNIT[UnitType.ARCHER], sprite: UNIT_SPRITE[UnitType.ARCHER], label: 'Archer' },
  { emoji: UNIT[UnitType.REBEL], sprite: UNIT_SPRITE[UnitType.REBEL], label: 'Rebel' },
  { emoji: UNIT[UnitType.REBEL_BASE], sprite: UNIT_SPRITE[UnitType.REBEL_BASE], label: 'Rebel base' },
  { emoji: UNIT[UnitType.UNIQUE_HERO], sprite: UNIT_SPRITE[UnitType.UNIQUE_HERO], label: 'Unique hero: a gold hero that never rebels and resists zombies' },
  { emoji: UNIT[UnitType.DREAD_KNIGHT], sprite: UNIT_SPRITE[UnitType.DREAD_KNIGHT], label: 'Dread knight: an undead knight that resists zombies' },
  { emoji: UNIT[UnitType.CHEST], sprite: UNIT_SPRITE[UnitType.CHEST], label: 'Big mineral cluster: crystals breaking out of an asteroid; its minerals go to the unit that takes its hex' },
  { emoji: UNIT[UnitType.PRESENT], sprite: UNIT_SPRITE[UnitType.PRESENT], label: 'Small mineral cluster: 10 minerals for the unit that takes its hex' },
  { emoji: UNIT[UnitType.BUNNY], sprite: UNIT_SPRITE[UnitType.BUNNY], label: 'Bunny: flees when a unit comes; caught when cornered, for its 10 minerals' },
  { emoji: UNIT[UnitType.SPAWNER], sprite: UNIT_SPRITE[UnitType.SPAWNER], label: 'Spawner: no unit can take it; it grows a small mineral cluster beside it each round' },
  { emoji: UNIT[UnitType.REFUGE], sprite: UNIT_SPRITE[UnitType.REFUGE], label: 'Refuge: rock no unit can take; its hex makes no minerals' },
  { emoji: '⛏️', sprite: '3d/terrain/mineral-mine', label: 'Mineral mine: its hex makes 8 minerals a turn, not 1. Nothing can be built on it' },
  { emoji: '🛰️', sprite: '3d/terrain/derelict', label: 'Derelict mothership: take its hex and leave it empty, and it is restored as your mothership with its minerals' },
  { swatch: c.NEBULA, nebula: true, label: 'Nebula: its hex makes no minerals, knights can\'t enter, and no fence or mothership protects it' },
  { swatch: c.BELOW_LAND, label: 'Below land: deep blue space; no unit enters' },
  { emoji: '🪨', sprite: '3d/terrain/cluster-1', label: 'Above land: asteroids, outlined in silver; no unit enters' },
  { swatch: c.GRID, label: 'Land no one holds: each hex outlined in violet' },
  { gun: true, label: 'Gun: each unit that attacks carries one, the bigger the stronger its attack' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, sprite, attack, defense, label, owner, rebel, acted, fixed, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `rebel` and `acted` describe the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `held` marks the hex the
 * held unit is drawn on, under the pointer, and `lifted` the hex it was picked up from. `fences` lists the
 * fences (territory.fences) the tile is in, each { id, side, rows }, rows the strongest defence on
 * the fence's hexes: a tile can be in one fence per side.
 * `sprite` names the unit's sprite, drawn in place of the emoji when its file is there.
 * `fixed` marks a unit that can't move (a mothership, a tower): its shield is drawn on its hex.
 * `fenced` marks a unit that fences (a mothership, a tower, a rebel base): its fence is its shield.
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
    put(h, { emoji: TERRAIN_EMOJI[terrain] ?? UNKNOWN, sprite: null, terrain, attack: 0, defense: 0, label: null, owner, rebel: false, acted: false, mark: null, fences: [], feature: featureAt(world, h), loot: lootAt(world, h) });
  }
  for (const u of snapshot(world)) {
    if (faction !== null && u.side !== faction) continue;
    // A necromancers' lair shows its mana after its coins: ✦ and the count, or ✦✦ when its knight is out.
    const mana = world.get(u.entity, 'Mana')?.count;
    const manaMark = mana === undefined ? '' : mana > MANA_TO_SUMMON ? ' ✦✦' : ` ✦${mana}`;
    const label = world.has(u.entity, 'Base')
      ? (mana === undefined ? baseLabel(world, u.entity) : String(u.coins)) + manaMark
      : world.has(u.entity, 'RebelBase') || world.has(u.entity, 'HauntedBase') || (u.side === NATURE && u.coins > 0)
        ? String(u.coins)
        : null;
    const emoji = UNIT[u.tier] ?? UNKNOWN;
    const heading = world.has(u.entity, 'Heading') ? world.get(u.entity, 'Heading').degrees : null;
    // Nature's things (a chest, a spawner) show no shield: they don't fight.
    // A shield that guards a hex a refused move went for blinks (session act): when it began.
    const blink = s.blink?.units.includes(u.entity) ? s.blink.start : null;
    put(u.hex, { emoji, sprite: shipSprite(UNIT_SPRITE[u.tier], heading), side: u.side, attack: u.attack, defense: u.side === NATURE ? 0 : u.defense, range: u.defenseRange, label, rebel: u.side >= FACTIONS, acted: u.acted, fixed: u.canMove.length === 0, fenced: u.fenced, blink });
  }
  fences(world).forEach(({ side, hexes }, i) => {
    // A fence blinks when a fenced unit in it is one of the blinking guards.
    const blink = hexes.map((h) => cells.get(`${h.q},${h.r}`)).find((c) => c?.fenced && c.side === side && c.blink)?.blink ?? null;
    for (const h of hexes) {
      const cell = cells.get(`${h.q},${h.r}`);
      if (cell) cell.fences = [...cell.fences, { id: i, side, blink }];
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
  // A unit picked up (clicked or dragged) or being bought floats under the pointer (drawEmojiMap
  // places it), facing from where it was picked up towards the hovered hex; its own hex is faded.
  const afloat = faction === null ? floating(s) : null;
  let floater = null;
  if (afloat) {
    if (afloat.from && cells.has(`${afloat.from.q},${afloat.from.r}`)) put(afloat.from, { lifted: true });
    const own = afloat.unit !== null ? (world.get(afloat.unit, 'Heading')?.degrees ?? null) : null;
    const heading = afloat.from && s.hover && !sameHex(afloat.from, s.hover) ? headingBetween(afloat.from, s.hover) : own;
    floater = { emoji: UNIT[afloat.tier] ?? UNKNOWN, sprite: shipSprite(UNIT_SPRITE[afloat.tier], heading), side, attack: attackOf(afloat.tier), held: true };
  }
  // A unit picked by hovering is drawn on the hovered hex it would go to, and faded on its own.
  const preview = faction === null ? heldPreview(s) : null;
  if (preview && cells.has(`${preview.at.q},${preview.at.r}`)) {
    if (preview.from && cells.has(`${preview.from.q},${preview.from.r}`)) put(preview.from, { lifted: true });
    // It faces from where it was picked up towards the hovered hex.
    const heading = preview.from ? headingBetween(preview.from, preview.at) : null;
    put(preview.at, { emoji: UNIT[preview.tier] ?? UNKNOWN, sprite: shipSprite(UNIT_SPRITE[preview.tier], heading), side: s.world.resource('Turn').side, attack: attackOf(preview.tier), held: true });
  }
  // The shields of the defended tiles: a tile keeps its terrain emoji and shows its defence.
  for (const { hex, count } of defenceMap(world)) {
    const cell = cells.get(`${hex.q},${hex.r}`);
    if (cell) cell.defense = count;
  }
  // A fence's belt stands as many rows high as the strongest defence on its hexes.
  const fenceRows = new Map();
  for (const cell of cells.values()) {
    for (const f of cell.fences ?? []) fenceRows.set(f.id, Math.max(fenceRows.get(f.id) ?? 1, cell.defense ?? 0));
  }
  for (const cell of cells.values()) {
    if (cell.fences?.length) cell.fences = cell.fences.map((f) => ({ ...f, rows: fenceRows.get(f.id) }));
  }
  return { ...layout([...cells.values()]), floating: floater };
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
