// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, defenceMap, headingBetween, MANA_TO_SUMMON } from '../sim/rules.js';
import { toOffset, sameHex, distance, key } from '../core/hex.js';
import { shadowHexes } from '../sim/vision.js';
import { preloadSprites } from './sprites.js';
import { FACTIONS, NATURE } from '../sim/constants.js';
import { featureAt, lootAt } from '../sim/territory.js';
import { selectionMarks, heldPreview, floating, sight, watchers } from '../game/session.js';
import { planning } from '../sim/orders.js';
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
 * degrees apart from east towards north. A faction's ship carries one gun for each point of its
 * attack, drawn with as many as it has (3d/ships/<name>-g<guns>-<k>, SHIP_GUNS); the rebels'
 * carries alien eyes instead (3d/ships/bandit-<k>).
 */
const SHIPS = new Set(['bandit', 'dread-knight']);
/**
 * The units that are robots (tools/cut_robots.py): drawn standing, facing left (3d/robots/<name>-l)
 * or right (-r), the way they last moved; the plain name faces right. Their glow is painted
 * their faction's colour through <sprite>-paint, as a ship's hull is.
 */
const ROBOTS = new Set(['villager', 'pikeman', 'knight', 'hero', 'unique-hero']);
/** The gun counts each faction's ship is rendered with (tools/render_units_3d.py GUNS): [fewest, most]. */
const SHIP_GUNS = { villager: [1, 6], pikeman: [2, 6], knight: [3, 6], hero: [4, 6], 'unique-hero': [4, 4], 'dread-knight': [3, 3] };
const SHIP_HEADINGS = 12;
/** A ship that has not moved yet faces the bottom right, as in the legend. */
const SHIP_START = SHIP_HEADINGS - 1;

// Every ship's every heading with its tier's guns, loaded at the start: a held ship turns as the
// pointer moves.
preloadSprites(['3d/mothership', '3d/mothership-paint']);
preloadSprites([...ROBOTS].flatMap((name) => [`3d/robots/${name}`, ...['l', 'r'].flatMap((side) => [`3d/robots/${name}-${side}`, `3d/robots/${name}-${side}-paint`])]));
preloadSprites([...SHIPS].flatMap((name) => Array.from({ length: SHIP_HEADINGS }, (_, k) => {
  const ship = name in SHIP_GUNS ? `3d/ships/${name}-g${SHIP_GUNS[name][0]}-${k}` : `3d/ships/${name}-${k}`;
  return name in SHIP_GUNS ? [ship, `${ship}-paint`] : [ship];
}).flat()));

/** Whether `sprite` is a ship a faction flies, painted its colour through `<sprite>-paint` (the rebels' is not). */
export const isPaintedShip = (sprite) => sprite === '3d/mothership' || Boolean(sprite?.startsWith('3d/robots/')) || (Boolean(sprite?.startsWith('3d/ships/')) && !sprite.startsWith('3d/ships/bandit-'));

/**
 * The sprite of the unit drawn as `sprite`, turned to `heading` degrees when it is a ship, with
 * `guns` guns (its attack) when it is a faction's ship; the fewest its kind has when not given.
 */
export function shipSprite(sprite, heading, guns = null) {
  const name = sprite?.startsWith('3d/') ? sprite.slice(3) : null;
  // A robot faces left when it heads anywhere left of straight up or down; right otherwise.
  const robot = sprite?.startsWith('3d/robots/') ? sprite.slice('3d/robots/'.length) : null;
  if (ROBOTS.has(robot)) return `${sprite}-${heading !== null && Math.cos((heading * Math.PI) / 180) < -1e-9 ? 'l' : 'r'}`;
  if (!SHIPS.has(name)) return sprite ?? null;
  const step = 360 / SHIP_HEADINGS;
  const k = heading === null ? SHIP_START : (((Math.round(heading / step)) % SHIP_HEADINGS) + SHIP_HEADINGS) % SHIP_HEADINGS;
  const range = SHIP_GUNS[name];
  if (!range) return `3d/ships/${name}-${k}`;
  const n = Math.min(range[1], Math.max(range[0], guns ?? range[0]));
  return `3d/ships/${name}-g${n}-${k}`;
}

