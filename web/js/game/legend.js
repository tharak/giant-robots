// The map legend: what each colour and icon on the battle map stands for. The swatches are
// read from the same colours the map is drawn with, so the legend cannot drift from the picture.

import * as c from './colours.js';
import { css } from './colours.js';
import { iconSvg } from './icons.js';

/**
 * Each group is a heading and the rows under it, in the order they appear on screen. A row
 * has a `colour` and either a `label`, shown beside a colour swatch, or an `icon` ('attack' or
 * 'defense') drawn in that colour.
 */
export const LEGEND = [
  {
    title: 'Terrain',
    rows: [
      { colour: c.WATER, label: 'Level -1: depression (water colour)' },
      { colour: c.LAND, label: 'Level 0: flat land, the only ground units enter' },
      { colour: c.FOREST, label: 'Level 1: elevation (forest colour)' },
      { colour: c.INK, label: 'Dark edge: a depression' },
      { colour: c.PALE, label: 'Pale edge: elevation' },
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
      { colour: c.FACTION_COLOURS[0], label: 'Your unit (1/1 up to 4/4)' },
      { colour: c.FACTION_ACTED[0], label: 'Your unit that has acted (dimmed)' },
      { icon: 'attack', colour: c.PALE, label: 'Sword: attack, one for each point' },
      { icon: 'defense', colour: c.PALE, label: 'Shield: defence, one for each point' },
      { colour: c.INK, label: 'Square: tower' },
      { colour: c.REBEL, label: 'Rebel: one sword (attack 1)' },
      { colour: c.REBEL_ACTED, label: 'Rebel that has acted' },
      { colour: c.REBEL, label: 'Rebel base: diamond with one shield' },
      { colour: c.PALE, label: 'Town (dots: upkeep level)' },
      { icon: 'defense', colour: c.FACTION_COLOURS[0], outline: true, label: 'Outlined shields: defended tile, in the owner\'s colour' },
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

/** Fills `root` with the legend, one heading and its rows per group. */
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
      const mark = row.icon ? iconSvg(row.icon, row.colour, 14, row.outline) : swatch(row.colour);
      const label = document.createElement('span');
      label.textContent = row.label;
      line.append(mark, label);
      root.append(line);
    }
  }
}

function swatch(colour) {
  const el = document.createElement('span');
  el.className = 'legend-swatch';
  el.style.background = css(colour);
  return el;
}
