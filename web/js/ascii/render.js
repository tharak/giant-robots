// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.
//
// The map is isometric: the board is tilted (squashed to TILT of its height), and what stands on a
// tile (a unit, a base) is a piece drawn upright on the tile's middle, back rows first, so a piece in
// front overlaps the ones behind. A piece's image can be a 3D render: it is only anchored by its
// foot. Ground no unit can enter, below or above land, holds nothing: it is shaded as closed.

import { STAT, EMOJI_LEGEND, isPaintedShip } from './view.js';
import { spriteElement, spriteUrl } from './sprites.js';
import { FACTION_COLOURS, REBEL_BELT, REACH, MOUNTAIN_LINE, BELOW_LINE, GRID, HIGHLIGHT, css } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';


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
  inner.append(ground, closedGround(cells, geo), neonLines(cells, geo), fenceLines(cells, geo), radar, stats, pieces, marks);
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

/** The neon line of a cell's region (regionOf): its owner's colour, or its ground's. */
function lineColour(c) {
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) return FACTION_COLOURS[c.owner];
  if (c.terrain === TERRAIN.ABOVE_LAND) return MOUNTAIN_LINE;
  if (c.terrain === TERRAIN.BELOW_LAND) return BELOW_LINE;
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
        // Inside a region, the edges between its own hexes are left out, and the void below land
        // has no line where the map ends: it only edges the ground it meets.
        const across = regionAt.get(`${c.row + e.row},${half(c) + e.half}`);
        if (region !== null && across === region) continue;
        if (c.terrain === TERRAIN.BELOW_LAND && across === undefined) continue;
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

/**
 * Ground no unit can enter, as one SVG layer under the neon lines. It holds nothing; its shading
 * alone says it is closed. Below land is a black void under a faint steel grid, darker than the
 * stars round it; above land a slate wall with diagonal warning stripes. The patterns are in the
 * board's own space, so each runs on across a stretch of hexes as one surface.
 */
