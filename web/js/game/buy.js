// The buy table at the bottom of the map: one row for each unit or tower you can buy. The
// columns are the key that buys it, then its attack, defence, price and upkeep as icons. The
// row being placed is highlighted, and a row you cannot yet afford is dimmed.

import { ALL_TIERS, priceOf, upkeepOf, attackOf, defenseOf } from '../sim/tier.js';
import { bestTreasury } from './targets.js';
import { iconSvg } from './icons.js';
import * as c from './colours.js';

/** The column headings: a key, then the icon that stands for each number. */
const COLUMNS = [
  { title: 'Key' },
  { icon: 'attack', colour: c.PALE, title: 'Attack' },
  { icon: 'defense', colour: c.PALE, title: 'Defence' },
  { icon: 'coin', colour: c.MINERAL, title: 'Price' },
  { icon: 'upkeep', colour: c.CORAL, title: 'Upkeep' },
];

/** Fills `root` with the buy table for the session `s`. */
export function renderBuy(root, s) {
  const affordable = bestTreasury(s.world, s.me ?? 0);
  root.replaceChildren();

  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const col of COLUMNS) {
    const th = document.createElement('th');
    th.title = col.title;
    if (col.icon) th.append(iconSvg(col.icon, col.colour, 14));
    else th.textContent = col.title;
    head.append(th);
  }

  const body = table.createTBody();
  ALL_TIERS.forEach((tier, i) => {
    const row = body.insertRow();
    // A click on the row buys the unit (app.js), as its number key does.
    row.dataset.tier = tier;
    if (s.placing === tier) row.className = 'placing';
    else if (affordable < priceOf(tier)) {
      row.className = 'short';
      row.title = 'Not enough minerals';
    }
    cell(row, String(i + 1));
    cell(row, String(attackOf(tier)));
    cell(row, String(defenseOf(tier)));
    cell(row, String(priceOf(tier)));
    cell(row, String(upkeepOf(tier)));
  });

  root.append(table);
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
