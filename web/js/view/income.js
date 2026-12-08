// The income view: when the sample's cursor is on a town, its province is picked out. Its border is
// drawn in the highlight colour, and each tile it earns a coin on, with no unit on it, shows a coin
// icon. The coin row of a unit's stack shows the same thing (unit.js).

import { key, neighbors } from '../core/hex.js';
import * as territory from '../sim/territory.js';
import { incomeAt } from '../sim/economy.js';
import { snapshot } from '../sim/rules.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos, roundedHex } from '../game/geometry.js';
import { drawIcon } from '../game/icons.js';
import { HEX } from './common.js';
import { edgeRun } from './borders.js';

/** The province to show: the one the hovered town is in, on a session that shows coins on hover. */
export function shownProvince(s) {
  if (!s.coinsOnHover || !s.hover || !territory.isTown(s.world, s.hover)) return null;
  return territory.provinceOf(s.world, s.hover);
}

export function drawIncome(frame) {
  const { ctx, s } = frame;
  const province = shownProvince(s);
  if (province === null) return;
  const inside = new Set(province.tiles.map(key));
  const arcs = roundedHex(HEX * 0.97);

  ctx.strokeStyle = css(c.HIGHLIGHT);
  ctx.lineWidth = HEX * 0.12;
  for (const h of province.tiles) {
    const around = neighbors(h);
    for (let k = 0; k < 6; k++) {
      if (inside.has(key(around[k]))) continue;
      ctx.beginPath();
      edgeRun(h, k, arcs).forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }
  }

  const occupied = new Set(snapshot(s.world).map((u) => key(u.hex)));
  for (const h of province.tiles) {
    if (occupied.has(key(h)) || incomeAt(s.world, h) === 0) continue;
    const p = worldPos(h);
    drawIcon(ctx, 'coin', p.x, p.y, HEX * 0.28, c.GOLD);
  }
}
