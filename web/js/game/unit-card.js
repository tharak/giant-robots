// A unit's card: a picture of its robot in 3D, each part coloured by its condition, with its pilot, what it
// fights with and what its skills let it do. `cardOfUnit` (a unit on the map) and `cardOfRecruit` (one
// still in your pool) make the plain object that `cardHtml` draws.

import { unitSnapshot } from '../sim/rules.js';
import { newRobot, mapFigures, figuresOf } from '../sim/robots.js';
import { PER_MINERAL, lasts } from '../sim/energy.js';
import { percentile, noticing, canHide, hiding, STATS } from '../combat/percentile.js';
import { PART_IDS, PARTS, CONDITIONS, ITEMS, MOUNTS, SIZES, weaponOf } from '../combat/robots.js';
import { fit, turnsToHeal, xpFor, partName } from '../combat/hangar.js';
import { setBonuses } from '../combat/sets.js';
import { portrait } from '../view3d/portrait.js';
import { GROUNDS } from '../map/ground.js';
import { initiativeOf, robotKey } from '../sim/initiative.js';
import { AWARE } from '../sim/vision.js';
import { WRECK_LASTS } from '../sim/robots.js';
import { REPAIR_ENERGY } from '../sim/economy.js';
import { freeSlots, partsOn } from '../sim/loot.js';
import { armourOf } from './text.js';
import { css, sideColour } from './colours.js';

/** Slots of a robot in words: those of its body by name, and how many mounts of each size. */
function slotsText(slots) {
  const mounts = SIZES.map((size) => [size, slots.filter((s) => MOUNTS[s]?.size === size).length]).filter(([, n]) => n);
  return [...slots.filter((s) => ITEMS[s]).map((s) => ITEMS[s].name.toLowerCase()), ...mounts.map(([size, n]) => `${n} ${size} mount${n === 1 ? '' : 's'}`)].join(', ');
}

/** Where the robot `r` can hide, in words, and how likely it does each round it does not strike. */
function hidesIn(r) {
  const where = Object.values(GROUNDS).filter((g) => canHide(r, g)).map((g) => g.name);
  if (!where.length) return '';
  const chance = percent(hiding(r));
  return `hides ${canHide(r, GROUNDS.open) ? 'anywhere, in camouflage' : `in ${where.join(', ')}`}, ${chance} a round`;
}

const percent = (x) => `${Math.round(100 * x)}%`;

/** Escapes text for HTML. */
export const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** The card of unit `id` in `world`, as it is now, or null. */
export function cardOfUnit(world, id) {
  if (!world.has(id, 'Unit')) return null;
  const u = unitSnapshot(world, id);
  const crewed = u.robot && u.robot.spec.crew !== false;
  return {
    title: u.name ?? u.unitName,
    side: world.get(id, 'Side')?.side ?? 0,
    initiative: u.wreck ? null : initiativeOf(world, robotKey(world, id)),
    robot: u.robot,
    crewed,
    base: world.has(id, 'Base'),
    armed: u.armed,
    move: u.moveAmount,
    costs: u.costs,
    zone: u.zone,
    hidden: u.hidden,
    odds: u.odds,
    sprint: u.sprint,
    uses: u.uses,
    energy: u.energy,
    store: u.store,
    sendsOn: u.sendsOn,
    mends: u.mends,
    coins: u.coins,
    waits: false,
  };
}

/** The card of a recruit of your pool (sim/roster.js), as it will be when deployed. `initiative` is what it rolled this round, if it did; `side`, yours. */
export function cardOfRecruit(recruit, initiative = null, side = 0) {
  const { spec } = recruit;
  const { move, zone, energy } = mapFigures(spec);
  return {
    title: spec.called,
    side,
    initiative,
    robot: newRobot(0, spec),
    crewed: true,
    armed: true,
    move: move.amount,
    costs: move.costs,
    zone: zone.range,
    hidden: false,
    odds: move.odds,
    sprint: move.sprint,
    uses: energy.uses,
    energy: energy.store,
    store: energy.store,
    sendsOn: energy.sendsOn,
    mends: energy.mends,
    coins: null,
    waits: !fit(spec.pilot),
  };
}

/** One figure of the card: its label and value. */
const stat = (label, value, title = '') => `<div class="stat"${title ? ` title="${esc(title)}"` : ''}><span>${label}</span><b>${value}</b></div>`;
const line = (text, kind = '') => `<div class="unit-card-line${kind ? ` ${kind}` : ''}">${text}</div>`;

