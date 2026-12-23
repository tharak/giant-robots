// A unit's card: its robot as a wireframe, each part coloured by its condition, with its pilot, what it
// fights with and what its skills let it do. `cardOfUnit` (a unit on the map) and `cardOfRecruit` (one
// still in your pool) make the plain object that `cardHtml` draws.

import { unitSnapshot } from '../sim/rules.js';
import { newRobot, mapFigures, figuresOf, robotPrice, robotUpkeep } from '../sim/robots.js';
import { percentile, reachOf, noticing, STATS } from '../combat/percentile.js';
import { PART_IDS, PARTS, CONDITIONS, weaponOf } from '../combat/robots.js';
import { fit, turnsToHeal, xpFor, partName } from '../combat/hangar.js';
import { setBonuses } from '../combat/sets.js';
import { wireframe, baseWireframe } from '../combat/wireframe.js';
import { TERRAIN } from '../map/mapgen.js';
import { armourOf } from './text.js';

/** Escapes text for HTML. */
export const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** The card of unit `id` in `world`, as it is now, or null. */
export function cardOfUnit(world, id) {
  if (!world.has(id, 'Unit')) return null;
  const u = unitSnapshot(world, id);
  const crewed = u.robot && u.robot.spec.crew !== false;
  return {
    title: u.name ?? u.unitName,
    robot: u.robot,
    crewed,
    base: world.has(id, 'Base'),
    armed: u.armed,
    move: u.moveAmount,
    costs: u.costs,
    zone: u.zone,
    hidden: u.hidden,
    relay: u.relay,
    upkeep: u.upkeep,
    unpaid: u.unpaid,
    supplies: u.supplies,
    coins: u.coins,
    price: crewed ? robotPrice(u.robot.spec) : null,
    waits: false,
  };
}

/** The card of a recruit of your pool (sim/roster.js), as it will be when deployed. */
export function cardOfRecruit(recruit) {
  const { spec } = recruit;
  const { move, zone } = mapFigures(spec);
  return {
    title: spec.called,
    robot: newRobot(0, spec),
    crewed: true,
    armed: true,
    move: move.amount,
    costs: move.costs,
    zone: zone.range,
    hidden: false,
    relay: move.relay,
    upkeep: robotUpkeep(spec),
    unpaid: 0,
    supplies: reachOf(newRobot(0, spec)).supplies,
    coins: null,
    price: robotPrice(spec),
    waits: !fit(spec.pilot),
  };
}

/** One figure of the card: its label and value. */
const stat = (label, value, title = '') => `<div class="stat"${title ? ` title="${esc(title)}"` : ''}><span>${label}</span><b>${value}</b></div>`;
const line = (text, kind = '') => `<div class="unit-card-line${kind ? ` ${kind}` : ''}">${text}</div>`;

