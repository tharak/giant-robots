// What runs along the edges of the hexes, for both the flat map (render.js) and the one in 3D (view3d/board.js): the outline of
// each region, the borders of the hexes a unit can go to and of the one whose unit has its turn, and which hexes each side fences.

import { FACTION_COLOURS, PREY, MOUNTAIN_LINE, GRID, HIGHLIGHT, DANGER } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';
import { GROUNDS } from '../map/ground.js';
import { distance } from '../core/hex.js';

// The six edges of a hex, each as its two corners (fractions of the hex's width and height) and
// the neighbour across it, as a step in rows and in half-hex columns.
export const EDGES = [
  { from: [0.5, 0], to: [1, 0.25], row: -1, half: 1 },
  { from: [1, 0.25], to: [1, 0.75], row: 0, half: 2 },
  { from: [1, 0.75], to: [0.5, 1], row: 1, half: 1 },
  { from: [0.5, 1], to: [0, 0.75], row: 1, half: -1 },
  { from: [0, 0.75], to: [0, 0.25], row: 0, half: -2 },
  { from: [0, 0.25], to: [0.5, 0], row: -1, half: -1 },
];

/** Where a cell's column is in half-hexes, as EDGES steps through them. */
export const half = (c) => c.col * 2 + (c.odd ? 1 : 0);
/** The name of a cell's place. */
export const place = (c) => `${c.row},${half(c)}`;
/** The name of the place across the edge `e` of the cell `c`. */
export const across = (c, e) => `${c.row + e.row},${half(c) + e.half}`;

/**
 * The region a hex is drawn as part of, or null for a hex drawn alone (neutral land): its owner's
 * province, or its terrain for water and mountains. Hexes of one region run together, outlined
 * only where the region changes.
 */
function regionOf(c) {
  if (c.owner !== null && c.owner !== undefined) return `owner ${c.owner}`;
  if (c.terrain === TERRAIN.BELOW_LAND || c.terrain === TERRAIN.ABOVE_LAND) return `terrain ${c.terrain}`;
  return null;
}

/** The neon line of a cell's region (regionOf): its owner's colour, or its ground's. */
function lineColour(c) {
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) return FACTION_COLOURS[c.owner];
  if (c.terrain === TERRAIN.ABOVE_LAND) return MOUNTAIN_LINE;
  if (c.terrain === TERRAIN.BELOW_LAND) return null;
  return GRID;
}

/**
 * The border of a hex the held unit can go to (`ring`), in place of its own: in another colour
 * if an enemy could strike it there, and dashed if getting there takes a roll; that of an enemy it can strike (`prey`);
 * or, `bold`, that of the unit whose turn it is, whose hex is filled too.
 * { colour, dashed, bold }, or null for any other hex.
 */
export function markBorder(c) {
  if (c.acting) return { colour: HIGHLIGHT, dashed: false, bold: true };
  if (c.mark === 'ring') return { colour: c.danger ? DANGER : HIGHLIGHT, dashed: c.chance < 1, bold: false };
  if (c.mark === 'prey') return { colour: PREY, dashed: false, bold: false };
  return null;
}

/**
 * The board's lines: { cell, edge, colour, dashed, bold, marked } for each edge of a hex that has one. A region (a province, a
 * mountain field) is one outline in its colour round all its hexes; a neutral land hex is outlined on its own, in the
 * grid's violet; water has none. A hex a unit can go to has its own border in the colour of that (markBorder) in place of
 * these: those are `marked`, and come last, the hex of the unit whose turn it is after all others.
 */
export function outlines(cells) {
  const regionAt = new Map(cells.map((c) => [place(c), regionOf(c)]));
  const lines = [];
  const marked = [];
  for (const cell of cells) {
    const mark = markBorder(cell);
    if (mark) {
      for (const edge of EDGES) marked.push({ cell, edge, ...mark, marked: true });
      continue;
    }
    const colour = lineColour(cell);
    const region = regionOf(cell);
    if (colour === null) continue;
    for (const edge of EDGES) {
      // Inside a region, the edges between its own hexes are left out.
      if (region !== null && regionAt.get(across(cell, edge)) === region) continue;
      lines.push({ cell, edge, colour, dashed: false, bold: false, marked: false });
    }
  }
  return [...lines, ...marked.sort((a, b) => a.bold - b.bold)];
}

/**
 * The hexes each side fences, side -> the places of its cells: its own in the zone of each unit that fences (a mothership, a
 * tower) but one being held, none in a nebula but the unit's own. Fences of one side that touch merge into one.
 */
export function fencedBy(cells) {
  const fenced = new Map();
  for (const c of cells) {
    if (c.held || !c.fence || c.side === undefined || !c.h) continue;
    if (!fenced.has(c.side)) fenced.set(c.side, new Set());
    for (const o of cells) {
      if (o.owner !== c.side) continue;
      if (distance(c.h, o.h) > (c.range ?? 0) || (GROUNDS[o.ground]?.barren && o !== c)) continue;
      fenced.get(c.side).add(place(o));
    }
  }
  return fenced;
}
