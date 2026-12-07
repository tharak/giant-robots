// The rebel base view: a rebel-coloured diamond (RebelBase) with its stack on it. A rebel base
// is a 0/1 unit: one shield, nothing else.

import { REBEL_BASE } from '../sim/tier.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawStack, statRows, UNIT_LAYOUT } from './stack.js';

export function drawRebelBases({ ctx, world }) {
  for (const id of world.query('HexPos', 'RebelBase')) {
    const h = world.get(id, 'HexPos').hex;
    const p = worldPos(h);
    const r = HEX * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + r);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y - r);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fillStyle = css(c.REBEL);
    ctx.fill();
    ctx.strokeStyle = css(c.INK);
    ctx.lineWidth = HEX * 0.1;
    ctx.stroke();
    drawStack(ctx, p, statRows(REBEL_BASE, c.PALE), UNIT_LAYOUT);
  }
}
