// The combat lab's page (stat-lab.html): six wireframes, the orders of the robot whose turn it is, the
// log, the critical tables, what the robots can do on the map, the list of skills, and the measures of the systems side by side and over time.

import { ROBOTS, PILOTS, OWN_CREWS, man, manned, PARTS, PART_IDS, CONDITIONS, DESTROYED, weaponOf } from './robots.js';
import { CRITICALS, SEVERITIES, parseCell, describe } from './criticals.js';
import { CATEGORIES, SKILLS, USUAL } from './skills.js';
import { build, onMap } from './percentile.js';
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
/** The pilot in each robot, by number. */
let crews = asked.get('crews')?.split('-').map(Number) ?? [];
try { manned(crews); } catch { crews = [...OWN_CREWS]; }
const swapped = () => crews.some((p, i) => p !== i);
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
  history.replaceState(null, '', `?system=${systemId}&seed=${seed}${swapped() ? `&crews=${crews.join('-')}` : ''}`);
  battle = createBattle(systemId, seed, manned(crews));
  order = {};
  struck = null;
  fast = false;
  drawFrames();
  drawPairs();
  refresh([]);
}

/** Puts `pilot` in `robot`; the pilot who sat there takes the other's seat. The fight starts over. */
function seat(robot, pilot) {
  crews[crews.indexOf(pilot)] = crews[robot];
  crews[robot] = pilot;
  start();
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
      ${systemId === 'percentile' ? `<label class="pilot">Pilot <select data-seat="${r.id}">${PILOTS.map((p, i) => `<option value="${i}" ${crews[r.id] === i ? 'selected' : ''}>${p.name}, ${p.role}${i === r.id ? ' (own)' : ''}</option>`).join('')}</select></label>` : ''}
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

const FATES = { safe: 'ejected', hurt: 'ejected, hurt', lost: 'was lost' };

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
    card.querySelector('.state').textContent = r.out ? (r.fate ? `${r.spec.pilot.name} ${FATES[r.fate]}` : '') : battle.system.status(r).join(', ');
    for (const g of card.querySelectorAll('.part')) {
      g.classList.remove('struck');
    }
  }
  document.body.getBoundingClientRect(); // so the flash starts over on a part struck twice running
  for (const e of events) if (e.part) document.querySelector(`[data-robot="${e.target}"] [data-part="${e.part}"]`).classList.add('struck');
  drawOrders(actor);
  drawLog();
  drawReference();
  drawMap();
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
  else order = { target: order.target };
}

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
  else {
    fields += `<div class="field"><span>Parry</span>${choice('parry', [[0, 'None'], [20, '20'], [40, '40']], order.parry)}</div>`;
    more = `${percent(odds.critical)} for a critical`;
  }
  box.innerHTML = `${title}${fields}<p class="odds"><strong>${percent(odds.hit)}</strong> to hit, ${more}<small>${cap(weaponOf(actor).name)}: ${odds.note}</small></p>
    <div class="buttons"><button class="go" data-do="attack">Attack</button>${battle.system.guard ? `<button data-do="guard">Full parry</button>` : ''}<button data-do="ai">AI plays this turn</button><button data-do="finish">Finish the fight</button></div>`;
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

function drawReference() {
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
  box.innerHTML = '<div class="head"><h2>The game\'s own rules</h2></div><p class="note">Every attack hits, for its power less the target\'s armor, and a round\'s damage lands when the round ends. There are no dice, so every seed gives the same fight, and no parts, so the whole wireframe takes the colour of the HP left. Read from the game\'s code: it changes when the game does.</p>';
}
const CONDITION_STEPS = ['', '1 wound', '2 wounds', '3 wounds', 'part destroyed'];

const crossing = (cost) => (cost === null ? 'no' : `yes, ${cost} move${cost > 1 ? 's' : ''} a hex`);
const MAP_ROWS = [
  ['Sees', 'Observation', (m) => `${m.vision} hexes`, `${USUAL.vision}`],
  ['Moves', 'Distance Running', (m) => `${m.moves}`, `${USUAL.moves}`],
  ['Walks onto above-land hexes', 'Climbing', (m) => crossing(m.above), 'only with Jetpack'],
  ['Crosses below-land hexes', 'Flying/Gliding', (m) => crossing(m.below), 'only with Jetpack'],
  ['In shadow, seen from fewer hexes', 'Hiding', (m) => (m.hidden ? `${m.hidden} fewer` : 'no'), 'no'],
  ['Undoes hiding', 'Locate Hidden', (m) => (m.finds ? `by ${m.finds}` : 'no'), 'no'],
  ['Collects minerals from', 'Foraging', (m) => (m.collects ? `${m.collects} hex${m.collects > 1 ? 'es' : ''} away` : 'its own hex'), 'its own hex'],
  ['Takes orders when cut off', 'Signaling', (m) => (m.relay ? 'yes' : 'no'), 'only with Relay'],
];
/** What each robot could do on the map, as it stands now: lost sensors and legs count. */
function drawMap() {
  $('map-panel').hidden = systemId !== 'percentile';
  if (systemId !== 'percentile') return;
  const all = battle.robots.map((r) => (r.out ? null : onMap(r)));
  const whole = battle.robots.map((r) => onMap({ spec: r.spec, parts: {} }));
  $('map').innerHTML = `<thead><tr><th></th><th>Skill</th>${battle.robots.map((r) => `<th>${r.spec.name}</th>`).join('')}<th>Any robot of the game today</th></tr></thead><tbody>${MAP_ROWS.map(([text, skill, show, today]) => `<tr><th>${text}</th><td>${skill}</td>${all.map((m, i) => {
    if (!m) return '<td>out</td>';
    const hurt = show(m) !== show(whole[i]);
    return `<td class="${hurt ? 'hurt' : ''}">${show(m)}${hurt ? ` (was ${show(whole[i])})` : ''}</td>`;
  }).join('')}<td>${today}</td></tr>`).join('')}</tbody>`;
}

