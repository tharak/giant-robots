// Dragging a map around. Both the battle map and the world map of the islands move under the
// pointer: hold the left or middle button and drag. A press that does not move past a few pixels
// is still a click; once it moves, it is a drag, and the click it would have made is swallowed.

/** How far, in px, the pointer moves before a press is a drag. */
const SLOP = 5;

/**
 * Lets the user drag over `root` to move what it shows. `move(dx, dy)` is called with each step of
 * the pointer, in px. Returns a function telling whether the last press was a drag.
 */
export function dragToPan(root, move) {
  let press = null;
  let dragged = false;
  root.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    if (event.target.closest('input, textarea, select, a, .roll-seed')) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    dragged = false;
    // The middle button would start the browser's own scrolling.
    if (event.button === 1) event.preventDefault();
  });
  root.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!dragged) {
      if (Math.hypot(dx, dy) < SLOP) return;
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
export function dragToScroll(root) {
  return dragToPan(root, (dx, dy) => {
    root.scrollLeft -= dx;
    root.scrollTop -= dy;
  });
}
