// The unit view: every unit (Unit, Side, Acted, HexPos) and the ghost of a unit being placed.
// A unit is drawn as its own view: its stack of swords and shields, centred on its hex. A tower
// is a square with its stack inside. Rebels are drawn as 1/0. An empty tile that a unit defends
// shows that unit's shields in the same icons.

import { snapshot } from '../sim/rules.js';
import { FACTIONS, REBELS } from '../sim/constants.js';
import * as territory from '../sim/territory.js';
import { within, key } from '../core/hex.js';
import { attackOf, defenseOf, defenseRangeOf, isFixed, REBEL } from '../sim/tier.js';
import { incomeAt } from '../sim/economy.js';
import { shownProvince } from './income.js';
import { placementSpots, canPlace } from '../game/targets.js';
import * as c from '../game/colours.js';
import { css } from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawStack, drawRow, statRows, UNIT_LAYOUT, TOWER_LAYOUT } from './stack.js';

export function drawUnits(f) {
  const { ctx, s, world } = f;
  drawDefence(ctx, world);
  // A session that shows coins on hover shows a unit's coins only while its province is shown.
  const showCoins = !s.coinsOnHover || shownProvince(s) !== null;
  for (const u of snapshot(world)) drawUnit(ctx, u.hex, u.side, u.tier, u.acted, showCoins ? incomeAt(world, u.hex) : 0);

  // A bought unit being placed: it follows the cursor, or stays on the last tile it was over.
  if (s.placing !== null) {
    const spots = placementSpots(world, s.placing);
    const at = s.hover ?? s.heldAt ?? spots[0] ?? null;
    if (at) {
      const valid = canPlace(world, at, s.placing);
      drawUnitBody(ctx, worldPos(at), statsOfTier(s.placing, incomeAt(world, at)), isFixed(s.placing), valid ? c.FACTION_COLOURS[0] : c.MIST, c.PALE);
    }
  }
}

/** A unit's colour: its owner's, dimmed once it has acted. The icons stay neutral. */
function drawUnit(ctx, h, side, tier, acted, income) {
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
  else drawUnitBody(ctx, worldPos(h), statsOfTier(tier, income), isFixed(tier), colour, icons);
}

/** The stats a unit shows: its attack and defence, and the coins its hex earns. */
function statsOfTier(tier, income) {
  return { attack: attackOf(tier), defense: defenseOf(tier), income };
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
 * shields. Tiles with a unit or town on them are skipped, as their own stack already shows it.
 */
function drawDefence(ctx, world) {
  const units = snapshot(world);
  const busy = new Set(units.map((u) => key(u.hex)));
  for (const id of world.query('HexPos', 'Town')) busy.add(key(world.get(id, 'HexPos').hex));
  const power = new Map();
  for (const u of units) {
    if (u.side >= FACTIONS) continue;
    for (const n of within(u.hex, defenseRangeOf(u.tier))) {
      if (busy.has(key(n)) || territory.ownerAt(world, n) !== u.side) continue;
      const k = key(n);
      const seen = power.get(k);
      power.set(k, { hex: n, count: Math.max(seen?.count ?? 0, defenseOf(u.tier)) });
    }
  }
  for (const { hex, count } of power.values()) {
    if (count === 0) continue;
    drawRow(ctx, worldPos(hex), { kind: 'defense', count, colour: c.PALE }, UNIT_LAYOUT);
  }
}
