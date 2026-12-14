// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.
//
// The map is isometric: the board is tilted (squashed to TILT of its height), land tiles are raised
// slabs with a darker side, water lies a little lower, and what stands on a tile (a unit, a base,
// a mountain) is a piece drawn upright on the tile's middle, back rows first, so a piece in front
// overlaps the ones behind. A piece's image can be a 3D render: it is only anchored by its foot.

import { STAT, EMOJI_LEGEND } from './view.js';
import { spriteElement } from './sprites.js';
import { FACTION_COLOURS, REBEL, REACH, FENCE, WATER, MOUNTAIN, GRID, NIGHT, css } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';

/** The colour of each terrain that has one; land keeps the plain hex colour. */
const TERRAIN_COLOURS = { [TERRAIN.WATER]: WATER, [TERRAIN.MOUNTAIN]: MOUNTAIN };

/** How tall the tilted board is drawn, as a share of its flat height. */
export const TILT = 0.6;
/** How thick a land tile's side is, and how far water lies below land, as a share of the hex width. */
const DEPTH = 0.09;
/**
 * The frame of the units' 3D renders (tools/render_units_3d.py): FRAME_3D hex widths wide, with
 * the unit's foot on the row FOOT_3D of the image's height up from its bottom (64 of 320 px).
 */
const FRAME_3D = 1.4;
/** Room above the top row for its pieces to stand in, as a share of the hex width. */
const HEADROOM = 0.7;

/** The colour a tile's top is drawn in: its owner's, a rebel's grey, its terrain's, or plain land. */
function tileColour(c) {
  if (c.rebel) return REBEL;
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) return FACTION_COLOURS[c.owner];
  return TERRAIN_COLOURS[c.terrain] ?? NIGHT;
}

/** `colour` darkened to `k` of its brightness, as CSS: a tile's side. */
function shade(colour, k) {
  const ch = (shift) => Math.round(((colour >> shift) & 0xff) * k);
  return css((ch(16) << 16) | (ch(8) << 8) | ch(0));
}

/** Whether a unit (or a base, or the held unit) stands on the cell. */
const hasUnit = (c) => Boolean(c.sprite) || c.attack > 0 || c.label !== null;

