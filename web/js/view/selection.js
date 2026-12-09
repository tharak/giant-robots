// The selection view: the tiles a selected unit can reach (session state), and the rings
// around the selected unit and base and the spots a held unit can go on. selectionMarks works
// them out once, and both maps draw them: the canvas here, the emoji map in ascii/view.js.

import { reachTargets, placementSpots } from '../game/targets.js';
import { playerTurn } from '../game/session.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { hexPath, ring } from './common.js';

/** The hexes to light (`reach`: where the selected unit can go) and to ring (`rings`). */
export function selectionMarks(s) {
  const world = s.world;
  const reach = playerTurn(s) && s.selected !== null ? reachTargets(world, s.selected) : [];
  const rings = [];
  if (playerTurn(s) && s.selected !== null) {
    const u = world.get(s.selected, 'HexPos');
    if (u) rings.push(u.hex);
  }
  if (s.base !== null) rings.push(s.base);
  if (s.placing !== null) rings.push(...placementSpots(world, s.placing));
  return { reach, rings };
}

export function drawReach({ ctx, s }) {
  for (const h of selectionMarks(s).reach) {
    hexPath(ctx, h);
    ctx.fillStyle = css(c.REACH);
    ctx.fill();
  }
}

export function drawRings({ ctx, s }) {
  for (const h of selectionMarks(s).rings) ring(ctx, worldPos(h));
}
