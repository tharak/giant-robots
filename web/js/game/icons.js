// The icons of the Key's columns: a sword for attack, a shield for defence and a mineral crystal for price and
// upkeep. Each is drawn in a box from -0.5 to 0.5, with y pointing up.

import { INK, css } from './colours.js';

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

/** The mineral crystal that stands for price and upkeep: a six-sided gem standing on its point. */
const CRYSTAL = [
  [0, 0.47],
  [0.3, 0.2],
  [0.3, -0.18],
  [0, -0.47],
  [-0.3, -0.18],
  [-0.3, 0.2],
];

/** Outline thickness, as a share of the icon's size, added around each icon for contrast. */
const OUTLINE = 0.08;

/** The sword (`'attack'`), shield (`'defense'`) or mineral crystal (`'coin'`, `'upkeep'`) as an SVG element of `px` pixels. */
export function iconSvg(kind, colour, px) {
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
    const points = CRYSTAL.map((p) => flip(p).join(',')).join(' ');
    add('polygon', { points, fill: css(colour), stroke: css(INK), 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' });
    // The crystal's facets.
    if (kind === 'coin') add('polyline', { points: '-0.3,-0.2 0,0 0.3,-0.2', fill: 'none', stroke: css(INK), 'stroke-width': 0.05, 'stroke-opacity': 0.5 });
    if (kind === 'upkeep') add('line', { x1: -0.22, y1: 0, x2: 0.22, y2: 0, stroke: css(INK), 'stroke-width': 0.12 });
  } else {
    const points = SHIELD.map((p) => flip(p).join(',')).join(' ');
    add('polygon', { points, fill: css(colour), stroke: css(INK), 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' });
  }
  return svg;
}
