// The upgrade panel in the side panel: when you have clicked one of your units, first the price
// to upgrade it to the next tier (what merging two of its kind cost: a second unit of its tier),
// then one row for each
// stat it can buy (attack, defence, their ranges) and a button for each immunity it lacks, with
// what it costs now and the upkeep it adds. A row you cannot afford or a stat at its cap is
// dimmed. The buttons carry data-stat (and data-resist); app.js sends a click to session.upgradeStat.

import { ATTACK_TYPES } from '../sim/tier.js';
import { STATS, statsOf, upgradeCost, promoteCost } from '../sim/cost.js';
import { TIERS } from '../sim/tier.js';
import { checkUpgrade } from '../sim/rules.js';
import { CommandError } from '../sim/errors.js';
import { playerTurn } from './session.js';
import { RANKS, perksOf, perkName, perkText, offerOf, serviceOf } from '../sim/perks.js';
import { unitNameOf } from '../sim/tier.js';

/** Escapes text for the panel's HTML. */
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/**
 * The unit's name, rank and record (sim/perks.js), its perks, and the perks its rank offers it to
 * choose from: a button each (data-stat="perk", data-resist the perk).
 */
function serviceHtml(s, id) {
  const record = serviceOf(s.world, id);
  const name = s.world.get(id, 'Recruit')?.name;
  if (!record && !name) return '';
  const rank = record?.rank ?? 0;
  const next = RANKS[rank + 1];
  const xp = record?.xp ?? 0;
  const lines = [`<h3>${esc(name ?? 'Unit')} · ${RANKS[rank].name}</h3>`];
  lines.push(`<div class="service">${xp} XP${next ? `, ${next.xp - xp} to ${next.name}` : ''} · ${record?.battles ?? 0} battles, ${record?.kills ?? 0} kills, ${record?.survived ?? 0} times under fire</div>`);
  const killsOf = Object.entries(record?.killsOf ?? {});
  if (killsOf.length) lines.push(`<div class="service">Killed: ${killsOf.map(([t, n]) => `${n} ${esc(unitNameOf(t))}`).join(', ')}</div>`);
  const perks = perksOf(s.world, id);
  if (perks.length) lines.push(`<ul class="perks">${perks.map((p) => `<li title="${esc(perkText(p))}"><b>${esc(perkName(p))}</b>: ${esc(perkText(p))}</li>`).join('')}</ul>`);
  const offer = offerOf(s.world, id);
  if (offer.length) {
    const pending = (record?.offers.length ?? 1) - 1;
    const why = rank === 0 && xp === 0 ? 'New recruit: pick its first perk' : 'Promoted: choose a perk';
    lines.push(`<h3>${why}${pending ? ` (${pending} more to come)` : ''}</h3><table>`);
    for (const p of offer) lines.push(`<tr><td><button type="button" data-stat="perk" data-resist="${esc(p)}" title="${esc(perkText(p))}">${esc(perkName(p))}</button></td><td>${esc(perkText(p))}</td></tr>`);
    lines.push('</table>');
  }
  return lines.join('');
}

const LABELS = { attack: 'Attack', defense: 'Defence', attackRange: 'Attack range', defenseRange: 'Defence range' };

/** The unit whose stats the panel offers: one you clicked (not one picked by hovering), when you may act. */
export function upgradeTarget(s) {
  if (!playerTurn(s) || s.selected === null || s.autoSelected || s.placing !== null) return null;
  if (!s.world.has(s.selected, 'Unit')) return null;
  return s.selected;
}

/** Whether `stat` (or `resist`) may be bought for `id` now, and if not, why: a refusal code. */
function refusal(s, id, stat, resist) {
  try {
    checkUpgrade(s.world, s.me ?? 0, id, stat, resist);
    return null;
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    return e.code;
  }
}

/** One button: its label, what it costs, and whether it is dimmed. */
function button(s, id, stat, resist, label) {
  const why = refusal(s, id, stat, resist);
  // A unit that cannot use the stat at all gets no button.
  if (why === 'NotUpgradable') return '';
  const cost = upgradeCost(s.world, id, stat, resist);
  const text = why === 'Maxed' ? 'max' : `+1 for ${cost.price}, upkeep +${cost.upkeep}`;
  const dim = why ? ' class="short"' : '';
  const data = `data-stat="${stat}"${resist ? ` data-resist="${resist}"` : ''}`;
  return `<tr${dim}><td>${label}</td><td><button type="button" ${data}${why ? ' disabled' : ''}>${text}</button></td></tr>`;
}

/** The row that upgrades unit `id` to the next tier, with its price and the upkeep it adds; empty when it has none. */
function promoteRow(s, id) {
  const cost = promoteCost(s.world, id);
  if (!cost) return '';
  const why = refusal(s, id, 'tier', null);
  if (why === 'NotUpgradable') return '';
  const next = TIERS[cost.tier];
  const dim = why ? ' class="short"' : '';
  const upkeep = cost.upkeep >= 0 ? `+${cost.upkeep}` : String(cost.upkeep);
  return `<tr${dim}><td>To ${next.attack}/${next.defense}</td><td><button type="button" data-stat="tier"${why ? ' disabled' : ''}>Upgrade for ${cost.price}, upkeep ${upkeep}</button></td></tr>`;
}

/** The panel's HTML for session `s`, empty when no unit of yours is clicked or it can buy nothing. */
export function upgradeHtml(s) {
  const id = upgradeTarget(s);
  if (id === null) return '';
  const promote = promoteRow(s, id);
  const stats = statsOf(s.world, id);
  const rows = STATS.map((stat) => button(s, id, stat, null, `${LABELS[stat]} ${stats[stat]}`));
  for (const type of ATTACK_TYPES) {
    if (stats.resistances.includes(type)) continue;
    rows.push(button(s, id, 'resist', type, `Immune to ${type}`).replace(/\+1 for/, 'for'));
  }
  const body = rows.join('');
  const resists = stats.resistances.length > 0 ? `<div class="resists">Immune to ${stats.resistances.join(', ')}</div>` : '';
  const tier = promote ? `<h3>Upgrade</h3><table>${promote}</table>` : '';
  const buy = body ? `<h3>Buy stats</h3>${resists}<table>${body}</table>` : '';
  return serviceHtml(s, id) + tier + buy;
}

/**
 * Fills `root` with the panel, and hides it when there is nothing to show. The HTML is replaced
 * only when it changes, so a click is not lost to a redraw between press and release.
 */
export function renderUpgrade(root, s) {
  const html = upgradeHtml(s);
  root.hidden = html === '';
  if (root.dataset.html !== html) {
    root.innerHTML = html;
    root.dataset.html = html;
  }
}
