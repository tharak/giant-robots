// The tile view: every hex's ground (HexPos, TileTerrain), then the land each faction owns
// painted over it (Owner). Each level has its own colour: -1, 0 and 1. A tile that is not level 0
// has a dark edge inside its border when it is -1, and a pale one when it is 1.

import { FACTIONS } from '../sim/constants.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { hexPath, HEX } from './common.js';

/** The fill of each level. */
export const LEVEL_COLOUR = { '-1': c.WATER, '0': c.LAND, '1': c.FOREST };

/** The fill of a tile at `level`. */
export function levelColour(level) {
  return LEVEL_COLOUR[level];
}

export function drawTiles({ ctx, world }) {
  const tiles = world.query('HexPos', 'TileTerrain', 'Owner').map((id) => ({
    hex: world.get(id, 'HexPos').hex,
    level: world.get(id, 'TileTerrain').level,
    owner: world.get(id, 'Owner').owner,
  }));
  for (const t of tiles) {
    hexPath(ctx, t.hex);
    ctx.fillStyle = css(levelColour(t.level));
    ctx.fill();
  }
  for (const t of tiles) {
    if (t.owner !== null && t.owner < FACTIONS) {
      hexPath(ctx, t.hex);
      ctx.fillStyle = css(c.FACTION_COLOURS[t.owner]);
      ctx.fill();
    }
  }
  for (const t of tiles) {
    if (t.level === 0) continue;
    const edge = HEX * 0.3;
    ctx.save();
    hexPath(ctx, t.hex);
    ctx.clip();
    hexPath(ctx, t.hex);
    ctx.strokeStyle = css(t.level < 0 ? c.INK : c.PALE);
    ctx.lineWidth = edge;
    ctx.stroke();
    ctx.restore();
  }
}
