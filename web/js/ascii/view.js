// The emoji view: the model as a hex map, one emoji in the middle of each hex. It reads the world
// and the session's selection, so it shows whatever the model holds at the time: each tile's
// owner, the bases and units by kind (every side's, or one faction's), the terrain under them,
// and the reach and rings of the selection. This module works out what each hex shows; the
// app draws the hexes (ascii/render.js).

import { snapshot, unitSnapshot } from '../sim/rules.js';
import { ROBOTS } from '../combat/suits.js';
import { toOffset, sameHex, distance, key } from '../core/hex.js';
import { lineOfSight } from '../sim/vision.js';
import { FACTIONS, SCAVENGERS } from '../sim/constants.js';
import { weaponOf } from '../combat/robots.js';
import { chances } from '../game/targets.js';
import { selectionMarks, held, heldPreview, floating, covered, watchers, unseenBy, roundOrder, acting } from '../game/session.js';
import { worldAt } from '../game/turn-order.js';
import { planning } from '../sim/orders.js';
import { baseLabel } from '../game/text.js';
import { TERRAIN } from '../map/mapgen.js';
import { usualGround } from '../map/ground.js';
import { UnitType } from '../sim/tier.js';
import { reserveRecruit } from '../sim/roster.js';
import { percentile } from '../combat/percentile.js';
import * as c from '../game/colours.js';

/** The emoji for each terrain. */
// Land shows no emoji: the hex is left empty.
const TERRAIN_EMOJI = { [TERRAIN.BELOW_LAND]: '🌊', [TERRAIN.LAND]: '', [TERRAIN.ABOVE_LAND]: '🏔️' };

/** The emoji for each kind of unit, shown when its picture is missing. */
const UNIT = {
  [UnitType.BASE]: '🛸',
  [UnitType.ROBOT]: '🤖',
  [UnitType.TOWER]: '🏰',
  [UnitType.HAUNTED_BASE]: '🏯',
  [UnitType.ZOMBIE]: '🧟',
  [UnitType.LADDER_ZOMBIE]: '🪜',
  [UnitType.HOST]: '🤖',
  [UnitType.SCAVENGER]: '🛻',
};

/** How much larger a robot with a heavy chest is drawn. */
const HEAVY_SIZE = 1.12;

/**
 * How a unit of `tier` with the robot of `spec` (null for one with none) is drawn:
 * a robot and a mothership as their wireframes (`wire`: the robot's spec, or 'base'), anything else
 * by its picture: { wire, sprite, size }.
 */
function pictureOf(tier, spec) {
  if (spec && (spec.crew !== false || spec.host)) return { wire: spec, sprite: null, size: spec.armor.chest === 'heavy' ? HEAVY_SIZE : 1 };
  if (tier === UnitType.BASE) return { wire: 'base', sprite: null, size: 1 };
  if (tier === UnitType.ZOMBIE || tier === UnitType.LADDER_ZOMBIE) return { wire: 'parasite', sprite: null, size: tier === UnitType.LADDER_ZOMBIE ? 0.9 : 0.8 };
  if (tier === UnitType.SCAVENGER) return { wire: 'scavenger', sprite: null, size: 0.8 };
  return { wire: null, sprite: UNIT_SPRITE[tier] ?? null, size: 1, model: UNIT_MODEL[tier] };
}

/** The state of the parts of the unit `hold` (session.held) picked up, or none for a recruit (all whole). */
function heldParts(world, hold) {
  return hold.unit !== null && hold.unit !== undefined ? world.get(hold.unit, 'Robot')?.parts : undefined;
}

/** The robot of the unit `hold` (session.held), or of the recruit being deployed. */
function heldSpec(world, hold, side) {
  if (hold.unit !== null && hold.unit !== undefined) return world.get(hold.unit, 'Robot')?.spec ?? null;
  return reserveRecruit(world, side, hold.recruit)?.spec ?? null;
}

// The 3D renders (tools/render_units_3d.py) of what is no robot, one frame and scale for all: see render.js.
export const UNIT_SPRITE = {
  [UnitType.TOWER]: '3d/castle',
  [UnitType.HAUNTED_BASE]: '3d/haunted-town',
};

/** The models of the same (models/things.js), for the board in 3D. */
const UNIT_MODEL = { [UnitType.TOWER]: 'tower', [UnitType.HAUNTED_BASE]: 'nest' };

