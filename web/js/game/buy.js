// The buy table at the bottom of the map: one row for each unit or tower you can buy, with
// the key that buys it, its stats and its price. The row being placed is highlighted, and a
// row you cannot yet afford is dimmed.

import { ALL_TIERS, tierName, priceOf, upkeepOf, attackOf, defenseOf } from '../sim/tier.js';
import { bestTreasury } from './targets.js';

const HEADINGS = ['Key', 'Unit', 'Attack', 'Defence', 'Price', 'Upkeep'];

/** Fills `root` with the buy table for the session `s`. */
export function renderBuy(root, s) {
  const affordable = bestTreasury(s.world);
  root.replaceChildren();

  const title = document.createElement('div');
  title.className = 'buy-title';
  title.textContent = 'Buy: press a key, then click a ringed tile';

  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const text of HEADINGS) cell(head, 'th', text);

  const body = table.createTBody();
  ALL_TIERS.forEach((tier, i) => {
    const row = body.insertRow();
    if (s.placing === tier) row.className = 'placing';
    else if (affordable < priceOf(tier)) {
      row.className = 'short';
      row.title = 'Not enough coins';
    }
    cell(row, 'td', String(i + 1));
    cell(row, 'td', tierName(tier));
    cell(row, 'td', String(attackOf(tier)));
    cell(row, 'td', String(defenseOf(tier)));
    cell(row, 'td', String(priceOf(tier)));
    cell(row, 'td', String(upkeepOf(tier)));
  });

  root.append(title, table);
}

function cell(row, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  row.append(el);
}
