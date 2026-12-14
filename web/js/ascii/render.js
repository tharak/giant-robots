// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.
//
// The map is isometric: the board is tilted (squashed to TILT of its height), land tiles are raised
// slabs with a darker side, water lies a little lower, and what stands on a tile (a unit, a base,
// a mountain) is a piece drawn upright on the tile's middle, back rows first, so a piece in front
// overlaps the ones behind. A piece's image can be a 3D render: it is only anchored by its foot.

import { STAT, EMOJI_LEGEND, isPaintedShip } from './view.js';
import { spriteElement, spriteUrl } from './sprites.js';
import { FACTION_COLOURS, REACH, FENCE, MOUNTAIN_LINE, GRID, HIGHLIGHT, css } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';

/** The colour of each terrain that has one; land keeps the plain hex colour. */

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


/** Whether a unit (or a base, or the held unit) stands on the cell. */
const hasUnit = (c) => Boolean(c.sprite) || c.attack > 0 || c.label !== null;

/** A number from the hex `h` alone, the same at every draw, to pick a terrain piece. */
function hexHash(h) {
  let x = Math.imul(h.q, 73856093) ^ Math.imul(h.r, 19349663);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x ^ (x >>> 16)) >>> 0;
}

/** The six steps to a hex's neighbours, in axial (q, r). */
const AXIAL_STEPS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const axialKey = (q, r) => `${q},${r}`;
/** Hex steps between two axial hexes. */
const hexSteps = (dq, dr) => (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;

/**
 * The 3D pieces of the scenery, as a Map from an anchor hex's key to { sprite, scale }. A stretch
 * of water or of mountains is scenery as a whole: from its deepest hex outwards (the one furthest
 * from any other ground), each piece takes as big a patch as fits, a lone hex (radius 0), 3 hexes
 * across (1) or 5 (2), and the next goes on the deepest hex left. So open space holds a few large
 * pieces and a narrow strait small ones. By size:
 *   water      a comet (one of two), a big comet, a giant comet; pieces keep a hex of space
 *              between them
 *   mountains  an asteroid (or, one in six, a small wreck), a big asteroid, a huge asteroid or a
 *              broken mothership; every mountain hex is part of a piece
 * The pieces follow from the terrain alone, so they stay put as the game goes on.
 */
function sceneryPieces(cells) {
  const kindOf = (c) => (c.terrain === TERRAIN.WATER ? 'water' : c.terrain === TERRAIN.MOUNTAIN ? 'mountain' : null);
  const at = new Map();
  for (const c of cells) if (c.h) at.set(axialKey(c.h.q, c.h.r), c);
  // Depth: 1 on a hex beside other ground, one more each hex further in. A hex off the map is
  // not other ground: a region running off the edge goes on.
  const depth = new Map();
  let frontier = [];
  for (const c of cells) {
    const kind = c.h && kindOf(c);
    if (!kind) continue;
    const edge = AXIAL_STEPS.some(([dq, dr]) => {
      const n = at.get(axialKey(c.h.q + dq, c.h.r + dr));
      return n && kindOf(n) !== kind;
    });
    if (edge) {
      depth.set(c, 1);
      frontier.push(c);
    }
  }
  for (let d = 2; frontier.length; d++) {
    const next = [];
    for (const c of frontier) {
      for (const [dq, dr] of AXIAL_STEPS) {
        const n = at.get(axialKey(c.h.q + dq, c.h.r + dr));
        if (n && kindOf(n) === kindOf(c) && !depth.has(n)) {
          depth.set(n, d);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  const order = cells
    .filter((c) => c.h && kindOf(c))
    .sort((a, b) => (depth.get(b) ?? 9) - (depth.get(a) ?? 9) || hexHash(a.h) - hexHash(b.h));
  const covered = new Set();
  const free = (c, r) => {
    for (let dq = -r; dq <= r; dq++) {
      for (let dr = -r; dr <= r; dr++) {
        if (hexSteps(dq, dr) > r) continue;
        const n = at.get(axialKey(c.h.q + dq, c.h.r + dr));
        if (n && (covered.has(n) || kindOf(n) !== kindOf(c))) return false;
      }
    }
    return true;
  };
  const cover = (c, r) => {
    for (let dq = -r; dq <= r; dq++) {
      for (let dr = -r; dr <= r; dr++) {
        if (hexSteps(dq, dr) > r) continue;
        const n = at.get(axialKey(c.h.q + dq, c.h.r + dr));
        if (n) covered.add(n);
      }
    }
  };
  const pieces = new Map();
  for (const c of order) {
    if (covered.has(c) || hasUnit(c)) continue;
    let r = Math.min(2, (depth.get(c) ?? 3) - 1);
    while (r > 0 && !free(c, r)) r--;
    const n = hexHash(c.h);
    const water = kindOf(c) === 'water';
    let piece;
    if (water) piece = [{ sprite: `comet-${1 + (n % 2)}`, scale: 1 }, { sprite: 'comet-big', scale: 2.6 }, { sprite: 'comet-giant', scale: 4 }][r];
    else if (r === 2) piece = { sprite: n % 2 ? 'mothership' : 'asteroid-huge', scale: 4 };
    else if (r === 1) piece = { sprite: 'asteroid-big', scale: 2.6 };
    else piece = { sprite: n % 6 === 0 ? `wreck-${1 + ((n >>> 3) % 2)}` : `asteroid-${1 + ((n >>> 3) % 3)}`, scale: 1 };
    pieces.set(axialKey(c.h.q, c.h.r), { sprite: `3d/terrain2d/${piece.sprite}`, scale: piece.scale });
    // Water keeps a hex of open space round each piece.
    cover(c, water ? r + 1 : r);
  }
  return pieces;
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
  const scenery = sceneryPieces([...map.cells]);
  const floor = document.createElement('div');
  floor.className = 'hexmap-marks hexmap-floor';
  // The stacks lie on the tiles: over the lines and the radar, under the pieces.
  const stats = document.createElement('div');
  stats.className = 'hexmap-marks hexmap-stats';
  const cells = [...map.cells].sort((p, q) => p.row - q.row || p.col - q.col);
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    const listen = (node) => {
      node.addEventListener('mouseenter', () => showRadar(radar, c, x, y, geo));
      if (hooks.onEnter) node.addEventListener('mouseenter', () => hooks.onEnter(c.h));
      if (!hooks.onPress) return;
      // The right button acts as it goes down; the left as it comes up on the hex it went down
      // on, so a drag of the map (game/pan.js) is not a click.
      node.addEventListener('mousedown', (e) => {
        if (e.button === 0) pressedHex = c.h;
        else hooks.onPress(c.h, e.button);
      });
      node.addEventListener('mouseup', (e) => {
        const down = pressedHex;
        pressedHex = null;
        if (e.button === 0 && down && c.h && down.q === c.h.q && down.r === c.h.r) hooks.onPress(c.h, 0);
      });
    };
    const hex = hexElement(c, W, Ht);
    hex.style.left = `${x}px`;
    hex.style.top = `${y}px`;
    listen(hex);
    ground.append(hex);
    // A redraw keeps the radar on the hex the pointer is over.
    if (radarHex && c.h && c.h.q === radarHex.q && c.h.r === radarHex.r) showRadar(radar, c, x, y, geo);
    // The scenery lies flat on the hexes, as seen from above, squashed to the board's tilt.
    const patch = c.h ? scenery.get(axialKey(c.h.q, c.h.r)) : null;
    if (patch) {
      const width = W * FRAME_3D * patch.scale;
      const img = spriteElement(patch.sprite, 1, { width });
      img.classList.add('floor-art');
      img.style.height = `${width * TILT}px`;
      img.style.left = `${x + W / 2}px`;
      img.style.top = `${y + Ht / 2}px`;
      floor.append(img);
    }
    const piece = pieceElement(c, W);
    if (piece) {
      // It stands with its foot a little below the tile's middle.
      piece.style.left = `${x + W / 2}px`;
      piece.style.top = `${y + Ht * 0.62}px`;
      listen(piece);
      pieces.append(piece);
    }
    for (const m of statIcons(c, geo)) {
      m.style.left = `${x + parseFloat(m.style.left)}px`;
      m.style.top = `${y + parseFloat(m.style.top)}px`;
      stats.append(m);
    }
    for (const m of hexMarks(c, geo)) {
      m.style.left = `${x + parseFloat(m.style.left)}px`;
      m.style.top = `${y + parseFloat(m.style.top)}px`;
      marks.append(m);
    }
  }
  inner.append(ground, floor, neonLines(cells, geo), fenceLines(cells, geo), radar, stats, pieces, marks);
  inner.addEventListener('mouseleave', () => {
    radarHex = null;
    radar.hidden = true;
  });
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
}

/** The hex the left button went down on, till it comes up. */
let pressedHex = null;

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

/** The neon line of a cell's region (regionOf), or null for none: water is open space. */
function lineColour(c) {
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) return FACTION_COLOURS[c.owner];
  if (c.terrain === TERRAIN.MOUNTAIN) return MOUNTAIN_LINE;
  if (c.terrain === TERRAIN.WATER) return null;
  return GRID;
}

/**
 * The board's neon lines, as one SVG layer. The hexes are open: what shows of them is these lines.
 * A region (a province, a mountain field) is one outline in its colour round all its hexes; a
 * neutral land hex is outlined on its own, in the grid's violet; water has none. Each line runs
 * a little inside its hex, so where two regions meet both their lines show, side by side. A
 * selected hex gets a yellow ring inside its outline.
 */
function neonLines(cells, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences hexmap-neon');
  const regionAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, regionOf(c)]));
  const paths = new Map(); // colour -> path data
  const add = (colour, d) => paths.set(colour, (paths.get(colour) ?? '') + d);
  const edge = insetEdge(W, Ht);
  const inset = rimInset(W);
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    const colour = lineColour(c);
    const region = regionOf(c);
    if (colour !== null) {
      for (const e of EDGES) {
        // Inside a region, the edges between its own hexes are left out.
        if (region !== null && regionAt.get(`${c.row + e.row},${half(c) + e.half}`) === region) continue;
        add(colour, edge(x, y, e, inset));
      }
    }
    if (c.mark === 'ring') for (const e of EDGES) add(HIGHLIGHT, edge(x, y, e, inset * 4.5));
  }
  for (const [colour, d] of paths) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', css(colour));
    path.setAttribute('stroke-width', colour === GRID ? '1.5' : '2.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('fill', 'none');
    // The glow of a neon tube.
    path.style.filter = `drop-shadow(0 0 ${colour === GRID ? 2 : 4}px ${css(colour)})`;
    svg.append(path);
  }
  return svg;
}

