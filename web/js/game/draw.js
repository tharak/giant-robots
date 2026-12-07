// Drawing the map on a canvas. Everything is drawn in world units through one transform,
// so the hexes, units and rings scale together. Only the coin labels are drawn in screen
// pixels, so they stay readable at any zoom.
//
// A unit shows its stats as three rows of icons stacked inside its hex: swords for attack,
// shields for defence and coins for upkeep. A row with nothing in it is not drawn. A tower is
// a square with its rows inside it. Towns are pale discs with one dot for each level of upkeep,
// and rebel bases are rebel-coloured diamonds with their shield on them. A tile with no unit
// on it, but with something defending it, shows a row of gold shields.

import { key, neighbors } from '../core/hex.js';
import { FACTIONS, REBELS } from '../sim/constants.js';
import { snapshot, protectionAt } from '../sim/rules.js';
import { attackOf, defenseOf, upkeepOf, isFixed, REBEL, REBEL_BASE } from '../sim/tier.js';
import * as territory from '../sim/territory.js';
import { reachTargets, placementSpots, canPlace } from './targets.js';
import { townLevel } from './text.js';
import { playerTurn } from './session.js';
import * as c from './colours.js';
import { css } from './colours.js';
import { drawIcon } from './icons.js';
import { HEX_SIZE, ZOOM, roundedHex, worldPos, camera, toScreen, ARC_POINTS } from './geometry.js';

const HEX = HEX_SIZE * ZOOM;
const TERRAIN_FILL = { land: c.LAND, water: c.WATER, forest: c.FOREST, swamp: c.SWAMP };

/** Icon size, row spacing and the widest a row may run, for a unit and for a tower, in hex sizes. */
const UNIT_LAYOUT = { size: HEX * 0.28, gap: HEX * 0.32, width: HEX * 1.0 };
const TOWER_LAYOUT = { size: HEX * 0.2, gap: HEX * 0.24, width: HEX * 0.7 };

/** Paints the whole map for the session `s` onto `canvas`, which fills its CSS box. */
export function drawMap(canvas, s) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = css(c.INK);
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cam = camera(s.mapCenter, s.scale, W, H);
  const a = dpr / s.scale;
  // World units to device pixels, with y pointing up as in the simulation.
  ctx.setTransform(a, 0, 0, -a, dpr * (W / 2 - s.mapCenter.x / s.scale), dpr * (H / 2 + s.mapCenter.y / s.scale));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawWorld(ctx, s, cam);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCoinLabels(ctx, s, cam);
}

/** Draws the map in world units. */
function drawWorld(ctx, s, cam) {
  const world = s.world;
  const shape = roundedHex(HEX * 0.97);
  const hexPath = (h) => {
    const p = worldPos(h);
    ctx.beginPath();
    shape.forEach((pt, i) => (i === 0 ? ctx.moveTo(p.x + pt.x, p.y + pt.y) : ctx.lineTo(p.x + pt.x, p.y + pt.y)));
    ctx.closePath();
  };

  // Terrain, then the land each faction owns on top of it.
  const tiles = world.query('HexPos', 'TileTerrain', 'Owner').map((id) => ({
    hex: world.get(id, 'HexPos').hex,
    terrain: world.get(id, 'TileTerrain').terrain,
    owner: world.get(id, 'Owner').owner,
  }));
  for (const t of tiles) {
    hexPath(t.hex);
    ctx.fillStyle = css(TERRAIN_FILL[t.terrain] ?? c.LAND);
    ctx.fill();
  }
  for (const t of tiles) {
    if (t.owner !== null && t.owner < FACTIONS) {
      hexPath(t.hex);
      ctx.fillStyle = css(c.FACTION_COLOURS[t.owner]);
      ctx.fill();
    }
  }

  // Where the selected unit can go, and where a held unit can be placed.
  const onTurn = playerTurn(s);
  if (onTurn && s.selected !== null) {
    for (const h of reachTargets(world, s.selected)) {
      hexPath(h);
      ctx.fillStyle = css(c.REACH);
      ctx.fill();
    }
  }

  // Towns and rebel bases.
  for (const id of world.query('HexPos', 'Town')) drawTown(ctx, world.get(id, 'HexPos').hex, townLevel(world, world.get(id, 'HexPos').hex));
  for (const id of world.query('HexPos', 'RebelBase')) drawRebelBase(ctx, world.get(id, 'HexPos').hex);

  // Every unit, as its rows of icons in its side's colour.
  for (const u of snapshot(world)) drawUnit(ctx, u.hex, u.side, u.tier, u.acted);

  // A bought unit being placed: it follows the cursor, or stays on the last tile it was over.
  if (s.placing !== null) {
    const spots = placementSpots(world, s.placing);
    const at = s.hover ?? s.heldAt ?? spots[0] ?? null;
    if (at) {
      const valid = canPlace(world, at, s.placing);
      drawUnitBody(ctx, worldPos(at), statsOfTier(s.placing), isFixed(s.placing), valid ? c.FACTION_COLOURS[0] : c.MIST);
    }
  }

  // Rings: the selected unit, the selected town, and every spot a held unit can go on.
  if (onTurn && s.selected !== null) {
    const u = world.get(s.selected, 'HexPos');
    if (u) ring(ctx, worldPos(u.hex));
  }
  if (s.town !== null) ring(ctx, worldPos(s.town));
  if (s.placing !== null) {
    for (const h of placementSpots(world, s.placing)) ring(ctx, worldPos(h));
  }

  drawBorders(ctx, world, cam);
  drawShields(ctx, world);
}

