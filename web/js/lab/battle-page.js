// The battle's page (battle.html): two squads on a map (field.js), drawn as hexes with the wireframes on them. It
// plays the next battle of the campaign kept in this browser, or, with none ready or with ?seed=, a trial one.

import { toPixel, key, distance, sameHex } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import { weaponOf } from '../combat/robots.js';
import { current } from './battle.js';
import { rollStart, autoEquip, squad } from '../combat/hangar.js';
import { load, save, matchOf, battleSeed, afterBattle } from './campaign.js';
import { partName, turnsToHeal, fit } from '../combat/hangar.js';
import { createField, moves, targets, oddsAt, sees, play, playAi } from './field.js';
import { canParry, PARRIES } from '../combat/aim.js';
import { wireframe, paint } from '../combat/wireframe.js';

const $ = (id) => document.getElementById(id);
const SIZE = 34;
const SIDES = ['Blue', 'Red'];
const PAUSE = 650;
const percent = (x) => `${Math.round(100 * x)}%`;

const asked = Math.floor(Number(new URLSearchParams(location.search).get('seed')));
const campaign = asked > 0 ? null : load();
const ready = campaign?.loadout.some((o) => o.pilot !== null) ? campaign : null;
let battle;
let order = {};
let reach = new Map();
let timer = null;
let fast = false;
let report = null;

function start() {
  if (ready) battle = createField(battleSeed(ready), matchOf(ready));
  else {
    const seed = asked > 0 ? asked : 1;
    const { player, enemy } = rollStart(seed);
    battle = createField(seed, [...squad(player, autoEquip(player)), ...squad(enemy, autoEquip(enemy), 1)]);
    $('trial').hidden = false;
  }
  drawMap();
  drawCards();
  refresh([]);
}

