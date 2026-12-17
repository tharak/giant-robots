// Zoom and drag for every hex map: the battle, the sample map and the small maps of the example
// pages (rules.html, hex-views.html). One code, one feel: the mouse wheel zooms about the pointer,
// the map is redrawn at the new hex width so it stays sharp, and its box scrolls, so a drag with
// the left or middle button (or the scroll bars) moves round a map zoomed in. A map can also have
// + and − buttons in its corner and ⟲ to go back to the whole map; the battle has its own in its
// action bar and keys (zoomBy).

import { dragToScroll, pinchToZoom } from '../game/pan.js';

/**
 * Makes the map in `box` zoomable and draggable. `draw(zoom)` draws it at `zoom` times its size
 * fitted to the box, there and then. Options: `min` and `max`, the zoom's limits (numbers, or
 * functions read at each zoom, for limits that change with the map), and `buttons`, whether to put
 * + − ⟲ in the box's corner. It is not drawn yet. Returns { zoom(), zoomBy(f, at), redraw(), reset() }:
 * `zoom()` the zoom it has, `zoomBy` zooms by `f` about the point `at` (client px; the box's middle
 * when not given), `redraw` draws it again at its zoom (first, and after a resize, say), and
 * `reset` goes back to the whole map without drawing (for a new map in the same box).
 */
export function zoomable(box, draw, { min = 1, max = 6, buttons = true } = {}) {
  let zoom = 1;
  const limit = (v) => (typeof v === 'function' ? v() : v);
  box.classList.add('zoomable');
  let reset = null;
  let frame = null;
  if (buttons) {
    // The buttons sit in a frame round the box, so they don't scroll with the map.
    frame = document.createElement('div');
    frame.className = 'zoom-frame';
    box.replaceWith(frame);
    frame.append(box);
    const controls = document.createElement('div');
    controls.className = 'zoom-controls';
    const button = (text, title, f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.title = title;
      b.addEventListener('click', f);
      controls.append(b);
      return b;
    };
    button('+', 'Zoom in (or the wheel)', () => zoomBy(1.4));
    button('−', 'Zoom out (or the wheel)', () => zoomBy(1 / 1.4));
    reset = button('⟲', 'The whole map', () => zoomBy(1 / zoom));
    frame.append(controls);
  }

  const middle = () => {
    const r = box.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  /** Zooms by `f`, keeping the point of the map under `at` (client px) where it is. */
  function zoomBy(f, at = middle()) {
    const z = Math.min(limit(max), Math.max(limit(min), zoom * f));
    if (Math.abs(z - zoom) < 1e-6) return;
    const before = box.firstElementChild?.getBoundingClientRect();
    // Which fraction of the map is under the pointer.
    const fx = before ? (at.x - before.left) / before.width : 0.5;
    const fy = before ? (at.y - before.top) / before.height : 0.5;
    zoom = z;
    draw(zoom);
    const after = box.firstElementChild?.getBoundingClientRect();
    if (after) {
      box.scrollLeft += after.left + fx * after.width - at.x;
      box.scrollTop += after.top + fy * after.height - at.y;
    }
    marks();
  }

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
  dragToScroll(box);
  pinchToZoom(box, (f, x, y) => zoomBy(f, { x, y }));
  marks();
  const reset0 = () => {
    zoom = 1;
    marks();
  };
  return { zoom: () => zoom, zoomBy, redraw: () => draw(zoom), reset: reset0 };
}
