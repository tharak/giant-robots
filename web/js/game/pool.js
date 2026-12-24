// The grid at the bottom of the map: your pool (sim/roster.js), a picture in 3D and a name for each robot not on the map, then for each
// pilot with no robot. A click deploys one, and so does its number key; what it can do is on its card then (unit-card.js). One that
// cannot be deployed now is dimmed, and says why.

import { reserves, afoot, rosterOf, robotCap, hasRoom } from '../sim/roster.js';
import { rebuildPrice, basesOf } from '../sim/rules.js';
import { treasuryOf } from '../sim/treasury.js';
import { provinceOf } from '../sim/territory.js';
import { fit, turnsToHeal } from '../combat/hangar.js';
import { portrait } from '../view3d/portrait.js';
import { esc } from './unit-card.js';

/** The recruits of `side` the pool lists, in order: the robots in the mothership, then the pilots with none. */
export const listed = (world, side) => [...reserves(world, side), ...afoot(world, side)];

/** Why the recruit `r` of `side` cannot be deployed now, in words, or null. */
export function heldBack(world, side, r) {
  const turns = turnsToHeal(r.spec.pilot);
  if (!fit(r.spec.pilot)) return `Its pilot is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}`;
  if (!hasRoom(world, side)) return `You have ${robotCap(world)} robots, as many as this map allows`;
  const price = rebuildPrice(r);
  const coins = Math.max(0, ...basesOf(world, side).map((h) => treasuryOf(world, provinceOf(world, h))));
  return price > coins ? `A new robot takes ${price} minerals: you have ${coins}` : null;
}

/** The pool of the session `s` as HTML. */
export function poolHtml(s) {
  const me = s.me ?? 0;
  const list = listed(s.world, me);
  if (!list.length) return `<p class="pool-none">${rosterOf(s.world, me).length ? 'No robot of your pool is in the mothership' : 'Your pool is empty: every pilot is lost'}</p>`;
  return `<div class="pool-grid">${list.map((r, i) => {
    const why = heldBack(s.world, me, r);
    const price = rebuildPrice(r);
    const title = why ?? `Deploy ${r.spec.called}${price ? `: a new robot, for ${price} minerals` : ''}`;
    return `<button type="button" class="pool-robot${s.recruit === r.id ? ' placing' : ''}${why ? ' short' : ''}" data-recruit="${esc(r.id)}" title="${esc(title)}"${why ? ' aria-disabled="true"' : ''}>
      ${portrait(r.spec, {}, { side: me, w: 76, h: 88 })}<span>${esc(r.spec.called)}</span>${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}</button>`;
  }).join('')}</div>`;
}
