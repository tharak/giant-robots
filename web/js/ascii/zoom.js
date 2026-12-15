// Zoom for the small emoji maps of the example pages (rules.html, hex-views.html). The map is
// redrawn at the new hex width, so it stays sharp, inside its box, which scrolls: drag it, or
// scroll it, to move round a map zoomed in. Zoom with the + and − buttons in the box's corner, or
// Ctrl and the wheel (a trackpad's pinch), about the pointer; ⟲ goes back to the whole map.
// A plain wheel scrolls the page (or the zoomed map), so the long pages still scroll over maps.

import { dragToPan } from '../game/pan.js';

/** The closest zoom, as a multiple of the map fitted to its box. */
const MAX_ZOOM = 6;

/**
 * Makes the map in `box` zoomable. `draw(zoom)` draws the map at `zoom` times its fitted size.
 * It is not drawn yet: returns { redraw }, which draws it at the zoom it has (first, and after a
 * resize, say).
 */
export function zoomable(box, draw) {
  let zoom = 1;
  box.classList.add('zoomable');
  // The controls sit in a frame round the box, so they don't scroll with the map.
  const frame = document.createElement('div');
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
  const middle = () => {
    const r = box.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  button('+', 'Zoom in', () => zoomTo(zoom * 1.4, middle()));
  button('−', 'Zoom out', () => zoomTo(zoom / 1.4, middle()));
  const reset = button('⟲', 'The whole map', () => zoomTo(1, middle()));
  frame.append(controls);

  /** Zooms to `z`, keeping the point of the map under `at` (client px) where it is. */
  function zoomTo(z, at) {
    z = Math.min(MAX_ZOOM, Math.max(1, z));
    if (Math.abs(z - zoom) < 1e-6) return;
    const map = box.firstElementChild;
    const before = map?.getBoundingClientRect();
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
    frame.classList.toggle('zoomed', zoom > 1);
    reset.disabled = zoom === 1;
  }

  box.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoomTo(zoom * Math.exp(-event.deltaY * 0.01), { x: event.clientX, y: event.clientY });
    },
    { passive: false },
  );
  dragToPan(box, (dx, dy) => {
    box.scrollLeft -= dx;
    box.scrollTop -= dy;
  });
  reset.disabled = true;
  return { redraw: () => draw(zoom) };
}