let groundIds = 0;
function closedGround(cells, { W, Ht, rowStep, top }) {
  // Each map has its own patterns: a page can show several maps, at different sizes.
  const id = `ground-${++groundIds}`;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const grid = Math.max(6, W * 0.12);
  const stripe = Math.max(3, W * 0.07);
  svg.innerHTML = `<defs>
    <pattern id="${id}-below" patternUnits="userSpaceOnUse" width="${grid}" height="${grid}" patternTransform="rotate(30)">
      <rect width="${grid}" height="${grid}" fill="#010104"/>
      <path d="M0,0H${grid}M0,0V${grid}" stroke="${css(BELOW_LINE)}" stroke-opacity=".45" stroke-width="1"/>
    </pattern>
    <pattern id="${id}-above" patternUnits="userSpaceOnUse" width="${stripe * 2}" height="${stripe * 2}" patternTransform="rotate(-45)">
      <rect width="${stripe * 2}" height="${stripe * 2}" fill="#23263b"/>
      <rect width="${stripe}" height="${stripe * 2}" fill="#4b5172"/>
    </pattern>
  </defs>`;
  for (const [terrain, fill] of [[TERRAIN.BELOW_LAND, `url(#${id}-below)`], [TERRAIN.ABOVE_LAND, `url(#${id}-above)`]]) {
    let d = '';
    for (const c of cells) {
      if (c.terrain !== terrain) continue;
      const x = c.col * W + (c.odd ? W / 2 : 0);
      const y = top + c.row * rowStep;
      d += `M${x + W / 2},${y}L${x + W},${y + Ht * 0.25}L${x + W},${y + Ht * 0.75}L${x + W / 2},${y + Ht}L${x},${y + Ht * 0.75}L${x},${y + Ht * 0.25}Z`;
    }
    if (!d) continue;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    // A hair of the same fill round each hex, so no seam shows between them.
    path.setAttribute('stroke', fill);
    path.setAttribute('stroke-width', '1');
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

/** How many rows of small hexagons an energy belt has. */
const BELT_ROWS = 3;
/** How bright each row of a belt is, from the border inwards. */
const BELT_GLOW = [1, 0.65, 0.4];

/** The colour of the energy belt of `side`: its faction's colour, or a pale grey for the rebels. */
const beltColour = (side) => FACTION_COLOURS[side] ?? REBEL_BELT;

/**
 * The fences as one SVG layer: each fence is an energy belt in its side's colour, BELT_ROWS rows of
 * small hexagons running just inside the neon rim along every edge whose neighbour is not in the
 * same fence, so the belt goes round all the fence's hexes and the rim keeps the province's colour.
 *
 * The belt is laid out on the board as if seen from above, then squashed to the board's tilt. The
 * small hexagons stand on a vertex across the edge, touching their neighbours in a row, the rows
 * offset by half a hexagon as in a honeycomb. Each row is cut at the corners on the bisector: at a
 * corner that turns into the fence (a hex corner, 120 degrees) a row ends short, at one that turns
 * out of it (240 degrees, where two of the fence's hexes meet) it runs on, so the rows of two edges
 * meet.
 */
function fenceLines(cells, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences hexmap-belts');
  const fencesAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, (c.fences ?? []).map((f) => f.id)]));
  const tilt = Ht / ((W * 2) / Math.sqrt(3));
  const H = Ht / tilt;
  const r = Math.max(2, W * 0.038); // a small hexagon's radius
  const step = Math.sqrt(3) * r; // from one to the next in a row
  const rowGap = 1.5 * r; // from one row to the next
  const first = rimInset(W) * 2 + r; // the outer row's middle, in from the edge
  const cut = Math.tan(Math.PI / 6); // how far a row ends short (or runs on) per px of depth
  const small = r * 0.8; // drawn a little smaller, so the honeycomb shows its seams
  // The path of each side's belt, row by row.
  const paths = new Map();
  const add = (side, k, d) => {
    if (!paths.has(side)) paths.set(side, Array.from({ length: BELT_ROWS }, () => ''));
    paths.get(side)[k] += d;
  };
  const inFence = (c, e, id) => (fencesAt.get(`${c.row + e.row},${half(c) + e.half}`) ?? []).includes(id);
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = (top + c.row * rowStep) / tilt; // seen from above
    for (const { id, side } of c.fences ?? []) {
      EDGES.forEach((e, i) => {
        if (inFence(c, e, id)) return;
        const ax = x + e.from[0] * W;
        const ay = y + e.from[1] * H;
        const bx = x + e.to[0] * W;
        const by = y + e.to[1] * H;
        const L = Math.hypot(bx - ax, by - ay);
        const ux = (bx - ax) / L;
        const uy = (by - ay) / L;
        // Inwards: towards the hex's middle.
        let nx = -uy;
        let ny = ux;
        if ((x + W / 2 - ax) * nx + (y + H / 2 - ay) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        // A corner turns out of the fence where the hex across the next edge round it is in the fence.
        const startOut = inFence(c, EDGES[(i + 5) % 6], id);
        const endOut = inFence(c, EDGES[(i + 1) % 6], id);
        for (let k = 0; k < BELT_ROWS; k++) {
          const depth = first + k * rowGap;
          const from = (startOut ? -1 : 1) * depth * cut + step * 0.3;
          const to = L - (endOut ? -1 : 1) * depth * cut - step * 0.3;
          // Every row is phased from the edge's middle, so the rows interlock.
          const phase = L / 2 + (k % 2) * (step / 2);
          for (let j = Math.ceil((from - phase) / step); phase + j * step <= to; j++) {
            const t = phase + j * step;
            const cx = ax + ux * t + nx * depth;
            const cy = ay + uy * t + ny * depth;
            let d = '';
            for (let v = 0; v < 6; v++) {
              // A vertex across the edge: along the inward normal, then round in 60 degree steps.
              const angle = (v * Math.PI) / 3;
              const px = cx + small * (Math.cos(angle) * nx - Math.sin(angle) * ux);
              const py = cy + small * (Math.cos(angle) * ny - Math.sin(angle) * uy);
              d += `${v ? 'L' : 'M'}${px.toFixed(1)},${(py * tilt).toFixed(1)}`;
            }
            add(side, k, `${d}Z`);
          }
        }
      });
    }
  }
  for (const [side, rows] of paths) {
    const colour = css(beltColour(side));
    const g = document.createElementNS(ns, 'g');
    // The glow of the field.
    g.style.filter = `drop-shadow(0 0 ${Math.max(2, W * 0.03)}px ${colour})`;
    rows.forEach((d, k) => {
      if (!d) return;
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', colour);
      path.setAttribute('fill-opacity', String(0.28 * BELT_GLOW[k]));
      path.setAttribute('stroke', colour);
      path.setAttribute('stroke-opacity', String(BELT_GLOW[k]));
      path.setAttribute('stroke-width', String(Math.max(0.8, W * 0.008)));
      path.setAttribute('stroke-linejoin', 'round');
      g.append(path);
    });
    svg.append(g);
  }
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
  // Below and above land are closed ground, shaded by closedGround: a void, a wall.
  const closed = c.terrain === TERRAIN.BELOW_LAND ? ' below' : c.terrain === TERRAIN.ABOVE_LAND ? ' above' : '';
  hex.className = `hex${closed}${c.mark ? ` ${c.mark}` : ''}`;
  hex.style.left = '0px';
  hex.style.top = '0px';
  hex.style.width = `${W}px`;
  hex.style.height = `${H}px`;
  const face = document.createElement('span');
  face.className = 'face';
  face.style.fontSize = `${W * 0.34}px`;
  // The hex is open, its outline drawn by neonLines. A held hex is tinted the very colour of its
  // outline (lineColour), edge to edge, so a province is one patch of its colour inside a rim of
  // the same colour, with no seams between its hexes; a rebel on a hex shows by its grey ship, not
  // by the hex. A unit that has acted is dimmed. The reach mark is a hex outline at 80% of each
  // hex the player's units can take.
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) hex.style.backgroundColor = `${css(FACTION_COLOURS[c.owner])}38`;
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
  for (const { emoji, sprite, swatch, open, ground, belt, label } of EMOJI_LEGEND) {
    const line = document.createElement('div');
    line.className = 'legend-row';
    const mark = document.createElement('span');
    mark.className = 'legend-emoji';
    if (swatch !== undefined) {
      // A small hex as the board draws it: a neon outline round a faint tint.
      mark.classList.add('legend-swatch');
      mark.style.setProperty('--swatch', css(swatch));
      if (open) mark.classList.add('open');
      // Ground no unit can enter shows its own shading, as on the board.
      if (ground) mark.classList.add(ground);
      if (belt) mark.classList.add('belt');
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
