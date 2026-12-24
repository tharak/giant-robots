// Dragging a map around. Both the battle map and the world map of the islands move under the
// pointer: hold the left or middle button and drag. A press that does not move past a few pixels
// is still a click; once it moves, it is a drag, and the click it would have made is swallowed.

/** How far, in px, the pointer moves before a press is a drag. */
const SLOP = 5;
/** The same for a finger, which slips more. */
const FINGER_SLOP = 12;

/**
 * Lets the user drag over `root` to move what it shows. `move(dx, dy)` is called with each step of
 * the pointer, in px. Without `touch`, fingers are left to others (touch.js). Returns a function telling whether the
 * last press was a drag.
 */
export function dragToPan(root, move, { touch = true } = {}) {
  let press = null;
  let dragged = false;
  // The fingers on the screen: with two, it is a pinch (pinchToZoom), not a drag.
  const fingers = new Set();
  root.addEventListener('pointerdown', (event) => {
    if (!touch && event.pointerType !== 'mouse') return;
    if (event.pointerType === 'touch') fingers.add(event.pointerId);
    if (fingers.size > 1) {
      dragged = true;
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    if (event.target.closest('input, textarea, select, a, .roll-seed')) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    dragged = false;
    // The middle button would start the browser's own scrolling.
    if (event.button === 1) event.preventDefault();
  });
  root.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    if (fingers.size > 1) {
      press.x = event.clientX;
      press.y = event.clientY;
      return;
    }
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!dragged) {
      if (Math.hypot(dx, dy) < (event.pointerType === 'mouse' ? SLOP : FINGER_SLOP)) return;
      dragged = true;
      // Held from here, so the drag goes on off the map and lands its mouseup here, not on a hex.
      root.setPointerCapture(event.pointerId);
      root.classList.add('dragging');
    }
    press.x = event.clientX;
    press.y = event.clientY;
    move(dx, dy);
  });
  const end = (event) => {
    fingers.delete(event.pointerId);
    if (!press || event.pointerId !== press.id) return;
    press = null;
    root.classList.remove('dragging');
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  // The click (or the hex's mouseup) at the end of a drag is not a pick.
  for (const type of ['mouseup', 'click', 'auxclick']) {
    root.addEventListener(
      type,
      (event) => {
        if (!dragged) return;
        event.stopPropagation();
        event.preventDefault();
        if (type !== 'mouseup') dragged = false;
      },
      true,
    );
  }
  // A drag must not drag the canvases and pictures it starts on.
  root.addEventListener('dragstart', (event) => event.preventDefault());
  return () => dragged;
}

/** Lets a scroll box be dragged: its content moves with the pointer. */
export function dragToScroll(root, options) {
  return dragToPan(root, (dx, dy) => {
    root.scrollLeft -= dx;
    root.scrollTop -= dy;
  }, options);
}

/**
 * Lets two fingers on `root` zoom what it shows: `zoomAt(factor, x, y)` is called as they spread
 * (factor above 1) or close, about the point between them, in client px.
 */
export function pinchToZoom(root, zoomAt) {
  const at = new Map();
  let span = null;
  const gap = () => {
    const [a, b] = [...at.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  root.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    at.set(event.pointerId, { x: event.clientX, y: event.clientY });
    span = at.size === 2 ? gap().d : null;
  });
  root.addEventListener('pointermove', (event) => {
    if (!at.has(event.pointerId)) return;
    at.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (at.size !== 2 || !span) return;
    const g = gap();
    if (g.d > 0) zoomAt(g.d / span, g.x, g.y);
    span = g.d;
  });
  const end = (event) => {
    at.delete(event.pointerId);
    span = at.size === 2 ? gap().d : null;
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
}
