// The base view: each base (HexPos, Base) is a pale disc with one dot for each level of upkeep
// its province carries. The base is a unit, so it also shows its stack, read from its Attack and
// Defense components as any unit's is.

import * as territory from '../sim/territory.js';
import { provinceUpkeep } from '../sim/economy.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawStack, statRows, TOWER_LAYOUT } from './stack.js';

export function drawBases({ ctx, world }) {
  for (const id of world.query('HexPos', 'Base', 'Attack', 'Defense')) {
    const h = world.get(id, 'HexPos').hex;
    const p = worldPos(h);
    drawDisc(ctx, p, baseLevel(world, h));
    const stats = { attack: world.get(id, 'Attack').value, defense: world.get(id, 'Defense').value };
    drawStack(ctx, { x: p.x, y: p.y + HEX * 0.14 }, statRows(stats, c.INK), TOWER_LAYOUT);
  }
}

/** The upkeep-based level of the base on `h`, from 1 to 5: the number of dots drawn on it. */
export function baseLevel(world, h) {
  const province = territory.provinceOf(world, h);
  const upkeep = province ? provinceUpkeep(world, province) : 0;
  return Math.min(5, Math.max(1, Math.floor(upkeep / 10)));
}

function drawDisc(ctx, p, level) {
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
    ctx.arc(p.x + (i - (level - 1) / 2) * gap, p.y - HEX * 0.22, HEX * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = css(c.INK);
    ctx.fill();
  }
}