/** A number from the hex `h` alone, the same at every draw, to pick a terrain piece. */
function hexHash(h) {
  let x = Math.imul(h.q, 73856093) ^ Math.imul(h.r, 19349663);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * The 3D piece standing on a hex with no unit, by its terrain: on a mountain an asteroid (one of
 * three) or, on one hex in six, a broken ship; on water (the dark between islands) a dark hole on
 * one hex in three, else nothing. Picked by the hex, so it stays put.
 */
function terrainSprite(c) {
  if (hasUnit(c) || !c.h) return null;
  const n = hexHash(c.h);
  if (c.terrain === TERRAIN.MOUNTAIN) return n % 6 === 0 ? `3d/terrain/wreck-${1 + ((n >>> 3) % 2)}` : `3d/terrain/asteroid-${1 + ((n >>> 3) % 3)}`;
  if (c.terrain === TERRAIN.WATER) return n % 3 === 0 ? '3d/terrain/dark-hole' : null;
  return null;
}

/**
 * The region a hex is drawn as part of, or null for a hex drawn alone (neutral land): its owner's
 * province, or its terrain for water and mountains. Hexes of one region run together, outlined
 * only where the region changes.
 */
function regionOf(c) {
  if (c.owner !== null && c.owner !== undefined) return `owner ${c.owner}`;
  if (c.terrain === TERRAIN.WATER || c.terrain === TERRAIN.MOUNTAIN) return `terrain ${c.terrain}`;
  return null;
}

/**
 * Fills `root` with the hex map `map` (from emojiHexes) at `hexWidth` px per hex. `hooks` may give
 * `onEnter(hex)` and `onLeave()` for the pointer, and `onPress(hex, button)` for a mouse button.
 */
export function drawEmojiMap(root, map, hexWidth, hooks = {}) {
  const W = hexWidth;
  const H = (W * 2) / Math.sqrt(3); // px from peak to peak, flat
  const Ht = H * TILT; // the same, tilted
  const rowStep = Ht * 0.75;
  const depth = W * DEPTH;
  const top = W * HEADROOM;
  root.replaceChildren();
  const inner = document.createElement('div');
  inner.className = 'hexmap';
  inner.style.width = `${map.cols * W + (map.odd ? W / 2 : 0)}px`;
  inner.style.height = `${top + (map.rows - 1) * rowStep + Ht + depth}px`;
  const geo = { W, Ht, rowStep, top, depth };
  // Pieces and stacks go in layers over every tile: inside a tile they would be clipped to its
  // outline. Back rows first, so what is in front is drawn over what is behind.
  const ground = document.createElement('div');
  ground.className = 'hexmap-ground';
  const pieces = document.createElement('div');
  pieces.className = 'hexmap-pieces';
  const marks = document.createElement('div');
  marks.className = 'hexmap-marks';
  const radar = radarElement(W);
  const cells = [...map.cells].sort((p, q) => p.row - q.row || p.col - q.col);
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const water = c.terrain === TERRAIN.WATER;
    const y = top + c.row * rowStep + (water ? depth : 0);
    const listen = (node) => {
      node.addEventListener('mouseenter', () => showRadar(radar, c, x, y, geo));
      if (hooks.onEnter) node.addEventListener('mouseenter', () => hooks.onEnter(c.h));
      if (hooks.onPress) node.addEventListener('mousedown', (e) => hooks.onPress(c.h, e.button));
    };
    // A land tile's side: the same hexagon a little lower, darker, showing under the tile's top.
    if (!water) {
      const side = document.createElement('div');
      side.className = 'hex-side';
      side.style.left = `${x}px`;
      side.style.top = `${y + depth}px`;
      side.style.width = `${W}px`;
      side.style.height = `${Ht}px`;
      side.style.background = shade(tileColour(c), 0.55);
      ground.append(side);
    }
    const hex = hexElement(c, W, Ht);
    hex.style.left = `${x}px`;
    hex.style.top = `${y}px`;
    listen(hex);
    ground.append(hex);
    // A redraw keeps the radar on the hex the pointer is over.
    if (radarHex && c.h && c.h.q === radarHex.q && c.h.r === radarHex.r) showRadar(radar, c, x, y, geo);
    const piece = pieceElement(c, W);
    if (piece) {
      // It stands with its foot a little below the tile's middle.
      piece.style.left = `${x + W / 2}px`;
      piece.style.top = `${y + Ht * 0.62}px`;
      listen(piece);
      pieces.append(piece);
    }
    for (const m of hexMarks(c, geo)) {
      m.style.left = `${x + parseFloat(m.style.left)}px`;
      m.style.top = `${y + parseFloat(m.style.top)}px`;
      marks.append(m);
    }
  }
  inner.append(ground, provinceLines(cells, geo), fenceLines(cells, geo), radar, pieces, marks);
  inner.addEventListener('mouseleave', () => {
    radarHex = null;
    radar.hidden = true;
  });
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
}

/** The dark line round a region: neon tiles read best parted by the dark. */
const NIGHT_LINE = 0x07051a;

/** The hex the radar is on: the one under the pointer, kept across redraws. */
let radarHex = null;
/** One turn of the radar's sweep, in ms (as in ascii.css). */
const SWEEP_MS = 2400;

/**
 * The radar shown on the hovered hex: a round scope lying flat on the board (squashed by TILT),
 * with range rings, a crosshair and bearing lines, a few blips, and a green sweep turning round
 * its middle with a fading trail. Hidden until the pointer is over a hex.
 */