/** How far in from its hex's edge a region's neon rim runs, in px, for hexes `W` px across. */
const rimInset = (W) => Math.max(1.5, W * 0.025);

/**
 * A function drawing edge `e` (of EDGES) of the hex whose box's top left is (x, y), pulled `inset`
 * px towards the middle of the hex along the edge's inward normal, as SVG path data.
 */
function insetEdge(W, Ht) {
  return (x, y, e, inset) => {
    const ax = x + e.from[0] * W;
    const ay = y + e.from[1] * Ht;
    const bx = x + e.to[0] * W;
    const by = y + e.to[1] * Ht;
    const cx = x + W / 2 - (ax + bx) / 2;
    const cy = y + Ht / 2 - (ay + by) / 2;
    const n = Math.hypot(cx, cy) || 1;
    return `M${ax + (cx / n) * inset},${ay + (cy / n) * inset}L${bx + (cx / n) * inset},${by + (cy / n) * inset}`;
  };
}

/**
 * The fences as one SVG layer: for each fence a hex is in, a line along every edge whose neighbour
 * is not in that fence, so each fence is one outline around all its hexes. It runs dashed just
 * inside the province's neon rim, never on it, so the rim keeps the province's colour.
 */
function fenceLines(cells, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const fencesAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, c.fences ?? []]));
  const edge = insetEdge(W, Ht);
  const inset = rimInset(W) * 2.6;
  let d = '';
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    for (const f of c.fences ?? []) {
      for (const e of EDGES) {
        if ((fencesAt.get(`${c.row + e.row},${half(c) + e.half}`) ?? []).includes(f)) continue;
        d += edge(x, y, e, inset);
      }
    }
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke', css(FENCE));
  path.setAttribute('stroke-width', String(Math.max(1.5, W * 0.022)));
  path.setAttribute('stroke-dasharray', `${Math.max(3, W * 0.05)} ${Math.max(3, W * 0.04)}`);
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
  const face = document.createElement('span');
  face.className = 'face';
  face.style.fontSize = `${W * 0.34}px`;
  // The hex is open, its outline drawn by neonLines. A held hex or a mountain is tinted the very
  // colour of its outline (lineColour), edge to edge, so a province is one patch of its colour
  // inside a rim of the same colour, with no seams between its hexes; a rebel on a hex shows by
  // its grey ship, not by the hex. A unit that has acted is dimmed. The reach mark is a hex
  // outline at 80% of each hex the player's units can take.
  const tint = lineColour(c);
  if (tint !== null && tint !== GRID) hex.style.background = `${css(tint)}${tint === MOUNTAIN_LINE ? '1c' : '38'}`;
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
 * its emoji if the image is missing. Null for a tile with
 * nothing standing on it. Its foot is at its left/top, which the caller sets. Sprites are scaled
 * so one 38px tall is 55% of the hex wide.
 */
