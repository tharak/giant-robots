// What a robot put out leaves on the map: a small icon of its parts, a cog for each wreck on the hex, in its side's colour. For both the
// flat map (render.js) and the one in 3D (view3d/board.js), over the board: it takes no room from whoever stands there.

import { css, sideColour } from '../game/colours.js';

/** The most icons a hex shows. */
const MOST = 3;

/** A cog. */
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M9.9 4.3L10.1 1.0L13.9 1.0L14.1 4.3L16.0 5.1L18.5 2.9L21.1 5.5L18.9 8.0L19.7 9.9L23.0 10.1L23.0 13.9L19.7 14.1L18.9 16.0L21.1 18.5L18.5 21.1L16.0 18.9L14.1 19.7L13.9 23.0L10.1 23.0L9.9 19.7L8.0 18.9L5.5 21.1L2.9 18.5L5.1 16.0L4.3 14.1L1.0 13.9L1.0 10.1L4.3 9.9L5.1 8.0L2.9 5.5L5.5 2.9L8.0 5.1zM12 8.4a3.6 3.6 0 100 7.2 3.6 3.6 0 000-7.2z"/></svg>';

/** Whether someone stands on the cell `c`, over the wrecks. */
const taken = (c) => c.entity !== undefined || Boolean(c.held);
/** Where the icons are, from the middle of the hex, as [right, near] on the board, where a hex is 1 from its middle to a corner: beside whoever stands on it. */
export const scrapSpot = (c) => (taken(c) ? [-0.58, 0.08] : [0, 0]);
/** How high they are, on the same scale. */
export const scrapSize = (c) => (taken(c) ? 0.42 : c.wrecks.length > 1 ? 0.52 : 0.66);

/** When each strike that put a robot out was first drawn (its event), so that a redraw does not show the icon coming anew. */
const drawn = new WeakMap();
/** Milliseconds from there until its icon shows: the blow has landed and the robot has fallen. */
const FALLEN = 650;
/** Milliseconds left until the icon of the wreck `w` shows. */
function wait(w) {
  if (!w.struck) return 0;
  const now = performance.now();
  if (!drawn.has(w.struck)) drawn.set(w.struck, now);
  return Math.max(0, FALLEN - (now - drawn.get(w.struck)));
}

/** The icons of the wrecks on the cell `c` (view.js), or null where none lies. */
export function scrapElement(c) {
  if (!c.wrecks?.length) return null;
  const el = document.createElement('span');
  el.className = 'scrap';
  el.title = c.wrecks.map((w) => `The parts of ${w.name}`).join(', ');
  el.innerHTML = c.wrecks.slice(0, MOST).map((w) => {
    const ms = Math.round(wait(w));
    return `<i style="--side:${css(sideColour(w.side))}${ms ? `;animation-delay:${ms}ms" class="fresh` : ''}">${ICON}</i>`;
  }).join('');
  return el;
}

/** The icon alone, for the legend. */
export const scrapMarkup = (side) => `<span class="scrap"><i style="--side:${css(sideColour(side))}">${ICON}</i></span>`;
