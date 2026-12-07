// The tile view: every hex's ground (HexPos, TileTerrain), then the land each faction owns
// painted over it (Owner). The colour follows the level: -1 is water, 0 is land and 1 is forest,
// with the colours between them mixed. A depression (below 0) is shaded inside its edge in dark,
// and elevation (above 0) in pale, so the edge is wider the further the level is from 0.

import { FACTIONS } from '../sim/constants.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { hexPath, HEX } from './common.js';

/** The fill of a tile at `level`, mixed between water, land and forest. */
export function levelColour(level) {
  if (level < 0) return mix(c.LAND, c.WATER, -level);
  if (level > 0) return mix(c.LAND, c.FOREST, level);
  return c.LAND;
}

/** Mixes two palette colours (0xRRGGBB) by `t` from 0 to 1. */
function mix(a, b, t) {
  const channel = (v, shift) => (v >> shift) & 255;
  const out = [16, 8, 0].map((shift) => Math.round(channel(a, shift) + (channel(b, shift) - channel(a, shift)) * t));
  return (out[0] << 16) | (out[1] << 8) | out[2];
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
    const edge = HEX * 0.3 * Math.abs(t.level);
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