function radarElement(W) {
  const D = W * 0.86;
  const radar = document.createElement('div');
  radar.className = 'radar';
  radar.hidden = true;
  radar.style.width = `${D}px`;
  radar.style.height = `${D}px`;
  radar.style.setProperty('--tilt', String(TILT));
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-50 -50 100 100');
  svg.setAttribute('class', 'radar-scope');
  const add = (tag, attrs) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    svg.append(node);
    return node;
  };
  add('circle', { r: 49, class: 'radar-face' });
  for (const r of [12, 24, 36]) add('circle', { r, class: 'radar-ring' });
  add('circle', { r: 48, class: 'radar-rim' });
  // The crosshair, and fainter bearing lines every 45 degrees.
  for (let a = 0; a < 180; a += 45) {
    const t = (a * Math.PI) / 180;
    add('line', { x1: -48 * Math.cos(t), y1: -48 * Math.sin(t), x2: 48 * Math.cos(t), y2: 48 * Math.sin(t), class: a % 90 ? 'radar-bearing' : 'radar-cross' });
  }
  // Ticks round the rim, every 10 degrees.
  for (let a = 0; a < 360; a += 10) {
    const t = (a * Math.PI) / 180;
    const r0 = a % 30 ? 45 : 42;
    add('line', { x1: r0 * Math.cos(t), y1: r0 * Math.sin(t), x2: 48 * Math.cos(t), y2: 48 * Math.sin(t), class: 'radar-tick' });
  }
  for (const [x, y] of [[17, -21], [-27, 9], [8, 30]]) add('circle', { cx: x, cy: y, r: 2.4, class: 'radar-blip' });
  const sweep = document.createElement('div');
  sweep.className = 'radar-sweep';
  radar.append(svg, sweep);
  return radar;
}

/** Puts the radar on cell `c`'s tile, whose top left is at (x, y), its sweep carrying on in step. */
function showRadar(radar, c, x, y, { W, Ht }) {
  radarHex = c.h ?? null;
  radar.hidden = false;
  radar.style.left = `${x + W / 2}px`;
  radar.style.top = `${y + Ht / 2}px`;
  // Every radar sweeps from the same moment, so a redraw or a move does not restart it.
  radar.style.setProperty('--sweep-delay', `${-(performance.now() % SWEEP_MS)}ms`);
}

// The six edges of a hex, each as its two corners (fractions of the hex's width and height) and
// the neighbour across it, as a step in rows and in half-hex columns.
const EDGES = [
  { from: [0.5, 0], to: [1, 0.25], row: -1, half: 1 },
  { from: [1, 0.25], to: [1, 0.75], row: 0, half: 2 },
  { from: [1, 0.75], to: [0.5, 1], row: 1, half: 1 },
  { from: [0.5, 1], to: [0, 0.75], row: 1, half: -1 },
  { from: [0, 0.75], to: [0, 0.25], row: 0, half: -2 },
  { from: [0, 0.25], to: [0.5, 0], row: -1, half: -1 },
];

/** The key of a cell's place, in rows and half-hex columns, as EDGES steps through them. */
const half = (c) => c.col * 2 + (c.odd ? 1 : 0);

/**
 * The regions' outlines as one SVG layer: provinces, and the stretches of water and of mountains
 * (regionOf). A region's hexes have rims of their own colour, so they join up; this draws the
 * dark line only along the edges where the region changes, so each region is one shape.
 */
function provinceLines(cells, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const regionAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, regionOf(c)]));
  let d = '';
  for (const c of cells) {
    const region = regionOf(c);
    if (region === null) continue;
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    for (const e of EDGES) {
      if (regionAt.get(`${c.row + e.row},${half(c) + e.half}`) === region) continue;
      d += `M${x + e.from[0] * W},${y + e.from[1] * Ht}L${x + e.to[0] * W},${y + e.to[1] * Ht}`;
    }
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke', css(NIGHT_LINE));
  // As wide as the rims of two hexes side by side (3px each), centred on the edge.
  path.setAttribute('stroke-width', '4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('fill', 'none');
  svg.append(path);
  return svg;
}

/**
 * The fences as one SVG layer: for each fence a hex is in, a line along every edge whose neighbour
 * is not in that fence, so each fence is one outline around all its hexes.
 */
function fenceLines(cells, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const fencesAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, c.fences ?? []]));
  let d = '';
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    for (const f of c.fences ?? []) {
      for (const e of EDGES) {
        if ((fencesAt.get(`${c.row + e.row},${half(c) + e.half}`) ?? []).includes(f)) continue;
        d += `M${x + e.from[0] * W},${y + e.from[1] * Ht}L${x + e.to[0] * W},${y + e.to[1] * Ht}`;
      }
    }
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke', css(FENCE));
  path.setAttribute('stroke-width', String(Math.max(2, W * 0.06)));
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('fill', 'none');
  svg.append(path);
  return svg;
}

