// The combat lab's page (stat-lab.html): two robots in 3D, the orders of the robot whose turn it is, the
// log, the critical tables, what the robots can do, the list of skills, and the measures of the rules, now and over time.

import { PARTS, CONDITIONS, weaponOf } from '../combat/robots.js';
import { ROBOTS, TEST_PILOTS, duel } from '../combat/suits.js';
import { CRITICALS, SEVERITIES, parseCell, describe } from '../combat/criticals.js';
import { CATEGORIES, SKILLS, SPRINT } from '../combat/skills.js';
import { percentile, reachOf, noticing, hiding } from '../combat/percentile.js';
import { AWARE } from '../sim/vision.js';
import { createBattle, current, act, actAi, measure } from './battle.js';
import { MEASURES, showMeasure } from './measures.js';
import { wireframe, paint } from '../combat/wireframe.js';
import { can3d } from '../view3d/gl.js';
import { Turntable } from '../view3d/portrait.js';
import { WEAR } from '../models/paints.js';
import { css } from '../game/colours.js';

const $ = (id) => document.getElementById(id);
const percent = (x) => `${Math.round(100 * x)}%`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const SIDES = ['Blue', 'Red'];
const FIGHTS = 200;
const PAUSE = 750;

const asked = new URLSearchParams(location.search);
let battle;
/** The numbers of the two robots: Blue's and Red's. */
let fighters = asked.get('fight')?.split('-').map(Number) ?? [];
if (fighters.length !== 2 || fighters[0] === fighters[1] || fighters.some((n) => !ROBOTS[n])) fighters = [0, 3];
/** The pilot of both robots, one of TEST_PILOTS. */
let pilotId = Object.hasOwn(TEST_PILOTS, asked.get('pilot') ?? '') ? asked.get('pilot') : 'sharp';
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
  history.replaceState(null, '', `?seed=${seed}&fight=${fighters.join('-')}${pilotId === 'sharp' ? '' : `&pilot=${pilotId}`}`);
  battle = createBattle(seed, duel(...fighters, TEST_PILOTS[pilotId]));
  order = {};
  struck = null;
  fast = false;
  drawFrames();
  drawPairs();
  refresh([]);
}

/** Puts the robot of number `robot` on `side`; if the other side has it, they change places. The fight starts over. */
function field(side, robot) {
  if (fighters[1 - side] === robot) fighters[1 - side] = fighters[side];
  fighters[side] = robot;
  start();
}

/** The robot's build: what it spent, then its stats and skills. */
function sheet(spec) {
  const { budget, groups } = percentile.sheet(spec);
  return `<p class="budget">${budget}.</p><dl class="stats">${groups.map((g) => `<dt class="ring" title="${g.does ?? ''}">${g.name}</dt><dd></dd>`
    + g.rows.map(([name, value, does]) => `<dt title="${does}">${name}</dt><dd>${value}</dd>`).join('')).join('')}</dl>`;
}

/** The turntables of Blue's robot and of Red's, which half face each other; none where there is no 3D. */
const tables = can3d() ? [0.5, -0.5].map((yaw) => new Turntable(Object.assign(document.createElement('canvas'), { className: 'wire' }), { yaw: -yaw })) : null;

function drawFrames() {
  $('frames').innerHTML = battle.robots.map((r) => `
    <article class="robot" data-robot="${r.id}" data-side="${r.spec.side}">
      <h2><select class="field-robot" data-side="${r.spec.side}" aria-label="${SIDES[r.spec.side]}'s robot">${ROBOTS.map((o, i) => `<option value="${i}" ${fighters[r.spec.side] === i ? 'selected' : ''}>${o.name}</option>`).join('')}</select><span>${r.spec.role}</span></h2>
      <div class="kit"></div>
      <div class="shown">${can3d() ? '' : wireframe(r.spec)}</div>
      <div class="bar"><i></i></div>
      <div class="line"><span class="health"></span><span class="figures"></span></div>
      <div class="state"></div>
      <details><summary>Stats and skills</summary>${sheet(r.spec)}</details>
    </article>`).join('');
  if (tables) for (const r of battle.robots) document.querySelector(`[data-robot="${r.id}"] .shown`).append(tables[r.spec.side].canvas);
  // The cards open together, to compare the robots.
  const all = [...document.querySelectorAll('.robot details')];
  for (const d of all) d.addEventListener('toggle', () => all.forEach((o) => { if (o.open !== d.open) o.open = d.open; }));
}

const FATES = { safe: 'ejected', hurt: 'got out hurt', lost: 'was lost' };

