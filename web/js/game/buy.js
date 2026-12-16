// The buy table at the bottom of the map: one row for each unit or tower you can buy. The
// columns are the key that buys it, then its attack, defence, price and upkeep as icons. The
// row being placed is highlighted, and a row you cannot yet afford is dimmed. With a roster
// (sim/roster.js) the units are your recruits in reserve, each with its name and rank, and the
// tower is the one thing still built.

import { ALL_TIERS, TIERS, priceOf, upkeepOf, attackOf, defenseOf } from '../sim/tier.js';
import { isRostered, reserves, recruitPrice, recruitUpkeep, recruitStats } from '../sim/roster.js';
import { RANKS, perkName } from '../sim/perks.js';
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
  if (isRostered(s.world, s.me ?? 0)) {
    head.insertCell(1).outerHTML = '<th title="Recruit">Recruit</th>';
    reserveRows(body, s, affordable);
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

/** The keys that call in the first recruits of the reserve, in order. */
export const RECRUIT_KEYS = 4;

/** The rows of a roster game: each recruit in reserve (keys 1 to RECRUIT_KEYS), then the tower (key 5). */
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
    cell(row, i < RECRUIT_KEYS ? String(i + 1) : '');
    cell(row, `${r.name}${rank ? ` ${'\u2303'.repeat(rank)}` : ''}`);
    row.cells[1].title = `${RANKS[rank].name}${r.perks?.length ? `; perks: ${r.perks.map(perkName).join(', ')}` : ''}`;
    cell(row, String(st.attack));
    cell(row, String(st.defense));
    cell(row, String(price));
    cell(row, String(recruitUpkeep(r)));
  });
  if (list.length === 0) {
    const row = body.insertRow();
    const td = document.createElement('td');
    td.colSpan = 6;
    td.textContent = 'Every recruit is in the field';
    row.append(td);
  }
  const tower = ALL_TIERS.find((t) => TIERS[t].move.terrains.length === 0);
  const row = body.insertRow();
  row.dataset.tier = tower;
  if (s.placing === tower && !s.recruit) row.className = 'placing';
  else if (affordable < priceOf(tower)) row.className = 'short';
  cell(row, String(ALL_TIERS.indexOf(tower) + 1));
  cell(row, TIERS[tower].unitName);
  cell(row, String(attackOf(tower)));
  cell(row, String(defenseOf(tower)));
  cell(row, String(priceOf(tower)));
  cell(row, String(upkeepOf(tower)));
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
