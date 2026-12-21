// The combat lab's page (stat-lab.html): six wireframes, the orders of the robot whose turn it is, the
// log, the critical table or the aiming table, and the measures of the systems side by side and over time.

import { PARTS, PART_IDS, CONDITIONS, DESTROYED, weaponOf } from './robots.js';
import { CRITICALS, SEVERITIES, parseCell, describe } from './criticals.js';
import { mostRaises } from './rings.js';
import { createBattle, current, act, actAi, measure, SYSTEMS } from './battle.js';
import { MEASURES, showMeasure } from './measures.js';
import { wireframe, paint } from './wireframe.js';

const $ = (id) => document.getElementById(id);
const percent = (x) => `${Math.round(100 * x)}%`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const SIDES = ['Blue', 'Red'];
const FIGHTS = 300;
const PAUSE = 750;

const asked = new URLSearchParams(location.search);
let systemId = Object.hasOwn(SYSTEMS, asked.get('system') ?? '') ? asked.get('system') : 'percentile';
let battle;
let order = {}; // what the player has picked for the acting robot
let table = 'slash'; // the critical table shown
let struck = null; // the last critical
let timer = null;
let fast = false; // the AI is playing the rest of the fight at once

const commanded = (r) => $('command').value === 'both' || ($('command').value === 'blue' && r.spec.side === 0);

function start() {
  clearTimeout(timer);
  const seed = Math.max(1, Math.min(999999, Math.floor(Number($('seed').value)) || 1));
  $('seed').value = seed;
  history.replaceState(null, '', `?system=${systemId}&seed=${seed}`);
  battle = createBattle(systemId, seed);
  order = {};
  struck = null;
  fast = false;
  drawFrames();
  refresh([]);
}

/** The robot's build in the system shown: what it spent, then its stats and skills. */
function sheet(spec) {
  const { budget, groups } = battle.system.sheet(spec);
  return `<p class="budget">${budget}.</p><dl class="stats">${groups.map((g) => `<dt class="ring" title="${g.does ?? ''}">${g.name}</dt><dd></dd>`
    + g.rows.map(([name, value, does]) => `<dt title="${does}">${name}</dt><dd>${value}</dd>`).join('')).join('')}</dl>`;
}

function drawFrames() {
  $('frames').innerHTML = battle.robots.map((r) => `
    <article class="robot" data-robot="${r.id}" data-side="${r.spec.side}">
      <h2>${r.spec.name}<span>${r.spec.role}</span></h2>
      <div class="kit"></div>
      ${wireframe(r.spec)}
      <div class="bar"><i></i></div>
      <div class="line"><span class="health"></span><span class="figures"></span></div>
      <div class="state"></div>
      <details><summary>Stats and skills</summary>${sheet(r.spec)}</details>
    </article>`).join('');
  // The six cards open together, to compare the robots.
  const all = [...document.querySelectorAll('.robot details')];
  for (const d of all) d.addEventListener('toggle', () => all.forEach((o) => { if (o.open !== d.open) o.open = d.open; }));
}

/** Shows the battle again. `events`: what has just happened, to flash. */
function refresh(events) {
  const actor = current(battle);
  if (actor && commanded(actor) && !fast) fixOrder(actor);
  for (const e of events) if (e.critical) { struck = e.critical; table = e.critical.type; }
  for (const r of battle.robots) {
    const card = document.querySelector(`[data-robot="${r.id}"]`);
    const mine = actor && commanded(actor);
    const { left, most, label } = battle.system.health(r);
    paint(card.querySelector('.wire'), r);
    card.classList.toggle('acting', actor === r);
    card.classList.toggle('foe', Boolean(mine && !r.out && r.spec.side !== actor.spec.side));
    card.classList.toggle('target', Boolean(mine && order.target === r.id));
    card.classList.toggle('out', Boolean(r.out));
    card.dataset.out = r.out === 'breach' ? 'REACTOR BREACH' : 'OUT';
    card.querySelector('.kit').textContent = [battle.system.parts ? weaponOf(r).name : r.spec.main, r.spec.off === 'shield' ? 'shield' : '', `${r.spec.armor} armor`].filter(Boolean).join(', ');
    const bar = card.querySelector('.bar i');
    const share = left / most;
    bar.style.width = percent(share);
    bar.style.background = `var(--l${share > 0.66 ? 0 : share > 0.4 ? 1 : share > 0.2 ? 2 : 3})`;
    card.querySelector('.health').textContent = `${label} ${left}/${most}`;
    card.querySelector('.figures').textContent = r.out ? '' : battle.system.figures(battle, r).map(([k, v]) => `${k} ${v}`).join(' · ');
    card.querySelector('.state').textContent = r.out ? '' : battle.system.status(r).join(', ');
    for (const g of card.querySelectorAll('.part')) {
      g.classList.toggle('aimed', Boolean(mine && systemId === 'rings' && order.target === r.id && order.part === g.dataset.part));
      g.classList.remove('struck');
    }
  }
  document.body.getBoundingClientRect(); // so the flash starts over on a part struck twice running
  for (const e of events) if (e.part) document.querySelector(`[data-robot="${e.target}"] [data-part="${e.part}"]`).classList.add('struck');
  drawOrders(actor);
  drawLog();
  drawReference(actor);
  if (actor && !commanded(actor) && !fast) {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(actAi(battle)), PAUSE);
  }
}

