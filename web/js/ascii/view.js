// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, headingBetween, MANA_TO_SUMMON } from '../sim/rules.js';
import { toOffset, sameHex, key } from '../core/hex.js';
import { shadowHexes, hides } from '../sim/vision.js';
import { preloadSprites } from './sprites.js';
import { FACTIONS, NATURE } from '../sim/constants.js';
import { featureAt, lootAt } from '../sim/territory.js';
import { selectionMarks, heldPreview, floating, sight, watchers } from '../game/session.js';
import { planning } from '../sim/orders.js';
import { baseLabel } from '../game/text.js';
import { TERRAIN } from '../map/mapgen.js';
import { UnitType } from '../sim/tier.js';
import { reserveRecruit } from '../sim/roster.js';
import { percentile } from '../combat/percentile.js';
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

/**
 * The robots' drawings (tools/cut_robots.py), by frame: each stands facing left (3d/robots/<name>-l) or right (-r),
 * the way it last moved; the plain name faces right. Its glow is painted its faction's colour through
 * <sprite>-paint; a rebel's is left as it is. Bastion, a heavy frame, has the drawing of Cinder, larger.
 */
const FRAMES = Object.freeze({ Vector: 'villager', Cinder: 'pikeman', Bastion: 'pikeman', Atlas: 'knight', Lancer: 'hero', Titan: 'unique-hero' });
const LARGER = Object.freeze({ Bastion: 1.25 });

preloadSprites(['3d/mothership', '3d/mothership-paint']);
preloadSprites([...new Set(Object.values(FRAMES))].flatMap((name) => ['l', 'r'].flatMap((side) => [`3d/robots/${name}-${side}`, `3d/robots/${name}-${side}-paint`])));

/** Whether `sprite` is painted its faction's colour through `<sprite>-paint`. */
export const isPainted = (sprite) => sprite === '3d/mothership' || Boolean(sprite?.startsWith('3d/robots/'));

/** The drawing of the robot `frame` heading `heading` degrees (null before it moves): left when it goes anywhere left of straight up or down, else right. */
export const robotSprite = (frame, heading) => `3d/robots/${FRAMES[frame]}-${heading !== null && Math.cos((heading * Math.PI) / 180) < -1e-9 ? 'l' : 'r'}`;

/** How a unit of `tier` with the robot of `spec` (null for one with none, or not known yet) is drawn: { sprite, size }. */
function pictureOf(tier, spec, heading) {
  if (spec && spec.crew !== false) return { sprite: robotSprite(spec.name, heading), size: LARGER[spec.name] ?? 1 };
  return { sprite: UNIT_SPRITE[tier] ?? robotSprite('Atlas', heading), size: 1 };
}

/** The robot of the unit `hold` (session.held), or of the recruit being deployed. */
function heldSpec(world, hold, side) {
  if (hold.unit !== null && hold.unit !== undefined) return world.get(hold.unit, 'Robot')?.spec ?? null;
  return hold.recruit ? (reserveRecruit(world, side, hold.recruit)?.spec ?? null) : null;
}