/**
 * The top of one tile of the emoji view, `W` px across and `Ht` px tall (tilted): its colour, and
 * water's waves. The tile is positioned at the top left of its parent, which must be
 * `position: relative`. What stands on it is drawn by pieceElement, its stack and label by hexMarks.
 */
export function hexElement(c, W, Ht = (W * 2) / Math.sqrt(3)) {
  const H = Ht;
  const hex = document.createElement('div');
  hex.className = `hex${c.mark ? ` ${c.mark}` : ''}`;
  hex.style.left = '0px';
  hex.style.top = '0px';
  hex.style.width = `${W}px`;
  hex.style.height = `${H}px`;
  // A hex no one holds has a neon rim; regions take their own colour below.
  if (c.mark !== 'ring') hex.style.background = css(GRID);
  const face = document.createElement('span');
  face.className = 'face';
  face.style.fontSize = `${W * 0.34}px`;
  // The tile's owner colours the hex; a rebel's hex is the rebels' grey, and a unit that has
  // acted is dimmed. The selection marks are the rings, and the reach: a hex outline at 80% of
  // each hex the player's units can take, under the emoji, so the tile keeps its colour.
  // Water and mountains have their own colour.
  if (TERRAIN_COLOURS[c.terrain] !== undefined) {
    face.style.background = css(TERRAIN_COLOURS[c.terrain]);
    // Water and mountains run together like a province (regionOf).
    if (c.mark !== 'ring') hex.style.background = css(TERRAIN_COLOURS[c.terrain]);
    hex.classList.add('joined');
  }
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) {
    face.style.background = css(FACTION_COLOURS[c.owner]);
    // The rim too, so a province's hexes run together (provinceLines draws its outline); a
    // selection ring keeps its own colour.
    if (c.mark !== 'ring') hex.style.background = css(FACTION_COLOURS[c.owner]);
    // A little larger, so neighbouring hexes overlap and no hairline of the map shows between them.
    hex.classList.add('joined');
  }
  if (c.rebel) face.style.background = css(REBEL);
  if (c.mark === 'reach') {
    const NS = 'http://www.w3.org/2000/svg';
    const mark = document.createElementNS(NS, 'svg');
    mark.setAttribute('class', 'reach-mark');
    mark.setAttribute('viewBox', '0 0 100 100');
    mark.setAttribute('preserveAspectRatio', 'none');
    const outline = document.createElementNS(NS, 'polygon');
    outline.setAttribute('points', '50,0 100,25 100,75 50,100 0,75 0,25');
    outline.setAttribute('stroke', css(REACH));
    mark.append(outline);
    face.append(mark);
  }
  if (c.acted) face.classList.add('acted');
  hex.append(face);
  return hex;
}

/**
 * What stands on a tile `W` px across, upright: the unit's sprite, else its emoji, or the
 * terrain's piece (terrainSprite), its emoji if the image is missing. Null for a tile with
 * nothing standing on it. Its foot is at its left/top, which the caller sets. Sprites are scaled
 * so one 38px tall is 55% of the hex wide.
 */
