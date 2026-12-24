// The hex map as every page shows it: in 3D (board.js) where the browser can, else flat (ascii/render.js, ascii/zoom.js). Both take
// the same map (ascii/view.js emojiHexes) and the same hooks, so the pages need not know which it is. `?flat` asks for the flat one.

import * as flat from '../ascii/render.js';
import { zoomable as flatZoomable, cornerButtons } from '../ascii/zoom.js';
import { touchMap } from '../game/touch.js';
import { mapSize, fitScale as flatFit } from '../game/session.js';
import { HEX_SIZE, ZOOM } from '../game/geometry.js';
import { whole, HEX_WIDTH } from './camera.js';
import { can3d } from './gl.js';
import { picture, tilePicture, drawIsland } from './portrait.js';
import { drawPreview as flatPreview } from '../game/preview.js';
import { ZOMBIES, SCAVENGERS } from '../sim/constants.js';

const three = can3d() ? await import('./board.js') : null;
/** Whether the maps are in 3D. */
export const in3d = three !== null;

/** Each board, by the element its map is drawn in. */
const boards = new WeakMap();
function boardIn(root, live = false) {
  if (!boards.has(root)) {
    const board = new three.Board(root, { live });
    three.mouse(board);
    boards.set(root, board);
  }
  return boards.get(root);
}

/** Fills `root` with the hex map `map`, a hex `hexWidth` px wide: see render.js drawEmojiMap, whose `hooks` it takes. */
export function drawMap(root, map, hexWidth, hooks) {
  if (!three) return flat.drawEmojiMap(root, map, hexWidth, hooks);
  return boardIn(root).draw(map, hexWidth, hooks);
}

/** The hex of the map in `root` at the point (x, y) of the screen: see render.js hexAt. */
export function hexAt(root, x, y, wanted = null, reach = 0) {
  if (!three) return flat.hexAt(root, x, y, wanted, reach);
  const board = boards.get(root);
  if (!board?.map) return null;
  const under = board.hexAt(x, y);
  if (!wanted || (under && wanted(under))) return under;
  return board.near(x, y).filter((o) => o.d <= reach).find((o) => wanted(o.h))?.h ?? under;
}

/** Draws the way the held unit would go, in place of the last: see render.js drawWay. */
export function drawWay(root, way) {
  if (!three) return flat.drawWay(root, way);
  const board = boards.get(root);
  if (!board?.map) return undefined;
  const name = (w) => (w ? `${w.points.map((h) => `${h.q},${h.r}`).join(' ')} ${w.sure}` : '');
  if (name(board.way) === name(way)) return undefined;
  board.way = way;
  board.drawPaths();
  return board.wake();
}

/** Puts the pointer of the map in `root` where a finger is, or over a hex, and lights the hex `h`: see render.js pointOn. */
export function pointOn(root, at, h = null) {
  if (!three) return flat.pointOn(root, at, h);
  const board = boards.get(root);
  if (!board?.map) return undefined;
  board.point = at;
  board.hover = h;
  board.drawBeacon();
  return board.wake();
}

export function setGlideMs(ms) {
  flat.setGlideMs(ms);
  three?.setGlideMs(ms);
}

