// The page of the models (parts-3d.html): a robot on a turntable whose every part can be from any set, with what it carries, in any condition
// and for any side; and any part, or the whole robot, as a file for a 3D program. The robot is in the address, so it can be sent.

import { BODY_SLOTS, ITEMS, MOUNTS, ATTACHMENTS, WEAPONS, CONDITIONS, PART_IDS, mounts, armorsOf, nameFor, armsIn } from '../combat/robots.js';
import { SETS } from '../combat/sets.js';
import { ROBOTS } from '../combat/suits.js';
import { FACTION_COLOURS, css } from '../game/colours.js';
import { armourOf } from '../game/text.js';
import { can3d } from '../view3d/gl.js';
import { Turntable, partPicture } from '../view3d/portrait.js';
import { save, solidPart, solidRobot } from '../view3d/export.js';

const $ = (id) => document.getElementById(id);
const NAMES = Object.keys(SETS);
const FRAME = 'Frame';
const SIDES = ['Blue', 'Red', 'Green', 'Violet', 'Pink', 'Gold'];

/** What is shown: the set of each part (null: the bare frame), what is on each mount, and how it is seen. */
const state = { makes: { ...ROBOTS[0].makes }, on: {}, slot: 'head', level: 0, side: 0 };
/** A set as it leaves the hangar: all its parts, and its weapon. */
function wear(name) {
  const robot = ROBOTS.find((r) => r.name === name);
  state.makes = robot ? { ...robot.makes } : Object.fromEntries(BODY_SLOTS.map((slot) => [slot, null]));
  state.on = Object.fromEntries((robot?.attachments ?? []).map((a) => [a.on, a.kind]));
}

/** Reads the robot from the address: ?parts=, a set or Frame for each slot, and ?carries=, mount:kind each. */
function read() {
  wear(NAMES[0]);
  const asked = new URLSearchParams(location.search);
  const parts = asked.get('parts')?.split('-');
  if (parts?.length !== BODY_SLOTS.length || !parts.every((p) => p === FRAME || NAMES.includes(p))) return;
  state.makes = Object.fromEntries(BODY_SLOTS.map((slot, i) => [slot, parts[i] === FRAME ? null : parts[i]]));
  state.on = Object.fromEntries((asked.get('carries') ?? '').split('-').map((x) => x.split('.')).filter(([m, kind]) => Object.hasOwn(MOUNTS, m) && Object.hasOwn(ATTACHMENTS, kind ?? '') && mounts(m, kind)));
}
function write() {
  const parts = BODY_SLOTS.map((slot) => state.makes[slot] ?? FRAME).join('-');
  const carries = Object.entries(state.on).map(([m, kind]) => `${m}.${kind}`).join('-');
  history.replaceState(null, '', `?parts=${parts}${carries ? `&carries=${carries}` : ''}${new URLSearchParams(location.search).has('flat') ? '&flat' : ''}`);
}

function robot() {
  const attachments = Object.entries(state.on).map(([on, kind]) => ({ kind, on, bonus: 0 }));
  return { name: nameFor(state.makes), makes: state.makes, attachments, ...armsIn(attachments) };
}
const conditions = () => Object.fromEntries(PART_IDS.map((p) => [p, state.level]));

const pressed = (data, value, text, on, style = '') => `<button data-${data}="${value}" aria-pressed="${on}"${style}>${text}</button>`;
let table = null;