/**
 * What each emoji and colour of the emoji map stands for, for its legend: an emoji or a colour swatch, and a label. In 3D a unit shows as
 * its model (`wire` or `model`), and ground as a tile of it (`tile`: its ground and its terrain).
 */
export const EMOJI_LEGEND = [
  { swatch: c.FACTION_COLOURS[0], label: 'Your tiles: your provinces, each one outline' },
  ...c.FACTION_COLOURS.slice(1).map((swatch, i) => ({ swatch, label: `Faction ${i + 1} tiles` })),
  { swatch: c.REACH, label: 'Border: a hex one of your units can take this turn' },
  { swatch: c.HIGHLIGHT, label: 'Border: where the unit you hold (picked up or deploying) can go. Dashed: getting there takes a roll' },
  { swatch: c.DANGER, label: 'The same, where an enemy you can see could strike it' },
  { swatch: c.FACTION_COLOURS[0], belt: true, label: 'Fence: a wall of light along the border of the hexes a mothership or a tower fences, in its side\'s colour. Parasites do not cross it' },
  { emoji: '', label: 'A dimmed hex: its unit has acted' },
  { emoji: '10+3', label: "Under a mothership: its minerals, and the turn's change" },
  { emoji: UNIT[UnitType.BASE], wire: 'base', label: 'Mothership: each part shows its state' },
  ...ROBOTS.map(({ name, makes }) => ({ emoji: UNIT[UnitType.ROBOT], wire: { name, makes, main: null, off: null }, label: `${name}: a robot in the parts of that set, its pilot inside. Each part looks as its own set has it` })),
  { emoji: '', label: 'A hurt part turns yellow when scratched, orange when damaged, red when critical and dark when destroyed. The ring round a unit is its side\'s colour' },
  { emoji: UNIT[UnitType.TOWER], sprite: UNIT_SPRITE[UnitType.TOWER], model: 'tower', label: 'Tower' },
  { emoji: UNIT[UnitType.ZOMBIE], wire: 'parasite', label: 'Alien parasite, in a green ring: it walks to the nearest unit and takes over the robots it reaches, robot and pilot. A mothership it takes gives it the robots of its side, one a round' },
  { emoji: '', label: 'A robot in a green ring: a host, taken by the parasite. Its pilot fights for it, or died in the assimilation and gives it nothing' },
  { emoji: UNIT[UnitType.SCAVENGER], wire: 'scavenger', label: 'Scavenger, in a rust ring: it comes for robots that lie still, off or wrecked, and takes those no one guards. A robot in such a ring is one it drives' },
  { emoji: '🔧', label: 'A robot on its side: a wreck. Beside your mothership, or a robot with a repair arm, it is repaired, for energy. A robot of another side beside it takes it, unless a working one of yours stands by it too' },
  { emoji: '4', label: 'At the top right of a hex: when its robot acts this round, by initiative. It moves and strikes in that order; yellow while it does' },
  { emoji: 'L3', label: 'The level of its pilot, from the second on' },
  { emoji: '', label: 'The bar under a unit: the hull it has left, from green to red' },
  { emoji: '', label: 'A faded robot of yours: hidden. An enemy sees it from beside it, or once its pilot notices it (Observation, Locate Hidden); it strikes from hiding with +20' },
  { emoji: '💫', label: 'Stunned or down: it loses its turn. 💧 leaking hull each round, 🔥 its reactor is about to blow, 🩸 its pilot is hurt, 🔌 off: its core is dry, and it does nothing until energy reaches it; whoever stands beside it can take it' },
  { swatch: c.NEBULA, nebula: true, tile: ['nebula', TERRAIN.LAND], label: 'Nebula: its hex makes no minerals, no heavy robot enters it unless its pilot is good at Swimming, and no fence covers it' },
  { swatch: c.BELOW_LAND, tile: ['space', TERRAIN.BELOW_LAND], label: 'Open space, below land: robots leap or glide onto it on a roll' },
  { emoji: '🪨', sprite: '3d/terrain/cluster-1', tile: ['asteroids', TERRAIN.ABOVE_LAND], label: 'Asteroids, above land, outlined in silver: robots climb onto them on a roll, and can hide there' },
  { scenery: 'water', tile: ['water', TERRAIN.BELOW_LAND], emoji: '', label: 'Water, below land, on a planet: robots swim or glide onto it on a roll, and can hide in it' },
  { scenery: 'mountains', tile: ['mountains', TERRAIN.ABOVE_LAND], emoji: '', label: 'Mountains, above land, on a planet: as asteroids' },
  { scenery: 'forest', tile: ['forest', TERRAIN.LAND], emoji: '', label: 'Forest, on land: 2 moves a hex, 1 for a pilot good at Stalking, who can hide in it. No one sees or shoots through it' },
  { swatch: c.GRID, label: 'Land no one holds: each hex outlined in violet' },
];

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/**
 * The hex map of the session `s`: every side's units, or only `faction`'s when it is given. Each
 * cell is { h, col, row, odd, emoji, sprite, size, hull, maxHull, level, state, label, owner, acted, mark }: `h` is
 * its hex, `col` and `row` count from the top left of the map, and `odd` says the row is shifted
 * half a hex (odd-r). `owner` is the tile's faction or null, `acted` describes the unit
 * on it, and `mark` is 'reach' or 'ring' from the session's selectionMarks. `held` marks the hex the
 * held unit is drawn on, under the pointer, and `lifted` the hex it was picked up from.
 * `sprite` names the unit's sprite, drawn in place of the emoji when its file is there, `size` times its size.
 * `under` lists the wrecks that lie under the unit, each with its own picture. `fence` is 1 for a unit that fences (a mothership, a tower), and `range` how far.
 * While the screen is handed over (session.js covered) only the ground shows.
 * The legend of the emoji view is in EMOJI_LEGEND.
 */
