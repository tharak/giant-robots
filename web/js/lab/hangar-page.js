// The hangar's page (hangar.html): the rolled start, the three frames to equip and seat, and the way to
// the fight in the combat lab. The start and the loadout are in the address, so a link keeps both.

import { ROBOTS, ITEMS, WEAPONS } from './robots.js';
import { STATS, GIFT_STAT, GIFT_SKILL, statBonus, build, percentile, onMap } from './percentile.js';
import { createBattle } from './battle.js';
import { rollStart, bare, autoEquip, put, pack, unpack, assemble, match, chances, partName, levelOf } from './hangar.js';
import { wireframe } from './wireframe.js';

const $ = (id) => document.getElementById(id);
const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
const FIGHTS = 200;
const asked = new URLSearchParams(location.search);

let seed;
let level = levelOf(asked.get('level'));
let start;
let loadout;

function open(number, squad = null) {
  seed = Math.max(1, Math.min(999999, Math.floor(Number(number)) || 1));
  $('start').value = seed;
  start = rollStart(seed, level);
  loadout = unpack(squad, start.player) ?? bare();
  draw();
}

/** The number of the frame that uses this pilot or part, or -1. */
const userOf = (slot, what) => loadout.findIndex((o) => (slot === 'pilot' ? o.pilot : o.parts[slot]) === what);
const frameName = (i) => ROBOTS[start.player.frames[i]].name;

/** The menu of a slot of frame `i`: what fits it, the best first. A weapon says the attack it would give this pilot. */
function menu(i, slot) {
  const { pilots, parts } = start.player;
  const here = slot === 'pilot' ? loadout[i].pilot : loadout[i].parts[slot];
  const options = slot === 'pilot'
    ? pilots.map((p, n) => ({ n, text: `${p.name}, ${p.role}` }))
    : parts.map((p, n) => ({ n, p })).filter(({ p }) => p.slot === slot).sort((a, b) => b.p.bonus - a.p.bonus).map(({ n, p }) => {
      if (slot !== 'weapon' || loadout[i].pilot === null) return { n, text: partName(p) };
      const spec = assemble(start.player, loadout.map((o, k) => (k === i ? { ...o, parts: { ...o.parts, weapon: n } } : o)), i);
      return { n, text: `${partName(p)}: OB ${build(spec).main + spec.items.weapon + spec.items.arm}, hits ×${WEAPONS[p.kind].hits}` };
    });
  const label = slot === 'pilot' ? 'Pilot' : ITEMS[slot].name;
  return `<label class="slot" title="${slot === 'pilot' ? 'Every skill is theirs' : ITEMS[slot].does}"><span>${label}</span><select data-frame="${i}" data-slot="${slot}">
    <option value="">${options.length ? '–' : 'none rolled'}</option>${options.map(({ n, text }) => {
    const user = userOf(slot, n);
    return `<option value="${n}" ${n === here ? 'selected' : ''}>${text}${user >= 0 && user !== i ? ` (on ${frameName(user)})` : ''}</option>`;
  }).join('')}</select></label>`;
}

