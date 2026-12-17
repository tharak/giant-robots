// The table at the bottom of the map. In a battle, your pool (sim/roster.js): one row for each
// recruit not yet deployed, with the key that deploys it, its name, its perk, then its attack,
// defence, price and upkeep as icons, and how many are out or fallen below. Without a pool (the
// tutorial), one row for each unit or tower you can buy. The row being placed is highlighted, and a
// row you cannot yet afford is dimmed.

import { ALL_TIERS, TIERS, priceOf, upkeepOf, attackOf, defenseOf } from '../sim/tier.js';
import { isRostered, reserves, rosterOf, recruitPrice, recruitUpkeep, recruitStats } from '../sim/roster.js';
import { RANKS, perkName, perkText } from '../sim/perks.js';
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
  const rostered = isRostered(s.world, s.me ?? 0);
  if (rostered) {
    head.insertCell(1).outerHTML = '<th title="A recruit of your pool">Unit</th>';
    head.insertCell(2).outerHTML = '<th title="Its perk">Perk</th>';
    reserveRows(body, s, affordable);
    const all = rosterOf(s.world, s.me ?? 0);
    const left = reserves(s.world, s.me ?? 0).length;
    const foot = table.createTFoot().insertRow();
    const td = document.createElement('td');
    td.colSpan = COLUMNS.length + 2;
    td.textContent = left ? `${left} of ${all.length} in your pool` : 'Your pool is empty: every unit is deployed';
    foot.append(td);
    root.append(table);
    return;
  }
  ALL_TIERS.forEach((tier, i) => {
    const row = body.insertRow();
    // A click on the row buys the unit (app.js), as its number key does.
    row.dataset.tier = tier;
    if (s.placing === tier && !s.recruit) row.className = 'placing';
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

/** The rows of your pool: each recruit of yours not yet deployed, deployed by a click or its number key (1 to 9). */
function reserveRows(body, s, affordable) {
  const list = reserves(s.world, s.me ?? 0);
  list.forEach((r, i) => {
    const row = body.insertRow();
    // A click on the row calls the recruit in (app.js), as its number key does.
    row.dataset.recruit = r.id;
    const price = recruitPrice(r);
    if (s.recruit === r.id) row.className = 'placing';
    else if (affordable < price) {
      row.className = 'short';
      row.title = 'Not enough minerals';
    }
    const st = recruitStats(r);
    const rank = r.service?.rank ?? 0;
    cell(row, i < 9 ? String(i + 1) : '');
    cell(row, `${r.name}${rank ? ` ${'\u2303'.repeat(rank)}` : ''}`);
    row.cells[1].title = RANKS[rank].name;
    cell(row, (r.perks ?? []).map(perkName).join(', ') || '—');
    row.cells[2].title = (r.perks ?? []).map(perkText).join(' ');
    cell(row, String(Math.max(st.ranged, st.melee)));
    cell(row, String(st.armor));
    cell(row, String(price));
    cell(row, String(recruitUpkeep(r)));
  });
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
