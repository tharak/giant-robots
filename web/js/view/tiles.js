// The tile view: every hex's terrain (HexPos, TileTerrain), then the land each faction owns
// painted over it (Owner).

import { FACTIONS } from '../sim/constants.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { hexPath } from './common.js';

const TERRAIN_FILL = { land: c.LAND, water: c.WATER, forest: c.FOREST, swamp: c.SWAMP };

export function drawTiles({ ctx, world }) {
  const tiles = world.query('HexPos', 'TileTerrain', 'Owner').map((id) => ({
    hex: world.get(id, 'HexPos').hex,
    terrain: world.get(id, 'TileTerrain').terrain,
    owner: world.get(id, 'Owner').owner,
  }));
  for (const t of tiles) {
    hexPath(ctx, t.hex);
    ctx.fillStyle = css(TERRAIN_FILL[t.terrain] ?? c.LAND);
    ctx.fill();
  }
  for (const t of tiles) {
    if (t.owner !== null && t.owner < FACTIONS) {
      hexPath(ctx, t.hex);
      ctx.fillStyle = css(c.FACTION_COLOURS[t.owner]);
      ctx.fill();
    }
  }
}
