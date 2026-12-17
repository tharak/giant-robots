// A unit's card: its picture, name and rank, its stats, its record and kills, its perks, and the
// perks it may choose from. The same card shows a unit on the map (the detail view and the perk
// pop-up, app.js) and a recruit of a roster on the islands page (the roster view): `cardOfUnit`
// and `cardOfRecruit` turn either into the plain object `cardHtml` draws. A perk to choose is a
// button with data-perk; app.js sends a click to session.pickPerk.

import { RANKS, perksOf, perkName, perkText, offerOf, serviceOf } from '../sim/perks.js';
import { snapshot } from '../sim/rules.js';
import { TIERS, unitNameOf } from '../sim/tier.js';
import { recruitStats, recruitPrice, recruitUpkeep } from '../sim/roster.js';
import { statsOf, costOf } from '../sim/cost.js';
import { UNIT_SPRITE } from '../ascii/view.js';
import { spriteUrl } from '../ascii/sprites.js';

/** Escapes text for HTML. */
export const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** The card of unit `id` in `world`: what it is now, its perks counted (rules.js unitView). */
export function cardOfUnit(world, id) {
  const u = snapshot(world).find((v) => v.entity === id);
  if (!u) return null;
  const service = serviceOf(world, id);
  return {
    name: u.name ?? TIERS[u.tier].unitName,
    tier: u.tier,
    melee: u.melee,
    attack: u.attack,
    defense: u.defense,
    attackRange: u.attackRange,
    hp: u.hp,
    maxHp: u.maxHp,
    free: u.free,
    move: u.moveAmount,
    vision: u.vision,
    resistances: u.resistances,
    upkeep: u.upkeep,
    worth: costOf(statsOf(world, id)).price,
    perks: perksOf(world, id),
    service,
    offer: offerOf(world, id),
    pending: Math.max(0, (service?.offers.length ?? 0) - 1),
  };
}

/** The card of a recruit of a roster (roster.js), as it will be when called in. */
export function cardOfRecruit(recruit) {
  const stats = recruitStats(recruit);
  const t = TIERS[recruit.tier];
  const perks = recruit.perks ?? [];
  const has = (p) => perks.includes(p);
  const immune = perks.filter((p) => p.startsWith('immunity:')).map((p) => p.slice('immunity:'.length));
  const upkeep = recruitUpkeep(recruit);
  return {
    name: recruit.name,
    tier: recruit.tier,
    melee: stats.melee,
    attack: stats.ranged,
    defense: stats.armor,
    attackRange: stats.range,
    hp: stats.hp,
    maxHp: stats.hp,
    free: stats.free ?? 0,
    move: stats.move + (has('swift') && stats.move > 0 ? 1 : 0),
    vision: stats.vision + (has('eagleEye') ? 1 : 0),
    resistances: [...new Set([...stats.resistances, ...immune])],
    upkeep: has('frugal') ? Math.ceil(upkeep / 2) : upkeep,
    worth: recruitPrice(recruit),
    perks,
    service: recruit.service ?? null,
    offer: recruit.service?.offers?.[0] ?? [],
    pending: Math.max(0, (recruit.service?.offers?.length ?? 0) - 1),
  };
}

/** The URL of the picture of a unit of `tier`: its 3D render's icon. */
export function iconOf(tier) {
  const sprite = UNIT_SPRITE[tier];
  return sprite ? spriteUrl(sprite.replace('3d/', '3d/icons/')) : '';
}

/** One stat of the card: its label and value. */
const stat = (label, value, title = '') => `<div class="stat"${title ? ` title="${esc(title)}"` : ''}><span>${label}</span><b>${value}</b></div>`;

/**
 * The card's HTML. With `pick`, the perks it may choose from are buttons (data-perk); else they are
 * listed as waiting for its next game. `compact` leaves out the record, for a list of cards.
 */
