// The stack: a unit's stats drawn as rows of icons. Each row is a horizontal run of icons, one
// for each point, and the rows are stacked vertically, with a spacer between them: sword, shield,
// then the coins the hex earns. A row with nothing in it is not drawn.

import { drawIcon } from '../game/icons.js';
import { GOLD } from '../game/colours.js';
import { HEX } from './common.js';

/** Icon size, row spacing and the widest a row may run, for a unit and for a tower. */
export const UNIT_LAYOUT = { size: HEX * 0.28, gap: HEX * 0.42, width: HEX * 1.0 };
export const TOWER_LAYOUT = { size: HEX * 0.2, gap: HEX * 0.28, width: HEX * 0.7 };

/** The rows for a set of stats: swords for attack, shields for defence, then the hex's coins. */
export function statRows(stats, colour) {
  return [
    { kind: 'attack', count: stats.attack, colour },
    { kind: 'defense', count: stats.defense, colour },
    { kind: 'coin', count: stats.income ?? 0, colour: GOLD },
  ];
}

/** Stacks the rows vertically, centred on `p`. Rows with nothing in them are skipped. */
export function drawStack(ctx, p, rows, layout) {
  const shown = rows.filter((r) => r.count > 0);
  const top = p.y + ((shown.length - 1) * layout.gap) / 2;
  shown.forEach((r, i) => drawRow(ctx, { x: p.x, y: top - i * layout.gap }, r, layout));
}

/**
 * One horizontal row of `count` icons centred on `at`. The icons sit side by side, and are
 * drawn closer together, overlapping, once they would run wider than `layout.width`.
 */
export function drawRow(ctx, at, row, layout) {
  const { size, width } = layout;
  const n = row.count;
  const pitch = n === 1 ? 0 : Math.max(0, Math.min(size * 1.1, (width - size) / (n - 1)));
  const start = at.x - (pitch * (n - 1)) / 2;
  for (let i = 0; i < n; i++) drawIcon(ctx, row.kind, start + i * pitch, at.y, size, row.colour);
}