/** A ring around a hex, in the selection colour. */
function ring(ctx, p) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, HEX * 0.65, 0, Math.PI * 2);
  ctx.strokeStyle = css(c.HIGHLIGHT);
  ctx.lineWidth = HEX * 0.1;
  ctx.stroke();
}

function drawTown(ctx, h, level) {
  const p = worldPos(h);
  const r = HEX * 0.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = css(c.PALE);
  ctx.fill();
  ctx.strokeStyle = css(c.INK);
  ctx.lineWidth = HEX * 0.1;
  ctx.stroke();
  // One dot for each level of upkeep the province carries.
  const gap = HEX * 0.2;
  for (let i = 0; i < level; i++) {
    ctx.beginPath();
    ctx.arc(p.x + (i - (level - 1) / 2) * gap, p.y, HEX * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = css(c.INK);
    ctx.fill();
  }
}

/** A rebel base: a diamond, with its shield (defence 1) on it. */
function drawRebelBase(ctx, h) {
  const p = worldPos(h);
  const r = HEX * 0.45;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + r);
  ctx.lineTo(p.x + r, p.y);
  ctx.lineTo(p.x, p.y - r);
  ctx.lineTo(p.x - r, p.y);
  ctx.closePath();
  ctx.fillStyle = css(c.REBEL);
  ctx.fill();
  ctx.strokeStyle = css(c.INK);
  ctx.lineWidth = HEX * 0.1;
  ctx.stroke();
  drawStack(ctx, p, statRows(REBEL_BASE, c.PALE), UNIT_LAYOUT);
}

/** A unit, in its side's colour, dimmed one step on the palette once it has acted. Rebels are 1/0. */
function drawUnit(ctx, h, side, tier, acted) {
  const colour =
    side === REBELS
      ? acted
        ? c.REBEL_ACTED
        : c.REBEL
      : acted
        ? c.FACTION_ACTED[side]
        : c.FACTION_COLOURS[side];
  if (side === REBELS) drawUnitBody(ctx, worldPos(h), REBEL, false, colour);
  else drawUnitBody(ctx, worldPos(h), statsOfTier(tier), isFixed(tier), colour);
}

/** The stats a tier shows: its attack, defence and upkeep. */
function statsOfTier(tier) {
  return { attack: attackOf(tier), defense: defenseOf(tier), upkeep: upkeepOf(tier) };
}

/**
 * A unit's stats as rows of icons. A fixed building is drawn inside a square, with smaller
 * rows. Upkeep is shown in coral, the colour of upkeep on the readouts.
 */
function drawUnitBody(ctx, p, stats, building, colour) {
  if (building) {
    const side = HEX * 0.8;
    ctx.beginPath();
    ctx.rect(p.x - side / 2, p.y - side / 2, side, side);
    ctx.fillStyle = css(c.INK);
    ctx.fill();
    ctx.strokeStyle = css(colour);
    ctx.lineWidth = HEX * 0.08;
    ctx.stroke();
  }
  drawStack(ctx, p, statRows(stats, colour), building ? TOWER_LAYOUT : UNIT_LAYOUT);
}

