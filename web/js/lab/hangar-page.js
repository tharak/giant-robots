// The hangar's page (hangar.html): the campaign kept in this browser (campaign.js). Its frames are equipped and
// its pilots seated here, spare parts are sold and boxes bought, and from here it goes to the next battle: a game (game.html?campaign).

import { ITEMS, SLOTS, MOUNTS, BODY_SLOTS, WEAPONS, ATTACHMENTS, armsIn, armorsOf, nameFor, attached } from '../combat/robots.js';
import { STATS, LIKED_STAT, LIKED_SKILL, statBonus, build, percentile, reachOf, noticing } from '../combat/percentile.js';
import { createBattle } from './battle.js';
import { autoEquip, bare, put, assemble, works, fits, attachmentsOn, partName, partDoes, levelOf, helpText, fit, woundsOf, turnsToHeal, xpFor } from '../combat/hangar.js';
import { readyCampaign, load, save, sell, canSell, buyBox, battleOf, nextEnemy, WORTH, BOX_PRICE, REST_PRICE, hire, rest, pilotPrice } from './campaign.js';
import { playOut } from '../sim/world.js';
import { setBonuses } from '../combat/sets.js';
import { wireframe } from '../combat/wireframe.js';
import { can3d } from '../view3d/gl.js';
import { Turntable } from '../view3d/portrait.js';
import { armourOf } from '../game/text.js';

const $ = (id) => document.getElementById(id);
const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
/** How many times the next battle is tried between AIs: each a whole game, a second or so. */
const TRIES = 10;

let state = load() ?? readyCampaign(1 + Math.floor(Math.random() * 999999));
let opened = null; // the number of the part of the last box

function change(next) {
  state = next;
  save(state);
  $('tried').textContent = '';
  draw();
}

/** The number of the frame that uses this pilot or part, or -1. */
const userOf = (slot, what) => state.loadout.findIndex((o) => (slot === 'pilot' ? o.pilot === what : Object.values(o.parts).includes(what)));
/** The set of the part in each slot of frame `i`. */
const makesOf = (i) => Object.fromEntries(BODY_SLOTS.map((s) => [s, state.parts[state.loadout[i].parts[s]]?.make ?? null]));
const frameName = (i) => `frame ${i + 1}`;

/** The menu of a slot of frame `i`: what fits it, the best first. A weapon says the attack it would give this pilot. */
function menu(i, slot) {
  const { pilots, parts, loadout } = state;
  const here = slot === 'pilot' ? loadout[i].pilot : loadout[i].parts[slot];
  const options = slot === 'pilot'
    ? pilots.map((p, n) => ({ n, text: `${p.name}, level ${p.level}, ${p.role}${fit(p) ? woundsOf(p) ? `, hurt −${2 * woundsOf(p)}` : '' : ', cannot fight'}`, no: !fit(p) }))
    : parts.map((p, n) => ({ n, p })).filter(({ p }) => fits(p, slot)).sort((a, b) => b.p.bonus - a.p.bonus).map(({ n, p }) => {
      if (!(p.kind in WEAPONS) || p.kind === 'shield' || loadout[i].pilot === null) return { n, text: partName(p) };
      const spec = assemble(state, loadout.map((o, k) => (k === i ? { ...o, parts: { ...o.parts, [slot]: n } } : o)), i);
      return { n, text: `${partName(p)}: OB ${build(spec).weapons[p.kind] + attached(spec, ATTACHMENTS[p.kind].name)}, hits ×${WEAPONS[p.kind].hits}${WEAPONS[p.kind].ranged ? `, range ${WEAPONS[p.kind].range}` : ''}` };
    });
  const label = slot === 'pilot' ? 'Pilot' : SLOTS[slot].name;
  return `<label class="slot" title="${slot === 'pilot' ? 'Every skill is theirs' : MOUNTS[slot] ? `A ${MOUNTS[slot].size} attachment` : BODY_SLOTS.includes(slot) ? helpText(slot) : 'A frame does not work without a core. A larger one lasts longer with no supply, and weighs more'}"><span>${label}</span><select data-frame="${i}" data-slot="${slot}">
    <option value="">${options.length ? '–' : 'you own none'}</option>${options.map(({ n, text, no }) => {
    const user = userOf(slot, n);
    return `<option value="${n}" ${n === here ? 'selected' : ''} ${no ? 'disabled' : ''}>${text}${user >= 0 && user !== i ? ` (on ${frameName(user)})` : ''}</option>`;
  }).join('')}</select></label>`;
}

function figures(i) {
  if (state.loadout[i].pilot === null) return '<p class="note">It needs a pilot.</p>';
  if (!works(state.loadout[i])) return '<p class="note">It needs a core.</p>';
  const spec = assemble(state, state.loadout, i);
  const [r] = createBattle(1, [spec, { ...spec, side: 1 }]).robots;
  const now = { spec, parts: {}, wounds: spec.wounds };
  const rows = [...percentile.figures(null, r), ['Hull', r.build.hull], ['Moves', reachOf(now).moves], ['Notices one hiding, a round', `${Math.round(100 * noticing(now))}%`]];
  const does = { OB: 'Offence (OB)', DB: 'Defence (DB)' };
  return `<dl class="figures">${rows.map(([k, v]) => `<dt>${does[k] ?? k}</dt><dd>${v}</dd>`).join('')}</dl>${setBonuses(spec).map((x) => `<p class="note">${x.make} set, ${x.count} items: +${x.bonus} to ${x.category}</p>`).join('')}`;
}

