// The selection view: the tiles a selected unit can reach (session state), and the rings
// around the selected unit and base and the spots a held unit can go on.

import { reachTargets, placementSpots } from '../game/targets.js';
import { playerTurn } from '../game/session.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { hexPath, ring } from './common.js';

export function drawReach({ ctx, s, world }) {
  if (!(playerTurn(s) && s.selected !== null)) return;
  for (const h of reachTargets(world, s.selected)) {
    hexPath(ctx, h);
    ctx.fillStyle = css(c.REACH);
    ctx.fill();
  }
}

export function drawRings({ ctx, s, world }) {
  if (playerTurn(s) && s.selected !== null) {
    const u = world.get(s.selected, 'HexPos');
    if (u) ring(ctx, worldPos(u.hex));
  }
  if (s.base !== null) ring(ctx, worldPos(s.base));
  if (s.placing !== null) {
    for (const h of placementSpots(world, s.placing)) ring(ctx, worldPos(h));
  }
}