const mine = (r) => r && r.spec.side === 0 && !$('watch').checked;
const corners = (x, y, s = SIZE - 1) => [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(' ');
const NAMES = { [TERRAIN.LAND]: 'land', [TERRAIN.ABOVE_LAND]: 'above land', [TERRAIN.BELOW_LAND]: 'below land' };
const CLASS = { [TERRAIN.LAND]: 'land', [TERRAIN.ABOVE_LAND]: 'above', [TERRAIN.BELOW_LAND]: 'below' };

function drawMap() {
  const at = battle.map.tiles.map((t) => toPixel(t.hex, SIZE));
  const x = at.map((p) => p.x);
  const y = at.map((p) => p.y);
  const box = [Math.min(...x) - SIZE, Math.min(...y) - SIZE - 14, Math.max(...x) - Math.min(...x) + 2 * SIZE, Math.max(...y) - Math.min(...y) + 2 * SIZE + 14];
  $('map').innerHTML = `<svg viewBox="${box.join(' ')}" role="group" aria-label="The battlefield"><g id="hexes">${battle.map.tiles.map((t, i) => {
    const k = key(t.hex);
    const shadow = battle.map.shadow.has(k);
    return `<polygon class="hex ${CLASS[t.terrain]} ${shadow ? 'shadow' : ''}" data-hex="${k}" points="${corners(at[i].x, at[i].y)}"><title>${NAMES[t.terrain]}${shadow ? ', in shadow' : ''}</title></polygon>`;
  }).join('')}</g><g id="heaps"></g><g id="way"></g><g id="robots">${battle.robots.map((r) => `<g class="token" data-robot="${r.id}" data-side="${r.spec.side}"><polygon class="base" points="${corners(0, 0, SIZE - 4)}"/>${wireframe(r.spec).replace('<svg class="wire"', `<svg class="wire" x="${-SIZE}" y="${-SIZE - 10}" width="${2 * SIZE}" height="${2 * SIZE + 6}"`)}<rect class="full" x="-20" y="22" width="40" height="4"/><rect class="hull" x="-20" y="22" width="40" height="4"/></g>`).join('')}</g></svg>`;
}

function drawCards() {
  $('cards').innerHTML = battle.robots.map((r) => `<article class="card" data-robot="${r.id}" data-side="${r.spec.side}"><h2>${r.spec.name}<span>${r.spec.pilot.name}, level ${r.spec.pilot.level}</span></h2>
    <div class="inside">${wireframe(r.spec)}<div><p class="kit"></p><div class="bar"><i></i></div><p class="line"></p><p class="state"></p></div></div></article>`).join('');
}

const hexOf = (k) => battle.map.index.get(k).hex;
/** What the acting robot of the player's could attack from where it is to walk. */
const inReach = (r) => targets(battle, r, order.to ?? r.hex);

function refresh(events) {
  const actor = current(battle);
  if (mine(actor) && !fast) {
    if (order.actor !== `${battle.round} ${actor.id}`) order = { actor: `${battle.round} ${actor.id}`, to: actor.hex, parry: 0 };
    reach = moves(battle, actor);
    const foes = inReach(actor);
    if (!foes.some((t) => t.id === order.target)) order.target = foes[0]?.id;
  } else reach = new Map();
  const marked = mine(actor) && !fast ? new Set(inReach(actor).map((t) => t.id)) : new Set();
  for (const el of $('map').querySelectorAll('.hex')) {
    const step = reach.get(el.dataset.hex);
    const can = Boolean(step?.free);
    el.classList.toggle('can', can);
    el.classList.toggle('to', can && key(order.to) === el.dataset.hex);
    if (can) { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Walk here, ${step.cost} moves`); } else for (const a of ['tabindex', 'role', 'aria-label']) el.removeAttribute(a);
  }
  $('heaps').innerHTML = [...battle.scrap.keys()].map((k) => { const p = toPixel(hexOf(k), SIZE); return `<text class="heap" x="${p.x}" y="${p.y + 8}">⚙</text>`; }).join('');
  $('way').innerHTML = way();
  for (const r of battle.robots) {
    const seen = $('watch').checked || sees(battle, 0, r) || battle.winner !== null;
    const token = $('map').querySelector(`.token[data-robot="${r.id}"]`);
    const p = toPixel(r.hex, SIZE);
    token.style.transform = `translate(${p.x}px, ${p.y}px)`;
    token.classList.toggle('gone', Boolean(r.out) || !seen);
    token.classList.toggle('acting', actor === r && seen);
    token.classList.toggle('foe', marked.has(r.id));
    token.classList.toggle('target', marked.has(r.id) && order.target === r.id);
    token.classList.toggle('struck', events.some((e) => e.target === r.id && e.hit));
    paint(token.querySelector('.wire'), r);
    const { left, most } = battle.system.health(r);
    token.querySelector('.hull').setAttribute('width', (40 * left) / most);
    const card = $('cards').querySelector(`[data-robot="${r.id}"]`);
    paint(card.querySelector('.wire'), r);
    card.classList.toggle('acting', actor === r && seen);
    card.classList.toggle('out', Boolean(r.out));
    const w = weaponOf(r);
    card.querySelector('.kit').textContent = `${w.name}${w.ranged ? `, range ${w.range}` : ''}${r.spec.off === 'shield' ? ', shield' : ''}, ${r.spec.armor} armor`;
    card.querySelector('.bar i').style.width = percent(left / most);
    card.querySelector('.line').textContent = `Hull ${left}/${most}${r.out ? '' : ` · ${battle.system.figures(battle, r).map(([k, v]) => `${k} ${v}`).join(' · ')}`}`;
    const why = { breach: 'Reactor breach', pilot: 'Pilot knocked out', hull: 'Out' };
    card.querySelector('.state').textContent = r.out ? why[r.out] : [seen ? '' : 'hidden in shadow', ...battle.system.status(r)].filter(Boolean).join(', ');
  }
  drawOrders(actor);
  drawLog();
  if (actor && !mine(actor) && !fast) {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(playAi(battle)), PAUSE);
  }
}

/** The path the acting robot is to walk. */
function way() {
  if (!order.to || !reach.size) return '';
  const points = [];
  for (let k = key(order.to); k; k = reach.get(k)?.from) { const p = toPixel(hexOf(k), SIZE); points.push(`${p.x},${p.y}`); }
  return points.length > 1 ? `<polyline points="${points.join(' ')}"/>` : '';
}

function drawOrders(actor) {
  const box = $('orders');
  if (!actor) { box.innerHTML = results(); return; }
  const title = `<h2>Round ${battle.round}: ${actor.spec.name} (${SIDES[actor.spec.side]})</h2>`;
  const finish = '<button data-do="finish">Finish the battle</button>';
  if (!mine(actor)) { box.innerHTML = `${title}<p class="note">The AI is choosing.</p><div class="buttons">${finish}</div>`; return; }
  const foes = inReach(actor);
  const walks = !sameHex(order.to, actor.hex);
  let body = `<p class="note">Click a ringed hex to walk there, and an enemy to attack it.</p>`;
  if (foes.length) {
    const t = battle.robots[order.target];
    const odds = oddsAt(battle, actor, order);
    body += `<label class="field">Target <select data-pick="target">${foes.map((f) => `<option value="${f.id}" ${f.id === order.target ? 'selected' : ''}>${f.spec.name}</option>`).join('')}</select></label>`;
    if (canParry(actor)) body += `<div class="field"><span>Parry ${t.spec.name}</span><span class="choice">${PARRIES.map((p) => `<button data-parry="${p}" aria-pressed="${order.parry === p}">${p || 'None'}</button>`).join('')}</span></div>`;
    else body += '<p class="note">With a gun and no shield it cannot parry.</p>';
    body += `<p class="odds"><strong>${percent(odds.hit)}</strong> to hit, ${percent(odds.critical)} for a critical<small>${weaponOf(actor).name}, ${distance(order.to, t.hex)} hex${distance(order.to, t.hex) === 1 ? '' : 'es'} away: ${odds.note}</small></p>`;
  } else body += '<p>No enemy to attack from there.</p>';
  box.innerHTML = `${title}${body}<div class="buttons"><button class="go" data-do="go">${walks ? 'Walk' : ''}${walks && foes.length ? ' and attack' : foes.length ? 'Attack' : walks ? '' : 'Wait'}</button>${foes.length && walks ? '<button data-do="walk">Only walk</button>' : ''}<button data-do="guard">${walks ? 'Walk and guard' : 'Guard'}: +50 defence</button><button data-do="ai">AI plays this turn</button>${finish}</div>`;
}

/** What a pilot came out with. */
function hurt(p) {
  const turns = turnsToHeal(p);
  return turns ? `${p.injuries.map((i) => i.name).join(', ')}: ${fit(p) ? '' : 'cannot fight, '}whole in ${turns} turn${turns === 1 ? '' : 's'} at the base` : 'Unhurt';
}

/** How it ended. The first time, what it brought goes into the campaign. */
function results() {
  if (ready && !report) {
    const after = afterBattle(ready, battle);
    report = after.report;
    save(after.state);
  }
  const title = `<h2>${battle.winner === 'draw' ? 'A draw' : battle.winner === 0 ? 'You win' : 'You lose'} in ${battle.round} rounds</h2>`;
  if (!report) return `${title}<div class="buttons"><a class="go" href="battle.html?seed=${battle.seed + 1}">Another trial</a><a href="hangar.html">To the hangar</a></div>`;
  const { grown, loot, scrap } = report;
  return `${title}<ul class="report">${grown.map((g) => g.dead ? `<li><strong>${g.name}, level ${g.from}, died when the reactor blew</strong></li>` : `<li>${g.name}: ${g.xp.toLocaleString('en')} experience${g.to > g.from ? `, <strong>now level ${g.to}</strong>` : ''}. ${hurt(g.pilot)}</li>`).join('')}
    ${loot.length ? `<li>Won: ${loot.map(partName).join(', ')}</li>` : ''}<li>Scrap found: ${scrap}</li></ul><div class="buttons"><a class="go" href="hangar.html">Back to the hangar</a></div>`;
}

function drawLog() {
  let html = '';
  let round = null;
  for (const e of [...battle.log].reverse()) {
    if (e.round !== round) html += `<p class="round">Round ${round = e.round}</p>`;
    html += `<p class="${e.tone}">${e.text}${e.detail ? `<small>${e.detail}</small>` : ''}</p>`;
  }
  $('log').innerHTML = html || '<p>No one has attacked yet.</p>';
}

function give(o) { const at = order; order = {}; refresh(play(battle, { to: at.to, ...o })); }

/** Picks an enemy to attack: from where the robot is to walk if it can, else from the hex with the best odds. */
function aimAt(actor, id) {
  const t = battle.robots[id];
  if (!inReach(actor).includes(t)) {
    const from = [...reach.values()].filter((v) => v.free && targets(battle, actor, v.hex).includes(t))
      .map((v) => ({ hex: v.hex, cost: v.cost, hit: oddsAt(battle, actor, { to: v.hex, target: id }).hit })).sort((a, b) => b.hit - a.hit || a.cost - b.cost)[0];
    if (!from) return;
    order.to = from.hex;
  }
  order.target = id;
  refresh([]);
}

function press(el) {
  const actor = current(battle);
  const { do: what, parry, hex, robot } = el.dataset;
  if (what === 'finish') {
    clearTimeout(timer);
    fast = true;
    while (battle.winner === null) playAi(battle);
    refresh([]);
    return;
  }
  if (!mine(actor)) return;
  if (what === 'go') give(order.target === undefined ? {} : { target: order.target, parry: canParry(actor) ? order.parry : 0 });
  else if (what === 'walk') give({});
  else if (what === 'guard') give({ guard: true });
  else if (what === 'ai') { order = {}; refresh(playAi(battle)); } else if (parry !== undefined) { order.parry = Number(parry); refresh([]); $('orders').querySelector(`[data-parry="${parry}"]`)?.focus(); } else if (robot !== undefined) {
    if (battle.robots[robot].spec.side !== actor.spec.side) aimAt(actor, Number(robot));
  } else if (hex && reach.get(hex)?.free) { order.to = hexOf(hex); refresh([]); }
}
document.addEventListener('click', (event) => { const el = event.target.closest('[data-do], [data-parry], .token, .hex'); if (el) press(el); });
document.addEventListener('keydown', (event) => { if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('.hex')) { event.preventDefault(); press(event.target); } });
document.addEventListener('change', (event) => {
  if (event.target.dataset.pick === 'target') { order.target = Number(event.target.value); refresh([]); $('orders').querySelector('[data-pick]')?.focus(); }
  if (event.target.id === 'watch') { clearTimeout(timer); refresh([]); }
});
start();
