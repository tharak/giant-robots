// The unit view: every unit (Unit, Side, Acted, HexPos) and the ghost of a unit being placed.
// A unit is drawn as its own view: its stack of swords and shields, centred on its hex. A tower
// is a square with its stack inside. Rebels are drawn as 1/0.

import { snapshot, protectionAt } from '../sim/rules.js';
import { key } from '../core/hex.js';
import { REBELS } from '../sim/constants.js';
import { attackOf, defenseOf, isFixed, REBEL } from '../sim/tier.js';
import { placementSpots, canPlace } from '../game/targets.js';
import * as c from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawStack, drawRow, statRows, UNIT_LAYOUT, TOWER_LAYOUT } from './stack.js';

export function drawUnits(f) {
  const { ctx, s, world } = f;
  drawProtectionRows(f);
  for (const u of snapshot(world)) drawUnit(ctx, u.hex, u.side, u.tier, u.acted);

  // A bought unit being placed: it follows the cursor, or stays on the last tile it was over.
  if (s.placing !== null) {
    const spots = placementSpots(world, s.placing);
    const at = s.hover ?? s.heldAt ?? spots[0] ?? null;
    if (at) {
      const valid = canPlace(world, at, s.placing);
      drawUnitBody(ctx, worldPos(at), statsOfTier(s.placing), isFixed(s.placing), valid ? c.FACTION_COLOURS[0] : c.MIST, c.PALE);
    }
  }
}

/** A unit's colour: its owner's, dimmed once it has acted. The icons stay neutral. */
function drawUnit(ctx, h, side, tier, acted) {
  const colour =
    side === REBELS
      ? acted
        ? c.REBEL_ACTED
        : c.REBEL
      : acted
        ? c.FACTION_ACTED[side]
        : c.FACTION_COLOURS[side];
  const icons = acted ? c.MIST : c.PALE;
  if (side === REBELS) drawUnitBody(ctx, worldPos(h), REBEL, false, colour, icons);
  else drawUnitBody(ctx, worldPos(h), statsOfTier(tier), isFixed(tier), colour, icons);
}

/** The stats a tier shows: its attack and defence. */
function statsOfTier(tier) {
  return { attack: attackOf(tier), defense: defenseOf(tier) };
}

/** A unit's stack, with a square round it for a fixed building. */
function drawUnitBody(ctx, p, stats, building, colour, icons) {
  if (building) {
    const side = HEX * 0.8;
    ctx.beginPath();
    ctx.rect(p.x - side / 2, p.y - side / 2, side, side);
    ctx.fillStyle = css(c.INK);
    ctx.fill();
    ctx.strokeStyle = css(colour);
    ctx.lineWidth = HEX * 0.08;
    ctx.stroke();
  }
  drawStack(ctx, p, statRows(stats, icons), building ? TOWER_LAYOUT : UNIT_LAYOUT);
}

/**
 * The defence of protected tiles: the unit view's defence row, as an outline in the protecting
 * owner's colour. A tile with a unit or town on it keeps it in its upper-right corner.
 */
function drawProtectionRows({ ctx, world }) {
  const occupied = new Set(snapshot(world).map((u) => key(u.hex)));
  const towns = new Set(world.query('HexPos', 'Town').map((id) => key(world.get(id, 'HexPos').hex)));
  for (const id of world.query('HexPos', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    if (owner === null) continue;
    const power = protectionAt(world, h);
    if (power === 0) continue;
    const p = worldPos(h);
    const busy = occupied.has(key(h)) || towns.has(key(h));
    const at = busy ? { x: p.x + HEX * 0.42, y: p.y + HEX * 0.42 } : p;
    drawRow(ctx, at, { kind: 'defense', count: power, colour: c.FACTION_COLOURS[owner] }, { size: HEX * 0.3, width: HEX * 0.6 }, true);
  }
}