/** The card's HTML. */
export function cardHtml(card) {
  const r = card.robot;
  const out = ['<div class="unit-card">'];
  if (r && (card.crewed || r.spec.host)) out.push(`<div class="unit-card-wire">${wireframe(r.spec, r.parts)}</div>`);
  else if (r && card.base) out.push(`<div class="unit-card-wire">${baseWireframe(r.parts)}</div>`);
  out.push('<div class="unit-card-body">', `<div class="unit-card-name">${esc(card.title)}</div>`);
  if (r?.spec.host) out.push(line(r.spec.crew === false ? 'Taken by the alien parasite. Its pilot died in the assimilation: it fights with nothing of the pilot' : 'Taken by the alien parasite, robot and pilot: the pilot fights for it now', 'hurt'));
  if (r && card.crewed) {
    const p = r.spec.pilot;
    const need = xpFor(p.level);
    out.push(`<div class="unit-card-pilot">Level ${p.level} <span class="xp" title="${p.xp.toLocaleString('en')} of ${need.toLocaleString('en')} experience for the next level"><i style="width:${Math.round((100 * p.xp) / need)}%"></i></span></div>`);
  }
  out.push('<div class="unit-card-stats">');
  if (r) {
    const f = figuresOf(r);
    const w = weaponOf(r);
    out.push(stat('Hull', `${f.hull}/${f.maxHull}`, 'The hits it can take; it is out at 0'));
    if (card.armed) {
      out.push(stat('OB', f.ob, 'Offensive bonus: added to the d100 when it strikes'));
      out.push(stat('Weapon', `${w.name}`, w.ranged ? `A gun: reaches ${w.range} hexes, −10 for each past 2, −20 against one beside it` : 'A melee weapon: reaches its own hex and those beside it'));
    }
    out.push(stat('DB', f.db, 'Defensive bonus: taken off the d100 of whoever strikes it'));
    out.push(stat('Armour', armourOf(r.spec), 'Of its chest, then of its other parts. The dice say which part a blow goes for, and its armour how it turns hits and how easily they become criticals'));
  }
  if (card.move > 0) {
    out.push(stat('Moves', card.move, 'What it can move in a round: a hex of land costs 1, a hyperjump inside your province 1'));
  }
  if (card.crewed) {
    const pct = (x) => `${Math.round(100 * x)}%`;
    const n = noticing(r);
    out.push(stat('Notices', `${pct(n.idle)}–${pct(n.looking)}`, 'The chance, each round, that it sees an enemy hiding within 5 hexes: with Alertness alone, and with Observation when it neither moved nor struck. A lesser roll only tells that something hides'));
  }
  if (r) out.push(stat('Collects', card.zone, 'How far the minerals it collects and the hexes it covers reach'));
  out.push(stat('Upkeep', card.upkeep, 'Minerals it costs each round'));
  // Supply (sim/economy.js upkeepPhase): the rounds its own supplies last, and how many are left. The base needs none.
  if (!card.base && card.supplies) {
    const unpaid = card.unpaid ?? 0;
    const spent = unpaid > card.supplies;
    const left = Math.max(0, card.supplies - unpaid);
    const value = spent ? 'out' : `${left}/${card.supplies}`;
    const why = !unpaid
      ? `Supplied: its province pays its upkeep. Should it not, its own supplies last ${card.supplies} round(s) (1, and 1 more a step of Survival)`
      : spent ? 'Out of supply: it moves, but cannot attack until its province supplies it'
        : `Needs supply: it still attacks; its own supplies last ${left} more round(s), then, unsupplied, it cannot attack`;
    out.push(stat('Supply', value, why));
  }
  if (card.crewed) out.push(stat('Price', card.price, 'What it costs to deploy: 8, 4 for each level past the first, and its parts'));
  if (card.coins !== null) out.push(stat('Holds', card.coins, 'Minerals it holds'));
  out.push('</div>');
  if (r) {
    const state = percentile.status(r);
    if (state.length) out.push(line(esc(state.join(', ')), 'hurt'));
    const parts = PART_IDS.filter((k) => r.parts[k] > 0).map((k) => `${PARTS[k].name} ${CONDITIONS[r.parts[k]]}`);
    if (parts.length) out.push(line(esc(parts.join(', '))));
  }
  // Needs supply (sim/economy.js upkeepPhase): on its own supplies, or out of them.
  if (card.unpaid > 0) {
    out.push(line(card.unpaid > card.supplies
      ? `Out of supply: needed supply ${card.unpaid} rounds, it moves but cannot attack until its province supplies it`
      : `Needs supply: round ${card.unpaid} of the ${card.supplies} its supplies last (Survival), it still attacks`, 'warn'));
  }
  if (card.crewed) {
    const does = [
      card.costs?.[TERRAIN.ABOVE_LAND] ? `climbs, ${card.costs[TERRAIN.ABOVE_LAND]} a hex` : '',
      card.costs?.[TERRAIN.BELOW_LAND] ? `glides over the deep, ${card.costs[TERRAIN.BELOW_LAND]} a hex` : '',
      card.hidden ? 'hidden: seen from beside it, as far as an enemy\'s Locate Hidden reaches, or by an enemy who notices it' : '',
      card.relay ? 'keeps in touch when cut off' : '',
    ].filter(Boolean);
    if (does.length) out.push(line(`Skills: ${esc(does.join(', '))}`, 'does'));
    const fitted = Object.entries(r.spec.equipped).filter(([, p]) => p?.bonus).map(([, p]) => partName(p));
    if (fitted.length) out.push(line(`Parts: ${esc(fitted.join(', '))}`, 'dim'));
    for (const x of setBonuses(r.spec, r.parts)) out.push(line(`${esc(x.make)} set, ${x.count} items: +${x.bonus} to ${esc(x.category)}`, 'dim'));
    const { likes, injuries } = r.spec.pilot;
    if (likes) out.push(line(`${esc(r.spec.pilot.name)} favours ${esc([...likes.stats.map((k) => STATS[k].name), ...likes.skills].join(', '))}`, 'dim'));
    if (injuries?.length) {
      const turns = turnsToHeal(r.spec.pilot);
      out.push(line(`Injured: ${esc(injuries.map((i) => i.name).join(', '))}. Whole in ${turns} round${turns === 1 ? '' : 's'} at your mothership${card.waits ? '; cannot fight until then' : ''}`, 'hurt'));
    }
  }
  out.push('</div></div>');
  return out.join('');
}