/** How the pilot is: what it has, what that costs it, and how long it takes to heal. */
function health(p) {
  const wounds = woundsOf(p);
  if (!p.injuries?.length) return 'Whole';
  const turns = turnsToHeal(p);
  return `${fit(p) ? `−${2 * wounds} on every skill` : '<b class="low">Cannot fight</b>'}, whole in ${turns} turn${turns === 1 ? '' : 's'} of rest<br><small>${p.injuries.map((i) => i.name).join(', ')}</small>`;
}

/** A table of pilots, with one column of its own after the level. Only of the player's is the potential known. */
const table = (pilots, title, cell, known) => `<thead><tr><th>Pilot</th><th>Level</th><th>${title}</th>${Object.values(STATS).map((s) => `<th title="${s.does}">${s.name}</th>`).join('')}<th>Prefers</th><th>Weapon it brought</th></tr></thead><tbody>${pilots.map((p, n) => `<tr><th>${p.name}</th><td>${p.level}${known ? `<br><small>${p.xp.toLocaleString('en')} of ${xpFor(p.level).toLocaleString('en')}</small>` : ''}</td><td>${cell(p, n)}</td>${Object.keys(STATS).map((s) => {
  const b = statBonus({ stats: p.stats, pilot: p }, s);
  const liked = p.likes.stats.includes(s);
  return `<td title="${liked ? `Preferred: +${LIKED_STAT}, and grows faster` : ''}" class="${b > 0 ? 'high' : b < 0 ? 'low' : ''}">${p.stats[s]}${b ? ` (${signed(b)})` : ''}${liked ? ' ★' : ''}${known ? ` <small>of ${p.potential[s]}</small>` : ''}</td>`;
}).join('')}<td>${p.likes.skills.map((s) => `${s} +${LIKED_SKILL}`).join(', ')}</td><td>${p.trained[0]}</td></tr>`).join('')}</tbody>`;

/** The robot that frame `i` makes, to be shown: its sets and what it carries. */
function robotOf(i) {
  const makes = makesOf(i);
  const on = attachmentsOn(state, state.loadout[i].parts, state.pilots[state.loadout[i].pilot]);
  return { name: nameFor(makes), makes, attachments: on, ...armsIn(on) };
}

/** The turntable of each frame, kept from one drawing to the next, so it stays turned as it was. */
const tables = [];
function show(i) {
  tables[i] ??= new Turntable(Object.assign(document.createElement('canvas'), { className: 'wire' }), {
    // A click on a part goes to its menu.
    onPart: ({ slot }) => document.querySelector(`.frame[data-frame="${i}"] [data-slot="${slot}"]`)?.focus(),
  });
  tables[i].show(robotOf(i));
  return tables[i].canvas;
}

/** What the last battle did to the squad (campaign.js afterBattle). */
function drawReport() {
  const { last, battles, wins } = state;
  $('welcome').hidden = battles > 0;
  $('report').hidden = !last;
  if (!last) return;
  const head = { 0: 'You won', 1: 'You lost', draw: 'A draw' }[last.winner];
  const fate = (g) => (g.dead ? `<b class="low">${g.how === 'blast' ? 'died when the reactor blew' : 'was taken by the parasites, robot and all'}</b>`
    : `${g.xp} experience${g.to > g.from ? `, <b class="high">now level ${g.to}</b>` : ''}${g.hurt.length ? `. Hurt: ${g.hurt.join(', ')}` : '. Unhurt'}`);
  $('report').innerHTML = `<h2>${head} battle ${battles}, after ${last.rounds} rounds</h2><p class="note">${wins} of ${battles} won so far.</p>
    <ul>${last.grown.map((g) => `<li><strong>${g.name}</strong>: ${fate(g)}</li>`).join('')}</ul>
    <p>${last.loot.length ? `Taken off the enemy: ${last.loot.map(partName).join(', ')}. ` : ''}${last.scrap} scrap.</p>`;
}

