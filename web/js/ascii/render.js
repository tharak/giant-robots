// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.
//
// The map is isometric: the board is tilted (squashed to TILT of its height), and what stands on a
// tile (a unit, a base) is a piece drawn upright on the tile's middle, back rows first, so a piece in
// front overlaps the ones behind. A piece's image can be a 3D render: it is only anchored by its
// foot. Ground no unit can enter, below or above land, holds nothing: it is shaded as closed.

import { FACTIONS } from '../sim/constants.js';
import { EMOJI_LEGEND, isPainted } from './view.js';
import { spriteElement, spriteUrl } from './sprites.js';
import { FACTION_COLOURS, REBEL_BELT, REACH, MOUNTAIN_LINE, GRID, HIGHLIGHT, BELOW_LAND, css } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';
import { distance as hexDistance } from '../core/hex.js';
import { shieldOutlines } from './shields.js';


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
const hasUnit = (c) => Boolean(c.sprite) || Boolean(c.emoji && c.entity);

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
  // The shadows of above-land terrain, darker where none of the viewer's units sees into them
  // (sim/vision.js): a hex out of sight looks disabled, its ground grey and dim.
  const fog = document.createElement('div');
  fog.className = 'hexmap-fog';
  const beacon = beaconElement(W, map.viewer ?? 0);
  const cells = [...map.cells].sort((p, q) => p.row - q.row || p.col - q.col);
  // Each hex's cell by its coordinates: where a walking unit glides through (glideAlong).
  const cellAt = new Map(cells.filter((c) => c.h).map((c) => [`${c.h.q},${c.h.r}`, c]));
  for (const c of cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = top + c.row * rowStep;
    const listen = (node) => {
      node.addEventListener('mouseenter', () => showBeacon(beacon, c, x, y, geo));
      if (hooks.onEnter) node.addEventListener('mouseenter', () => hooks.onEnter(c.h));
      if (!hooks.onPress) return;
      // The right button acts as it goes down; the left as it comes up on the hex it went down
      // on, so a drag of the map (game/pan.js) is not a click.
      // A press on a unit that can be dragged (hooks.canDrag) drags the unit, not the map: once the
      // pointer reaches another hex the unit is picked up (hooks.onGrab), and letting go over a hex
      // is a click there, as if it had been picked up and that hex clicked. Let go back on the hex
      // it started from, the unit stays held.
      node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !hooks.canDrag?.(c.h)) return;
        // A finger (or the mobile UI) drags the map even from a unit of yours: a tap picks it up.
        if (e.pointerType === 'touch' || document.body.dataset.ui === 'mobile') return;
        e.stopPropagation(); // not a drag of the map
        unitDrag = { from: c.h, moved: false, grab: hooks.onGrab };
      });
      node.addEventListener('mouseenter', () => {
        if (!unitDrag || unitDrag.moved || !c.h || sameCell(unitDrag.from, c.h)) return;
        unitDrag.moved = true;
        unitDrag.grab?.(unitDrag.from);
      });
      node.addEventListener('mousedown', (e) => {
        if (e.button === 0) pressedHex = c.h;
        else hooks.onPress(c.h, e.button);
      });
      node.addEventListener('mouseup', (e) => {
        const down = pressedHex;
        const drag = unitDrag;
        pressedHex = null;
        unitDrag = null;
        if (e.button !== 0 || !c.h) return;
        if (drag?.moved) {
          if (!sameCell(drag.from, c.h)) hooks.onPress(c.h, 0);
          return;
        }
        if (down && sameCell(down, c.h)) hooks.onPress(c.h, 0);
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
    // A mineral mine or a derelict lies on the hex, behind whatever stands there.
    if ((c.feature === 'mine' || c.feature === 'derelict') && c.h) {
      const lying = document.createElement('span');
      lying.className = 'piece piece-3d rocks';
      lying.append(spriteElement(`3d/terrain/${c.feature === 'mine' ? 'mineral-mine' : 'derelict'}`, 1, { width: W * FRAME_3D }));
      lying.style.left = `${x + W / 2}px`;
      lying.style.top = `${y + Ht * 0.5}px`;
      pieces.append(lying);
    }
    // On a contested hex two units stand side by side, each a little off the middle.
    const shares = c.also ? [[c, -0.2], [{ ...c, ...c.also }, 0.2]] : [[c, 0]];
    for (const [who, dx] of shares) {
      const piece = pieceElement(who, W);
      if (!piece) continue;
      // It stands with its foot a little below the tile's middle.
      piece.style.left = `${x + W / 2 + dx * W}px`;
      piece.style.top = `${y + Ht * 0.62}px`;
      const glide = (c.glides ?? []).find((g) => g.unit === who.entity);
      if (glide) glideAlong(piece, glide, cellAt, geo, dx);
      else if (who.jumped) piece.classList.add('jumping');
      listen(piece);
      pieces.append(piece);
    }
    // A hyperjump: the hex a unit left flashes out, the hex it reached flashes in.
    if (c.jumped || c.jumpedFrom) {
      const flash = document.createElement('div');
      flash.className = `hyperjump ${c.jumped ? 'jump-in' : 'jump-out'}`;
      flash.style.left = `${x + W / 2}px`;
      flash.style.top = `${y + Ht * 0.5}px`;
      flash.style.width = `${W * 1.6}px`;
      marks.append(flash);
    }
    // A unit shot at in the attack phase: a red target mark, one ring for each shot.
    if (c.shot) {
      const target = document.createElement('span');
      target.className = 'shot-mark';
      target.textContent = `🎯${c.shot > 1 ? `×${c.shot}` : ''}`;
      target.style.left = `${x + W / 2}px`;
      target.style.top = `${y + Ht * 0.15}px`;
      target.style.fontSize = `${Math.max(10, W * 0.22)}px`;
      marks.append(target);
    }
    if (c.fog || c.shadow) {
      const haze = document.createElement('div');
      haze.className = c.fog ? 'fog-hex shadow-hex' : 'shadow-hex';
      haze.style.left = `${x}px`;
      haze.style.top = `${y}px`;
      haze.style.width = `${W}px`;
      haze.style.height = `${Ht}px`;
      fog.append(haze);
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
  inner.append(ground, neonLines(cells, geo), belts.floor, belts.back, beacon, pieces, belts.front, fog, pathLines(cells, map.paths ?? [], geo), marks);
  // The unit you hold floats under the pointer, over everything, with its shadow on the board.
  const floater = map.floating ? floaterElement(map.floating, W) : null;
  if (floater) inner.append(floater);
  const place = () => {
    if (!floater) return;
    floater.hidden = !pointerAt;
    if (!pointerAt) return;
    floater.style.left = `${pointerAt.x}px`;
    floater.style.top = `${pointerAt.y}px`;
  };
  place();
  inner.addEventListener('pointermove', (e) => {
    // The pointer in the map's own px: the map may be zoomed by a transform (game/pan.js).
    const rect = inner.getBoundingClientRect();
    const scale = inner.offsetWidth ? rect.width / inner.offsetWidth : 1;
    pointerAt = { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
    place();
  });
  inner.addEventListener('mouseleave', () => {
    beaconHex = null;
    beacon.setAttribute('hidden', '');
    pointerAt = null;
    place();
  });
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
}

/** Where the pointer is over the map, in the map's px, kept across redraws: null when off it. */
let pointerAt = null;

/**
 * The held unit `c` floating: lifted over the pointer and bobbing, its shadow on the board under
 * the pointer. It never takes the pointer, so the hex under it gets the clicks.
 */
function floaterElement(c, W) {
  const wrap = document.createElement('div');
  wrap.className = 'floater';
  const shadow = document.createElement('span');
  shadow.className = 'floater-shadow';
  shadow.style.width = `${W * 0.5}px`;
  shadow.style.height = `${W * 0.5 * TILT}px`;
  const bob = document.createElement('div');
  bob.className = 'floater-bob';
  bob.style.top = `${-W * 0.3}px`;
  const piece = pieceElement(c, W);
  if (piece) bob.append(piece);
  wrap.append(shadow, bob);
  return wrap;
}

/** The hex the left button went down on, till it comes up. */
let pressedHex = null;

/** The unit being dragged: the hex it started from, and whether it has left it yet. */
let unitDrag = null;
// Let go off the map, a drag is over.
if (typeof window !== 'undefined') window.addEventListener('mouseup', () => { unitDrag = null; });

const sameCell = (a, b) => a.q === b.q && a.r === b.r;

/** The hex the beacon is on: the one under the pointer, kept across redraws. */
let beaconHex = null;

/**
 * The beacon shown on the hovered hex, in the colour of the side playing (`side`): a ring lying flat on the hex
 * (squashed by TILT) and a beam of light standing up from its middle. Hidden until the pointer is
 * over a hex; it never takes the pointer. Over ground no unit can enter it shows only the beam.
 */
function beaconElement(W, side) {
  const colour = css(FACTION_COLOURS[side] ?? FACTION_COLOURS[0]);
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
  // On ground no unit can enter (below or above land) the beacon has no ring: only its beam.
  beacon.classList.toggle('closed', c.terrain === TERRAIN.BELOW_LAND || c.terrain === TERRAIN.ABOVE_LAND);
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
/** How long a walking unit takes to cross one hex, in ms: a step of the move phase is 350 ms. */
export const GLIDE_MS_PER_HEX = 160;
let glideMs = GLIDE_MS_PER_HEX;
/** Sets how long a walking unit takes to cross a hex: shorter while a Skip speeds the round up. */
export function setGlideMs(ms) {
  glideMs = ms;
}
/** When each walk began to be shown (its Moved event -> time), so a redraw carries it on. */
const glideStarts = new WeakMap();

/**
 * Moves `piece` smoothly along `glide.points` (hexes), centre to centre at a steady speed, ending
 * where it stands: a walk is shown as one continuous movement, not a hop from hex to hex. A redraw
 * in the middle of it picks it up where it was.
 */
function glideAlong(piece, glide, cellAt, { W, Ht, rowStep, top }, dx) {
  const spots = glide.points.map((h) => cellAt.get(`${h.q},${h.r}`)).filter(Boolean);
  if (spots.length < 2) return;
  const frames = spots.map((c) => ({ left: `${c.col * W + (c.odd ? W / 2 : 0) + W / 2 + dx * W}px`, top: `${top + c.row * rowStep + Ht * 0.62}px` }));
  const duration = glideMs * (spots.length - 1);
  const now = performance.now();
  if (!glideStarts.has(glide.event)) glideStarts.set(glide.event, now);
  const elapsed = now - glideStarts.get(glide.event);
  if (elapsed >= duration) return;
  const run = piece.animate(frames, { duration, easing: 'linear', fill: 'backwards' });
  run.currentTime = elapsed;
}

/**
 * The planned paths (view.js `paths`): a line through the centres of the hexes each move enters,
 * from where its unit stands, an arrow at its end. A jump inside the province is dashed (a
 * hyperjump), a walk solid; a path that crosses an earlier one (its unit will be held back) is
 * drawn as a warning, with a ⚠ at its end.
 */
function pathLines(cells, paths, { W, Ht, rowStep, top }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-paths');
  const centre = new Map(cells.map((c) => [`${c.h.q},${c.h.r}`, { x: c.col * W + (c.odd ? W / 2 : 0) + W / 2, y: top + c.row * rowStep + Ht / 2 }]));
  const width = Math.max(2, W * 0.05);
  for (const p of paths) {
    const pts = p.points.map((h) => centre.get(`${h.q},${h.r}`)).filter(Boolean);
    if (pts.length < 2) continue;
    const colour = p.warn ? '#ff9a3c' : css(FACTION_COLOURS[p.side] ?? FACTION_COLOURS[0]);
    const line = (a, b, dashed) => {
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', a.x);
      l.setAttribute('y1', a.y);
      l.setAttribute('x2', b.x);
      l.setAttribute('y2', b.y);
      l.setAttribute('stroke', colour);
      l.setAttribute('stroke-width', width);
      l.setAttribute('stroke-linecap', 'round');
      if (dashed) l.setAttribute('stroke-dasharray', `${width * 1.5} ${width * 2.5}`);
      svg.append(l);
    };
    for (let i = 1; i < pts.length; i++) line(pts[i - 1], pts[i], p.jump && i === 1);
    // An arrowhead at the end, pointing the way the path goes.
    const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const size = W * 0.16;
    const tip = { x: b.x - Math.cos(angle) * W * 0.12, y: b.y - Math.sin(angle) * W * 0.12 };
    const head = document.createElementNS(ns, 'polygon');
    const corner = (turn) => `${tip.x - Math.cos(angle + turn) * size},${tip.y - Math.sin(angle + turn) * size}`;
    head.setAttribute('points', `${tip.x},${tip.y} ${corner(0.5)} ${corner(-0.5)}`);
    head.setAttribute('fill', colour);
    svg.append(head);
    if (p.warn) {
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', b.x);
      t.setAttribute('y', b.y - W * 0.22);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-size', W * 0.3);
      t.textContent = '⚠';
      svg.append(t);
    }
  }
  return svg;
}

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
 * the pieces, and `front`, the near walls, drawn over them. Every unit with a shield covers the
 * hexes it defends, whole, with belts of small hexagons like a honeycomb in its side's colour: one
 * belt for each point of its defence, the first just inside the hexes' rim, each next one a ring
 * further in. A weaker shield merges with the stronger ones it meets, its rings going round them
 * too, and each stronger one has its own rings closed round its hexes, inside; shields as strong
 * that meet share their rings (shields.js). A belt holds a whole number of hexagons,
 * so it closes without a seam.
 */
function beltLayers(cells, { W, Ht, rowStep, top }) {
  const tilt = Ht / ((W * 2) / Math.sqrt(3));
  const H = Ht / tilt; // a hex's height seen from above
  const midOf = (c) => [c.col * W + (c.odd ? W / 2 : 0) + W / 2, (top + c.row * rowStep) / tilt + H / 2];
  // The cell a point is in: the one whose middle is nearest, by rows.
  const byRow = new Map();
  for (const c of cells) {
    if (!byRow.has(c.row)) byRow.set(c.row, []);
    byRow.get(c.row).push(c);
  }
  const cellAt = ([px, py]) => {
    const row = Math.round((py * tilt - top - Ht / 2) / rowStep);
    let best = null;
    let bestD = Infinity;
    for (let r = row - 1; r <= row + 1; r++) {
      for (const c of byRow.get(r) ?? []) {
        const [mx, my] = midOf(c);
        if (Math.abs(mx - px) > W) continue;
        const d = Math.hypot(mx - px, my - py);
        if (d < bestD) [best, bestD] = [c, d];
      }
    }
    // A corner is as far from its hexes as can be: a hair over, for rounding, still counts.
    return bestD <= (H / 2) * 1.001 ? best : null;
  };
  // Every unit's shield, but the held unit's, covers the hexes it defends: its side's within its
  // defence range (a unit that fences, none in a nebula).
  const units = [];
  const key = (c) => `${c.row},${half(c)}`;
  // The hexes each unit covers, and the strongest shield over each hex of each side.
  const covers = [];
  const strongest = new Map(); // side|hex key -> the strongest shield over it
  // The second unit on a contested hex shields too, and a contested hex is covered by the shields
  // of every side on it, so their belts mix over it.
  const shielders = cells.flatMap((c) => (c.also ? [c, { ...c, ...c.also }] : [c]));
  const covered = (o, side) => o.owner === side || Boolean(o.contested?.includes(side));
  for (const c of shielders) {
    if (c.held || !(c.fence > 0) || c.side === undefined || !c.h) continue;
    units.push({ mid: midOf(c), side: c.side, rows: c.fence, colour: css(beltColour(c.side)), blink: null });
    const keys = [];
    for (const o of cells) {
      if (!covered(o, c.side) || !o.h || hexDistance(c.h, o.h) > (c.range ?? 0)) continue;
      if (o.feature === 'nebula' && o !== c) continue;
      keys.push(key(o));
      const k = `${c.side}|${key(o)}`;
      strongest.set(k, Math.max(strongest.get(k) ?? 0, c.fence));
    }
    covers.push({ c, keys });
  }
  // A shield of strength v has v rings round the hexes shielded v or more that it is part of: a
  // weaker one merges with the stronger ones it meets, its rings going round them too, and each
  // stronger one has its own rings closed round its hexes, inside. Shields as strong that meet
  // share their rings, so rings never cross.
  const groups = new Map();
  const bySide = new Map(); // side -> the strengths of its shields
  for (const { c } of covers) {
    if (!bySide.has(c.side)) bySide.set(c.side, new Set());
    bySide.get(c.side).add(c.fence);
  }
  for (const [side, strengths] of bySide) {
    for (const v of strengths) {
      // The hexes shielded v or more, in pieces that touch.
      const over = new Set();
      for (const [k, best] of strongest) {
        const [s0, hex] = k.split('|');
        if (Number(s0) === side && best >= v) over.add(hex);
      }
      const pieceOf = new Map();
      for (const start of over) {
        if (pieceOf.has(start)) continue;
        pieceOf.set(start, start);
        const todo = [start];
        while (todo.length) {
          const [row, hf] = todo.pop().split(',').map(Number);
          for (const e of EDGES) {
            const k2 = `${row + e.row},${hf + e.half}`;
            if (over.has(k2) && !pieceOf.has(k2)) {
              pieceOf.set(k2, start);
              todo.push(k2);
            }
          }
        }
      }
      // A piece gets the rings of strength v if a shield of v is in it.
      for (const { c, keys } of covers) {
        if (c.side !== side || c.fence !== v || keys.length === 0) continue;
        const piece = pieceOf.get(keys[0]);
        const id = `${side}|${v}|${piece}`;
        if (!groups.has(id)) {
          groups.set(id, { c: { side, shield: v }, keys: new Set([...over].filter((k) => pieceOf.get(k) === piece)), blink: null });
        }
      }
    }
  }
  // Each group's rings: one for each point of its shield, the first just inside the rim of its
  // hexes, each next one a step further in.
  const shielded = [];
  for (const { c, keys, blink } of groups.values()) {
    const outline = hexOutline(keys);
    for (let level = 1; level <= c.shield; level++) {
      shielded.push({ side: c.side, level, ...outline, inset: outline.inset + (level - 1) * W * RING_STEP, blink });
    }
  }
  const loops = cachedOutlines(units, W, shielded);
  return { floor: shieldFloor(), ...drawWalls(loops, W, tilt) };

  /**
   * The shields drawn flat on the board too, on a honeycomb of small hexes laid over the board
   * (FLOOR_CELLS across each hex, a small one on each hex's middle): a shield's belt is the small
   * hexes along the border of the hexes it guards, one row of them for each point of the shield,
   * the first at the border, each next one further in.
   */
  function shieldFloor() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'hexmap-fences hexmap-shield-floor');
    const n = FLOOR_CELLS;
    const w = W / n; // a small hex's width
    const h = H / n; // and its height, seen from above
    const x0 = W / 2;
    const y0 = top / tilt + H / 2;
    const centre = (R, C) => [x0 + (C + (((R % 2) + 2) % 2) * 0.5) * w, y0 + R * 0.75 * h];
    const near = (R, C) => (((R % 2) + 2) % 2 === 0
      ? [[R, C - 1], [R, C + 1], [R - 1, C - 1], [R - 1, C], [R + 1, C - 1], [R + 1, C]]
      : [[R, C - 1], [R, C + 1], [R - 1, C], [R - 1, C + 1], [R + 1, C], [R + 1, C + 1]]);
    const paths = new Map(); // colour (and blink) -> path data
    for (const { c, keys, blink } of groups.values()) {
      // The small hexes on the group's hexes: those whose middle is on one.
      const inside = new Set();
      for (const o of cells) {
        if (!keys.has(key(o))) continue;
        const R0 = o.row * n;
        const C0 = o.col * n + (o.odd ? n / 2 : 0);
        for (let R = R0 - n / 2 - 1; R <= R0 + n / 2 + 1; R++) {
          for (let C = C0 - n / 2 - 1; C <= C0 + n / 2 + 1; C++) {
            const at = cellAt(centre(R, C));
            if (at && keys.has(key(at))) inside.add(`${R},${C}`);
          }
        }
      }
      // How far in from the border each is, in rows of small hexes, out to the shield's strength.
      let ring = [...inside].filter((k) => near(...k.split(',').map(Number)).some(([R, C]) => !inside.has(`${R},${C}`)));
      const seen = new Set(ring);
      const k = `${css(beltColour(c.side))}|${blink ?? ''}`;
      let d = paths.get(k) ?? '';
      for (let level = 1; level <= c.shield && ring.length > 0; level++) {
        const next = [];
        for (const cell of ring) {
          const [R, C] = cell.split(',').map(Number);
          const [cx, cy] = centre(R, C);
          const corner = ([fx, fy]) => `${(cx + (fx - 0.5) * w * FLOOR_SHRINK).toFixed(1)},${((cy + (fy - 0.5) * h * FLOOR_SHRINK) * tilt).toFixed(1)}`;
          d += `M${EDGES.map((e) => corner(e.from)).join('L')}Z`;
          for (const [r2, c2] of near(R, C)) {
            const k2 = `${r2},${c2}`;
            if (inside.has(k2) && !seen.has(k2)) {
              seen.add(k2);
              next.push(k2);
            }
          }
        }
        ring = next;
      }
      paths.set(k, d);
    }
    for (const [k, d] of paths) {
      const [colour, blink] = k.split('|');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', colour);
      path.setAttribute('fill-opacity', '0.3');
      path.setAttribute('stroke', colour);
      path.setAttribute('stroke-opacity', '0.9');
      path.setAttribute('stroke-width', String(Math.max(0.6, W * 0.006)));
      path.setAttribute('stroke-linejoin', 'round');
      path.style.filter = `drop-shadow(0 0 ${Math.max(1, W * 0.01)}px ${colour})`;
      if (blink) {
        path.classList.add('blink');
        path.style.animationDelay = `${Number(blink) - Date.now()}ms`;
      }
      svg.append(path);
    }
    return svg;
  }

  /** The outline of the hexes `keys`, and whether a point is on them. */
  function hexOutline(keys) {
    const edges = [];
    for (const c of cells) {
      if (!keys.has(key(c))) continue;
      const x = c.col * W + (c.odd ? W / 2 : 0);
      const y = (top + c.row * rowStep) / tilt;
      for (const e of EDGES) {
        if (!keys.has(`${c.row + e.row},${half(c) + e.half}`)) edges.push([[x + e.from[0] * W, y + e.from[1] * H], [x + e.to[0] * W, y + e.to[1] * H]]);
      }
    }
    return { edges, inside: (p) => { const c = cellAt(p); return Boolean(c) && keys.has(key(c)); }, inset: rimInset(W) * 1.6 };
  }
}

/** The last shields worked out, by what they were worked out from: a redraw often has the same. */
let outlineCache = { key: null, value: null };
function cachedOutlines(units, W, shielded) {
  const key = JSON.stringify([W, units, shielded.map(({ side, level, edges, blink }) => [side, level, edges, blink])]);
  if (outlineCache.key !== key) outlineCache = { key, value: shieldOutlines(units, W, shielded) };
  return outlineCache.value;
}

/** The inward normal of the step from a to b on a clockwise loop (seen from above, y down). */
function inward(a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
}

/**
 * The belts `loops` (shields.js) drawn as SVG: { back, front }, each a layer of the hex map. A
 * belt is one row of hexagons standing on the board: a shield's levels are rings, one inside
 * another, so a hex shows as many as its shield. A belt's loop runs clockwise, its inside on
 * the right; its far walls go at the back, its near walls in front.
 */
function drawWalls(loops, W, tilt) {
  const ns = 'http://www.w3.org/2000/svg';
  const r = Math.max(2.5, W * 0.05); // a hexagon's radius, up the wall
  const shrink = 0.84; // each hexagon a little smaller than its place, so the honeycomb shows
  // Path data by layer and colour: the wall's sheet, its hexagons, and its glowing top.
  const paths = new Map();
  // A blinking shield (one guarding a hex a refused move went for) is a group of its own: its
  // colour and when its blinking began.
  const tag = (o) => (o.blink ? `${o.colour}|${o.blink}` : o.colour);
  const add = (front, colour, kind, d) => {
    const k = `${front ? 'front' : 'back'}|${colour}`;
    if (!paths.has(k)) paths.set(k, { sheet: '', cells: '', top: '' });
    paths.get(k)[kind] += d;
  };
  for (const loop of loops) {
    const pts = loop.points;
    const n = pts.length;
    // Each step of the loop: where it starts, its length, and how far round the loop it starts.
    const steps = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-6) continue;
      // A step whose inside is up the screen stands at the near side of its belt: it is in front.
      steps.push({ a, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], L, s0: total, front: inward(a, b)[1] < -0.01 });
      total += L;
    }
    if (total < r * 3) continue;
    const stepAt = (s) => {
      const m = ((s % total) + total) % total;
      let lo = 0;
      let hi = steps.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (steps[mid].s0 <= m) lo = mid;
        else hi = mid - 1;
      }
      return { st: steps[lo], m };
    };
    // A point of the belt: `s` px round it, `h` px up from the board.
    const at = (s, h) => {
      const { st, m } = stepAt(s);
      const d = m - st.s0;
      return [st.a[0] + st.u[0] * d, (st.a[1] + st.u[1] * d) * tilt - h];
    };
    const pt = ([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`;
    // The belt's band: one row of hexagons standing on the board.
    const base = 0;
    const height = r * 2;
    for (const st of steps) {
      const end = st.s0 + st.L;
      add(st.front, tag(loop), 'sheet', `M${pt(at(st.s0, base))}L${pt(at(end - 1e-6, base))}L${pt(at(end - 1e-6, height))}L${pt(at(st.s0, height))}Z`);
      add(st.front, tag(loop), 'top', `M${pt(at(st.s0, height))}L${pt(at(end - 1e-6, height))}`);
    }
    // A whole number of hexagons round the loop, so it closes without a seam.
    const count = Math.max(3, Math.round(total / (Math.sqrt(3) * r)));
    const step = total / count;
    {
      const h = r;
      for (let j = 0; j < count; j++) {
        const s = j * step;
        const shape = [[0, r], [step / 2, r / 2], [step / 2, -r / 2], [0, -r], [-step / 2, -r / 2], [-step / 2, r / 2]]
          .map(([ds, dh]) => at(s + ds * shrink, h + dh * shrink));
        add(stepAt(s).st.front, tag(loop), 'cells', `M${shape.map(pt).join('L')}Z`);
      }
    }
  }
  const layer = (front) => {
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', `hexmap-fences hexmap-belts ${front ? 'front' : 'back'}`);
    for (const [k, d] of paths) {
      const [where, colour, blink] = k.split('|');
      if ((where === 'front') !== front) continue;
      const g = document.createElementNS(ns, 'g');
      if (blink) {
        // It carries on across redraws: started as long ago as the blinking began.
        g.classList.add('blink');
        g.style.animationDelay = `${Number(blink) - Date.now()}ms`;
      }
      g.style.filter = `drop-shadow(0 0 ${Math.max(2, W * 0.025)}px ${colour})`;
      const path = (data, attrs) => {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', data);
        for (const [a, v] of Object.entries(attrs)) p.setAttribute(a, String(v));
        g.append(p);
      };
      path(d.sheet, { fill: colour, 'fill-opacity': 0.1, stroke: 'none' });
      path(d.cells, { fill: colour, 'fill-opacity': 0.3, stroke: colour, 'stroke-opacity': 0.95, 'stroke-width': Math.max(0.7, W * 0.007), 'stroke-linejoin': 'round' });
      path(d.top, { fill: 'none', stroke: colour, 'stroke-width': Math.max(1, W * 0.012), 'stroke-linecap': 'round' });
      svg.append(g);
    }
    return svg;
  };
  return { back: layer(false), front: layer(true) };
}

/**
 * The honeycomb of the flat shields: how many small hexes go across a hex (even, so one sits on
 * each hex's middle; six rows of them fit from a hex's rim to its middle), and how big each is
 * drawn, as a share of its place, so the honeycomb shows.
 */
const FLOOR_CELLS = 12;
const FLOOR_SHRINK = 0.82;

/** How far in each ring of a shield stands from the one outside it, as a share of the hex width. */
const RING_STEP = 0.08;

/** The colour of a side's belts: its faction's colour, or a pale grey for the rebels. */
const beltColour = (side) => FACTION_COLOURS[side] ?? REBEL_BELT;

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
  // A nebula (Konkr's swamp) is a haze over the hex (ascii.css).
  hex.className = `hex${closed}${c.feature === 'nebula' ? ' nebula' : ''}${c.mark ? ` ${c.mark}` : ''}`;
  // Its coordinates, for finding it on the board (the mobile UI frames your mothership with them).
  if (c.h) hex.dataset.hex = `${c.h.q},${c.h.r}`;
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
  // A contested hex mixes the colours of the sides sharing it, half each.
  if (c.contested) hex.style.background = `linear-gradient(90deg, ${c.contested.map((side, i, all) => `${css(FACTION_COLOURS[side] ?? GRID)}55 ${(i / all.length) * 100}% ${((i + 1) / all.length) * 100}%`).join(', ')})`;
  else if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) hex.style.backgroundColor = `${css(FACTION_COLOURS[c.owner])}38`;
  // Below land has a deep blue of its own.
  else if (c.terrain === TERRAIN.BELOW_LAND) hex.style.backgroundColor = `${css(BELOW_LAND)}b0`;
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
    if (c.size > 1) piece.style.scale = c.size;
    // A faction's robot or mothership: its colour laid over it through its paint mask, multiplied
    // into the light grey it is drawn in, so the shading stays.
    if (isPainted(c.sprite) && FACTION_COLOURS[c.side] !== undefined) {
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
  if (c.level > 1 || c.state) {
    // Its pilot's level, and what ails the robot, at the top left of the hex.
    const badge = document.createElement('span');
    badge.className = 'level';
    badge.textContent = `${c.level > 1 ? `L${c.level}` : ''}${c.state ?? ''}`;
    badge.title = [c.name, c.level > 1 ? `level ${c.level}` : '', c.hurt].filter(Boolean).join(', ');
    badge.style.left = `${W * 0.3}px`;
    badge.style.top = `${H * 0.2}px`;
    badge.style.fontSize = `${Math.max(9, W * 0.15)}px`;
    marks.push(badge);
  }
  if (c.maxHull > 0 && c.emoji && c.entity) {
    // The hull it has left: a bar under it.
    const left = c.hull / c.maxHull;
    const bar = document.createElement('span');
    bar.className = 'hull-bar';
    bar.title = `Hull ${c.hull} of ${c.maxHull}`;
    bar.dataset.level = left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
    bar.style.left = `${W / 2}px`;
    bar.style.top = `${H * 0.62 + W * (c.label ? 0.24 : 0.3)}px`;
    bar.style.width = `${W * 0.44}px`;
    bar.style.height = `${Math.max(3, W * 0.05)}px`;
    const fill = document.createElement('i');
    fill.style.width = `${Math.round(100 * left)}%`;
    bar.append(fill);
    marks.push(bar);
  }
  if (!c.label && c.loot) {
    // Minerals lying loose on the hex.
    const loot = document.createElement('span');
    loot.className = 'label';
    loot.textContent = `🔷${c.loot}`;
    loot.style.left = `${W / 2}px`;
    loot.style.top = `${H * 0.18}px`;
    loot.style.fontSize = `${Math.max(9, W * 0.15)}px`;
    marks.push(loot);
  }
  return marks;
}


/** Fills `root` with the legend of the emoji view: each emoji and what it stands for. */
export function renderEmojiLegend(root) {
  root.replaceChildren();
  for (const { emoji, sprite, swatch, open, ground, belt, nebula, label } of EMOJI_LEGEND) {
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
      if (nebula) mark.classList.add('nebula');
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
