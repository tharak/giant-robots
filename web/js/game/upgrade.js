// The upgrade panel in the side panel: when you have clicked one of your robots, its HP, then its
// seven stats (sim/cost.js POINTS), each with − (take a point off, kept free) and + (place a free
// point: it takes one of its moves this round), its free points and a button that buys one more,
// and a button for each immunity it lacks, with what it costs and the upkeep it adds. A button
// that cannot be used now is dimmed. The buttons carry data-stat (and data-resist: the stat, or
// the attack type); app.js sends a click to session.upgradeStat.

import { ATTACK_TYPES } from '../sim/tier.js';
import { POINTS, statsOf, upgradeCost } from '../sim/cost.js';
import { checkUpgrade } from '../sim/rules.js';
import { CommandError } from '../sim/errors.js';
import { playerTurn } from './session.js';
import { RANKS, perksOf, perkName, perkText, offerOf, serviceOf } from '../sim/perks.js';

/** Escapes text for the panel's HTML. */
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/**
 * The unit's name, rank and experience (sim/perks.js) and its perks' names, with, while it has a
 * perk to choose, a button that shows the choice (data-choose) in a pop-up (app.js,
 * game/unit-card.js). Its details are along the bottom of the map (app.js renderUnitBar).
 */
function serviceHtml(s, id) {
  const record = serviceOf(s.world, id);
  const name = s.world.get(id, 'Recruit')?.name;
  const rank = record?.rank ?? 0;
  const next = RANKS[rank + 1];
  const xp = record?.xp ?? 0;
  const lines = [`<h3>${esc(name ?? 'Unit')}${record ? ` · ${RANKS[rank].name}` : ''}</h3>`];
  if (record) lines.push(`<div class="service">${xp} XP${next ? `, ${next.xp - xp} to ${next.name}` : ''} · ${record.kills} kills</div>`);
  const perks = perksOf(s.world, id);
  if (perks.length) lines.push(`<div class="service perk-names">Perks: ${perks.map((p) => `<span title="${esc(perkText(p))}">${esc(perkName(p))}</span>`).join(', ')}</div>`);
  // The mobile UI shows each perk with what it does: a phone has no hover for the title.
  lines.push(`<ul class="perk-list">${perks.map((p) => `<li><b>${esc(perkName(p))}</b> ${esc(perkText(p))}</li>`).join('') || '<li class="dim">No perks yet</li>'}</ul>`);
  const offer = offerOf(s.world, id);
  if (offer.length) lines.push('<div class="service-buttons"><button type="button" data-choose class="choose">Choose a perk</button></div>');
  return lines.join('');
}

/** Each stat's name in the panel. */
export const STAT_LABELS = Object.freeze({ melee: 'Melee', ranged: 'Ranged', range: 'Range', armor: 'Armor', hp: 'HP', move: 'Move', vision: 'Vision' });
/** What each stat does, for its title. */
export const STAT_TEXT = Object.freeze({
  melee: 'Its attack on an enemy on its own hex.',
  ranged: 'Its attack on an enemy from 1 hex away to its range.',
  range: 'How far its ranged attack reaches.',
  armor: 'Taken off each hit it takes: a hit no greater does nothing.',
  hp: 'The damage it can take; it dies at 0.',
  move: 'How many hexes it moves beyond its province in a round.',
  vision: 'How far it sees into shadow.',
});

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

/** A small button that does `stat` (raise, lower, point, resist) with `resist`, dimmed with its refusal's reason. */
function button(s, id, stat, resist, label, title) {
  const why = refusal(s, id, stat, resist);
  const data = `data-stat="${stat}"${resist ? ` data-resist="${resist}"` : ''}`;
  return `<button type="button" ${data} title="${esc(why ? `${title} (${WHY[why] ?? why})` : title)}"${why ? ' disabled' : ''}>${label}</button>`;
}

/** Why a button is dimmed, in a few words. */
const WHY = {
  NoFreePoint: 'no free point',
  NoMoveLeft: 'no move left this round',
  Maxed: 'at its most',
  Least: 'at its least',
  Cannot: 'not enough minerals',
  NotOwned: 'not on your land',
  NoProvince: 'its province is cut off',
};

/** The panel's HTML for session `s`, empty when no robot of yours is clicked. */
export function upgradeHtml(s) {
  const id = upgradeTarget(s);
  if (id === null) return '';
  if (refusal(s, id, 'point', null) === 'NotUpgradable') return `<div class="service-block">${serviceHtml(s, id)}</div>`;
  const stats = statsOf(s.world, id);
  const health = s.world.get(id, 'Health');
  const rows = POINTS.map((p) => {
    const value = p === 'hp' ? `${health?.hp ?? stats.hp}/${stats.hp}` : String(stats[p]);
    return `<tr><td title="${esc(STAT_TEXT[p])}">${STAT_LABELS[p]}</td><td class="num">${value}</td><td>${button(s, id, 'lower', p, '\u2212', `Take a point off ${STAT_LABELS[p]}: it stays free`)}${button(s, id, 'raise', p, '+', `Place a free point on ${STAT_LABELS[p]}: uses one move this round`)}</td></tr>`;
  });
  const cost = upgradeCost(s.world, id, 'point');
  const free = `<div class="free-points"><div>${stats.free} free point${stats.free === 1 ? '' : 's'}</div>${button(s, id, 'point', null, `Buy a point: ${cost.price} minerals, upkeep +${cost.upkeep}`, 'A free point to place on a stat')}</div>`;
  const immune = ATTACK_TYPES.filter((t) => !stats.resistances.includes(t)).map((t) => {
    const c = upgradeCost(s.world, id, 'resist', t);
    return button(s, id, 'resist', t, `${t} (${c.price})`, `Immune to ${t} attacks: upkeep +${c.upkeep}`);
  });
  const resists = stats.resistances.length > 0 ? `<div class="resists">Immune to ${stats.resistances.join(', ')}</div>` : '';
  // The mobile UI shows the service block alone (mobile.css): the stats stay on desktop.
  return `<div class="service-block">${serviceHtml(s, id)}</div><div class="stats-block"><h3>Stats</h3><table class="points">${rows.join('')}</table>${free}${resists}<div class="immunities">Immunity: ${immune.join(' ')}</div></div>`;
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
