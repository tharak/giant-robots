// Drawing the map on a canvas. The map is drawn by its views (js/view/), one for each part of
// the world, in layers from the ground up. The world is drawn in world units through one
// transform, so the hexes and the units scale together. The coin labels are drawn in screen
// pixels, so they stay readable at any zoom.

import { camera } from './geometry.js';
import * as c from './colours.js';
import { css } from './colours.js';
import * as view from '../view/index.js';

/** Paints the whole map for the session `s` onto `canvas`, which fills its CSS box. */
export function drawMap(canvas, s) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = css(c.INK);
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cam = camera(s.mapCenter, s.scale, W, H);
  const a = dpr / s.scale;
  // World units to device pixels, with y pointing up as in the simulation.
  ctx.setTransform(a, 0, 0, -a, dpr * (W / 2 - s.mapCenter.x / s.scale), dpr * (H / 2 + s.mapCenter.y / s.scale));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const frame = { ctx, s, world: s.world, cam };
  view.drawTiles(frame);
  view.drawReach(frame);
  view.drawTowns(frame);
  view.drawRebelBases(frame);
  view.drawUnits(frame);
  view.drawRings(frame);
  view.drawBorders(frame);
  view.drawProtection(frame);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.drawCoins(frame);
}