export function cardHtml(card, { pick = false, compact = false } = {}) {
  const service = card.service;
  const rank = service?.rank ?? 0;
  const xp = service?.xp ?? 0;
  const next = RANKS[rank + 1];
  const from = RANKS[rank].xp;
  const fill = next ? Math.round((100 * (xp - from)) / (next.xp - from)) : 100;
  const out = [`<div class="unit-card${compact ? ' compact' : ''}">`];
  out.push(`<div class="unit-card-head"><img class="unit-card-icon" src="${iconOf(card.tier)}" alt=""><div>`);
  out.push(`<div class="unit-card-name">${esc(card.name)}</div>`);
  out.push(`<div class="unit-card-rank">${'⌃'.repeat(rank)} ${RANKS[rank].name}</div>`);
  out.push(`<div class="xp" title="${xp} XP${next ? `, ${next.xp - xp} to ${next.name}` : ', the highest rank'}"><i style="width:${fill}%"></i></div>`);
  out.push(`<div class="unit-card-xp">${xp} XP${next ? ` · ${next.xp - xp} to ${next.name}` : ' · highest rank'}</div>`);
  out.push('</div></div>');
  out.push('<div class="unit-card-stats">');
  out.push(stat('HP', `${card.hp}/${card.maxHp}`, 'The damage it can take; it dies at 0'));
  out.push(stat('Melee', card.melee, 'Its attack on an enemy on its own hex'));
  out.push(stat('Ranged', card.attack, 'Its attack on an enemy from 1 hex away to its range'));
  out.push(stat('Range', card.attackRange, 'How far its ranged attack reaches'));
  out.push(stat('Armor', card.defense, 'Taken off each hit it takes (a hit always does at least 1)'));
  out.push(stat('Move', card.move, 'Hexes it moves in a round'));
  out.push(stat('Vision', card.vision, 'How far it sees into shadow'));
  if (card.free) out.push(stat('Free', card.free, 'Points to place on its stats (the side panel)'));
  out.push(stat('Upkeep', card.upkeep, 'Minerals it costs each round'));
  out.push(stat('Worth', card.worth, 'What its stats cost: the price to call it in'));
  out.push('</div>');
  if (card.resistances.length) out.push(`<div class="unit-card-line">Immune to ${card.resistances.map(esc).join(', ')}</div>`);
  if (!compact) {
    out.push(`<div class="unit-card-line">${service?.battles ?? 0} battles · ${service?.kills ?? 0} kills · ${service?.survived ?? 0} times under fire</div>`);
    const killsOf = Object.entries(service?.killsOf ?? {});
    if (killsOf.length) out.push(`<div class="unit-card-line">Killed: ${killsOf.map(([t, n]) => `${n} ${esc(unitNameOf(t))}`).join(', ')}</div>`);
  }
  if (card.perks.length) {
    out.push('<ul class="unit-card-perks">');
    for (const p of card.perks) out.push(`<li title="${esc(perkText(p))}"><b>${esc(perkName(p))}</b>${compact ? '' : `<span>${esc(perkText(p))}</span>`}</li>`);
    out.push('</ul>');
  } else {
    out.push('<div class="unit-card-line dim">No perks yet</div>');
  }
  if (card.offer.length) {
    const more = card.pending ? ` (${card.pending} more to come)` : '';
    if (pick) {
      out.push(`<div class="unit-card-offer">`);
      for (const p of card.offer) out.push(`<button type="button" class="perk-choice" data-perk="${esc(p)}"><b>${esc(perkName(p))}</b><span>${esc(perkText(p))}</span></button>`);
      out.push('</div>');
      if (more) out.push(`<div class="unit-card-line dim">${more.trim()}</div>`);
    } else {
      out.push(`<div class="unit-card-line pending">A perk to choose${more}: ${card.offer.map((p) => esc(perkName(p))).join(', ')}</div>`);
    }
  }
  out.push('</div>');
  return out.join('');
}