function draw() {
  const spec = robot();
  $('name').textContent = spec.name;
  $('armour').textContent = `${armourOf({ armor: armorsOf(state.makes) })} armor`;
  table?.show(spec, conditions(), { side: state.side });
  const all = (name) => BODY_SLOTS.every((slot) => (state.makes[slot] ?? FRAME) === name);
  $('sets').innerHTML = [...NAMES, FRAME].map((name) => pressed('set', name, name === FRAME ? 'Bare frame' : name, all(name))).join('');
  $('slots').innerHTML = BODY_SLOTS.map((slot) => pressed('slot', slot, ITEMS[slot].name, slot === state.slot)).join('');
  const colour = FACTION_COLOURS[state.side];
  $('shelf').innerHTML = [...NAMES, null].map((make) => `<button data-make="${make ?? FRAME}" aria-pressed="${state.makes[state.slot] === make}" title="${make ? `${SETS[make].armor} armor` : 'Nothing on the frame'}">
    ${can3d() ? `<img src="${partPicture(make, state.slot, { colour })}" alt="">` : ''}${make ?? 'Bare frame'}<small>${make ? SETS[make].parts[state.slot] : ''}</small></button>`).join('');
  $('mounts').innerHTML = Object.entries(MOUNTS).map(([m, { name, size }]) => `<label title="It takes a ${size} attachment">${name}<select data-mount="${m}"><option value="">nothing</option>${Object.entries(ATTACHMENTS).filter(([kind]) => mounts(m, kind)).map(([kind, a]) => `<option value="${kind}" ${state.on[m] === kind ? 'selected' : ''}>${a.name}${kind in WEAPONS ? ' (weapon)' : ''}</option>`).join('')}</select></label>`).join('');
  $('levels').innerHTML = CONDITIONS.map((text, level) => pressed('level', level, text, level === state.level)).join('');
  $('colours').innerHTML = FACTION_COLOURS.map((c, side) => pressed('side', side, SIDES[side] ?? side, side === state.side, ` style="border-left: 6px solid ${css(c)}"`)).join('');
  $('save-part').textContent = `Save this part (.glb): ${state.makes[state.slot] ?? 'bare frame'}, ${ITEMS[state.slot].name.toLowerCase()}`;
}

const change = () => { write(); draw(); };
/** Presses the button again that was pressed, once it is drawn anew, for the keyboard. */
const refocus = (key, value) => document.querySelector(`[data-${key}="${value}"]`)?.focus({ preventScroll: true });

document.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  const [[key, value] = []] = Object.entries(b.dataset);
  if (key === 'set') wear(value);
  else if (key === 'slot') state.slot = value;
  else if (key === 'make') state.makes = { ...state.makes, [state.slot]: value === FRAME ? null : value };
  else if (key === 'level' || key === 'side') state[key] = Number(value);
  else return;
  change();
  refocus(key, value);
});
document.addEventListener('change', (event) => {
  const { mount } = event.target.dataset;
  if (!mount) return;
  const { [mount]: gone, ...rest } = state.on;
  state.on = event.target.value ? { ...rest, [mount]: event.target.value } : rest;
  change();
  refocus('mount', mount);
});
const any = (list) => list[Math.floor(Math.random() * list.length)];
$('random').addEventListener('click', () => {
  state.makes = Object.fromEntries(BODY_SLOTS.map((slot) => [slot, any(NAMES)]));
  // Something on about half of its mounts, a weapon on one.
  const fits = (m, weapon) => Object.keys(ATTACHMENTS).filter((kind) => mounts(m, kind) && (!weapon || (kind in WEAPONS && kind !== 'shield')));
  const armed = any(['onBack', 'onArmR']);
  state.on = Object.fromEntries(Object.keys(MOUNTS).filter((m) => m === armed || Math.random() < 0.4).map((m) => [m, any(fits(m, m === armed))]));
  change();
});
$('save-robot').addEventListener('click', () => save(solidRobot(robot(), conditions(), FACTION_COLOURS[state.side]), robot().name));
$('save-part').addEventListener('click', () => save(solidPart(state.makes[state.slot], state.slot, FACTION_COLOURS[state.side]), `${state.makes[state.slot] ?? FRAME} ${ITEMS[state.slot].name}`));

read();
if (can3d()) table = new Turntable($('robot'), { spin: 0.5, onPart: ({ slot }) => { state.slot = slot; draw(); } });
else $('robot').replaceWith(Object.assign(document.createElement('p'), { className: 'note', textContent: 'This browser cannot draw in 3D (it needs WebGL 2).' }));
draw();