export function emojiHexes(s, faction = null) {
  const world = s.world;
  const hidden = covered(s);
  // The factions whose hidden robots show, and who sees whom: a finished game, the sample map and the examples show all.
  const ours = s.game && s.outcome === 'ongoing' ? watchers(s) : [];
  const cells = new Map();
  const put = (h, fields) => {
    const k = `${h.q},${h.r}`;
    cells.set(k, { ...cells.get(k), h, ...fields });
  };
  for (const id of world.query('HexPos', 'TileTerrain', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    const { terrain, ground } = world.get(id, 'TileTerrain');
    put(h, { emoji: TERRAIN_EMOJI[terrain] ?? UNKNOWN, sprite: null, terrain, label: null, owner: hidden ? null : owner, acted: false, mark: null, ground: ground ?? usualGround(terrain) });
  }
  /** What drawing the unit `u` of world `w` puts on its hex. */
  const unitFields = (w, u) => {
    const label = w.has(u.entity, 'Base') ? baseLabel(w, u.entity) : w.has(u.entity, 'HauntedBase') ? String(u.coins) : null;
    const emoji = UNIT[u.tier] ?? UNKNOWN;
    const r = u.robot;
    const crewed = r && r.spec.crew !== false;
    const state = !r ? '' : `${r.breach !== null ? '🔥' : ''}${r.stun || r.down ? '💫' : ''}${r.leak ? '💧' : ''}${crewed && r.wounds ? '🩸' : ''}${u.wreck ? '🔧' : u.off ? '🔌' : ''}`;
    const hurt = r ? percentile.status(r).join(', ') : '';
    return { entity: u.entity, emoji, ...pictureOf(u.tier, r?.spec), parts: r?.parts, side: u.side, fence: u.fenced && u.side < FACTIONS ? 1 : 0, range: u.zone, label, acted: u.acted, level: u.level, state, hurt, hull: u.hull, maxHull: u.maxHull, name: u.name ?? u.unitName, hiding: u.hidden, still: u.off, wreck: u.wreck, turn: places.get(u.entity) ?? null, acting: u.entity === actor };
  };
  // While a player plans, their units are drawn where they really are (the game), dimmed once their order leaves them
  // nothing to do; the move phase then shows them going. Where an order sends one, and its path, show only while that
  // unit is held. One deployed stands nowhere yet: a placeholder shows it where the plan has it.
  const planView = Boolean(s.game) && world !== s.game && planning(s.game);
  const drawn = hidden ? [] : planView
    ? [
        ...snapshot(world).filter((u) => !ours.includes(u.side)).map((u) => ({ w: world, u })),
        ...snapshot(s.game).filter((u) => ours.includes(u.side)).map((u) => ({ w: s.game, u })),
      ]
    : snapshot(world).map((u) => ({ w: world, u }));
  const hiding = unseenBy(s);
  const places = new Map(roundOrder(s).map((o) => [o.entity, o.place]));
  const actor = acting(s);
  // The robots hiding from those watching: neither they nor their moves are drawn.
  const unseen = new Set();
  for (const { w, u } of drawn.sort((a, b) => a.u.wreck - b.u.wreck)) {
    if (faction !== null && u.side !== faction) continue;
    // An enemy that hides is not drawn (sim/vision.js hides), unless one of the factions watching sees it.
    if (hiding(u)) {
      unseen.add(u.entity);
      continue;
    }
    const fields = unitFields(w, u);
    if (planView && w === s.game && world.has(u.entity, 'Unit')) fields.acted = unitSnapshot(world, u.entity).acted;
    const there = cells.get(`${u.hex.q},${u.hex.r}`);
    // A wreck lies under whoever stands on it (`under`), else its hex shows it (`lies`).
    if (!u.wreck) put(u.hex, fields);
    else if (there?.entity !== undefined) put(u.hex, { under: [...(there.under ?? []), fields] });
    else put(u.hex, { ...fields, lies: fields });
  }
  // The path of each order given this round to the unit held, and how many of its lines take no roll.
  const hold = held(s);
  const paths = [];
  if (s.game && planning(s.game) && !hidden) {
    for (const side of ours) {
      for (const o of s.game.resource('Orders')?.[side] ?? []) {
        if (o.path?.length && hold && hold.unit !== null && (o.unit === hold.unit || o.makes === hold.unit)) paths.push({ points: [o.from, ...o.path], sure: o.sure, side });
      }
    }
  }
  if (planView && !hidden) {
    const real = new Map(snapshot(s.game).map((u) => [u.entity, u]));
    for (const u of snapshot(world)) {
      if (!ours.includes(u.side) || (faction !== null && u.side !== faction)) continue;
      const was = real.get(u.entity);
      if (was && ((sameHex(was.hex, u.hex) && was.tier === u.tier) || u.entity !== hold?.unit)) continue;
      // A hex where one of your units really stands keeps it: the placeholder goes on free hexes.
      const there = cells.get(`${u.hex.q},${u.hex.r}`);
      if (u.wreck || (there?.side !== undefined && !there.wreck)) continue;
      put(u.hex, { ...unitFields(world, u), under: [...(there?.under ?? []), ...(there?.wreck ? [there.lies] : [])], lifted: true, planned: true });
    }
  }
  const marks = selectionMarks(s);
  // The enemies the map shows that can strike: where the held unit could go within their reach gets another border.
  const odds = hold && marks.rings.length ? chances(worldAt(s, hold.unit, hold.recruit), hold.unit, s.me ?? 0, hold.recruit) : new Map();
  const threats = marks.rings.length ? threatsOf(world, cells, s.me ?? 0) : [];
  // The reach skips the playing side's own hexes: it marks only where the unit would take ground.
  const side = s.me ?? 0;
  for (const h of marks.reach) {
    const cell = cells.get(`${h.q},${h.r}`);
    if (cell && cell.owner !== side) put(h, { mark: 'reach' });
  }
  for (const h of marks.rings) if (cells.has(`${h.q},${h.r}`)) put(h, { mark: 'ring', danger: threatened(world, threats, h), chance: odds.get(key(h)) ?? 1 });
  // A unit picked up (clicked or dragged) or being deployed floats under the pointer (drawEmojiMap
  // places it); its own hex is faded.
  const afloat = faction === null ? floating(s) : null;
  let floater = null;
  if (afloat) {
    if (afloat.from && cells.has(`${afloat.from.q},${afloat.from.r}`)) put(afloat.from, { lifted: true });
    floater = { emoji: UNIT[afloat.tier] ?? UNKNOWN, ...pictureOf(afloat.tier, heldSpec(world, afloat, side)), parts: heldParts(world, afloat), side: heldSide(world, afloat, side), held: true };
  }
  // A unit picked by hovering is drawn on the hovered hex it would go to, and faded on its own.
  const preview = faction === null ? heldPreview(s) : null;
  if (preview && cells.has(`${preview.at.q},${preview.at.r}`)) {
    if (preview.from && cells.has(`${preview.from.q},${preview.from.r}`)) put(preview.from, { lifted: true });
    put(preview.at, { emoji: UNIT[preview.tier] ?? UNKNOWN, ...pictureOf(preview.tier, heldSpec(world, preview, side)), parts: heldParts(world, preview), side: heldSide(world, preview, side), held: true });
  }
  // A unit that just walked glides along its path, hex centre to hex centre, rather than appearing
  // on its new hex (render.js).
  for (const e of s.lastEvents ?? []) {
    if ((e.type !== 'Moved' && e.type !== 'Stopped') || !e.path?.length || !e.from) continue;
    const walked = [e.from, ...e.path];
    if (!walked.every((h) => cells.has(`${h.q},${h.r}`))) continue;
    const cell = cells.get(`${e.to.q},${e.to.r}`);
    cell.glides = [...(cell.glides ?? []), { unit: e.unit, points: walked, event: e }];
  }
  // The strike of the step just played, over the hex of the one struck: the hits, a critical's grade, a miss, or
  // what befell it (stunned, out).
  for (const e of s.lastEvents ?? []) {
    if (e.type !== 'Fought' || !e.hex) continue;
    const float = floatOf(e);
    const cell = float && cells.get(`${e.hex.q},${e.hex.r}`);
    if (cell) cell.floats = [...(cell.floats ?? []), float];
  }
  // And the blow itself, from the hex of the one who struck: with what, and what came of it.
  const strikes = [];
  for (const e of s.lastEvents ?? []) {
    if (e.type !== 'Fought' || e.target === null || e.target === undefined || strikes.some((x) => x.unit === e.unit)) continue;
    const from = world.get(e.unit, 'HexPos')?.hex;
    // One no one watching sees strikes from nowhere: its hex is not given away.
    if (!from || hidden || unseen.has(e.unit) || !cells.has(`${from.q},${from.r}`) || !cells.has(`${e.hex.q},${e.hex.r}`)) continue;
    const r = world.get(e.unit, 'Robot');
    strikes.push({ unit: e.unit, target: e.target, from, to: e.hex, weapon: r ? weaponOf(r).name : 'gun', miss: e.tone === 'miss', out: e.tone === 'out', event: e });
  }
  // Between the attack and the damage phase, every unit shot at is marked with how many shots it took.
  for (const a of world.resource('Attacks') ?? []) {
    const at = world.get(a.target, 'HexPos')?.hex;
    if (!at) continue;
    const cell = cells.get(`${at.q},${at.r}`);
    if (cell) cell.shot = (cell.shot ?? 0) + 1;
  }
  // `viewer`: the side the screen is shown for (session.js `me`), whose colour the beacon takes.
  return { ...layout([...cells.values()]), floating: floater, viewer: s.me ?? 0, paths, strikes };
}

/** The side of the unit held (`hold`): its own, or, for one being deployed, the side playing. */
function heldSide(world, hold, playing) {
  return hold.unit !== null && world.has(hold.unit, 'Side') ? world.get(hold.unit, 'Side').side : playing;
}

/** Places each cell on the odd-r grid: a row's hexes start at its column, odd rows shifted half a hex. */
export function layout(cells) {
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

/**
 * The armed units of the map's `cells` that would strike a unit of `side`: other factions' robots and towers, and the
 * parasites' hosts and the robots scavengers drive (sim/combat.js attackPhase), each as a snapshot. Only those drawn: one hidden is not known.
 */
function threatsOf(world, cells, side) {
  const out = [];
  for (const c of cells.values()) {
    const id = c.entity;
    if (id === undefined || id === null || !world.has(id, 'Unit')) continue;
    const u = unitSnapshot(world, id);
    const striker = (u.side < FACTIONS && u.side !== side) || u.tier === UnitType.HOST || (u.side === SCAVENGERS && u.tier === UnitType.ROBOT);
    if (striker && u.armed && u.reach > 0) out.push(u);
  }
  return out;
}

/** Whether one of `threats` reaches `h`: a blade beside it, a gun in range with a line of sight, drones over anything (combat.js targetsOf). */
function threatened(world, threats, h) {
  return threats.some((u) => {
    const d = distance(u.hex, h);
    return d <= u.reach && (d <= 1 || weaponOf(u.robot).flies || lineOfSight(world, u.hex, h));
  });
}

/** The floating text a fight event (`Fought`) shows over its hex, or null: { text, kind }. */
function floatOf(e) {
  if (e.tone === 'miss') return { text: e.parried ? 'PARRIED' : 'MISS', kind: 'miss' };
  if (e.tone === 'critical') return { text: `−${e.hits} ${e.severity}`, kind: 'critical' };
  if (e.tone === 'hit') return { text: `−${e.hits}`, kind: 'hit' };
  if (e.tone === 'out') return { text: 'OUT', kind: 'out' };
  if (e.tone === 'lost') return { text: 'STUNNED', kind: 'effect' };
  if (e.tone === 'leak') return { text: 'LEAK', kind: 'effect' };
  return null;
}
