// The icons of the pool's columns: a sword for attack, a shield for defence and a bolt for energy. Each is drawn in a box from -0.5 to 0.5, with y pointing up.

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

/** The bolt that stands for energy. */
const BOLT = [
  [0.12, 0.47],
  [-0.3, -0.06],
  [-0.02, -0.06],
  [-0.12, -0.47],
  [0.3, 0.08],
  [0.02, 0.08],
];

/** Outline thickness, as a share of the icon's size, added around each icon for contrast. */
const OUTLINE = 0.08;

/** The sword (`'attack'`), shield (`'defense'`) or bolt (`'energy'`) as an SVG element of `px` pixels. */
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
  } else {
    const points = (kind === 'energy' ? BOLT : SHIELD).map((p) => flip(p).join(',')).join(' ');
    add('polygon', { points, fill: css(colour), stroke: css(INK), 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' });
  }
  return svg;
}