function figures(i) {
  if (loadout[i].pilot === null) return '<p class="note">It needs a pilot.</p>';
  const spec = assemble(start.player, loadout, i);
  const { robots } = createBattle('percentile', 1, [spec, { ...spec, side: 1 }]);
  const [r] = robots;
  const map = onMap({ spec, parts: {} });
  const rows = [...percentile.figures(null, r), ['Hull', r.build.hull], ['Moves', map.moves], ['Sees, detects', `${map.vision}, ${map.detects} hexes`]];
  const does = { OB: 'Offence (OB)', DB: 'Defence (DB)' };
  return `<dl class="figures">${rows.map(([k, v]) => `<dt>${does[k] ?? k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

function draw() {
  const { frames, pilots, parts } = start.player;
  const squad = pack(loadout);
  history.replaceState(null, '', `?start=${seed}&level=${level}&squad=${squad}`);
  $('frames').innerHTML = frames.map((n, i) => {
    const frame = ROBOTS[n];
    const held = (slot) => (loadout[i].parts[slot] === null ? null : parts[loadout[i].parts[slot]].kind);
    return `<article class="frame" data-frame="${i}"><h2>${frame.name}<span>${frame.armor} armor</span></h2>
      ${wireframe({ ...frame, main: held('weapon'), off: held('off') })}
      ${['pilot', ...Object.keys(ITEMS)].map((slot) => menu(i, slot)).join('')}${figures(i)}</article>`;
  }).join('');
  // Parts of the frame with no item on them are grey.
  frames.forEach((_, i) => Object.entries(ITEMS).forEach(([slot, item]) => {
    if (loadout[i].parts[slot] === null) for (const p of item.parts) document.querySelector(`.frame[data-frame="${i}"] [data-part="${p}"]`).classList.add('empty');
  }));
  const spare = parts.filter((p, n) => userOf(p.slot, n) < 0).sort((a, b) => b.bonus - a.bonus);
  $('spares').innerHTML = spare.map((p) => `<li title="${ITEMS[p.slot].does}">${partName(p)}</li>`).join('') || '<li>None</li>';
  $('pilots').innerHTML = `<thead><tr><th>Pilot</th><th>Profession</th>${Object.values(STATS).map((s) => `<th title="${s.does}">${s.name}</th>`).join('')}<th>Born with</th><th>Weapons, best first</th></tr></thead><tbody>${pilots.map((p) => `<tr><th>${p.name}</th><td>${p.profession}</td>${Object.keys(STATS).map((s) => {
    const b = statBonus({ stats: p.stats, pilot: p }, s);
    const born = p.gifts.stats.includes(s);
    const n = p.rolls[s];
    return `<td title="${n} rolls when made${born ? `, born with +${GIFT_STAT}` : ''}" class="${b > 0 ? 'high' : b < 0 ? 'low' : ''}">${p.stats[s]}${b ? ` (${signed(b)})` : ''}${born ? ' ★' : ''} <small>of ${p.potential[s]}</small></td>`;
  }).join('')}<td>${p.gifts.skills.map((s) => `${s} +${GIFT_SKILL}`).join(', ')}</td><td>${Object.keys(p.weapons).join(', ')}</td></tr>`).join('')}</tbody>`;
  const against = start.enemy.frames.map((n) => ROBOTS[n].name).join(', ');
  const ready = loadout.every((o) => o.pilot !== null);
  $('fight').disabled = !ready;
  $('odds').innerHTML = ready
    ? `<strong>${Math.round(100 * chances(match(start, loadout), FIGHTS))}%</strong> of ${FIGHTS} fights won, AI against AI. The enemy has ${against}, rolled the same way.`
    : `Seat a pilot in each frame to fight. The enemy has ${against}, rolled the same way.`;
}

document.addEventListener('change', (event) => {
  const { frame, slot } = event.target.dataset;
  if (event.target.id === 'start') { open(event.target.value); return; }
  if (event.target.id === 'level') {
    level = levelOf(event.target.value);
    $('level').value = level;
    open(seed, pack(loadout));
    return;
  }
  if (slot === undefined) return;
  loadout = put(loadout, Number(frame), slot, event.target.value === '' ? null : Number(event.target.value));
  draw();
  document.querySelector(`[data-frame="${frame}"][data-slot="${slot}"]`).focus();
});
$('fresh').addEventListener('click', () => open(1 + Math.floor(Math.random() * 999999)));
$('auto').addEventListener('click', () => { loadout = autoEquip(start.player); draw(); });
$('clear').addEventListener('click', () => { loadout = bare(); draw(); });
$('fight').addEventListener('click', () => { location.href = `stat-lab.html?start=${seed}&level=${level}&squad=${pack(loadout)}`; });

$('level').value = level;
open(asked.get('start') ?? 1 + Math.floor(Math.random() * 999999), asked.get('squad'));
