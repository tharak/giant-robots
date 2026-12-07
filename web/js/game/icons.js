// The icons a unit shows: a sword for its attack, a shield for its defence and a coin for its
// upkeep. Each is drawn in a box from -0.5 to 0.5, with y pointing up, so the same shapes serve the map
// (where y points up already) and the legend (where they are flipped for SVG). The numbers
// beside them are drawn separately, in screen pixels, as the map's labels are.

import { INK } from './colours.js';
import { css } from './colours.js';

const SWORD_LINES = [
  // Blade, from the guard to the point.
  { from: [-0.14, -0.14], to: [0.36, 0.36], width: 0.09 },
  // Grip, thicker, from the pommel to the guard.
  { from: [-0.36, -0.36], to: [-0.14, -0.14], width: 0.16 },
  // Guard, across the blade.
  { from: [-0.048, -0.232], to: [-0.232, -0.048], width: 0.09 },
];

const SHIELD = [
  [-0.36, 0.4],
  [0.36, 0.4],
  [0.36, 0.0],
  [0, -0.45],
  [-0.36, 0.0],
];

/** Radius of the coin that stands for upkeep, as a share of the icon's size. */
const COIN_RADIUS = 0.42;

/** Outline thickness, as a share of the icon's size, added around each icon for contrast. */
const OUTLINE = 0.08;

/**
 * Paints the sword (`'attack'`), shield (`'defense'`) or coin (`'coin'`, `'upkeep'`) centred on
 * (cx, cy), `size` world units across. A shield with `outline` set is only its border, in `colour`.
 */
export function drawIcon(ctx, kind, cx, cy, size, colour, outline = false) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'attack') {
    for (const pass of [{ colour: INK, extra: OUTLINE }, { colour, extra: 0 }]) {
      for (const l of SWORD_LINES) {
        ctx.beginPath();
        ctx.moveTo(cx + l.from[0] * size, cy + l.from[1] * size);
        ctx.lineTo(cx + l.to[0] * size, cy + l.to[1] * size);
        ctx.strokeStyle = css(pass.colour);
        ctx.lineWidth = (l.width + pass.extra) * size;
        ctx.stroke();
      }
    }
    return;
  }
  if (kind === 'coin' || kind === 'upkeep') {
    ctx.beginPath();
    ctx.arc(cx, cy, size * COIN_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = css(colour);
    ctx.fill();
    ctx.strokeStyle = css(INK);
    ctx.lineWidth = OUTLINE * 2 * size;
    ctx.stroke();
    if (kind === 'upkeep') {
      // A minus sign across the coin: the coin is paid out.
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.22, cy);
      ctx.lineTo(cx + size * 0.22, cy);
      ctx.strokeStyle = css(INK);
      ctx.lineWidth = size * 0.12;
      ctx.stroke();
    }
    return;
  }
  const path = () => {
    ctx.beginPath();
    SHIELD.forEach(([u, v], i) => (i === 0 ? ctx.moveTo(cx + u * size, cy + v * size) : ctx.lineTo(cx + u * size, cy + v * size)));
    ctx.closePath();
  };
  if (outline) {
    // An INK edge under the coloured border keeps it visible on a hex of the same colour.
    path();
    ctx.strokeStyle = css(INK);
    ctx.lineWidth = OUTLINE * 4 * size;
    ctx.stroke();
    path();
    ctx.strokeStyle = css(colour);
    ctx.lineWidth = OUTLINE * 2 * size;
    ctx.stroke();
    return;
  }
  path();
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = OUTLINE * 2 * size;
  ctx.stroke();
  path();
  ctx.fillStyle = css(colour);
  ctx.fill();
}

/** The same icon as an SVG element of `px` pixels, for the legend. */
export function iconSvg(kind, colour, px, outline = false) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-0.5 -0.5 1 1');
  svg.setAttribute('width', String(px));
  svg.setAttribute('height', String(px));
  svg.classList.add('legend-icon');
  const flip = ([u, v]) => [u, -v];
  const add = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  };
  if (kind === 'attack') {
    for (const pass of [{ colour: css(INK), extra: OUTLINE }, { colour: css(colour), extra: 0 }]) {
      for (const l of SWORD_LINES) {
        const [x1, y1] = flip(l.from);
        const [x2, y2] = flip(l.to);
        add('line', { x1, y1, x2, y2, stroke: pass.colour, 'stroke-width': l.width + pass.extra, 'stroke-linecap': 'round' });
      }
    }
  } else if (kind === 'coin' || kind === 'upkeep') {
    add('circle', { cx: 0, cy: 0, r: COIN_RADIUS, fill: css(colour), stroke: css(INK), 'stroke-width': OUTLINE * 2 });
    if (kind === 'upkeep') add('line', { x1: -0.22, y1: 0, x2: 0.22, y2: 0, stroke: css(INK), 'stroke-width': 0.12 });
  } else if (outline) {
    const points = SHIELD.map((p) => flip(p).join(',')).join(' ');
    add('polygon', { points, fill: 'none', stroke: css(INK), 'stroke-width': OUTLINE * 4, 'stroke-linejoin': 'round' });
    add('polygon', { points, fill: 'none', stroke: css(colour), 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' });
  } else {
    const points = SHIELD.map((p) => flip(p).join(',')).join(' ');
    add('polygon', { points, fill: css(colour), stroke: css(INK), 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' });
  }
  return svg;
}
