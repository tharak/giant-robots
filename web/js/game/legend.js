// The map legend: what each colour on the battle map stands for. The swatches are read from
// the same colours the map is drawn with, so the legend cannot drift from the picture.

import * as c from './colours.js';
import { css } from './colours.js';
import { LADDER, TIERS } from '../sim/tier.js';

/** One row per unit tier, in the ladder's order, shaded in the owner's colour. */
const UNIT_ROWS = [
  ...LADDER.map((t) => ({
    colour: c.FACTION_COLOURS[0],
    label: `${TIERS[t].name}: ${TIERS[t].strength} chevron${TIERS[t].strength === 1 ? '' : 's'}`,
  })),
  { colour: c.FACTION_COLOURS[0], label: 'Tower: square, 2 chevrons (fixed)' },
];

/** Each group is a heading and the swatches under it, in the order they appear on screen. */
export const LEGEND = [
  {
    title: 'Terrain',
    rows: [
      { colour: c.LAND, label: 'Land' },
      { colour: c.WATER, label: 'Water (no unit can enter)' },
      { colour: c.FOREST, label: 'Forest (no unit can enter)' },
      { colour: c.SWAMP, label: 'Swamp (no unit can enter)' },
    ],
  },
  {
    title: 'Owners',
    rows: [
      { colour: c.FACTION_COLOURS[0], label: 'You' },
      { colour: c.FACTION_COLOURS[1], label: 'Rival 1' },
      { colour: c.FACTION_COLOURS[2], label: 'Rival 2' },
      { colour: c.INK, label: 'Neutral (dark outline)' },
    ],
  },
  {
    title: 'Units and buildings',
    rows: [
      ...UNIT_ROWS,
      { colour: c.FACTION_ACTED[0], label: 'Your unit that has acted (dimmed)' },
      { colour: c.REBEL, label: 'Rebel, or rebel base (diamond)' },
      { colour: c.REBEL_ACTED, label: 'Rebel that has acted' },
      { colour: c.PALE, label: 'Town (dots: upkeep level)' },
      { colour: c.GOLD, label: 'Shield: defence, one chevron each' },
    ],
  },
  {
    title: 'Highlights',
    rows: [
      { colour: c.REACH, label: 'Tiles the selected unit can reach' },
      { colour: c.HIGHLIGHT, label: 'Selection and placement ring' },
      { colour: c.MIST, label: 'Bought unit that cannot go there' },
      { colour: c.GOLD, label: '+1: coin earned this turn' },
    ],
  },
];

/** Fills `root` with the legend, one heading and its swatches per group. */
export function renderLegend(root) {
  root.replaceChildren();
  for (const group of LEGEND) {
    const heading = document.createElement('div');
    heading.className = 'legend-title';
    heading.textContent = group.title;
    root.append(heading);
    for (const row of group.rows) {
      const line = document.createElement('div');
      line.className = 'legend-row';
      const swatch = document.createElement('span');
      swatch.className = 'legend-swatch';
      swatch.style.background = css(row.colour);
      const label = document.createElement('span');
      label.textContent = row.label;
      line.append(swatch, label);
      root.append(line);
    }
  }
}