export function pieceElement(c, W) {
  if (!hasUnit(c) || !c.emoji) return null;
  const piece = document.createElement('span');
  piece.className = 'piece';
  piece.style.fontSize = `${W * 0.42}px`;
  const emoji = () => document.createTextNode(c.emoji);
  if (c.sprite?.startsWith('3d/')) {
    // A 3D render: FRAME_3D hex widths wide, its foot FOOT_3D of the way up from the bottom.
    // Its frame is wider than a hex and mostly clear, so only a box over the unit's body takes the
    // pointer.
    piece.classList.add('piece-3d');
    piece.append(spriteElement(c.sprite, 1, { width: W * FRAME_3D, fallback: emoji }));
    // A faction's ship: its colour laid over the hull through the ship's paint mask, multiplied
    // into the light grey it is rendered in, so the shading stays.
    if (isPaintedShip(c.sprite) && FACTION_COLOURS[c.side] !== undefined) {
      const paint = document.createElement('span');
      paint.className = 'ship-paint';
      paint.style.background = css(FACTION_COLOURS[c.side]);
      const mask = `url("${spriteUrl(`${c.sprite}-paint`)}")`;
      paint.style.maskImage = mask;
      paint.style.webkitMaskImage = mask;
      piece.append(paint);
    }
    const hit = document.createElement('span');
    hit.className = 'piece-hit';
    piece.append(hit);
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
  const marks = [];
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
 * The stack on a hex, lying on the tile under whatever stands there: one row across the hex's
 * middle, a dagger for each point of attack, then a shield for each point of defence. A row wider
 * than the hex overlaps its icons. The unit is drawn over it (statIcons go in a layer under the
 * pieces).
 */
export function statIcons(c, { W, Ht }) {
  const size = W * 0.2; // px across each icon
  const width = W * 0.78; // widest the row may run
  const emoji = [...Array(Math.max(0, c.attack)).fill(STAT.attack), ...Array(Math.max(0, c.defense)).fill(STAT.defense)];
  const n = emoji.length;
  const pitch = n <= 1 ? 0 : Math.max(0, Math.min(size * 1.05, (width - size) / (n - 1)));
  const start = W / 2 - (pitch * (n - 1)) / 2;
  return emoji.map((e, i) => {
    const icon = document.createElement('span');
    icon.className = 'stat';
    icon.textContent = e;
    icon.style.left = `${start + i * pitch}px`;
    // A little in front of the middle, where the unit standing there overlaps it from above.
    icon.style.top = `${Ht * 0.74}px`;
    icon.style.fontSize = `${size}px`;
    return icon;
  });
}

/** Fills `root` with the legend of the emoji view: each emoji and what it stands for. */
export function renderEmojiLegend(root) {
  root.replaceChildren();
  for (const { emoji, sprite, swatch, open, label } of EMOJI_LEGEND) {
    const line = document.createElement('div');
    line.className = 'legend-row';
    const mark = document.createElement('span');
    mark.className = 'legend-emoji';
    if (swatch !== undefined) {
      // A small hex as the board draws it: a neon outline round a faint tint (water: just the dark).
      mark.classList.add('legend-swatch');
      mark.style.setProperty('--swatch', css(swatch));
      if (open) mark.classList.add('open');
    } else {
      const plain = () => document.createTextNode(emoji);
      // A 3D render shows as its icon, cropped to the unit.
      const name = sprite?.startsWith('3d/') && !sprite.startsWith('3d/terrain2d/') ? sprite.replace('3d/', '3d/icons/') : sprite;
      mark.append(name ? spriteElement(name, 18 / 38, { maxHeight: 18, fallback: plain }) : plain());
    }
    const text = document.createElement('span');
    text.textContent = label;
    line.append(mark, text);
    root.append(line);
  }
}
