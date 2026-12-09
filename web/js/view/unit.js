// The unit view: every unit (Unit, Side, Acted, HexPos) and the ghost of a unit being placed.
// A unit is drawn as its own view: its stack of swords and shields, centred on its hex. A tower
// is a square with its stack inside. Rebels are drawn as 1/0. An empty tile that a unit defends
// shows that unit's shields in the same icons.

import { snapshot, defenceMap } from '../sim/rules.js';
import { REBELS } from '../sim/constants.js';
import * as territory from '../sim/territory.js';
import { attackOf, defenseOf, isFixed } from '../sim/tier.js';
import { placementSpots, canPlace } from '../game/targets.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawStack, drawRow, statRows, UNIT_LAYOUT, TOWER_LAYOUT } from './stack.js';

export function drawUnits(f) {
  const { ctx, s, world } = f;
  drawDefence(ctx, world);
  // The base is a unit too, but the base view draws it.
  for (const u of snapshot(world)) if (u.tier !== 'base') drawUnit(ctx, u);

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

/** A unit's colour: its owner's, dimmed once it has acted. The icons stay neutral. Its stack is read from its components. */
function drawUnit(ctx, u) {
  const colour =
    u.side === REBELS
      ? u.acted
        ? c.REBEL_ACTED
        : c.REBEL
      : u.acted
        ? c.FACTION_ACTED[u.side]
        : c.FACTION_COLOURS[u.side];
  const icons = u.acted ? c.MIST : c.PALE;
  drawUnitBody(ctx, worldPos(u.hex), { attack: u.attack, defense: u.defense }, u.fixed, colour, icons);
}

/** The stats a unit of `tier` will have, for the unit being placed: it is not an entity yet. */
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
 * The shields of the units that defend the empty tiles beside them. A unit defends each
 * neighbouring tile its owner holds; the tile shows the strongest such defence as a row of
 * shields. Tiles with a unit (the base included) on them are skipped, as their own stack shows it.
 */
function drawDefence(ctx, world) {
  for (const { hex, count } of defenceMap(world)) {
    drawRow(ctx, worldPos(hex), { kind: 'defense', count, colour: c.PALE }, UNIT_LAYOUT);
  }
}