// The 3D renders (tools/render_units_3d.py) of what is no robot, one frame and scale for all: see render.js.
export const UNIT_SPRITE = {
  [UnitType.BASE]: '3d/mothership',
  [UnitType.TOWER]: '3d/castle',
  [UnitType.REBEL_BASE]: '3d/camp',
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

/** What each emoji and colour of the emoji map stands for, for its legend: an emoji or a colour swatch, and a label. */
export const EMOJI_LEGEND = [
  { swatch: c.FACTION_COLOURS[0], label: 'Your tiles: your provinces, each one outline' },
  ...c.FACTION_COLOURS.slice(1).map((swatch, i) => ({ swatch, label: `Faction ${i + 1} tiles` })),
  { swatch: c.REACH, label: 'A hex one of your units can take this turn' },
  { swatch: c.HIGHLIGHT, label: 'Ring: where the unit you hold (picked up or bought) can go' },
  { swatch: c.FACTION_COLOURS[0], belt: true, label: 'Fence: a belt of small hexagons round the hexes a mothership or a tower fences, in its side\'s colour. Rebels and zombies do not cross it. Or flat (B), along the hexes\' border' },
  { emoji: '', label: 'A dimmed hex: its unit has acted' },
  { emoji: '10+3', label: "Under a mothership: its minerals, and the turn's change" },
  { emoji: '✦4', label: "After a necromancers' mothership's minerals: its mana; at 6 it summons a dread knight (✦✦: its knight is out)" },
  { emoji: '🔷10', label: 'Minerals lying loose: the first unit to stand on the hex picks them up' },
  { emoji: UNIT[UnitType.BASE], sprite: UNIT_SPRITE[UnitType.BASE], label: 'Mothership' },
  ...Object.entries(FRAMES).map(([frame, name]) => ({ emoji: UNIT[UnitType.VILLAGER], sprite: `3d/robots/${name}`, label: `${frame}: a robot, its pilot inside` })),
  { emoji: UNIT[UnitType.TOWER], sprite: UNIT_SPRITE[UnitType.TOWER], label: 'Tower' },
  { emoji: 'L3', label: 'The level of its pilot, from the second on' },
  { emoji: '', label: 'The bar under a unit: the hull it has left, from green to red' },
  { emoji: '💫', label: 'Stunned or down: it loses its turn. 💧 leaking hull each round, 🔥 its reactor is about to blow, 🩸 its pilot is hurt' },
  { emoji: '', label: 'A grey robot: a rebel' },
  { emoji: UNIT[UnitType.REBEL_BASE], sprite: UNIT_SPRITE[UnitType.REBEL_BASE], label: 'Rebel base' },
  { emoji: UNIT[UnitType.CHEST], sprite: UNIT_SPRITE[UnitType.CHEST], label: 'Big mineral cluster: crystals breaking out of an asteroid; its minerals go to the unit that takes its hex' },
  { emoji: UNIT[UnitType.PRESENT], sprite: UNIT_SPRITE[UnitType.PRESENT], label: 'Small mineral cluster: 10 minerals for the unit that takes its hex' },
  { emoji: UNIT[UnitType.BUNNY], sprite: UNIT_SPRITE[UnitType.BUNNY], label: 'Bunny: flees when a unit comes; caught when cornered, for its 10 minerals' },
  { emoji: UNIT[UnitType.SPAWNER], sprite: UNIT_SPRITE[UnitType.SPAWNER], label: 'Spawner: no unit can take it; it grows a small mineral cluster beside it each round' },
  { emoji: UNIT[UnitType.REFUGE], sprite: UNIT_SPRITE[UnitType.REFUGE], label: 'Refuge: rock no unit can take; its hex makes no minerals' },
  { emoji: '⛏️', sprite: '3d/terrain/mineral-mine', label: 'Mineral mine: its hex makes 8 minerals a turn, not 1. Nothing can be built on it' },
  { emoji: '🛰️', sprite: '3d/terrain/derelict', label: 'Derelict mothership: take its hex and leave it empty, and it is restored as your mothership with its minerals' },
  { swatch: c.NEBULA, nebula: true, label: 'Nebula: its hex makes no minerals, heavy robots can\'t enter, and no fence covers it' },
  { swatch: c.BELOW_LAND, label: 'Below land: deep blue space; only a pilot good at Flying/Gliding crosses it' },
  { emoji: '🪨', sprite: '3d/terrain/cluster-1', label: 'Above land: asteroids, outlined in silver; only a pilot good at Climbing crosses them' },
  { swatch: c.GRID, label: 'Land no one holds: each hex outlined in violet' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, sprite, size, hull, maxHull, level, state, label, owner, rebel, acted, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `rebel` and `acted` describe the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `held` marks the hex the
 * held unit is drawn on, under the pointer, and `lifted` the hex it was picked up from.
 * `sprite` names the unit's sprite, drawn in place of the emoji when its file is there, `size` times its size.
 * `fence` is 1 for a unit that fences (a mothership, a tower), and `range` how far.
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
    put(h, { emoji: TERRAIN_EMOJI[terrain] ?? UNKNOWN, sprite: null, terrain, label: null, owner: fog ? null : owner, rebel: false, acted: false, mark: null, feature: featureAt(world, h), loot: fog ? 0 : lootAt(world, h), fog, shadow: shadow.has(key(h)) });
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
    const r = u.robot;
    const crewed = r && r.spec.crew !== false;
    const state = !r ? '' : `${r.breach !== null ? '🔥' : ''}${r.stun || r.down ? '💫' : ''}${r.leak ? '💧' : ''}${crewed && r.wounds ? '🩸' : ''}`;
    const hurt = r ? percentile.status(r).join(', ') : '';
    return { entity: u.entity, emoji, ...pictureOf(u.tier, r?.spec, heading), side: u.side, fence: u.fenced && u.side < FACTIONS ? 1 : 0, range: u.zone, label, rebel: u.side >= FACTIONS, acted: u.acted, level: u.level, state, hurt, hull: u.hull, maxHull: u.maxHull, name: u.name ?? u.unitName };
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
    // A unit hidden by the fog is not drawn, but your own always is. Nor is one that hides (sim/vision.js hides).
    if (!visible(u.hex) && !ours.includes(u.side)) continue;
    if (seen !== null && ours.length && !ours.includes(u.side) && ours.every((f) => hides(s.game, f, u, ourUnits))) continue;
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
    floater = { emoji: UNIT[afloat.tier] ?? UNKNOWN, ...pictureOf(afloat.tier, heldSpec(world, afloat, side), heading), side: heldSide(world, afloat, side), held: true };
  }
  // A unit picked by hovering is drawn on the hovered hex it would go to, and faded on its own.
  const preview = faction === null ? heldPreview(s) : null;
  if (preview && cells.has(`${preview.at.q},${preview.at.r}`)) {
    if (preview.from && cells.has(`${preview.from.q},${preview.from.r}`)) put(preview.from, { lifted: true });
    // It faces from where it was picked up towards the hovered hex.
    const heading = preview.from ? headingBetween(preview.from, preview.at) : null;
    put(preview.at, { emoji: UNIT[preview.tier] ?? UNKNOWN, ...pictureOf(preview.tier, heldSpec(world, preview, side), heading), side: heldSide(world, preview, side), held: true });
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
