// The town view: a pale disc on each town (HexPos, Town), with one dot for each level of
// upkeep its province carries.

import { townLevel } from '../game/text.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';

export function drawTowns({ ctx, world }) {
  for (const id of world.query('HexPos', 'Town')) {
    const h = world.get(id, 'HexPos').hex;
    drawTown(ctx, h, townLevel(world, h));
  }
}

function drawTown(ctx, h, level) {
  const p = worldPos(h);
  ctx.beginPath();
  ctx.arc(p.x, p.y, HEX * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = css(c.PALE);
  ctx.fill();
  ctx.strokeStyle = css(c.INK);
  ctx.lineWidth = HEX * 0.1;
  ctx.stroke();
  const gap = HEX * 0.2;
  for (let i = 0; i < level; i++) {
    ctx.beginPath();
    ctx.arc(p.x + (i - (level - 1) / 2) * gap, p.y, HEX * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = css(c.INK);
    ctx.fill();
  }
}