/** Shows the battle again. `events`: what has just happened, to flash. */
function refresh(events) {
  const actor = current(battle);
  if (actor && commanded(actor) && !fast) fixOrder(actor);
  for (const e of events) if (e.critical) { struck = e.critical; table = e.critical.type; }
  for (const r of battle.robots) {
    const card = document.querySelector(`[data-robot="${r.id}"]`);
    const mine = actor && commanded(actor);
    const { left, most, label } = percentile.health(r);
    if (tables) tables[r.spec.side].show(r.spec, r.parts, { side: r.spec.side });
    else paint(card.querySelector('.wire'), r);
    card.classList.toggle('acting', actor === r);
    card.classList.toggle('foe', Boolean(mine && !r.out && r.spec.side !== actor.spec.side));
    card.classList.toggle('target', Boolean(mine && order.target === r.id));
    card.classList.toggle('out', Boolean(r.out));
    card.dataset.out = { breach: 'REACTOR BREACH', pilot: 'PILOT KNOCKED OUT' }[r.out] ?? 'OUT';
    card.querySelector('.kit').textContent = [weaponOf(r).name, r.spec.off === 'shield' ? 'shield' : '', `${r.spec.armor.chest} armor`].filter(Boolean).join(', ');
    const bar = card.querySelector('.bar i');
    const share = left / most;
    bar.style.width = percent(share);
    bar.style.background = `var(--l${share > 0.66 ? 0 : share > 0.4 ? 1 : share > 0.2 ? 2 : 3})`;
    card.querySelector('.health').textContent = `${label} ${left}/${most}`;
    card.querySelector('.figures').textContent = r.out ? '' : percentile.figures(battle, r).map(([k, v]) => `${k} ${v}`).join(' · ');
    card.querySelector('.state').textContent = r.out ? (r.fate ? `Its pilot ${FATES[r.fate]}` : '') : percentile.status(r).join(', ');
    for (const g of card.querySelectorAll('.part')) {
      g.classList.remove('struck');
    }
  }
  document.body.getBoundingClientRect(); // so the flash starts over on a part struck twice running
  for (const e of events) if (e.part) {
    if (tables) tables[battle.robots[e.target].spec.side].flash(e.part);
    else document.querySelector(`[data-robot="${e.target}"] [data-part="${e.part}"]`).classList.add('struck');
  }
  drawOrders(actor);
  drawLog();
  drawReference();
  drawDoes();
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
  order = { target: order.target, parry: order.parry ?? 0 };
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
  const odds = percentile.odds(battle, actor, order);
  const pick = (name, options, picked) => `<select data-pick="${name}">${options.map(([v, text]) => `<option value="${v}" ${String(v) === String(picked) ? 'selected' : ''}>${text}</option>`).join('')}</select>`;
  let fields = `<label class="field">Target ${pick('target', foes.map((t) => [t.id, t.spec.name]), order.target)}</label>`;
  fields += `<div class="field"><span>Parry</span>${choice('parry', [[0, 'None'], [20, '20'], [40, '40']], order.parry)}</div>`;
  const more = `${percent(odds.critical)} for a critical`;
  box.innerHTML = `${title}${fields}<p class="odds"><strong>${percent(odds.hit)}</strong> to hit, ${more}<small>${cap(weaponOf(actor).name)}: ${odds.note}</small></p>
    <div class="buttons"><button class="go" data-do="attack">Attack</button><button data-do="guard">Full parry</button><button data-do="ai">AI plays this turn</button><button data-do="finish">Finish the fight</button></div>`;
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
  const rows = CRITICALS[table].map((row, i) => `<tr><th>${row.from === row.to ? row.from : `${row.from}–${row.to}`}</th><th>${cap(PARTS[row.part].name)}</th>${row.cells.map((cell, k) => {
    const e = parseCell(cell);
    const now = struck && struck.type === table && struck.row === i && struck.column === k;
    const words = [e.w ? CONDITION_STEPS[e.w] : '', ...describe(e)].filter(Boolean).join(', ');
    return `<td class="${now ? 'now' : ''}">${words || 'nothing'}</td>`;
  }).join('')}</tr>`).join('');
  box.innerHTML = `<div class="head"><h2>Critical tables</h2>${choice('table', Object.keys(CRITICALS).map((t) => [t, cap(t)]), table)}</div>
    <p class="note">The attack gives the column, a second d100 the row. The last critical is lit. Wounds are steps along the colours of a part: yellow, orange, red, dark.</p>
    <div class="scroll"><table><thead><tr><th>d100</th><th>Part</th>${[...SEVERITIES].map((s) => `<th>${s}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
const CONDITION_STEPS = ['', '1 wound', '2 wounds', '3 wounds', 'part destroyed'];

const crossing = (cost, chance) => `${percent(chance)}, ${cost} move${cost > 1 ? 's' : ''} a hex`;
const yes = (x) => (x ? 'yes' : 'no');
/** What a pilot is at home in (combat/skills.js explore `covers`), as the ground it can hide in. */
const COVERS = { climb: 'asteroids and mountains', swim: 'water and nebulae', stalk: 'forest' };
/** What a robot's skills come to: [what it is, its skills, how it shows]. */
const DOES = [
  ['Moves a round', 'Distance Running', (m) => `${m.moves}`],
  [`Sprints ${SPRINT} hexes further`, 'Sprinting', (m) => percent(m.odds.sprint)],
  ['Climbs asteroids and mountains', 'Climbing, Scaling', (m) => crossing(m.costs.above, m.odds.above)],
  ['Leaps over open space', 'Flying/Gliding, Jumping', (m) => crossing(m.costs.below, m.odds.below)],
  ['Swims', 'Swimming, Flying/Gliding', (m) => crossing(m.costs.water, m.odds.water)],
  ['A hex of forest costs', 'Stalking', (m) => `${m.costs.forest} move${m.costs.forest > 1 ? 's' : ''}`],
  ['Goes through a nebula in heavy armor', 'Swimming', (m) => yes(m.swims)],
  ['Hides, where it can, a round', 'Hiding', (m) => percent(m.hides)],
  ['Can hide in', 'Climbing, Swimming, Stalking', (m) => Object.entries(COVERS).filter(([k]) => m.covers[k]).map(([, name]) => name).join(', ') || 'nothing'],
  [`Finds an enemy hiding within ${AWARE} hexes, a round`, 'Observation, Locate Hidden', (m) => percent(m.notices)],
  ['Collects minerals from', 'Foraging', (m) => `${1 + m.collects} hex${m.collects ? 'es' : ''} away`],
  ['Energy it uses a round, and stores', 'Survival', (m) => `${m.uses} of ${m.store}`],
  ['A relay sends energy further', 'Signaling', (m) => `${m.signals}`],
];
const does = (r) => ({ ...reachOf(r), notices: noticing(r), hides: hiding(r) });
/** What each robot's skills let it do, as it stands now: lost sensors and legs count. */
function drawDoes() {
  const all = battle.robots.map((r) => (r.out ? null : does(r)));
  const whole = battle.robots.map((r) => does({ spec: r.spec, parts: {} }));
  $('does').innerHTML = `<thead><tr><th></th><th>Skill</th>${battle.robots.map((r) => `<th>${r.spec.name}</th>`).join('')}</tr></thead><tbody>${DOES.map(([text, skill, show]) => `<tr><th>${text}</th><td>${skill}</td>${all.map((m, i) => {
    if (!m) return '<td>out</td>';
    const hurt = show(m) !== show(whole[i]);
    return `<td class="${hurt ? 'hurt' : ''}">${show(m)}${hurt ? ` (was ${show(whole[i])})` : ''}</td>`;
  }).join('')}</tr>`).join('')}</tbody>`;
}

let measured = null;
/** How often each robot beats each other. The robots of the fight are lit; a click picks two others. */
function drawPairs() {
  if (!measured) return;
  const { wins, robots } = measured;
  $('pairs').innerHTML = `<thead><tr><th>Wins</th>${ROBOTS.map((r) => `<th>against ${r.name}</th>`).join('')}<th>In all</th></tr></thead><tbody>${ROBOTS.map((r, i) => `<tr><th>${r.name}, ${r.main}, ${r.armor.chest} armor</th>${wins[i].map((x, k) => (x === null ? '<td></td>' : `<td class="${fighters[0] === i && fighters[1] === k ? 'now' : ''}"><button data-do="fight" data-pair="${i}-${k}" aria-label="${r.name} against ${ROBOTS[k].name}: ${percent(x)}">${percent(x)}</button></td>`)).join('')}<th>${percent(robots[i])}</th></tr>`).join('')}</tbody>`;
}

const SHOWN = { used: 'In use', could: 'Could work', none: 'No use', all: 'All' };
let kind = 'used';
/** Rolemaster's skills, those of one kind or all. */
function drawSkills() {
  const n = (k) => (k === 'all' ? SKILLS.length : SKILLS.filter((s) => s.kind === k).length);
  $('kinds').innerHTML = choice('kind', Object.entries(SHOWN).map(([k, text]) => [k, `${text} (${n(k)})`]), kind);
  $('skills').innerHTML = `<thead><tr><th>Skill</th><th>Category</th><th>Stats</th><th>What it does here</th></tr></thead><tbody>${SKILLS.filter((s) => kind === 'all' || s.kind === kind).map((s) => {
    const c = CATEGORIES[s.category];
    return `<tr><th>${s.name}</th><td>${s.category}</td><td>${c.stats.map(cap).join(' ')}</td><td>${kind === 'all' && s.kind !== 'none' ? `<em>${SHOWN[s.kind]}:</em> ` : ''}${s.does || '–'}</td></tr>`;
  }).join('')}</tbody>`;
}

let firstSeed = 1;
/** Fights every two robots. */
function compare() {
  $('measure').disabled = true;
  $('measured').textContent = 'Fighting…';
  setTimeout(() => {
    measured = measure(FIGHTS, firstSeed, TEST_PILOTS[pilotId]);
    $('compare').innerHTML = `<tbody>${rowsOf([measured])}</tbody>`;
    $('measured').textContent = `${FIGHTS} fights of every two robots, seeds ${firstSeed} to ${firstSeed + FIGHTS - 1}, changing sides, with the pilot who is ${TEST_PILOTS[pilotId].label}.`;
    firstSeed += FIGHTS;
    $('measure').disabled = false;
    drawPairs();
  }, 30);
}
/** The measures of `results`, a row each, but those none of them has. */
const rowsOf = (results) => MEASURES.filter(([, key]) => results.some((r) => (r[key] ?? null) !== null))
  .map(([text, key, digits]) => `<tr><th>${text}</th>${results.map((r) => `<td>${showMeasure(r[key], digits)}</td>`).join('')}</tr>`).join('');

let past = [];
/** The measures over the versions kept in data/lab-history.json. */
function drawHistory() {
  $('history').innerHTML = past.length === 0 ? '' : `<thead><tr><th></th>${past.map((e) => `<th>${e.date}<br>${e.note}</th>`).join('')}</tr></thead><tbody>${rowsOf(past.map((e) => e.results))}</tbody>`;
}

const play = (o) => refresh(act(battle, o));

function set(name, value) {
  if (name === 'table') { table = value; drawReference(); return; }
  if (name === 'kind') { kind = value; drawSkills(); return; }
  order[name] = name === 'target' || name === 'parry' ? Number(value) : value;
  refresh([]);
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-do], [data-set], .robot.foe .part, .robot.foe .wire');
  if (!el) return;
  if (el.dataset.set) {
    const { set: name, value } = el.dataset;
    set(name, value);
    document.querySelector(`[data-set="${name}"][data-value="${value}"]`)?.focus();
    return;
  }
  if (el.dataset.do === 'attack') play(order);
  else if (el.dataset.do === 'guard') play({ guard: true });
  else if (el.dataset.do === 'fight') { fighters = el.dataset.pair.split('-').map(Number); start(); scrollTo({ top: 0 }); }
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
  const { side } = event.target.dataset;
  if (event.target.matches('.field-robot')) { field(Number(side), Number(event.target.value)); document.querySelector(`.field-robot[data-side="${side}"]`).focus(); return; }
  const name = event.target.dataset.pick;
  if (!name) return;
  set(name, event.target.value);
  document.querySelector(`[data-pick="${name}"]`)?.focus();
});

