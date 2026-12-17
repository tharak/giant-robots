// The world map of the islands as a view you move round, as the battle map is: the wheel (or + and
// -) zooms about the pointer, a drag moves it, and the arrow keys bring the picked island into
// view. The continents lie on one plane, `plane`, inside `viewport`; the plane is moved and scaled
// with a CSS transform, so the islands keep their size in the layout and only the view changes.

import { dragToPan, pinchToZoom } from './pan.js';

/** The closest the view goes in, as a multiple of the islands' own size. */
const MAX_ZOOM = 2.5;
/** Room kept round the world when it is fitted to the screen, in px. */
const MARGIN = 24;
/** The gaps between continents, as in the CSS of .world-plane. */
const GAP_X = 48;
const GAP_Y = 36;

export function worldView(viewport, plane) {
  /** The transform: the plane's top left at (x, y) on the viewport, at zoom k. */
  const view = { x: 0, y: 0, k: 1 };
  /** Whether the user has not moved the view yet: then it keeps fitting the screen. */
  let fitted = true;

  const size = () => ({ w: viewport.clientWidth, h: viewport.clientHeight });
  const planeSize = () => ({ w: plane.offsetWidth, h: plane.offsetHeight });

  /** The zoom that shows the whole world. */
  function fitZoom() {
    const v = size();
    const p = planeSize();
    if (!p.w || !p.h || !v.w || !v.h) return 1;
    return Math.min(MAX_ZOOM, (v.w - 2 * MARGIN) / p.w, (v.h - 2 * MARGIN) / p.h);
  }

  /** Keeps the world on screen: centred along a side where it is smaller than the screen. */
  function clamp() {
    const v = size();
    const p = planeSize();
    view.k = Math.min(MAX_ZOOM, Math.max(Math.min(fitZoom(), 1), view.k));
    const along = (pos, world, screen) => {
      const w = world * view.k;
      if (w + 2 * MARGIN <= screen) return (screen - w) / 2;
      return Math.min(MARGIN, Math.max(screen - w - MARGIN, pos));
    };
    view.x = along(view.x, p.w, v.w);
    view.y = along(view.y, p.h, v.h);
  }

  function apply() {
    clamp();
    plane.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
  }

  /** Shows the whole world. */
  function fit() {
    view.k = fitZoom();
    view.x = 0;
    view.y = 0;
    fitted = true;
    apply();
  }

  /** Zooms by `factor` about the viewport point (px, py). */
  function zoomAt(factor, px, py) {
    const k = Math.min(MAX_ZOOM, Math.max(Math.min(fitZoom(), 1), view.k * factor));
    view.x = px - ((px - view.x) * k) / view.k;
    view.y = py - ((py - view.y) * k) / view.k;
    view.k = k;
    fitted = false;
    apply();
  }

  /** Zooms by `factor` about the middle of the screen. */
  function zoomBy(factor) {
    const v = size();
    zoomAt(factor, v.w / 2, v.h / 2);
  }

  /**
   * Moves the view the least it takes to show `node`, an element on the plane, whole; zooms in
   * first when the world is so far out that an island is too small to read.
   */
  function show(node) {
    if (!node) return;
    const v = size();
    if (view.k < 0.6) {
      const r = rectOnPlane(node);
      zoomAt(0.6 / view.k, view.x + (r.x + r.w / 2) * view.k, view.y + (r.y + r.h / 2) * view.k);
    }
    const r = rectOnPlane(node);
    const left = view.x + r.x * view.k;
    const top = view.y + r.y * view.k;
    const pad = 40;
    if (left < pad) view.x += pad - left;
    else if (left + r.w * view.k > v.w - pad) view.x -= left + r.w * view.k - (v.w - pad);
    if (top < pad) view.y += pad - top;
    else if (top + r.h * view.k > v.h - pad) view.y -= top + r.h * view.k - (v.h - pad);
    fitted = false;
    apply();
  }

  /** Where `node` is on the plane, unscaled. */
  function rectOnPlane(node) {
    let x = 0;
    let y = 0;
    for (let n = node; n && n !== plane; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y, w: node.offsetWidth, h: node.offsetHeight };
  }

  /**
   * Lays the continents out on the plane, wrapping them at a width that gives the world about
   * the screen's shape, then fits it when the view has not been moved.
   */
  function layout() {
    const v = size();
    const boxes = [...plane.children].map((c) => ({ w: c.offsetWidth + GAP_X, h: c.offsetHeight + GAP_Y }));
    const area = boxes.reduce((sum, b) => sum + b.w * b.h, 0);
    const widest = Math.max(0, ...boxes.map((b) => b.w));
    const aspect = v.w && v.h ? v.w / v.h : 16 / 9;
    plane.style.width = `${Math.ceil(Math.max(widest, Math.sqrt(area * aspect * 1.15)))}px`;
    if (fitted) fit();
    else apply();
  }

  viewport.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const r = viewport.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), event.clientX - r.left, event.clientY - r.top);
    },
    { passive: false },
  );
  pinchToZoom(viewport, (f, x, y) => {
    const r = viewport.getBoundingClientRect();
    zoomAt(f, x - r.left, y - r.top);
  });
  dragToPan(viewport, (dx, dy) => {
    view.x += dx;
    view.y += dy;
    fitted = false;
    apply();
  });
  window.addEventListener('resize', () => {
    if (fitted) fit();
    else apply();
  });

  return { layout, fit, zoomBy, show };
}
