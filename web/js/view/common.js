// Shared by the views: the hex size on screen and the outline of a hex.

import { HEX_SIZE, ZOOM, roundedHex, worldPos } from '../game/geometry.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';

/** The circumradius of a hex on screen, in world units. */
export const HEX = HEX_SIZE * ZOOM;

const SHAPE = roundedHex(HEX * 0.97);

/** Traces the rounded outline of the hex at `h`, ready to fill or stroke. */
export function hexPath(ctx, h) {
  const p = worldPos(h);
  ctx.beginPath();
  SHAPE.forEach((pt, i) => (i === 0 ? ctx.moveTo(p.x + pt.x, p.y + pt.y) : ctx.lineTo(p.x + pt.x, p.y + pt.y)));
  ctx.closePath();
}

/** A ring around a point, in the selection colour. */
export function ring(ctx, p) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, HEX * 0.65, 0, Math.PI * 2);
  ctx.strokeStyle = css(c.HIGHLIGHT);
  ctx.lineWidth = HEX * 0.1;
  ctx.stroke();
}
