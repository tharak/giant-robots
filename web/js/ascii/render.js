// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.

import { STAT, EMOJI_LEGEND } from './view.js';
import { spriteElement } from './sprites.js';
import { FACTION_COLOURS, REBEL, REACH, FENCE, WATER, MOUNTAIN, SLATE, css } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';

/** The colour of each terrain that has one; land keeps the plain hex colour. */
const TERRAIN_COLOURS = { [TERRAIN.WATER]: WATER, [TERRAIN.MOUNTAIN]: MOUNTAIN };

/**
 * Fills `root` with the hex map `map` (from emojiHexes) at `hexWidth` px per hex. `hooks` may give
 * `onEnter(hex)` and `onLeave()` for the pointer, and `onPress(hex, button)` for a mouse button.
 */
export function drawEmojiMap(root, map, hexWidth, hooks = {}) {
  const W = hexWidth;
  const H = W * 2 / Math.sqrt(3); // px from peak to peak
  const rowStep = H * 0.75;
  root.replaceChildren();
  const inner = document.createElement('div');
  inner.className = 'hexmap';
  inner.style.width = `${map.cols * W + (map.odd ? W / 2 : 0)}px`;
  inner.style.height = `${(map.rows - 1) * rowStep + H}px`;
  // The stacks and labels go in one layer over every hex: inside a hex they would be clipped to
  // its outline, and the next row, which overlaps it, would be drawn over them.
  const marks = document.createElement('div');
  marks.className = 'hexmap-marks';
  for (const c of map.cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = c.row * rowStep;
    const hex = hexElement(c, W);
    hex.style.left = `${x}px`;
    hex.style.top = `${y}px`;
    if (hooks.onEnter) hex.addEventListener('mouseenter', () => hooks.onEnter(c.h));
    if (hooks.onPress) hex.addEventListener('mousedown', (e) => hooks.onPress(c.h, e.button));
    inner.append(hex);
    for (const m of hexMarks(c, W)) {
      m.style.left = `${x + parseFloat(m.style.left)}px`;
      m.style.top = `${y + parseFloat(m.style.top)}px`;
      marks.append(m);
    }
  }
  inner.append(provinceLines(map, W, H, rowStep), fenceLines(map, W, H, rowStep), marks);
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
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
 * The provinces' outlines as one SVG layer. An owned hex's rim has its owner's colour, so the
 * hexes of a province join up; this draws the dark line only along the edges where the owner
 * changes, so each province is one shape.
 */
function provinceLines(map, W, H, rowStep) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const ownerAt = new Map(map.cells.map((c) => [`${c.row},${half(c)}`, c.owner ?? null]));
  let d = '';
  for (const c of map.cells) {
    if (c.owner === null || c.owner === undefined) continue;
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = c.row * rowStep;
    for (const e of EDGES) {
      if (ownerAt.get(`${c.row + e.row},${half(c) + e.half}`) === c.owner) continue;
      d += `M${x + e.from[0] * W},${y + e.from[1] * H}L${x + e.to[0] * W},${y + e.to[1] * H}`;
    }
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('stroke', css(SLATE));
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
function fenceLines(map, W, H, rowStep) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'hexmap-fences');
  const fencesAt = new Map(map.cells.map((c) => [`${c.row},${half(c)}`, c.fences ?? []]));
  let d = '';
  for (const c of map.cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = c.row * rowStep;
    for (const f of c.fences ?? []) {
      for (const e of EDGES) {
        if ((fencesAt.get(`${c.row + e.row},${half(c) + e.half}`) ?? []).includes(f)) continue;
        d += `M${x + e.from[0] * W},${y + e.from[1] * H}L${x + e.to[0] * W},${y + e.to[1] * H}`;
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
 * One hex of the emoji view, `W` px across: its colour and its emoji in the middle. The hex is
 * positioned at the top left of its parent, which must be `position: relative`. Its stack and
 * label are drawn over it by hexMarks.
 */
export function hexElement(c, W) {
  const H = W * 2 / Math.sqrt(3);
  const hex = document.createElement('div');
  hex.className = `hex${c.mark ? ` ${c.mark}` : ''}`;
  hex.style.left = '0px';
  hex.style.top = '0px';
  hex.style.width = `${W}px`;
  hex.style.height = `${H}px`;
  const face = document.createElement('span');
  face.className = 'face';
  face.style.fontSize = `${W * 0.34}px`;
  // The unit's sprite, else its emoji. Sprites are scaled so one 38px tall fills 42% of the hex.
  const emoji = () => document.createTextNode(c.emoji);
  face.append(c.sprite ? spriteElement(c.sprite, (W * 0.42) / 38, { maxHeight: W * 0.85, fallback: emoji }) : emoji());
  // The tile's owner colours the hex; a rebel's hex is the rebels' grey, and a unit that has
  // acted is dimmed. The selection marks are the rings, and the reach: a hex outline at 80% of
  // each hex the player's units can take, under the emoji, so the tile keeps its colour.
  // Water and mountains have their own colour.
  if (TERRAIN_COLOURS[c.terrain] !== undefined) face.style.background = css(TERRAIN_COLOURS[c.terrain]);
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) {
    face.style.background = css(FACTION_COLOURS[c.owner]);
    // The rim too, so a province's hexes run together (provinceLines draws its outline); a
    // selection ring keeps its own colour.
    if (c.mark !== 'ring') hex.style.background = css(FACTION_COLOURS[c.owner]);
    // A little larger, so neighbouring hexes overlap and no hairline of the map shows between them.
    hex.classList.add('owned');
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
  // The held unit, drawn under the pointer, and the hex it was picked up from.
  if (c.held) face.classList.add('held');
  if (c.lifted) face.classList.add('lifted');
  hex.append(face);
  return hex;
}

/**
 * What is drawn over a hex `W` px across: its stack, and a base's label. Each is placed from the
 * hex's top left corner.
 */
export function hexMarks(c, W) {
  const H = W * 2 / Math.sqrt(3);
  const marks = statIcons(c, W, H);
  if (c.label) {
    // A base's coins and the turn's change, at the bottom of the hex.
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = c.label;
    label.style.left = `${W / 2}px`;
    label.style.top = `${H / 2 + W * 0.4}px`;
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
  const rows = [
    { emoji: STAT.attack, count: c.attack, y: -W * 0.225 },
    { emoji: STAT.defense, count: c.defense, y: W * 0.225 },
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
      icon.style.top = `${H / 2 + r.y}px`;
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
      mark.append(sprite ? spriteElement(sprite, 18 / 38, { maxHeight: 18, fallback: plain }) : plain());
    }
    const text = document.createElement('span');
    text.textContent = label;
    line.append(mark, text);
    root.append(line);
  }
}