/** The three rows for a set of stats: swords, shields, and coins for upkeep. */
function statRows(stats, colour) {
  return [
    { kind: 'attack', count: stats.attack, colour },
    { kind: 'defense', count: stats.defense, colour },
    { kind: 'upkeep', count: stats.upkeep, colour: c.CORAL },
  ];
}

/**
 * Stacks the rows vertically, centred on `p`, skipping any row with nothing in it: the rows
 * that remain are centred on `p` as well.
 */
function drawStack(ctx, p, rows, layout) {
  const shown = rows.filter((r) => r.count > 0);
  const top = p.y + ((shown.length - 1) * layout.gap) / 2;
  shown.forEach((r, i) => drawRow(ctx, { x: p.x, y: top - i * layout.gap }, r, layout));
}

/**
 * One horizontal row of `count` icons, centred on `at`. The icons sit side by side, and are
 * drawn closer together, overlapping, once they would run wider than `layout.width`.
 */
function drawRow(ctx, at, row, layout) {
  const { size, width } = layout;
  const n = row.count;
  const pitch = n === 1 ? 0 : Math.max(0, Math.min(size * 1.1, (width - size) / (n - 1)));
  const start = at.x - (pitch * (n - 1)) / 2;
  for (let i = 0; i < n; i++) drawIcon(ctx, row.kind, start + i * pitch, at.y, size, row.colour);
}

/**
 * Hex outlines. Every hex is outlined in its owner's colour, or dark when neutral. An edge
 * shared by two hexes of the same faction is not drawn, so each faction's land reads as
 * one region.
 */
function drawBorders(ctx, world, cam) {
  const owners = new Map();
  for (const id of world.query('HexPos', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    owners.set(key(h), { hex: h, owner: world.get(id, 'Owner').owner });
  }
  const arcs = roundedHex(HEX * 0.97);
  const lw = 1.5 * cam.scale;
  for (const { hex, owner } of owners.values()) {
    const faction = owner !== null && owner < FACTIONS;
    const colour = faction ? c.FACTION_COLOURS[owner] : c.INK;
    const around = neighbors(hex);
    // Direction k points at the edge whose normal is at -60°·k, which is edge (5 - k).
    for (let k = 0; k < 6; k++) {
      const n = owners.get(key(around[k]));
      if (faction && n && n.owner === owner) continue;
      const edge = (5 + 6 - k) % 6;
      const next = (edge + 1) % 6;
      const p = worldPos(hex);
      ctx.beginPath();
      // The edge with the rounded corner arcs on either side of it.
      const run = [...Array(ARC_POINTS).keys()].map((i) => arcs[edge * ARC_POINTS + i]);
      run.push(...[...Array(ARC_POINTS).keys()].map((i) => arcs[next * ARC_POINTS + i]));
      run.forEach((pt, i) => (i === 0 ? ctx.moveTo(p.x + pt.x, p.y + pt.y) : ctx.lineTo(p.x + pt.x, p.y + pt.y)));
      ctx.strokeStyle = css(colour);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }
}

/**
 * A row of gold shields on every owned hex that something defends, one for each point of
 * defence. A hex with a unit or town on it keeps the row in its upper-right corner, clear of
 * the unit.
 */
function drawShields(ctx, world) {
  const occupied = new Set(snapshot(world).map((u) => key(u.hex)));
  const towns = new Set(world.query('HexPos', 'Town').map((id) => key(world.get(id, 'HexPos').hex)));
  for (const id of world.query('HexPos', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    if (owner === null) continue;
    const power = protectionAt(world, h);
    if (power === 0) continue;
    const p = worldPos(h);
    const busy = occupied.has(key(h)) || towns.has(key(h));
    const at = busy ? { x: p.x + HEX * 0.42, y: p.y + HEX * 0.42 } : p;
    drawRow(ctx, at, { kind: 'defense', count: power, colour: c.GOLD }, { size: HEX * 0.3, width: HEX * 0.6 });
  }
}

/** The coin each owned tile earns, drawn in screen pixels below the tile. */
function drawCoinLabels(ctx, s, cam) {
  ctx.font = '9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = css(c.GOLD);
  for (let f = 0; f < FACTIONS; f++) {
    for (const province of territory.provinces(s.world, f)) {
      for (const h of province.tiles) {
        const p = worldPos(h);
        const sp = toScreen(cam, { x: p.x, y: p.y - HEX * 0.7 });
        ctx.fillText('+1', sp.x, sp.y);
      }
    }
  }
}