$('pilot').innerHTML = Object.entries(TEST_PILOTS).map(([id, p]) => `<option value="${id}" ${id === pilotId ? 'selected' : ''}>${p.label}</option>`).join('');
$('pilot').addEventListener('change', () => { pilotId = $('pilot').value; firstSeed = 1; start(); compare(); });
$('restart').addEventListener('click', start);
$('seed').addEventListener('change', start);
$('fresh').addEventListener('click', () => { $('seed').value = 1 + Math.floor(Math.random() * 999999); start(); });
$('command').addEventListener('change', () => { clearTimeout(timer); refresh([]); });
$('measure').addEventListener('click', compare);
// In 3D a part that is intact has its set's own colours.
if (tables) $('key').innerHTML = CONDITIONS.map((c, i) => (i === 0 ? '<span>Intact: the colours of its set</span>' : `<span><i style="color: ${css(WEAR[i].tint)}; background: ${css(WEAR[i].tint)}"></i>${cap(c)}</span>`)).join('');
else $('key').innerHTML = CONDITIONS.map((c, i) => `<span><i style="color: var(--l${i})${i === 4 ? '; border-style: dashed' : ''}"></i>${cap(c)}</span>`).join('');
if (asked.get('seed')) $('seed').value = asked.get('seed');
drawSkills();
start();
compare();
const kept = await fetch('data/lab-history.json');
past = kept.ok ? await kept.json() : [];
drawHistory();