const manOf = (robot, pilot) => ({ spec: man(robot, pilot), parts: {} });
const PAIRS = {
  ob: ['Attack (OB)', (r, p) => build(man(r, p)).main],
  hull: ['Hull', (r, p) => build(man(r, p)).hull],
  vision: ['Vision', (r, p) => onMap(manOf(r, p)).vision],
  moves: ['Moves', (r, p) => onMap(manOf(r, p)).moves],
};
let pair = 'ob';
/** Every pilot in every robot, for one figure. The pairs of the fight are lit; a click makes another. */
function drawPairs() {
  $('pairs-panel').hidden = systemId !== 'percentile';
  $('pair').innerHTML = choice('pair', Object.entries(PAIRS).map(([k, [text]]) => [k, text]), pair);
  $('pairs').innerHTML = `<thead><tr><th>Pilot</th>${ROBOTS.map((r) => `<th>${r.name}<br>${r.main}</th>`).join('')}</tr></thead><tbody>${PILOTS.map((p, i) => `<tr><th>${p.name}, ${p.role}</th>${ROBOTS.map((r, k) => `<td class="${crews[k] === i ? 'now' : ''}"><button data-do="seat" data-robot-seat="${k}" data-pilot="${i}" aria-label="${p.name} in ${r.name}">${PAIRS[pair][1](k, i)}</button></td>`).join('')}</tr>`).join('')}</tbody>`;
}

const SHOWN = { map: 'On the map', fight: 'In fights', could: 'Could work', none: 'No use', all: 'All' };
let kind = 'map';
/** Rolemaster's skills, those of one kind or all. */
function drawSkills() {
  const n = (k) => (k === 'all' ? SKILLS.length : SKILLS.filter((s) => s.kind === k).length);
  $('kinds').innerHTML = choice('kind', Object.entries(SHOWN).map(([k, text]) => [k, `${text} (${n(k)})`]), kind);
  $('skills').innerHTML = `<thead><tr><th>Skill</th><th>Category</th><th>Stats</th><th>Cost of each rank</th><th>What it does here</th></tr></thead><tbody>${SKILLS.filter((s) => kind === 'all' || s.kind === kind).map((s) => {
    const c = CATEGORIES[s.category];
    return `<tr><th>${s.name}</th><td>${s.category}</td><td>${c.stats.map(cap).join(' ')}</td><td>${c.costs ? c.costs.join(', ') : 'not for a Fighter'}</td><td>${kind === 'all' && s.kind !== 'none' ? `<em>${SHOWN[s.kind]}:</em> ` : ''}${s.does || '–'}</td></tr>`;
  }).join('')}</tbody>`;
}

let firstSeed = 1;
/** Measures the systems, and the crews of the fight too when pilots have changed seats. */
function compare() {
  $('measure').disabled = true;
  $('measured').textContent = 'Fighting…';
  setTimeout(() => {
    const columns = Object.entries(SYSTEMS).map(([id, s]) => [s.name, id]);
    if (swapped()) { columns[0][0] += ', own pilots'; columns.splice(1, 0, ['Percentile, these crews', 'percentile', manned(crews)]); }
    const results = columns.map(([, s, specs]) => measure(s, FIGHTS, firstSeed, specs));
    $('compare').innerHTML = `<thead><tr><th>AI against AI</th>${columns.map(([name]) => `<th>${name}</th>`).join('')}</tr></thead><tbody>${MEASURES.map(([text, key, digits]) => `<tr><th>${text}</th>${results.map((r) => `<td>${showMeasure(r[key], digits)}</td>`).join('')}</tr>`).join('')}</tbody>`;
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
  if (name === 'table') { table = value; drawReference(); return; }
  if (name === 'pair') { pair = value; drawPairs(); return; }
  if (name === 'kind') { kind = value; drawSkills(); return; }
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
  else if (el.dataset.do === 'seat') { seat(Number(el.dataset.robotSeat), Number(el.dataset.pilot)); compare(); }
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
    refresh([]);
  }
});
document.addEventListener('change', (event) => {
  const { seat: robot } = event.target.dataset;
  if (robot !== undefined) { seat(Number(robot), Number(event.target.value)); compare(); document.querySelector(`select[data-seat="${robot}"]`).focus(); return; }
  const name = event.target.dataset.pick;
  if (!name) return;
  set(name, event.target.value);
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
drawSkills();
start();
compare();
const kept = await fetch('data/lab-history.json');
past = kept.ok ? await kept.json() : [];
drawHistory();
