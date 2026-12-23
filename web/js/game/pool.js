// The table at the bottom of the map. In a battle, your pool (sim/roster.js): one row for each robot not
// on the map, with the key that deploys it, its name, its weapon, its pilot's level, then its OB, DB,
// moves and the energy it uses each round. Deploying costs nothing. A row whose pilot is too badly hurt says how long it
// heals, and is dimmed. The row being placed is highlighted.

import { reserves, rosterOf } from '../sim/roster.js';
import { newRobot, figuresOf, mapFigures } from '../sim/robots.js';
import { weaponOf } from '../combat/robots.js';
import { PER_MINERAL } from '../sim/energy.js';
import { fit, turnsToHeal } from '../combat/hangar.js';
import { iconSvg } from './icons.js';
import * as c from './colours.js';

/** The column headings: a word, or the icon that stands for the number. */
const COLUMNS = [
  { title: 'Key' },
  { title: 'Robot' },
  { title: 'Weapon' },
  { title: 'Lv', hint: "Its pilot's level" },
  { icon: 'attack', colour: c.PALE, title: 'OB: added to the d100 when it strikes' },
  { icon: 'defense', colour: c.PALE, title: 'DB: taken off the d100 of whoever strikes it' },
  { title: 'Moves', hint: 'How far it moves in a round' },
  { icon: 'energy', colour: c.CORAL, title: `Energy it uses each round; a mineral makes ${PER_MINERAL}` },
];

/** Fills `root` with the pool of the session `s`. */
export function renderPool(root, s) {
  root.replaceChildren();
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const col of COLUMNS) {
    const th = document.createElement('th');
    th.title = col.hint ?? col.title;
    if (col.icon) th.append(iconSvg(col.icon, col.colour, 14));
    else th.textContent = col.title;
    head.append(th);
  }
  poolRows(table, table.createTBody(), s);
  root.append(table);
}

/** The rows of your pool: each robot of yours not on the map, deployed by a click or its number key (1 to 9). */
function poolRows(table, body, s) {
  const all = rosterOf(s.world, s.me ?? 0);
  const list = reserves(s.world, s.me ?? 0);
  list.forEach((r, i) => {
    const row = body.insertRow();
    // A click on the row deploys the robot (app.js), as its number key does.
    row.dataset.recruit = r.id;
    const robot = newRobot(0, r.spec);
    const { ob, db } = figuresOf(robot);
    const { move, energy } = mapFigures(r.spec);
    const turns = turnsToHeal(r.spec.pilot);
    if (s.recruit === r.id) row.className = 'placing';
    else if (!fit(r.spec.pilot)) {
      row.className = 'short';
      row.title = `Its pilot is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}`;
    }
    cell(row, i < 9 ? String(i + 1) : '');
    cell(row, `${r.spec.called}${turns ? ` 🩸${turns}` : ''}`);
    cell(row, weaponOf(robot).name);
    for (const n of [r.spec.pilot.level, ob, db, move.amount, energy.uses]) cell(row, String(n));
  });
  const td = document.createElement('td');
  td.colSpan = COLUMNS.length;
  const afoot = all.filter((r) => r.afoot).length;
  td.textContent = !all.length ? 'Your pool is empty: every pilot is lost' : list.length ? `${list.length} of ${all.length} in your pool` : 'No robot of your pool is in the mothership';
  if (afoot) td.textContent += `. ${afoot} pilot${afoot === 1 ? '' : 's'} with no robot: take one that lies still`;
  table.createTFoot().insertRow().append(td);
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