/** Where the middle of the hex `h` of the map in `root` is on the screen, { x, y }, or null. */
export function spotOf(root, h) {
  if (three) return boards.get(root)?.spotOf(h) ?? null;
  const r = root.querySelector(`[data-hex="${h.q},${h.r}"]`)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

/** Moves the map in `root` by (dx, dy) px. */
export function moveBy(root, dx, dy) {
  if (three) boards.get(root)?.pan(dx, dy);
  else root.scrollBy({ left: -dx, top: -dy, behavior: 'instant' });
}

/** Brings the hex `h` to the middle of `root`, or the middle of its map. */
export function centre(root, h = null) {
  if (three) {
    const board = boards.get(root);
    if (h) board?.lookAt(h);
    else board?.centre();
    return;
  }
  if (!h) {
    root.scrollLeft = (root.scrollWidth - root.clientWidth) / 2;
    root.scrollTop = (root.scrollHeight - root.clientHeight) / 2;
    return;
  }
  const at = spotOf(root, h);
  const r = root.getBoundingClientRect();
  if (!at) return;
  root.scrollLeft += at.x - (r.left + root.clientWidth / 2);
  root.scrollTop += at.y - (r.top + root.clientHeight / 2);
}

/** Takes the map in `root` round by `turn` sixths of a turn; a flat one does not turn. */
export function turn(root, by) {
  boards.get(root)?.spin((by * Math.PI) / 3);
}

/** The scale that shows the whole of `world`'s map in W by H px: see session.js fitScale. */
export function fitScale(world, W, H) {
  if (!three) return flatFit(world, W, H);
  const size = mapSize(world);
  const [w, h] = [size.w / (HEX_SIZE * ZOOM), size.h / (HEX_SIZE * ZOOM)];
  return (HEX_WIDTH * HEX_SIZE * ZOOM) / whole({ left: 0, right: w, top: 0, bottom: h }, { w: W, h: H }).hex;
}

/** Draws the map `map`, before a game on it, on `canvas`: see game/preview.js drawPreview. */
export const drawPreview = three ? drawIsland : flatPreview;

/** Fills `root` with the legend of the map: see render.js renderEmojiLegend. */
export function renderLegend(root) {
  if (!three) return flat.renderEmojiLegend(root);
  return flat.renderEmojiLegend(root, ({ wire, model, tile }) => {
    if (tile) return tilePicture(...tile);
    if (!wire && !model) return null;
    const low = typeof wire === 'string';
    return picture(wire ?? model, {}, { side: { parasite: ZOMBIES, scavenger: SCAVENGERS }[wire] ?? 0, w: low ? 56 : 44, h: low ? 36 : 54 });
  });
}

/** How far two fingers go round each other, in radians, before the map turns with them: less is a pinch that is not straight. */
const TWIST = 0.2;

/**
 * Makes the map in `box` one to zoom, drag and turn: see zoom.js zoomable, whose options it takes, and `root`, the element the map
 * is drawn in if that is not `box`.
 */
export function zoomable(box, draw, options = {}) {
  if (!three) return flatZoomable(box, draw, options);
  const { min = 1, max = 6, buttons = true, touch = null, root = box } = options;
  const board = boardIn(root, Boolean(touch));
  const limit = (v) => (typeof v === 'function' ? v() : v);
  let zoom = 1;
  let fit = null;
  const within = (f) => Math.min(limit(max), Math.max(limit(min), zoom * f));
  const marks = () => {
    const zoomed = zoom > 1 + 1e-6;
    box.classList.toggle('zoomed', zoomed);
    // Over a small map that shows whole, a finger scrolls the page.
    root.style.touchAction = touch || zoomed ? 'none' : 'pan-x pan-y';
    if (fit) fit.disabled = Math.abs(zoom - 1) < 1e-6;
  };
  const middle = () => {
    const r = root.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  /** Zooms by `f`, what is under `at` (client px) staying there. */
  const zoomBy = (f, at = middle()) => {
    const z = within(f);
    if (Math.abs(z - zoom) < 1e-6) return;
    const held = board.map && board.under(at.x, at.y);
    zoom = z;
    marks();
    draw(zoom);
    if (held) board.hold(held, at.x, at.y);
  };
  if (buttons) {
    [, , fit] = cornerButtons(box, [
      ['+', 'Zoom in (or the wheel)', () => zoomBy(1.4)],
      ['−', 'Zoom out (or the wheel)', () => zoomBy(1 / 1.4)],
      ['⤢', 'The whole map', () => { zoomBy(1 / zoom); board.centre(); }],
      ['↻', 'Turn the map (or drag with the right button)', () => turn(root, 1)],
    ]);
  }
  root.addEventListener('wheel', (event) => {
    event.preventDefault();
    // A trackpad's pinch comes as the wheel with Ctrl, in finer steps.
    zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), { x: event.clientX, y: event.clientY });
  }, { passive: false });

  let pinch = null;
  const pinched = {
    pinch(f, from, to, twist) {
      if (!board.map) return;
      pinch ??= { at: board.under(from.x, from.y), hex: board.view.hex, yaw: board.view.yaw, twists: false };
      if (Math.abs(twist) > TWIST) pinch.twists = true;
      pinch.zoom = within(f);
      board.pinched = true;
      board.view.hex = (pinch.hex * pinch.zoom) / zoom;
      // Turned with the fingers from where the twist began to count.
      if (pinch.twists) board.view.yaw = pinch.yaw + twist;
      if (pinch.at) board.hold(pinch.at, to.x, to.y);
      board.wake();
    },
    pinched() {
      board.pinched = false;
      if (!pinch) return;
      zoom = pinch.zoom;
      pinch = null;
      marks();
      draw(zoom);
    },
  };
  // On a map only to look at, a tap shows what a hover does.
  const look = { tap: (x, y) => { const h = board.hexAt(x, y); if (h) board.hooks.onEnter?.(h); }, carries: () => false, grab() {}, carry() {}, drop() {}, letGo() {} };
  touchMap(root, { ...(touch ?? look), ...pinched }, (dx, dy) => board.pan(dx, dy));
  marks();
  return {
    zoom: () => zoom,
    zoomBy,
    redraw: () => draw(zoom),
    reset: () => {
      zoom = 1;
      board.view.yaw = 0;
      board.turning = null;
      board.placed = false;
      marks();
    },
  };
}