/** Keeps the player's picks where they still make sense for `r`, and fills in the rest. */
function fixOrder(r) {
  const foes = battle.robots.filter((t) => !t.out && t.spec.side !== r.spec.side);
  if (!foes.some((t) => t.id === order.target)) order = { target: foes[0].id };
  const target = battle.robots[order.target];
  if (systemId === 'percentile') order = { target: order.target, parry: order.parry ?? 0 };
  else if (systemId === 'game') order = { target: order.target };
  else {
    const part = order.part && canAim(r, target, order.part) ? order.part : 'torso';
    order = { target: order.target, part, stance: weaponOf(r).ranged ? 'attack' : order.stance ?? 'attack', spend: Boolean(order.spend) && r.points > 0 };
  }
}

/** Whether `r` can aim at `part` of `target`: it has the Void for the Raises, and the part is still there. */
const canAim = (r, target, part) => part === 'torso' || (PARTS[part].raises <= mostRaises(r) && target.parts[part] < DESTROYED);

const choice = (name, options, picked) => `<span class="choice" role="group">${options.map(([value, text, off]) => `<button data-set="${name}" data-value="${value}" aria-pressed="${String(value) === String(picked)}" ${off ? 'disabled' : ''}>${text}</button>`).join('')}</span>`;

function drawOrders(actor) {
  const box = $('orders');
  if (!actor) {
    box.innerHTML = `<h2>${battle.winner === 'draw' ? 'A draw' : `${SIDES[battle.winner]} wins`} in ${battle.round} rounds</h2><div class="buttons"><button class="go" data-do="again">New fight</button></div>`;
    return;
  }
  const title = `<h2>Round ${battle.round}: ${actor.spec.name} (${SIDES[actor.spec.side]})</h2>`;
  if (!commanded(actor)) {
    box.innerHTML = `${title}<p class="note">The AI is choosing.</p><div class="buttons"><button data-do="finish">Finish the fight</button></div>`;
    return;
  }
  const foes = battle.robots.filter((t) => !t.out && t.spec.side !== actor.spec.side);
  const target = battle.robots[order.target];
  const odds = battle.system.odds(battle, actor, order);
  const pick = (name, options, picked) => `<select data-pick="${name}">${options.map(([v, text]) => `<option value="${v}" ${String(v) === String(picked) ? 'selected' : ''}>${text}</option>`).join('')}</select>`;
  let fields = `<label class="field">Target ${pick('target', foes.map((t) => [t.id, t.spec.name]), order.target)}</label>`;
  let more;
  if (systemId === 'game') more = `${odds.damage} damage when the round ends`;
  else if (systemId === 'percentile') {
    fields += `<div class="field"><span>Parry</span>${choice('parry', [[0, 'None'], [20, '20'], [40, '40']], order.parry)}</div>`;
    more = `${percent(odds.critical)} for a critical`;
  } else {
    const parts = PART_IDS.filter((p) => canAim(actor, target, p)).sort((a, b) => PARTS[a].raises - PARTS[b].raises);
    fields += `<label class="field">Aim at ${pick('part', parts.map((p) => [p, `${cap(PARTS[p].name)}${PARTS[p].raises ? ` (+${PARTS[p].raises})` : ''}`]), order.part)}</label>`
      + `<div class="field"><span>Stance</span>${choice('stance', [['attack', 'Attack'], ['full', 'All-out', weaponOf(actor).ranged]], order.stance)}</div>`
      + `<label class="field">Spend a void point (${actor.points} left) <input type="checkbox" data-pick="spend" ${order.spend ? 'checked' : ''} ${actor.points ? '' : 'disabled'}></label>`;
    more = order.part === 'torso' ? `about ${Math.round(odds.damage / Math.max(0.01, odds.hit))} damage` : `${percent(odds.breaks)} to destroy the ${PARTS[order.part].name}`;
  }
  box.innerHTML = `${title}${fields}<p class="odds"><strong>${percent(odds.hit)}</strong> to hit, ${more}<small>${cap(weaponOf(actor).name)}: ${odds.note}</small></p>
    <div class="buttons"><button class="go" data-do="attack">Attack</button>${battle.system.guard ? `<button data-do="guard">${systemId === 'percentile' ? 'Full parry' : 'Full defence'}</button>` : ''}<button data-do="ai">AI plays this turn</button><button data-do="finish">Finish the fight</button></div>`;
}