function draw() {
  const { frames, pilots, parts, loadout } = state;
  drawReport();
  const all = Array.from({ length: frames }, (_, i) => i);
  $('frames').innerHTML = all.map((i) => {
    const makes = makesOf(i);
    return `<article class="frame" data-frame="${i}"><h2>${nameFor(makes)}<span>${armourOf({ armor: armorsOf(makes) })} armor</span></h2>
      <div class="shown">${can3d() ? '' : wireframe(robotOf(i))}</div>
      ${['pilot', ...Object.keys(SLOTS)].map((slot) => menu(i, slot)).join('')}${figures(i)}</article>`;
  }).join('');
  all.forEach((i) => {
    if (can3d()) $('frames').querySelector(`.frame[data-frame="${i}"] .shown`).append(show(i));
    // Where the frame is naked, its wireframe is grey.
    else for (const slot of BODY_SLOTS) if (loadout[i].parts[slot] === null) for (const p of ITEMS[slot].parts) document.querySelector(`.frame[data-frame="${i}"] [data-part="${p}"]`).classList.add('empty');
  });
  const spare = parts.map((p, n) => ({ p, n })).filter(({ p, n }) => userOf(p.slot, n) < 0).sort((a, b) => b.p.bonus - a.p.bonus);
  $('spares').innerHTML = spare.map(({ p, n }) => `<li class="${n === opened ? 'new' : ''}" title="${partDoes(p)}">${partName(p)} <button data-sell="${n}" ${canSell(state, n) ? '' : 'disabled title="Every frame needs a core"'} aria-label="Sell ${partName(p)} for ${WORTH[p.bonus]} scrap">Sell for ${WORTH[p.bonus]}</button></li>`).join('') || '<li>None: take a part off a frame to sell it.</li>';
  $('scrap').textContent = `${state.scrap} scrap`;
  $('box').textContent = `Buy a box for ${BOX_PRICE}`;
  $('box').disabled = state.scrap < BOX_PRICE;
  $('opened').textContent = opened === null || !parts[opened] ? '' : `In the box: ${partName(parts[opened])}.`;
  $('pilots').innerHTML = table(pilots, 'Health', health, true);
  $('recruits').innerHTML = table(state.recruits, 'Price', (p, n) => `<button data-hire="${n}" ${state.scrap < pilotPrice(p) ? 'disabled' : ''} aria-label="Hire ${p.name} for ${pilotPrice(p)} scrap">Hire for ${pilotPrice(p)}</button>`, false);
  $('recruits').hidden = !state.recruits.length;
  $('rest').textContent = `Rest a turn: ${REST_PRICE} scrap`;
  $('fallen').textContent = state.fallen.length ? `Dead: ${state.fallen.map((p) => `${p.name}, level ${p.level}, battle ${p.battle}`).join('; ')}.` : '';
  const enemy = nextEnemy(state);
  const seated = loadout.filter(works).length;
  const ready = seated > 0;
  $('fight').disabled = !ready;
  $('try').disabled = !ready;
  $('next').innerHTML = `<strong>Turn ${state.turn + 1}, battle ${state.battles + 1}</strong> against ${enemy.frames} robots, pilots of level ${enemy.pilots[0].level}. ${ready ? seated < frames ? `<b>You go in with only ${seated}.</b> A frame with no pilot or no core stays at the base.` : '' : 'Seat a pilot in a frame with a core to fight.'} <small>${state.wins} of ${state.battles} won.</small>`;
}

document.addEventListener('change', (event) => {
  const { frame, slot } = event.target.dataset;
  if (slot === undefined) return;
  change({ ...state, loadout: put(state.loadout, Number(frame), slot, event.target.value === '' ? null : Number(event.target.value)) });
  document.querySelector(`[data-frame="${frame}"][data-slot="${slot}"]`).focus();
});
document.addEventListener('click', (event) => {
  const n = event.target.dataset?.sell;
  if (event.target.dataset?.hire !== undefined) { change(hire(state, Number(event.target.dataset.hire))); return; }
  if (n === undefined) return;
  opened = null;
  change(sell(state, Number(n)));
});
$('box').addEventListener('click', () => {
  const next = buyBox(state);
  opened = next.parts.length - 1;
  change(next);
});
$('auto').addEventListener('click', () => change({ ...state, loadout: autoEquip(state) }));
$('clear').addEventListener('click', () => change({ ...state, loadout: bare() }));
$('rest').addEventListener('click', () => change(rest(state)));
$('fight').addEventListener('click', () => { save(state); location.href = 'game.html?campaign'; });
$('try').addEventListener('click', () => {
  $('tried').textContent = 'Fighting…';
  let won = 0;
  let i = 0;
  // One at a time, so the page goes on answering.
  const some = () => {
    for (const until = Math.min(TRIES, i + 1); i < until; i++) {
      const { outcome } = playOut(battleOf(state, 1 + i));
      won += outcome === 'won' ? 1 : outcome === 'draw' ? 0.5 : 0;
    }
    if (i < TRIES) setTimeout(some);
    else $('tried').textContent = `Between AIs you win ${Math.round((100 * won) / TRIES)}% of ${TRIES}.`;
  };
  setTimeout(some, 20);
});
// A new start throws the old one away, so it takes two presses.
let sure = null;
$('fresh').addEventListener('click', () => {
  if (!sure && state.battles > 0) {
    $('fresh').textContent = 'Lose this hangar? Press again';
    sure = setTimeout(() => { sure = null; $('fresh').textContent = 'New start'; }, 4000);
    return;
  }
  clearTimeout(sure);
  sure = null;
  opened = null;
  $('fresh').textContent = 'New start';
  const typed = Math.floor(Number($('start').value));
  change(readyCampaign(typed > 0 ? typed : 1 + Math.floor(Math.random() * 999999), levelOf($('level').value)));
});

save(state);
draw();
