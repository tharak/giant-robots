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
import { FACTION_COLOURS, REBEL_BELT, REACH, MOUNTAIN_LINE, GRID, HIGHLIGHT, css } from '../game/colours.js';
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

/** A number from the hex `h` alone, the same at every draw, to pick an asteroid cluster. */
function hexHash(h) {
  let x = Math.imul(h.q, 73856093) ^ Math.imul(h.r, 19349663);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x ^ (x >>> 16)) >>> 0;
}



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
  const beacon = beaconElement(W);
  // The stacks lie on the tiles: over the lines and the beacon, under the pieces.
  const stats = document.createElement('div');
  stats.className = 'hexmap-marks hexmap-stats';
  const cells = [...map.cells].sort((p, q) => p.row - q.row || p.col - q.col);
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    const listen = (node) => {
      node.addEventListener('mouseenter', () => showBeacon(beacon, c, x, y, geo));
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
    // A redraw keeps the beacon on the hex the pointer is over.
    if (beaconHex && c.h && c.h.q === beaconHex.q && c.h.r === beaconHex.r) showBeacon(beacon, c, x, y, geo);
    // Above land, a cluster of small asteroids floats over the hex.
    if (c.terrain === TERRAIN.ABOVE_LAND && c.h) {
      const rocks = document.createElement('span');
      rocks.className = 'piece piece-3d rocks';
      rocks.append(spriteElement(`3d/terrain/cluster-${1 + (hexHash(c.h) % 4)}`, 1, { width: W * FRAME_3D }));
      rocks.style.left = `${x + W / 2}px`;
      rocks.style.top = `${y + Ht * 0.62}px`;
      pieces.append(rocks);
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
  // The shield belts stand up from the board: the walls at the back of a belt go under the
  // pieces, those at the front over them, so a unit stands inside its belt.
  const belts = beltLayers(cells, geo);
  inner.append(ground, neonLines(cells, geo), belts.back, beacon, stats, pieces, belts.front, marks);
  inner.addEventListener('mouseleave', () => {
    beaconHex = null;
    beacon.setAttribute('hidden', '');
  });
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
}

/** The hex the left button went down on, till it comes up. */
let pressedHex = null;

/** The hex the beacon is on: the one under the pointer, kept across redraws. */
let beaconHex = null;

/**
 * The beacon shown on the hovered hex, in the player's colour: a ring lying flat on the hex
 * (squashed by TILT) and a beam of light standing up from its middle. Hidden until the pointer is
 * over a hex; it never takes the pointer.
 */
function beaconElement(W) {
  const colour = css(FACTION_COLOURS[0]);
  const rx = W * 0.34;
  const ry = rx * TILT;
  const beam = W * 0.95;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'beacon');
  svg.setAttribute('width', String(2 * rx + 8));
  svg.setAttribute('height', String(beam + ry + 8));
  svg.setAttribute('viewBox', `${-rx - 4} ${-beam - 4} ${2 * rx + 8} ${beam + ry + 8}`);
  svg.style.setProperty('--beacon', colour);
  svg.style.marginLeft = `${-rx - 4}px`;
  svg.style.marginTop = `${-beam - 4}px`;
  const id = `beacon-${++beaconIds}`;
  svg.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="${colour}" stop-opacity="1"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/>
    </linearGradient></defs>
    <ellipse class="beacon-glow" rx="${rx}" ry="${ry}" fill="${colour}" fill-opacity=".14"/>
    <ellipse class="beacon-ring" rx="${rx}" ry="${ry}" fill="none" stroke="${colour}" stroke-width="2"/>
    <ellipse rx="${rx * 0.18}" ry="${ry * 0.18}" fill="${colour}"/>
    <rect x="-1.5" y="${-beam}" width="3" height="${beam}" fill="url(#${id})"/>`;
  svg.setAttribute('hidden', '');
  return svg;
}
let beaconIds = 0;

/** Puts the beacon on cell `c`'s tile, whose top left is at (x, y). */
function showBeacon(beacon, c, x, y, { W, Ht }) {
  beaconHex = c.h ?? null;
  beacon.removeAttribute('hidden');
  beacon.style.left = `${x + W / 2}px`;
  beacon.style.top = `${y + Ht / 2}px`;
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
  if (c.terrain === TERRAIN.BELOW_LAND) return null;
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
 * The shield belts, as two SVG layers: `back`, the walls on the far side of each belt, drawn under
 * the pieces, and `front`, the near walls, drawn over them. A belt is a wall of energy standing up
 * from the board, built of small hexagons like a honeycomb, one row of hexagons for each point of
 * defence, in its side's colour:
 * - each ship projects a dome round itself, as many rows as its defence;
 * - a unit that fences stands in a field: a wide dome over every hex in its defence range;
 * - each fence is a belt round all its hexes, just inside the province's neon rim, as many rows as
 *   the strongest defence in it, in a darker shade of the side's colour than a unit's belt.
 * Every wall holds a whole number of hexagons, and the odd rows end in half hexagons that the next
 * wall completes, so a belt runs on round its corners without a seam.
 */
function beltLayers(cells, { W, Ht, rowStep, top }) {
  const tilt = Ht / ((W * 2) / Math.sqrt(3));
  const H = Ht / tilt; // a hex's height seen from above
  const walls = [];
  const domes = [];
  const fencesAt = new Map(cells.map((c) => [`${c.row},${half(c)}`, (c.fences ?? []).map((f) => f.id)]));
  const inFence = (c, e, id) => (fencesAt.get(`${c.row + e.row},${half(c) + e.half}`) ?? []).includes(id);
  const inset = rimInset(W) * 1.6;
  const cut = Math.tan(Math.PI / 6); // how far a wall ends short (or runs on) per px it is set in
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = (top + c.row * rowStep) / tilt; // seen from above
    const mid = [x + W / 2, y + H / 2];
    const corner = (p) => [x + p[0] * W, y + p[1] * H];
    // The fence: a wall along each edge whose neighbour is not in the same fence.
    for (const { id, side, rows } of c.fences ?? []) {
      EDGES.forEach((e, i) => {
        if (inFence(c, e, id)) return;
        // A corner turns out of the fence where the hex across the next edge round it is in it.
        const startOut = inFence(c, EDGES[(i + 5) % 6], id);
        const endOut = inFence(c, EDGES[(i + 1) % 6], id);
        walls.push(insetWall(corner(e.from), corner(e.to), mid, inset, (startOut ? -1 : 1) * inset * cut, (endOut ? -1 : 1) * inset * cut, {
          rows: Math.max(1, rows ?? 1),
          colour: shade(beltColour(side), 0.5),
        }));
      });
    }
    if (c.held || !(c.defense > 0)) continue;
    // A unit that fences (a mothership, a tower, a rebel base) stands in a field: a wide dome over
    // every hex in its defence range.
    if (c.side !== undefined && c.field !== undefined) {
      domes.push({ mid, radius: W * (c.field + 0.42), rows: c.defense, colour: css(beltColour(c.side)), field: true });
      continue;
    }
    // A hex under a field shows no shield of its own: the field covers it.
    if (c.inField && c.side === undefined) continue;
    // A ship projects a dome round itself.
    if (c.side !== undefined && !c.fixed) {
      domes.push({ mid, radius: W * 0.36, rows: c.defense, colour: css(beltColour(c.side)) });
      continue;
    }
    // Any other fixed unit, or a hex a ship defends: a wall on the hex, just inside its edge. A defended
    // hex's is a shade darker than a unit's.
    const colour = c.side !== undefined ? css(beltColour(c.side)) : shade(beltColour(c.owner), 0.75);
    const ring = (p) => [mid[0] + (x + p[0] * W - mid[0]) * 0.9, mid[1] + (y + p[1] * H - mid[1]) * 0.9];
    for (const e of EDGES) walls.push(insetWall(ring(e.from), ring(e.to), mid, 0, 0, 0, { rows: c.defense, colour }));
  }
  return drawWalls(walls, domes, W, tilt);
}

/**
 * A wall along the edge a to b (seen from above), moved `inset` towards `mid` and shortened by
 * `trimA` and `trimB` at its ends (a negative trim runs it on).
 */
function insetWall(a, b, mid, inset, trimA, trimB, style) {
  const L0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / L0, (b[1] - a[1]) / L0];
  let n = [-u[1], u[0]];
  if ((mid[0] - a[0]) * n[0] + (mid[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
  const from = [a[0] + n[0] * inset + u[0] * trimA, a[1] + n[1] * inset + u[1] * trimA];
  const to = [b[0] + n[0] * inset - u[0] * trimB, b[1] + n[1] * inset - u[1] * trimB];
  // A wall whose inside is up the screen stands at the near side of its belt: it is in front.
  return { from, to, front: n[1] < -0.01, ...style };
}

/**
 * The walls `walls` and the domes `domes` drawn as SVG: { back, front }, each a layer of the hex
 * map. A dome ({ mid, radius, rows, colour }) is rows of hexagons round a ship, each row higher and
 * narrower than the one under it, as on a sphere round the ship's foot; its far half goes at the
 * back, its near half in front.
 */
function drawWalls(walls, domes, W, tilt) {
  const ns = 'http://www.w3.org/2000/svg';
  const r = Math.max(2.5, W * 0.05); // a hexagon's radius, up the wall
  const rowGap = 1.5 * r;
  const shrink = 0.84; // each hexagon a little smaller than its place, so the honeycomb shows
  // Path data by layer and colour: the wall's sheet, its hexagons, and its glowing top.
  const paths = new Map();
  const add = (front, colour, kind, d) => {
    const k = `${front ? 'front' : 'back'}|${colour}`;
    if (!paths.has(k)) paths.set(k, { sheet: '', cap: '', cells: '', top: '' });
    paths.get(k)[kind] += d;
  };
  for (const w of walls) {
    const L = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
    if (L < r) continue;
    const u = [(w.to[0] - w.from[0]) / L, (w.to[1] - w.from[1]) / L];
    // A point of the wall: `s` px along it, `h` px up from the board.
    const at = (s, h) => [w.from[0] + u[0] * s, (w.from[1] + u[1] * s) * tilt - h];
    const pt = ([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`;
    const height = r * 2 + rowGap * (w.rows - 1);
    add(w.front, w.colour, 'sheet', `M${pt(at(0, 0))}L${pt(at(L, 0))}L${pt(at(L, height))}L${pt(at(0, height))}Z`);
    add(w.front, w.colour, 'top', `M${pt(at(0, height))}L${pt(at(L, height))}`);
    // A whole number of hexagons along the wall, so walls meet hexagon to hexagon.
    const n = Math.max(1, Math.round(L / (Math.sqrt(3) * r)));
    const step = L / n;
    for (let k = 0; k < w.rows; k++) {
      const h = r + k * rowGap;
      const odd = k % 2 === 1;
      for (let j = 0; j <= n; j++) {
        const s = odd ? j * step : (j + 0.5) * step;
        if (!odd && j === n) continue;
        // The hexagon, pointing up the wall, cut where the wall ends.
        const shape = [[0, r], [step / 2, r / 2], [step / 2, -r / 2], [0, -r], [-step / 2, -r / 2], [-step / 2, r / 2]]
          .map(([ds, dh]) => [s + ds * shrink, h + dh * shrink]);
        const clipped = clipSpan(shape, 0, L);
        if (clipped.length < 3) continue;
        add(w.front, w.colour, 'cells', `M${clipped.map(([cs, ch]) => pt(at(cs, ch))).join('L')}Z`);
      }
    }
  }
  for (const d of domes) {
    const R = d.radius;
    // A field is flattened, `flat` as high as it is wide; a ship's dome is round.
    const flat = d.field ? 0.45 : 1;
    // A point of the dome: at `phi` round it (0 east, down the screen positive), `theta` up.
    const at = (phi, theta) => [d.mid[0] + R * Math.cos(theta) * Math.cos(phi), (d.mid[1] + R * Math.cos(theta) * Math.sin(phi)) * tilt - R * flat * Math.sin(theta)];
    const pt = ([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`;
    // The angle `theta` at `s` px up the dome's surface from its foot.
    const up = (s) => {
      let theta = 0;
      for (let left = s; left > 0 && theta < Math.PI / 2;) {
        const ds = Math.min(left, 1);
        theta += ds / (R * Math.hypot(Math.sin(theta), flat * Math.cos(theta)));
        left -= ds;
      }
      return Math.min(theta, Math.PI / 2);
    };
    const thetaTop = up(2 * r + rowGap * (d.rows - 1));
    const arc = (theta, from, to) => Array.from({ length: 33 }, (_, i) => at(from + ((to - from) * i) / 32, theta));
    // The dome's sheet and top rim, each half on its own layer: the far half (phi from pi to
    // 2 pi, up the screen) at the back. A field's cap rises faintly over the rest.
    for (const front of [false, true]) {
      const a0 = front ? 0 : Math.PI;
      const base = arc(0, a0, a0 + Math.PI);
      const rim = arc(thetaTop, a0 + Math.PI, a0);
      add(front, d.colour, 'sheet', `M${[...base, ...rim].map(pt).join('L')}Z`);
      add(front, d.colour, 'top', `M${arc(thetaTop, a0, a0 + Math.PI).map(pt).join('L')}`);
      if (d.field) {
        const rings = Array.from({ length: 9 }, (_, i) => thetaTop + ((Math.PI / 2 - thetaTop) * i) / 8);
        // Along the rim, up the far end's meridian to the top, and down the near end's.
        const rising = rings.map((th) => at(a0 + Math.PI, th));
        const falling = rings.map((th) => at(a0, th)).reverse();
        add(front, d.colour, 'cap', `M${[...arc(thetaTop, a0, a0 + Math.PI), ...rising, ...falling].map(pt).join('L')}Z`);
      }
    }
    for (let k = 0; k < d.rows; k++) {
      const theta = up(r + k * rowGap);
      if (theta >= Math.PI / 2) break;
      // How many px up the surface one radian of theta is here, to size the hexagons.
      const meridian = R * Math.hypot(Math.sin(theta), flat * Math.cos(theta));
      const around = 2 * Math.PI * R * Math.cos(theta);
      const n = Math.max(6, Math.round(around / (Math.sqrt(3) * r)));
      const step = around / n;
      for (let j = 0; j < n; j++) {
        const phi = ((j + (k % 2) * 0.5) * 2 * Math.PI) / n;
        // The hexagon in the dome's surface: `s` px round it, `h` px up it.
        const shape = [[0, r], [step / 2, r / 2], [step / 2, -r / 2], [0, -r], [-step / 2, -r / 2], [-step / 2, r / 2]]
          .map(([s, h]) => {
            const th = theta + (h * shrink) / meridian;
            return at(phi + (s * shrink) / (R * Math.cos(theta)), Math.max(0, th));
          });
        add(Math.sin(phi) > 0, d.colour, 'cells', `M${shape.map(pt).join('L')}Z`);
      }
    }
  }
  const layer = (front) => {
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', `hexmap-fences hexmap-belts ${front ? 'front' : 'back'}`);
    for (const [k, d] of paths) {
      const [where, colour] = k.split('|');
      if ((where === 'front') !== front) continue;
      const g = document.createElementNS(ns, 'g');
      g.style.filter = `drop-shadow(0 0 ${Math.max(2, W * 0.025)}px ${colour})`;
      const path = (data, attrs) => {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', data);
        for (const [a, v] of Object.entries(attrs)) p.setAttribute(a, String(v));
        g.append(p);
      };
      path(d.sheet, { fill: colour, 'fill-opacity': 0.1, stroke: 'none' });
      if (d.cap) path(d.cap, { fill: colour, 'fill-opacity': 0.06, stroke: 'none' });
      path(d.cells, { fill: colour, 'fill-opacity': 0.3, stroke: colour, 'stroke-opacity': 0.95, 'stroke-width': Math.max(0.7, W * 0.007), 'stroke-linejoin': 'round' });
      path(d.top, { fill: 'none', stroke: colour, 'stroke-width': Math.max(1, W * 0.012), 'stroke-linecap': 'round' });
      svg.append(g);
    }
    return svg;
  };
  return { back: layer(false), front: layer(true) };
}

/** The polygon `poly` of [s, h] points cut to lo <= s <= hi. */
function clipSpan(poly, lo, hi) {
  const clip = (pts, inside, cross) => {
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) out.push(cross(p, q));
    });
    return out;
  };
  const at = (edge) => (p, q) => {
    const f = (edge - p[0]) / (q[0] - p[0]);
    return [edge, p[1] + (q[1] - p[1]) * f];
  };
  return clip(clip(poly, (p) => p[0] >= lo - 1e-6, at(lo)), (p) => p[0] <= hi + 1e-6, at(hi));
}

/** The colour of a side's belts: its faction's colour, or a pale grey for the rebels. */
const beltColour = (side) => FACTION_COLOURS[side] ?? REBEL_BELT;

/** The colour `v` darkened to `f` of its brightness, as CSS. */
function shade(v, f) {
  return css(((((v >> 16) & 255) * f) << 16) | ((((v >> 8) & 255) * f) << 8) | ((v & 255) * f));
}

/**
 * The top of one tile of the emoji view, `W` px across and `Ht` px tall (tilted): its colour, and
 * water's waves. The tile is positioned at the top left of its parent, which must be
 * `position: relative`. What stands on it is drawn by pieceElement, its stack and label by hexMarks.
 */
export function hexElement(c, W, Ht = (W * 2) / Math.sqrt(3)) {
  const H = Ht;
  const hex = document.createElement('div');
  // Below land is left empty, so the space behind shows; above land holds asteroids (drawEmojiMap).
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
 * middle, a dagger for each point of attack (defence is the shield of hexagons, beltLayers). A row wider
 * than the hex overlaps its icons. The unit is drawn over it (statIcons go in a layer under the
 * pieces).
 */
export function statIcons(c, { W, Ht }) {
  const size = W * 0.2; // px across each icon
  const width = W * 0.78; // widest the row may run
  // Defence is drawn as shields of hexagons (beltLayers); only attack shows as icons.
  const emoji = Array(Math.max(0, c.attack)).fill(STAT.attack);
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