function drawLog() {
  let html = '';
  let round = null;
  for (const e of [...battle.log].reverse()) {
    if (e.round !== round) html += `<p class="round">Round ${round = e.round}</p>`;
    html += `<p class="${e.tone}">${e.text}${e.detail ? `<small>${e.detail}</small>` : ''}</p>`;
  }
  $('log').innerHTML = html || '<p class="miss">No one has attacked yet.</p>';
}

function drawReference(actor) {
  const box = $('reference');
  if (systemId === 'percentile') {
    const rows = CRITICALS[table].map((row, i) => `<tr><th>${row.from === row.to ? row.from : `${row.from}–${row.to}`}</th><th>${cap(PARTS[row.part].name)}</th>${row.cells.map((cell, k) => {
      const e = parseCell(cell);
      const now = struck && struck.type === table && struck.row === i && struck.column === k;
      const words = [e.w ? CONDITION_STEPS[e.w] : '', ...describe(e)].filter(Boolean).join(', ');
      return `<td class="${now ? 'now' : ''}">${words || 'nothing'}</td>`;
    }).join('')}</tr>`).join('');
    box.innerHTML = `<div class="head"><h2>Critical tables</h2>${choice('table', Object.keys(CRITICALS).map((t) => [t, cap(t)]), table)}</div>
      <p class="note">The attack gives the column, a second d100 the row. The last critical is lit. Wounds are steps along the wireframe's colours.</p>
      <div class="scroll"><table><thead><tr><th>d100</th><th>Part</th>${[...SEVERITIES].map((s) => `<th>${s}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
    return;
  }
  if (systemId === 'game') {
    box.innerHTML = '<div class="head"><h2>The game\'s own rules</h2></div><p class="note">Every attack hits, for its power less the target\'s armor, and a round\'s damage lands when the round ends. There are no dice, so every seed gives the same fight, and no parts, so the whole wireframe takes the colour of the HP left. Read from the game\'s code: it changes when the game does.</p>';
    return;
  }
  const mine = actor && commanded(actor);
  const head = '<div class="head"><h2>Aiming</h2></div>';
  if (!mine) { box.innerHTML = `${head}<p class="note">On your robot's turn, this lists its odds against each part of its target.</p>`; return; }
  const t = battle.robots[order.target];
  const rows = [...PART_IDS].sort((a, b) => PARTS[a].raises - PARTS[b].raises).map((p) => {
    const gone = !canAim(actor, t, p);
    const o = gone ? null : battle.system.odds(battle, actor, { ...order, part: p });
    return `<tr class="${p === order.part ? 'now' : ''}"><th>${cap(PARTS[p].name)}</th><td>${PARTS[p].raises}</td><td>${CONDITIONS[t.parts[p]]}</td><td>${o ? percent(o.hit) : '–'}</td><td>${o && p !== 'torso' ? percent(o.breaks) : '–'}</td><td>${LOSS[p]}</td></tr>`;
  }).join('');
  box.innerHTML = `${head}<p class="note">${actor.spec.name} against ${t.spec.name}. Each Raise adds 5 to the number to beat, and its Void allows ${mostRaises(actor)}. Click a part of the wireframe to aim at it.</p>
    <div class="scroll"><table><thead><tr><th>Part</th><th>Raises</th><th>Condition</th><th>To hit</th><th>To destroy it</th><th>What its loss does</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
const CONDITION_STEPS = ['', '1 wound', '2 wounds', '3 wounds', 'part destroyed'];
const LOSS = {
  sensor: 'Aims worse', head: 'Aims much worse', torso: 'Out of the fight', waist: 'Dodges worse', armR: 'Loses its main weapon', handR: 'Loses its main weapon',
  armL: 'Loses its shield or knife', handL: 'Loses its shield or knife', legR: 'Dodges worse', legL: 'Dodges worse', footR: 'Dodges a little worse', footL: 'Dodges a little worse',
};

let firstSeed = 1;
function compare() {
  $('measure').disabled = true;
  $('measured').textContent = 'Fighting…';
  setTimeout(() => {
    const results = Object.keys(SYSTEMS).map((s) => measure(s, FIGHTS, firstSeed));
    $('compare').innerHTML = `<thead><tr><th>AI against AI</th>${Object.values(SYSTEMS).map((s) => `<th>${s.name}</th>`).join('')}</tr></thead><tbody>${MEASURES.map(([text, key, digits]) => `<tr><th>${text}</th>${results.map((r) => `<td>${showMeasure(r[key], digits)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    $('measured').textContent = `${FIGHTS} fights of each, seeds ${firstSeed} to ${firstSeed + FIGHTS - 1}, the same six robots. Ours has no dice, so all its fights are the same one.`;
    firstSeed += FIGHTS;
    $('measure').disabled = false;
  }, 30);
}

let past = [];
/** The system shown, over the versions kept in data/lab-history.json. */
function drawHistory() {
  const kept = past.filter((e) => e.results[systemId]);
  $('history').innerHTML = kept.length === 0 ? '' : `<thead><tr><th>${SYSTEMS[systemId].name}</th>${kept.map((e) => `<th>${e.date}<br>${e.note}</th>`).join('')}</tr></thead><tbody>${MEASURES.map(([text, key, digits]) => `<tr><th>${text}</th>${kept.map((e) => `<td>${showMeasure(e.results[systemId][key], digits)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

const play = (o) => refresh(act(battle, o));

function set(name, value) {
  if (name === 'table') { table = value; drawReference(current(battle)); return; }
  order[name] = name === 'target' || name === 'parry' ? Number(value) : value;
  refresh([]);
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-do], [data-set], [data-system], .robot.foe .part, .robot.foe .wire');
  if (!el) return;
  if (el.dataset.system) { systemId = el.dataset.system; drawSystems(); drawHistory(); start(); return; }
  if (el.dataset.set) {
    const { set: name, value } = el.dataset;
    set(name, value);
    document.querySelector(`[data-set="${name}"][data-value="${value}"]`)?.focus();
    return;
  }
  if (el.dataset.do === 'attack') play(order);
  else if (el.dataset.do === 'guard') play({ guard: true });
  else if (el.dataset.do === 'ai') refresh(actAi(battle));
  else if (el.dataset.do === 'again') { $('seed').value = battle.seed + 1; start(); }
  else if (el.dataset.do === 'finish') {
    clearTimeout(timer);
    fast = true;
    const events = [];
    while (battle.winner === null) events.push(...actAi(battle));
    refresh(events.slice(-6));
  } else {
    order.target = Number(el.closest('.robot').dataset.robot);
    if (el.dataset.part) order.part = el.dataset.part;
    refresh([]);
  }
});
document.addEventListener('change', (event) => {
  const name = event.target.dataset.pick;
  if (!name) return;
  set(name, name === 'spend' ? event.target.checked : event.target.value);
  document.querySelector(`[data-pick="${name}"]`)?.focus();
});

function drawSystems() {
  for (const b of $('systems').children) b.setAttribute('aria-pressed', b.dataset.system === systemId);
}

$('restart').addEventListener('click', start);
$('seed').addEventListener('change', start);
$('fresh').addEventListener('click', () => { $('seed').value = 1 + Math.floor(Math.random() * 999999); start(); });
$('command').addEventListener('change', () => { clearTimeout(timer); refresh([]); });
$('measure').addEventListener('click', compare);
$('key').innerHTML = CONDITIONS.map((c, i) => `<span><i style="color: var(--l${i})${i === 4 ? '; border-style: dashed' : ''}"></i>${cap(c)}</span>`).join('');
if (asked.get('seed')) $('seed').value = asked.get('seed');
drawSystems();
start();
compare();
const kept = await fetch('data/lab-history.json');
past = kept.ok ? await kept.json() : [];
drawHistory();
