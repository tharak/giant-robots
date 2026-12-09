// The coin view: the +1 each owned tile earns, drawn in screen pixels below the tile. Screen
// pixels keep the label readable at any zoom, so this view is drawn after the map's transform
// is reset.

import { FACTIONS } from '../sim/constants.js';
import * as territory from '../sim/territory.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos, toScreen } from '../game/geometry.js';
import { HEX } from './common.js';

export function drawCoins({ ctx, s, cam }) {
  // The sample has no +1 labels.
  if (s.coinLabels === false) return;
  ctx.font = '9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = css(c.GOLD);
  for (let f = 0; f < FACTIONS; f++) {
    for (const province of territory.provinces(s.world, f)) {
      for (const h of province.tiles) {
        if (territory.isBase(s.world, h)) continue; // the base's own label is there
        const p = worldPos(h);
        const sp = toScreen(cam, { x: p.x, y: p.y - HEX * 0.7 });
        ctx.fillText('+1', sp.x, sp.y);
      }
    }
  }
}