/** The card's HTML, with whose unit it is, in words, by its name. */
export function cardHtml(card, whose = '') {
  const r = card.robot;
  const out = ['<div class="unit-card">'];
  if (r && (card.crewed || r.spec.host)) out.push(`<div class="unit-card-wire">${portrait(r.spec, r.parts, { side: card.side })}</div>`);
  else if (r && card.base) out.push(`<div class="unit-card-wire">${portrait('base', r.parts, { side: card.side })}</div>`);
  out.push('<div class="unit-card-body">', `<div class="unit-card-name">${esc(card.title)}${whose ? ` <small style="color:${css(sideColour(card.side))}">${esc(whose)}</small>` : ''}</div>`);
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
      out.push(stat('Weapon', `${w.name}`, w.ranged ? `${w.flies ? 'They fly over whatever stands between: reach' : 'A gun, which hits the first robot on its line, yours too: reaches'} ${w.range} hexes, −10 for each past ${w.near}, −20 against one beside it` : 'A melee weapon: reaches the hexes beside it'));
    }
    out.push(stat('DB', f.db, 'Defensive bonus: taken off the d100 of whoever strikes it'));
    out.push(stat('Armour', armourOf(r.spec), 'Of its chest, then of its other parts. The dice say which part a blow goes for, and its armour how it turns hits and how easily they become criticals'));
  }
  if (card.initiative !== null) out.push(stat('Initiative', card.initiative, 'What it rolled for this round: the highest moves first, and strikes first'));
  if (card.move > 0) {
    out.push(stat('Moves', card.move, 'What it runs in a round: a hex of land costs 1. It walks round whoever stands in its way'));
    if (card.sprint > 0 && card.odds) out.push(stat('Sprint', `+${card.sprint}, ${percent(card.odds.sprint)}`, 'How much further it goes if a roll of its Sprinting comes off, and the chance of that. If not, it only runs'));
  }
  if (card.crewed) {
    out.push(stat('Notices', percent(noticing(r)), `The chance, each round, that it finds an enemy hiding within ${AWARE} hexes: it sees it by Observation, or senses it and finds it by Locate Hidden`));
  }
  if (r) out.push(stat('Collects', card.zone, 'How far the minerals it collects and the hexes it covers reach'));
  // Energy (sim/energy.js): what its core holds, and what it uses. The mothership makes it, and needs none.
  if (card.uses > 0) {
    out.push(stat('Energy', `${card.energy}/${card.store}`, 'What its core holds, and stores. A mothership of yours, or a relay it reaches, fills it from 5 hexes away in the same province; empty, the robot is off'));
    out.push(stat('Uses', `${card.uses} a round`, `For its frame and attachments. A mineral makes ${PER_MINERAL} energy`));
  }
  if (card.coins !== null) out.push(stat('Holds', card.coins, 'Minerals it holds'));
  out.push('</div>');
  if (r) {
    const state = percentile.status(r);
    if (state.length) out.push(line(esc(state.join(', ')), 'hurt'));
    const parts = PART_IDS.filter((k) => r.parts[k] > 0).map((k) => `${PARTS[k].name} ${CONDITIONS[r.parts[k]]}`);
    if (parts.length) out.push(line(esc(parts.join(', '))));
  }
  if (r?.wreck) {
    const left = partsOn(r).map(([, p]) => partName(p));
    out.push(line(left.length ? `Parts to take, for whoever stops on it with a free slot: ${esc(left.join(', '))}` : 'No part to take is left on it', 'does'));
    out.push(line(`A repair arm or a mothership beside it repairs it. Whoever is beside it when the round ends has it, unless a working robot of its side is too. With no repair it falls apart in ${WRECK_LASTS} rounds`, 'warn'));
  } else if (card.uses > 0 && lasts(card.energy, card.uses) <= 1) {
    out.push(line(card.energy > 0 ? 'Its core lasts this round. Unless energy reaches it, the robot is off after it' : 'Off: its core is dry. It does nothing until energy reaches it, and whoever stands beside it takes it, unless a working robot of its own side does too', 'warn'));
  }
  if (r && card.crewed && !r.wreck && !r.spec.host) {
    const free = freeSlots(r);
    if (free.length) out.push(line(`Free slots: ${esc(slotsText(free))}`, 'does'));
  }
  if (card.crewed) {
    const does = [
      card.odds ? `climbs asteroids and mountains ${percent(card.odds.above)} of the time, ${card.costs.above} moves a hex` : '',
      card.odds ? `leaps over space ${percent(card.odds.below)}, ${card.costs.below} a hex` : '',
      card.odds ? `swims ${percent(card.odds.water)}, ${card.costs.water} a hex` : '',
      card.costs?.forest === 1 ? 'goes through forests at no loss' : '',
      hidesIn(r),
      card.hidden ? 'hidden: seen from beside it, or by an enemy who notices it' : '',
      card.sendsOn ? `sends the mothership's energy ${card.sendsOn} hexes on` : '',
      card.mends ? `repairs a robot beside it, ${percent(card.mends)} of its hull a round, for ${REPAIR_ENERGY} energy` : '',
    ].filter(Boolean);
    if (does.length) out.push(line(`Skills: ${esc(does.join(', '))}`, 'does'));
    const fitted = Object.entries(r.spec.equipped).filter(([, p]) => p?.bonus).map(([, p]) => partName(p));
    if (fitted.length && !r.wreck) out.push(line(`Parts: ${esc(fitted.join(', '))}`, 'dim'));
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
