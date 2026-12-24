// Zoom and drag for every hex map: the battle, the sample map and the small maps of the example
// pages (rules.html, hex-views.html). One code, one feel: the mouse wheel zooms about the pointer,
// the map is redrawn at the new hex width so it stays sharp, and its box scrolls, so a drag with
// the left or middle button (or the scroll bars) moves round a map zoomed in. A map can also have
// + and − buttons in its corner and ⟲ to go back to the whole map; the battle has its own in its
// action bar and keys (zoomBy).

import { dragToScroll, pinchToZoom } from '../game/pan.js';
import { touchMap } from '../game/touch.js';

/**
 * Puts buttons in the corner of `box`, a map, each [text, title, what it does]: in a frame round the box, so they don't
 * scroll with the map. Returns the buttons.
 */
export function cornerButtons(box, list) {
  const frame = document.createElement('div');
  frame.className = 'zoom-frame';
  box.replaceWith(frame);
  const controls = document.createElement('div');
  controls.className = 'zoom-controls';
  const made = list.map(([text, title, does]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.title = title;
    b.addEventListener('click', does);
    return b;
  });
  controls.append(...made);
  frame.append(box, controls);
  return made;
}

/**
 * Makes the map in `box` zoomable and draggable. `draw(zoom)` draws it at `zoom` times its size
 * fitted to the box, there and then. Options: `min` and `max`, the zoom's limits (numbers, or
 * functions read at each zoom, for limits that change with the map), `buttons`, whether to put
 * + − ⟲ in the box's corner, and `touch`, for a map played on with fingers: what a tap and a drag of
 * a unit do (touch.js; the drags and pinches of the map are done here). It is not drawn yet.
 * Returns { zoom(), zoomBy(f, at), redraw(), reset() }:
 * `zoom()` the zoom it has, `zoomBy` zooms by `f` about the point `at` (client px; the box's middle
 * when not given), `redraw` draws it again at its zoom (first, and after a resize, say), and
 * `reset` goes back to the whole map without drawing (for a new map in the same box).
 */
export function zoomable(box, draw, { min = 1, max = 6, buttons = true, touch = null } = {}) {
  let zoom = 1;
  const limit = (v) => (typeof v === 'function' ? v() : v);
  box.classList.add('zoomable');
  let reset = null;
  if (buttons) {
    [, , reset] = cornerButtons(box, [
      ['+', 'Zoom in (or the wheel)', () => zoomBy(1.4)],
      ['−', 'Zoom out (or the wheel)', () => zoomBy(1 / 1.4)],
      ['⟲', 'The whole map', () => zoomBy(1 / zoom)],
    ]);
  }

  const middle = () => {
    const r = box.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  /** The zoom `f` times the one it has, within the limits. */
  const within = (f) => Math.min(limit(max), Math.max(limit(min), zoom * f));

  /** Zooms by `f`, keeping the point of the map under `at` (client px) where it is. */
  function zoomBy(f, at = middle()) {
    const z = within(f);
    if (Math.abs(z - zoom) < 1e-6) return;
    const before = box.firstElementChild?.getBoundingClientRect();
    // Which fraction of the map is under the pointer.
    const fx = before ? (at.x - before.left) / before.width : 0.5;
    const fy = before ? (at.y - before.top) / before.height : 0.5;
    zoom = z;
    // First, for the room the box has round a map zoomed in.
    marks();
    draw(zoom);
    const after = box.firstElementChild?.getBoundingClientRect();
    if (after) {
      box.scrollLeft += after.left + fx * after.width - at.x;
      box.scrollTop += after.top + fy * after.height - at.y;
    }
  }

  // A pinch stretches the map as it is drawn, which keeps up with the fingers; it is drawn anew, sharp, when they lift.
  let pinch = null;
  const stretch = (f, from, to) => {
    const map = box.firstElementChild;
    if (!map) return;
    // Drawn anew meanwhile (the rivals move), it is no longer stretched.
    const moved = pinch?.map === map ? pinch : { x: 0, y: 0 };
    const r = map.getBoundingClientRect();
    const left = r.left - moved.x;
    const top = r.top - moved.y;
    // Where on the map the fingers came down, as fractions of it.
    const spot = pinch?.spot ?? { x: (from.x - r.left) / r.width, y: (from.y - r.top) / r.height };
    const k = within(f) / zoom;
    const set = (x, y) => {
      map.style.transformOrigin = '0 0';
      map.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
      pinch = { map, spot, k, to, x, y };
    };
    set(to.x - left - spot.x * k * map.offsetWidth, to.y - top - spot.y * k * map.offsetHeight);
    // A map made smaller may scroll its box.
    const now = map.getBoundingClientRect();
    const [dx, dy] = [to.x - now.left - spot.x * now.width, to.y - now.top - spot.y * now.height];
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) set(pinch.x + dx, pinch.y + dy);
  };
  const settle = () => {
    if (!pinch) return;
    const { map, spot, k, to } = pinch;
    pinch = null;
    map.style.transform = '';
    zoom = within(k);
    marks();
    draw(zoom);
    const r = box.firstElementChild?.getBoundingClientRect();
    if (!r) return;
    box.scrollLeft += r.left + spot.x * r.width - to.x;
    box.scrollTop += r.top + spot.y * r.height - to.y;
  };

  /** The ⟲ button and the cursor show whether the map is zoomed in. */
  function marks() {
    box.classList.toggle('zoomed', zoom > 1 + 1e-6);
    if (reset) reset.disabled = Math.abs(zoom - 1) < 1e-6;
  }

  box.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // A trackpad's pinch comes as the wheel with Ctrl, in finer steps.
      zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), { x: event.clientX, y: event.clientY });
    },
    { passive: false },
  );
  dragToScroll(box, { touch: !touch });
  if (touch) touchMap(box, { ...touch, pinch: stretch, pinched: settle });
  else pinchToZoom(box, (f, x, y) => zoomBy(f, { x, y }));
  marks();
  const reset0 = () => {
    zoom = 1;
    marks();
  };
  return { zoom: () => zoom, zoomBy, redraw: () => draw(zoom), reset: reset0 };
}
