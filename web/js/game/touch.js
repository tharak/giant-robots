// Fingers on a hex map you play on: a tap, a drag of a unit, a drag of the map, and a pinch.
// `fingers` works out which of them it is, from the fingers' places alone; `touchMap` listens to the
// screen for it. The mouse has its own ways (pan.js, ascii/render.js).

/** How far, in px, a finger slips in a tap. Further, it is a drag. */
export const SLIP = 12;
/** How near the edge of the map, in px, a finger with a unit makes the map scroll, and how fast at most, in px a frame. */
const EDGE = 44;
const EDGE_SPEED = 9;

/**
 * What fingers do, told to `on`, all in client px:
 * - `tap(x, y)`: one came down and up again.
 * - `carries(x, y)`: whether one that comes down there drags a unit, and not the map. Then `grab(x, y)` as the
 *   drag begins, `carry(x, y)` at each step, and `drop(x, y)`, or `letGo()` when it comes to nothing.
 * - `pan(dx, dy)`: a drag of the map, a step at a time.
 * - `pinch(factor, from, to, turn)`: two fingers have spread (or closed) by `factor` since they came down, the point
 *   between them has moved from `from` to `to`, and they have gone round each other by `turn`, in radians, clockwise.
 *   `pinched()` when it is over.
 * Returns { down, move, up, cancel }, each called with the finger's id and place.
 */
export function fingers(on) {
  const at = new Map();
  /** null, 'press' (not yet a drag), 'unit', 'map', 'pinch' */
  let doing = null;
  let start = null;
  let carries = false;

  const between = () => {
    const [a, b] = [...at.values()];
    return { gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turn: Math.atan2(b.y - a.y, b.x - a.x) };
  };

  /** Ends a pinch; a finger still down goes on as a drag of the map. */
  const lift = (id) => {
    at.delete(id);
    if (doing === 'pinch' && at.size < 2) {
      on.pinched();
      doing = 'map';
    }
    if (at.size === 0) doing = null;
  };

  return {
    down(id, x, y) {
      // A third finger does nothing.
      if (at.size === 2) return;
      at.set(id, { x, y });
      if (at.size === 1) {
        start = { x, y };
        carries = on.carries(x, y);
        doing = 'press';
        return;
      }
      if (doing === 'unit') on.letGo();
      start = between();
      doing = 'pinch';
    },
    move(id, x, y) {
      const was = at.get(id);
      if (!was) return;
      at.set(id, { x, y });
      if (doing === 'pinch') {
        const now = between();
        if (start.gap > 0 && now.gap > 0) on.pinch(now.gap / start.gap, { x: start.x, y: start.y }, { x: now.x, y: now.y }, around(now.turn - start.turn));
        return;
      }
      if (doing === 'press') {
        if (Math.hypot(x - start.x, y - start.y) <= SLIP) return;
        doing = carries ? 'unit' : 'map';
        if (carries) on.grab(start.x, start.y);
        else {
          on.pan(x - start.x, y - start.y);
          return;
        }
      }
      if (doing === 'unit') on.carry(x, y);
      else if (doing === 'map') on.pan(x - was.x, y - was.y);
    },
    up(id, x, y) {
      if (!at.has(id)) return;
      if (doing === 'press') on.tap(start.x, start.y);
      else if (doing === 'unit') on.drop(x, y);
      lift(id);
    },
    cancel(id) {
      if (!at.has(id)) return;
      if (doing === 'unit') on.letGo();
      lift(id);
    },
  };
}

/** The angle `a`, in radians, as the shorter way round: between half a turn back and half a turn on. */
const around = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far to scroll, a frame, for a finger at `at` between the edges `from` and `to`: none, but near an edge. */
export function edgeScroll(at, from, to) {
  if (at < from + EDGE) return -EDGE_SPEED * Math.min(1, (from + EDGE - at) / EDGE);
  if (at > to - EDGE) return EDGE_SPEED * Math.min(1, (at - to + EDGE) / EDGE);
  return 0;
}

/** Scrolls `box` so that what is in it moves by (dx, dy). Returns whether it moved. */
function scroll(box, dx, dy) {
  const [left, top] = [box.scrollLeft, box.scrollTop];
  box.scrollLeft -= dx;
  box.scrollTop -= dy;
  return box.scrollLeft !== left || box.scrollTop !== top;
}

/**
 * Lets fingers play on the map in `box`. `on` is as for `fingers`, less `pan`: `move(dx, dy)` moves the map with the finger and
 * says whether it could, by scrolling the box when it is not given. A unit carried to the box's edge moves it too. The mouse is
 * left alone, and no finger is taken for one.
 */
export function touchMap(box, on, move = (dx, dy) => scroll(box, dx, dy)) {
  let carried = null;
  const roll = () => {
    if (!carried) return;
    const r = box.getBoundingClientRect();
    const [dx, dy] = [edgeScroll(carried.x, r.left, r.right), edgeScroll(carried.y, r.top, r.bottom)];
    if ((dx || dy) && move(-dx, -dy)) on.carry(carried.x, carried.y);
    requestAnimationFrame(roll);
  };
  const hand = fingers({
    ...on,
    pan: move,
    grab(x, y) {
      carried = { x, y };
      on.grab(x, y);
      requestAnimationFrame(roll);
    },
    carry(x, y) {
      carried = { x, y };
      on.carry(x, y);
    },
    drop(x, y) {
      carried = null;
      on.drop(x, y);
    },
    letGo() {
      carried = null;
      on.letGo();
    },
  });
  const listen = (type, f) => box.addEventListener(type, (event) => {
    if (event.pointerType !== 'mouse') f(event);
  });
  // Or the browser would scroll and zoom the page.
  box.style.touchAction = 'none';
  listen('pointerdown', (event) => {
    // The box holds the finger: the map in it is drawn anew under it, and what it came down on goes.
    box.setPointerCapture(event.pointerId);
    hand.down(event.pointerId, event.clientX, event.clientY);
  });
  listen('pointermove', (event) => hand.move(event.pointerId, event.clientX, event.clientY));
  listen('pointerup', (event) => hand.up(event.pointerId, event.clientX, event.clientY));
  listen('pointercancel', (event) => hand.cancel(event.pointerId));
  // Or the browser makes a mouse of the finger: it would hover, which picks a unit by itself, and press a second time.
  box.addEventListener('touchend', (event) => {
    if (event.cancelable) event.preventDefault();
  }, { passive: false });
}
