// The table at the bottom of the map. In a battle, your pool (sim/roster.js): one row for each robot not
// on the map, with the key that deploys it, its name, its weapon, its pilot's level, then its OB, DB,
// initiative, moves and the energy it uses each round. Deploying costs nothing. Then your pilots with no robot, with what a new one costs (🔨). A row whose pilot is too badly hurt says how long it
// heals, and is dimmed. The row being placed is highlighted.

import { reserves, afoot, rosterOf, robotsOf, robotCap, hasRoom } from '../sim/roster.js';
import { rebuildPrice, basesOf } from '../sim/rules.js';
import { treasuryOf } from '../sim/treasury.js';
import { provinceOf } from '../sim/territory.js';
import { initiativeOf, recruitKey } from '../sim/initiative.js';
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
  { title: 'Init', hint: 'Initiative, rolled each round: the highest moves first, and strikes first' },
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

/** The recruits of `side` the pool lists, in order: the robots in the mothership, then the pilots with none. */
export const listed = (world, side) => [...reserves(world, side), ...afoot(world, side)];

/** The rows of your pool: each robot of yours not on the map, deployed by a click or its number key (1 to 9). */
function poolRows(table, body, s) {
  const all = rosterOf(s.world, s.me ?? 0);
  const me = s.me ?? 0;
  const list = listed(s.world, me);
  const room = hasRoom(s.world, me);
  const coins = Math.max(0, ...basesOf(s.world, me).map((h) => treasuryOf(s.world, provinceOf(s.world, h))));
  list.forEach((r, i) => {
    const row = body.insertRow();
    // A click on the row deploys the robot (app.js), as its number key does.
    row.dataset.recruit = r.id;
    const robot = newRobot(0, r.spec);
    const { ob, db } = figuresOf(robot);
    const { move, energy } = mapFigures(r.spec);
    const turns = turnsToHeal(r.spec.pilot);
    const price = rebuildPrice(r);
    if (s.recruit === r.id) row.className = 'placing';
    else if (!fit(r.spec.pilot)) {
      row.className = 'short';
      row.title = `Its pilot is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}`;
    } else if (!room || price > coins) {
      row.className = 'short';
      row.title = room ? `A new robot takes ${price} minerals: you have ${coins}` : 'You have as many robots as this map allows';
    }
    cell(row, i < 9 ? String(i + 1) : '');
    cell(row, `${r.spec.called}${turns ? ` 🩸${turns}` : ''}${price ? ` 🔨${price}◆` : ''}`);
    cell(row, weaponOf(robot).name);
    for (const n of [r.spec.pilot.level, ob, db, initiativeOf(s.world, recruitKey(me, r.id)) ?? '', move.amount, energy.uses]) cell(row, String(n));
  });
  const td = document.createElement('td');
  td.colSpan = COLUMNS.length;
  td.textContent = !all.length ? 'Your pool is empty: every pilot is lost' : list.length ? `${list.length} of ${all.length} in your pool` : 'No robot of your pool is in the mothership';
  if (robotCap(s.world) < Infinity) td.textContent += `. Robots on the map: ${robotsOf(s.world, me)} of ${robotCap(s.world)}`;
  table.createTFoot().insertRow().append(td);
}

function cell(row, text) {
  const el = document.createElement('td');
  el.textContent = text;
  row.append(el);
}
