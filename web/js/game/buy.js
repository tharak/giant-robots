// The table at the bottom of the map. In a battle, your pool (sim/roster.js): one row for each robot not
// on the map, with the key that deploys it, its name, its weapon, its pilot's level, then its OB, DB, price
// and upkeep. A row whose pilot is too badly hurt says how long it heals. Without a pool (the
// tutorial), one row for each unit or tower you can buy. The row being placed is highlighted, and a
// row you cannot yet afford is dimmed.

import { ALL_TIERS, TIERS, priceOf, upkeepOf } from '../sim/tier.js';
import { isRostered, reserves, rosterOf } from '../sim/roster.js';
import { newRobot, figuresOf, robotPrice, robotUpkeep } from '../sim/robots.js';
import { weaponOf } from '../combat/robots.js';
import { fit, turnsToHeal } from '../combat/hangar.js';
import { bestTreasury } from './targets.js';
import { iconSvg } from './icons.js';
import * as c from './colours.js';

const KEY = { title: 'Key' };
const LEVEL = { title: 'Lv', hint: "Its pilot's level" };
const MONEY = [
  { icon: 'coin', colour: c.MINERAL, title: 'Price' },
  { icon: 'upkeep', colour: c.CORAL, title: 'Upkeep' },
];
/** The column headings of the pool, and of the plain units: a word, or the icon that stands for the number. */
const POOL = [
  KEY,
  { title: 'Robot' },
  { title: 'Weapon' },
  LEVEL,
  { icon: 'attack', colour: c.PALE, title: 'OB: added to the d100 when it strikes' },
  { icon: 'defense', colour: c.PALE, title: 'DB: taken off the d100 of whoever strikes it' },
  ...MONEY,
];
const PLAIN = [KEY, { title: 'Unit' }, LEVEL, ...MONEY];

/** Fills `root` with the buy table for the session `s`. */
export function renderBuy(root, s) {
  const affordable = bestTreasury(s.world, s.me ?? 0);
  root.replaceChildren();
  const rostered = isRostered(s.world, s.me ?? 0);
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const col of rostered ? POOL : PLAIN) {
    const th = document.createElement('th');
    th.title = col.hint ?? col.title;
    if (col.icon) th.append(iconSvg(col.icon, col.colour, 14));
    else th.textContent = col.title;
    head.append(th);
  }
  const body = table.createTBody();
  if (rostered) poolRows(table, body, s, affordable);
  else plainRows(body, s, affordable);
  root.append(table);
}

/** The rows of your pool: each robot of yours not on the map, deployed by a click or its number key (1 to 9). */
function poolRows(table, body, s, affordable) {
  const all = rosterOf(s.world, s.me ?? 0);
  const list = reserves(s.world, s.me ?? 0);
  list.forEach((r, i) => {
    const row = body.insertRow();
    // A click on the row deploys the robot (app.js), as its number key does.
    row.dataset.recruit = r.id;
    const robot = newRobot(0, r.spec);
    const { ob, db } = figuresOf(robot);
    const price = robotPrice(r.spec);
    const turns = turnsToHeal(r.spec.pilot);
    if (s.recruit === r.id) row.className = 'placing';
    else if (!fit(r.spec.pilot)) {
      row.className = 'short';
      row.title = `Its pilot is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}`;
    } else if (affordable < price) {
      row.className = 'short';
      row.title = 'Not enough minerals';
    }
    cell(row, i < 9 ? String(i + 1) : '');
    cell(row, `${r.spec.called}${turns ? ` 🩸${turns}` : ''}`);
    cell(row, weaponOf(robot).name);
    for (const n of [r.spec.pilot.level, ob, db, price, robotUpkeep(r.spec)]) cell(row, String(n));
  });
  const td = document.createElement('td');
  td.colSpan = POOL.length;
  td.textContent = !all.length ? 'Your pool is empty: every pilot is lost' : list.length ? `${list.length} of ${all.length} in your pool` : 'Every robot of your pool is on the map';
  table.createTFoot().insertRow().append(td);
}

/** The rows of the units you can buy without a pool. */
function plainRows(body, s, affordable) {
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
    cell(row, TIERS[tier].unitName);
    cell(row, TIERS[tier].robot ? String(TIERS[tier].robot) : '');
    cell(row, String(priceOf(tier)));
    cell(row, String(upkeepOf(tier)));
  });
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