export function pieceElement(c, W) {
  const scenery = terrainSprite(c);
  if (scenery) c = { ...c, sprite: scenery };
  else if (!hasUnit(c) || !c.emoji) return null;
  const piece = document.createElement('span');
  piece.className = 'piece';
  piece.style.fontSize = `${W * 0.42}px`;
  const emoji = () => document.createTextNode(c.emoji);
  if (c.sprite?.startsWith('3d/')) {
    // A 3D render: FRAME_3D hex widths wide, its foot FOOT_3D of the way up from the bottom.
    // Its frame is wider than a hex and mostly clear, so only a box over the unit's body takes the
    // pointer; scenery takes none, so a click on it goes to the hex under it.
    piece.classList.add('piece-3d');
    piece.append(spriteElement(c.sprite, 1, { width: W * FRAME_3D, fallback: emoji }));
    if (!scenery) {
      const hit = document.createElement('span');
      hit.className = 'piece-hit';
      piece.append(hit);
    }
  } else {
    piece.append(c.sprite ? spriteElement(c.sprite, (W * 0.55) / 38, { maxHeight: W * 1.1, fallback: emoji }) : emoji());
  }
  if (c.acted) piece.classList.add('acted');
  // The held unit, drawn under the pointer, and the hex it was picked up from.
  if (c.held) piece.classList.add('held');
  if (c.lifted) piece.classList.add('lifted');
  return piece;
}

/**
 * What is drawn over a tile (`geo` gives its width W and tilted height Ht): its stack, and a base's
 * label. Each is placed from the tile's top left corner.
 */
export function hexMarks(c, { W, Ht }) {
  const H = Ht;
  const marks = statIcons(c, W, H);
  if (c.label) {
    // A base's coins and the turn's change, at the bottom of the hex.
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = c.label;
    label.style.left = `${W / 2}px`;
    label.style.top = `${H * 0.62 + W * 0.36}px`;
    label.style.fontSize = `${Math.max(9, W * 0.15)}px`;
    marks.push(label);
  }
  return marks;
}

/**
 * The stack on a hex: the daggers for attack in a row above the
 * unit, the shields for defence in a row below it. A row with nothing in it is not drawn, and a
 * row wider than the hex overlaps its icons.
 */
function statIcons(c, W, H) {
  const size = W * 0.2; // px across each icon
  const width = W * 0.8; // widest a row may run
  // The daggers above the standing piece, the shields on the tile in front of its foot.
  const rows = [
    { emoji: STAT.attack, count: c.attack, y: -W * 0.62 },
    { emoji: STAT.defense, count: c.defense, y: W * 0.13 },
  ];
  const icons = [];
  for (const r of rows) {
    if (r.count <= 0) continue;
    const pitch = r.count === 1 ? 0 : Math.max(0, Math.min(size * 1.1, (width - size) / (r.count - 1)));
    const start = W / 2 - (pitch * (r.count - 1)) / 2;
    for (let i = 0; i < r.count; i++) {
      const icon = document.createElement('span');
      icon.className = 'stat';
      icon.textContent = r.emoji;
      icon.style.left = `${start + i * pitch}px`;
      icon.style.top = `${H * 0.62 + r.y}px`;
      icon.style.fontSize = `${size}px`;
      icons.push(icon);
    }
  }
  return icons;
}

/** Fills `root` with the legend of the emoji view: each emoji and what it stands for. */
export function renderEmojiLegend(root) {
  root.replaceChildren();
  for (const { emoji, sprite, swatch, label } of EMOJI_LEGEND) {
    const line = document.createElement('div');
    line.className = 'legend-row';
    const mark = document.createElement('span');
    mark.className = 'legend-emoji';
    if (swatch !== undefined) {
      mark.classList.add('legend-swatch');
      mark.style.background = css(swatch);
    } else {
      const plain = () => document.createTextNode(emoji);
      // A 3D render shows as its icon, cropped to the unit.
      const name = sprite?.startsWith('3d/') ? sprite.replace('3d/', '3d/icons/') : sprite;
      mark.append(name ? spriteElement(name, 18 / 38, { maxHeight: 18, fallback: plain }) : plain());
    }
    const text = document.createElement('span');
    text.textContent = label;
    line.append(mark, text);
    root.append(line);
  }
}
