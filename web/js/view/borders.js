// The border view: every hex outlined in its owner's colour, or dark when neutral (Owner,
// HexPos). An edge shared by two hexes of the same faction is not drawn, so each faction's land
// reads as one region.

import { key, neighbors } from '../core/hex.js';
import { FACTIONS } from '../sim/constants.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos, roundedHex, ARC_POINTS } from '../game/geometry.js';
import { HEX } from './common.js';

/**
 * The points of the edge of hex `hex` that faces its neighbour `k` (0 to 5, in the order of
 * `neighbors`), with the rounded corners either side of it. `arcs` is roundedHex of the hex.
 */
export function edgeRun(hex, k, arcs) {
  // Direction k points at the edge whose normal is at -60°·k, which is edge (5 - k).
  const edge = (5 + 6 - k) % 6;
  const next = (edge + 1) % 6;
  const p = worldPos(hex);
  const run = [...Array(ARC_POINTS).keys()].map((i) => arcs[edge * ARC_POINTS + i]);
  run.push(...[...Array(ARC_POINTS).keys()].map((i) => arcs[next * ARC_POINTS + i]));
  return run.map((pt) => ({ x: p.x + pt.x, y: p.y + pt.y }));
}

export function drawBorders({ ctx, world, cam }) {
  const owners = new Map();
  for (const id of world.query('HexPos', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    owners.set(key(h), { hex: h, owner: world.get(id, 'Owner').owner });
  }
  const arcs = roundedHex(HEX * 0.97);
  const lw = 1.5 * cam.scale;
  for (const { hex, owner } of owners.values()) {
    const faction = owner !== null && owner < FACTIONS;
    const colour = faction ? c.FACTION_COLOURS[owner] : c.INK;
    const around = neighbors(hex);
    for (let k = 0; k < 6; k++) {
      const n = owners.get(key(around[k]));
      if (faction && n && n.owner === owner) continue;
      ctx.beginPath();
      edgeRun(hex, k, arcs).forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.strokeStyle = css(colour);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }
}