/** The attack of the unit `hold` (session.held): its own, or its tier's when it is being bought. */
function heldAttack(world, hold) {
  return hold.unit !== null && hold.unit !== undefined && world.has(hold.unit, 'Attack') ? world.get(hold.unit, 'Attack').value : attackOf(hold.tier);
}

// The units' 3D renders (tools/render_units_3d.py), one frame and scale for all: see render.js.
export const UNIT_SPRITE = {
  [UnitType.BASE]: '3d/mothership',
  [UnitType.VILLAGER]: '3d/robots/villager',
  [UnitType.PIKEMAN]: '3d/robots/pikeman',
  [UnitType.KNIGHT]: '3d/robots/knight',
  [UnitType.HERO]: '3d/robots/hero',
  [UnitType.TOWER]: '3d/castle',
  [UnitType.REBEL]: '3d/bandit',
  [UnitType.REBEL_BASE]: '3d/camp',
  [UnitType.UNIQUE_HERO]: '3d/robots/unique-hero',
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
  { swatch: c.FACTION_COLOURS[0], belt: true, label: 'Shield: belts of small hexagons round the hexes a unit defends, its side\'s own within its defence range, in its side\'s colour: one belt for each point of its defence, the first at the hexes\' rim, each next one a ring further in. A weaker shield merges with the stronger ones it meets, its rings going round them too, and each stronger one has its own rings closed round its hexes; as strong ones that meet share their rings. Or flat (B), a honeycomb of small hexes along the shield\'s border, a row of them for each point. It blinks when it stops a move. Rebels have none' },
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
  { emoji: '', label: 'Guns: a ship carries one for each point of its attack' },
  { emoji: '', label: 'Eyes: a rebel or an alien has one for each point of its attack, and is bigger for each point of its defence' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, sprite, attack, defense, shield, range, label, owner, rebel, acted, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `rebel` and `acted` describe the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `held` marks the hex the
 * held unit is drawn on, under the pointer, and `lifted` the hex it was picked up from.
 * `sprite` names the unit's sprite, drawn in place of the emoji when its file is there.
 * `shield` is the unit's shield, `range` how many hexes round it it reaches: its defence, for a
 * faction's unit; the rebels and nature have none. `fenced` marks a unit that fences (a
 * mothership, a tower), whose shield leaves out nebulas.
 * `fog` marks a hex out of sight (session.js sight): a hex in shadow none of yours sees; its terrain
 * shows, not what stands on it. `shadow` marks a hex in the shadow of above-land terrain. On a contested hex (two factions' units sharing it, rules.js clash) `also` is the second
 * unit, drawn beside the first, and `contested` lists both sides.
 * The legend of the emoji view is in EMOJI_LEGEND.
 */
export function emojiHexes(s, faction = null) {
  const world = s.world;
  const seen = sight(s);
  const visible = (h) => seen === null || seen.has(`${h.q},${h.r}`);
  // The hexes above-land terrain casts its shadow over (sim/vision.js): drawn darker.
  const shadow = shadowHexes(world);
  const ours = seen === null || !s.game ? [] : watchers(s);
  const cells = new Map();
  const put = (h, fields) => {
    const k = `${h.q},${h.r}`;
    cells.set(k, { ...cells.get(k), h, ...fields });
  };
  for (const id of world.query('HexPos', 'TileTerrain', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    const terrain = world.get(id, 'TileTerrain').terrain;
    const fog = !visible(h);
    // Under the fog only the ground shows (its terrain and its fixed features: mines, derelicts,
    // nebulas): not who holds the hex, nor what lies or stands on it.
    put(h, { emoji: TERRAIN_EMOJI[terrain] ?? UNKNOWN, sprite: null, terrain, attack: 0, defense: 0, label: null, owner: fog ? null : owner, rebel: false, acted: false, mark: null, feature: featureAt(world, h), loot: fog ? 0 : lootAt(world, h), fog, shadow: shadow.has(key(h)) });
  }
  /** What drawing the unit `u` of world `w` puts on its hex. */
  const unitFields = (w, u) => {
    // A necromancers' lair shows its mana after its coins: ✦ and the count, or ✦✦ when its knight is out.
    const mana = w.get(u.entity, 'Mana')?.count;
    const manaMark = mana === undefined ? '' : mana > MANA_TO_SUMMON ? ' ✦✦' : ` ✦${mana}`;
    const label = w.has(u.entity, 'Base')
      ? (mana === undefined ? baseLabel(w, u.entity) : String(u.coins)) + manaMark
      : w.has(u.entity, 'RebelBase') || w.has(u.entity, 'HauntedBase') || (u.side === NATURE && u.coins > 0)
        ? String(u.coins)
        : null;
    const emoji = UNIT[u.tier] ?? UNKNOWN;
    const heading = w.has(u.entity, 'Heading') ? w.get(u.entity, 'Heading').degrees : null;
    // Nature's things (a chest, a spawner) show no shield: they don't fight.
    // A shield that guards a hex a refused move went for blinks (session act): when it began.
    const blink = s.blink?.units.includes(u.entity) ? s.blink.start : null;
    return { entity: u.entity, emoji, sprite: shipSprite(UNIT_SPRITE[u.tier], heading, u.attack), side: u.side, attack: u.attack, defense: u.side === NATURE ? 0 : u.defense, shield: u.side < FACTIONS ? u.defense : 0, range: u.defenseRange, fenced: u.fenced, label, rebel: u.side >= FACTIONS, acted: u.acted, blink, rank: u.rank ?? 0, hp: u.hp, maxHp: u.maxHp };
  };
  // While a player plans, their units are drawn where they really are (the game), and where a
  // plan sends one (a move, a buy, a merge) a placeholder shows, as a dragged unit leaves one: the
  // move phase then shows the unit going there.
  const planView = Boolean(s.game) && world !== s.game && planning(s.game);
  const drawn = planView
    ? [
        ...snapshot(world).filter((u) => !ours.includes(u.side)).map((u) => ({ w: world, u })),
        ...snapshot(s.game).filter((u) => ours.includes(u.side)).map((u) => ({ w: s.game, u })),
      ]
    : snapshot(world).map((u) => ({ w: world, u }));
  const ourUnits = seen === null || !s.game ? [] : snapshot(s.game).filter((m) => ours.includes(m.side));
  for (const { w, u } of drawn) {
    if (faction !== null && u.side !== faction) continue;
    // A unit hidden by the fog is not drawn, but your own always is. A Cloaked unit shows only
    // beside one of yours (sim/perks.js).
    if (!visible(u.hex) && !ours.includes(u.side)) continue;
    if (seen !== null && !ours.includes(u.side) && u.perks?.includes('cloak') && !ourUnits.some((m) => distance(m.hex, u.hex) <= 1)) continue;
    const fields = unitFields(w, u);
    // A second faction on the hex: the two share it, contested, and both show.
    const first = cells.get(`${u.hex.q},${u.hex.r}`);
    if (first?.side !== undefined && first.side < FACTIONS && u.side < FACTIONS && first.side !== u.side) put(u.hex, { also: fields, contested: [first.side, u.side] });
    else put(u.hex, fields);
  }
  // The path of each move planned this round: where it jumps, where it walks, and whether it
  // crosses an earlier one of its faction (so its unit will be held back).
  const paths = [];
  if (s.game && planning(s.game) && seen !== null) {
    for (const side of ours) {
      for (const o of s.game.resource('Orders')?.[side] ?? []) {
        if (o.type !== 'Move' || !o.path?.length || !o.from) continue;
        paths.push({ points: [o.from, ...o.path], jump: Boolean(o.jump), warn: Boolean(o.crosses), side });
      }
    }
  }
  if (planView) {
    const real = new Map(snapshot(s.game).map((u) => [u.entity, u]));
    for (const u of snapshot(world)) {
      if (!ours.includes(u.side) || (faction !== null && u.side !== faction)) continue;
      const was = real.get(u.entity);
      if (was && sameHex(was.hex, u.hex) && was.tier === u.tier) continue;
      // A hex where one of your units really stands keeps it: the placeholder goes on free hexes.
      if (cells.get(`${u.hex.q},${u.hex.r}`)?.side !== undefined) continue;
      put(u.hex, { ...unitFields(world, u), lifted: true, planned: true });
    }
  }
  const marks = selectionMarks(s);
  // The reach skips the playing side's own hexes: it marks only where the unit would take ground.
  const side = s.me ?? 0;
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
    const attack = heldAttack(world, afloat);
    floater = { emoji: UNIT[afloat.tier] ?? UNKNOWN, sprite: shipSprite(UNIT_SPRITE[afloat.tier], heading, attack), side: heldSide(world, afloat, side), attack, held: true };
  }
  // A unit picked by hovering is drawn on the hovered hex it would go to, and faded on its own.
  const preview = faction === null ? heldPreview(s) : null;
  if (preview && cells.has(`${preview.at.q},${preview.at.r}`)) {
    if (preview.from && cells.has(`${preview.from.q},${preview.from.r}`)) put(preview.from, { lifted: true });
    // It faces from where it was picked up towards the hovered hex.
    const heading = preview.from ? headingBetween(preview.from, preview.at) : null;
    const attack = heldAttack(world, preview);
    put(preview.at, { emoji: UNIT[preview.tier] ?? UNKNOWN, sprite: shipSprite(UNIT_SPRITE[preview.tier], heading, attack), side: heldSide(world, preview, side), attack, held: true });
  }
  // A unit that just jumped inside its province (a hyperjump) flashes in, and its old hex flashes out.
  for (const e of s.lastEvents ?? []) {
    if (e.type !== 'Jumped') continue;
    if (cells.has(`${e.to.q},${e.to.r}`) && visible(e.to)) put(e.to, { jumped: true });
    if (cells.has(`${e.from.q},${e.from.r}`) && visible(e.from)) put(e.from, { jumpedFrom: true });
  }
  // A unit that just walked glides along its path, hex centre to hex centre, rather than appearing
  // on its new hex (render.js): from where it stood, or from where it jumped to. Only a walk seen
  // all the way is shown so: one that went through the fog gives nothing away.
  for (const e of s.lastEvents ?? []) {
    if ((e.type !== 'Moved' && e.type !== 'Stopped') || !e.path?.length || !e.from) continue;
    const end = e.path.findIndex((h) => h.q === e.to.q && h.r === e.to.r);
    if (end < 0) continue;
    const walked = e.jump ? e.path.slice(0, end + 1) : [e.from, ...e.path.slice(0, end + 1)];
    if (walked.length < 2 || !walked.every((h) => visible(h) && cells.has(`${h.q},${h.r}`))) continue;
    const cell = cells.get(`${e.to.q},${e.to.r}`);
    cell.glides = [...(cell.glides ?? []), { unit: e.unit, points: walked, event: e }];
  }
  // Between the attack and the damage phase, every unit shot at is marked with how many shots it took.
  for (const a of world.resource('Attacks') ?? []) {
    const at = world.get(a.target, 'HexPos')?.hex;
    if (!at || !visible(at)) continue;
    const cell = cells.get(`${at.q},${at.r}`);
    if (cell) cell.shot = (cell.shot ?? 0) + 1;
  }
  // The shields of the defended tiles: a tile keeps its terrain emoji and shows its defence.
  for (const { hex, count } of defenceMap(world, visible)) {
    const cell = cells.get(`${hex.q},${hex.r}`);
    if (cell) cell.defense = count;
  }
  // `viewer`: the side the screen is shown for (session.js `me`), whose colour the beacon takes.
  return { ...layout([...cells.values()]), floating: floater, viewer: s.me ?? 0, paths };
}

/** The side of the unit held (`hold`): its own, or, for one being bought, the side playing. */
function heldSide(world, hold, playing) {
  return hold.unit !== null && world.has(hold.unit, 'Side') ? world.get(hold.unit, 'Side').side : playing;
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
