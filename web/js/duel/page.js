// The duel's page (duel.html): one robot against another, as real as a browser can show them. The rules are the game's (bout.js); this
// file shows each turn of them, moves the camera and takes the player's orders.

import * as T from '../vendor/three.js';
import { percentile } from '../combat/percentile.js';
import { PARTS, CONDITIONS } from '../combat/robots.js';
import { current, act, actAi } from '../lab/battle.js';
import { can3d } from '../view3d/gl.js';
import { Studio, QUALITY, pictures } from './studio.js';
import { readMech, unpacked } from './mech-file.js';
import { Mech } from './mech.js';
import { Fighter, MOVES } from './fighter.js';
import { BEHIND, FACE, aimedMove, strike } from './moves.js';
import { Effects, Rockets } from './effects.js';
import { LIVERIES } from './paint.js';
import { NAMES, ORDERS, PARRIED, answer, armed, blowFor, force, newBout, orderOf, scenes } from './bout.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const FILES = 'assets/duel/';
/** How far each robot stands from the middle, in metres. */
const APART = 6.2;
const asked = new URLSearchParams(location.search);
const wait = (ms) => new Promise((done) => { waits.push({ left: ms / 1000, done }); });
const waits = []; // told by the duel's own clock, which slows down with it

let studio, effects, file, maps;
let sides = []; // { mech, fighter, rockets }
let bout = null;
let busy = false; // something is being shown
let auto = asked.has('watch');
let blows = 0;
let turn = 0; // which duel this is: what a former one still had to show is dropped

// ---- The camera ----

const view = { yaw: 0, tilt: 0, far: 1, near: 0, focus: new T.Vector3(0, 5, 0), lean: new T.Vector3(), shake: 0, turned: false, shot: null };
let speed = 1; // of time
let slow = 0; // how long it stays slow, in real seconds

const tall = () => innerWidth < innerHeight;
/** Where the camera is of itself: from the side on a wide screen, over your robot's shoulder on a tall one. */
function resetView() {
  Object.assign(view, tall() ? { yaw: -1.12, tilt: 0.1 } : { yaw: -0.36, tilt: 0.02 }, { far: 1, turned: false });
}

const [eye, look, scratch] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
function placeCamera(dt, clock) {
  const { camera } = studio;
  camera.fov = tall() ? 46 : 30;
  const lens = Math.tan((camera.fov * Math.PI) / 360);
  const yaw = view.yaw + (view.turned ? 0 : Math.sin(clock * 0.09) * 0.07);
  // Far enough for both, however it is turned, and for their horns.
  const half = Math.abs(Math.cos(yaw)) * (APART + 1.6) + 2.7;
  const far = Math.max(half / (lens * camera.aspect), 7.9 / lens) * view.far + Math.abs(Math.sin(yaw)) * APART * 0.9;
  const ease = 1 - Math.exp(-dt * 3.2);
  const s = view.shot;
  view.near += ((s ? s.near : 0) - view.near) * ease;
  view.lean.lerp(s ? s.at : scratch.set(0, 0, 0), ease);
  look.set(0, tall() ? 4.0 : 4.5, 0).add(view.lean);
  const d = far * (1 - view.near);
  eye.set(Math.sin(yaw) * Math.cos(view.tilt), Math.sin(view.tilt), Math.cos(yaw) * Math.cos(view.tilt)).multiplyScalar(d).add(look);
  eye.y = Math.max(0.55, eye.y - 1.6 * (1 - Math.min(1, view.tilt * 3)));
  if (view.shake > 0.001) {
    const k = view.shake * d * 0.008;
    for (const [v, seed] of [[eye, 0], [look, 9]]) v.add(scratch.set(Math.sin(clock * 71 + seed), Math.sin(clock * 83 + seed * 2), Math.sin(clock * 67 + seed * 3)).multiplyScalar(k));
    view.shake *= Math.exp(-dt * 6.5);
  }
  camera.position.copy(eye);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
}

/** Drag to go round, the wheel or two fingers to come nearer, twice to go back. */
function steer(canvas) {
  const held = new Map();
  let wide = 0;
  const spread = () => { const [a, b] = [...held.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); if (held.size === 2) wide = spread(); });
  canvas.addEventListener('pointermove', (e) => {
    const p = held.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    Object.assign(p, { x: e.clientX, y: e.clientY });
    if (held.size === 1) {
      view.yaw -= dx * 0.006;
      view.tilt = Math.min(1.2, Math.max(-0.02, view.tilt + dy * 0.004));
      view.turned = true;
    } else if (held.size === 2) {
      const now = spread();
      zoom(wide / Math.max(1, now));
      wide = now;
    }
  });
  for (const over of ['pointerup', 'pointercancel']) canvas.addEventListener(over, (e) => { held.delete(e.pointerId); if (held.size === 2) wide = spread(); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  canvas.addEventListener('dblclick', resetView);
}
const zoom = (by) => { view.far = Math.min(1.6, Math.max(0.3, view.far * by)); };

// ---- What is shown of a turn ----

const spot = (side, limb, at) => sides[side].mech.joints[limb].localToWorld(new T.Vector3(...at));

/** Where on the robot of `side` the blow `b` lands, as that robot will stand then. */
function whereOn(side, b, stance) {
  const { mech, fighter } = sides[side];
  if (stance) strike(mech.joints, stance);
  mech.root.updateMatrixWorld(true);
  const at = spot(side, b.limb, b.at);
  if (stance) fighter.settle();
  return at;
}

/** Shows what the plates that came off do, and marks the limbs hurt. */
function showHurt(side, way, at) {
  const r = bout.robots[side];
  const { mech } = sides[side];
  for (const p of mech.hurt(r.parts, at)) effects.scrap(p, way, 6);
  if (!armed(r) && mech.joints.maul.visible) {
    for (const p of mech.plates.filter((x) => x.limb === 'maul' && !x.painted)) effects.scrap(p.mesh, way, 3); // whole, handle and all
    mech.joints.maul.visible = false;
  }
}

function step(side) {
  const { fighter } = sides[side];
  for (const foot of ['L', 'R']) {
    const at = fighter.sole(foot, new T.Vector3());
    // The foot that has just come down is the one ahead of where it was; both raise some dust.
    effects.dust(at, foot === 'L' ? 1 : 0.4);
  }
  view.shake = Math.max(view.shake, 0.16);
}

/** The blow of `scene`, from the first step to the last. */
function strikes(scene) {
  const [by, on] = [scene.robot, scene.foe];
  const [a, t] = [sides[by], sides[on]];
  const parried = scene.came === 'parried';
  const missed = scene.came === 'missed';
  const hard = force(scene);
  const last = bout.robots[on].out !== null;
  return new Promise((done) => {
    const ram = !a.mech.joints.maul.visible;
    const b = parried ? PARRIED : blowFor(scene, blows++);
    let move = ram ? MOVES.charge : MOVES[b.move];
    const at = whereOn(on, b, parried ? BEHIND : null);
    if (!ram) {
      const local = a.mech.root.worldToLocal(at.clone());
      move = aimedMove(a.mech.joints, move, local.toArray(), b.way, missed ? 1.5 : 0);
      a.fighter.settle();
    }
    const reply = answer(scene);
    const early = MOVES[reply].early ?? 0;
    if (early) after(move.lands - early, () => t.fighter.play(MOVES[reply], { step: () => step(on) }));
    view.shot = { at: new T.Vector3(t.mech.root.position.x * 0.16, 0.2, 0), near: 0.03 + 0.07 * hard };
    a.fighter.play(move, {
      step: () => step(by),
      lands: () => {
        const met = ram ? at : a.mech.joints.maul.localToWorld(new T.Vector3(...FACE));
        const way = new T.Vector3(...b.way).transformDirection(a.mech.root.matrixWorld);
        refresh();
        if (missed) {
          if (met.y < 1.5) effects.dust(met, 1.5);
          return;
        }
        const back = way.clone().negate().add(new T.Vector3(0, 0.5, 0)).normalize();
        effects.burst(met, back, Math.round(60 + 260 * hard), 9 + 16 * hard, 1.1);
        for (let i = 0; i < 3 + 9 * hard; i++) effects.puff(met, new T.Vector3((Math.random() - 0.5) * 5, Math.random() * 2, (Math.random() - 0.5) * 5), { alpha: 0.28, size: [0.3, 1.5 + hard], life: 1.1 });
        studio.spark.position.copy(met).addScaledVector(way, -0.8);
        studio.spark.intensity = 500 + 2600 * hard;
        studio.flash = 0.12 + 0.3 * hard;
        view.shake = 0.45 + 1.2 * hard;
        if (scene.came === 'critical') {
          // The blow is felt: time all but stops.
          slow = last ? 1.1 : 0.16 + 0.34 * hard;
          speed = last ? 0.16 : 0.1;
          showHurt(on, way, met);
        }
        t.fighter.shake(parried ? 0.5 : 0.6 + hard, (at.x - t.mech.root.position.x) * 0 + (b.way[0] || 0));
        if (!early && !last) t.fighter.play(MOVES[reply], { step: () => step(on) });
      },
      done: () => { view.shot = null; done(); },
    });
  });
}

/** Calls `fn` in `s` seconds of the duel's own time. */
function after(s, fn) {
  waits.push({ left: s, done: fn });
}

async function falls({ robot, why }) {
  const { mech, fighter } = sides[robot];
  view.shot = { at: mech.root.position.clone().multiplyScalar(0.7).setY(-0.7), near: 0.24 };
  if (why === 'breach') {
    const core = spot(robot, 'torso', [0, 1.9, 1.2]);
    effects.blast(core);
    studio.spark.position.copy(core);
    studio.spark.intensity = 6000;
    studio.flash = 0.9;
    view.shake = 2;
  }
  dark.push({ mech, left: 1.8 });
  await new Promise((done) => fighter.play(MOVES.fall, { step: () => { step(robot); view.shake = 0.7; }, done }));
}
const dark = []; // the robots whose lights are going out

/** Shows `entries` of the log, one after the other. */
async function show(entries) {
  const mine = turn;
  busy = true;
  drawOrders();
  for (const scene of scenes(entries)) {
    if (mine !== turn) return;
    say(scene);
    const { fighter } = sides[scene.robot];
    if (scene.kind === 'strike') {
      fighter.stand('guard');
      await strikes(scene);
    } else if (scene.kind === 'guard') {
      fighter.stand('behind');
      await new Promise((done) => fighter.play(MOVES.brace, { done }));
    } else if (scene.kind === 'stunned') {
      fighter.stand('dazed');
      await wait(1500);
    } else if (scene.kind === 'out') {
      await falls(scene);
    } else await wait(1100);
    refresh();
  }
  if (mine !== turn) return;
  for (const r of bout.robots) if (!r.out) sides[r.id].fighter.stand(r.stun > 0 || r.down ? 'dazed' : r.parry >= 50 ? 'behind' : 'guard');
  busy = false;
  next();
}

/** Whose turn it is: yours to order, or the other's to play. */
function next() {
  const r = current(bout);
  refresh();
  drawOrders();
  if (!r) return void over();
  sides[r.id].fighter.stand('guard');
  if (r.spec.side === 0 && !auto) return;
  const mine = turn;
  busy = true;
  drawOrders();
  wait(650).then(() => { if (mine === turn) show(actAi(bout)); });
}

function order(i) {
  const r = current(bout);
  if (busy || auto || !r || r.spec.side !== 0 || !ORDERS[i]) return;
  show(act(bout, orderOf(ORDERS[i], bout.robots[1])));
}

function over() {
  const won = bout.winner;
  if (won !== 'draw') sides[won].fighter.play(MOVES.cheer);
  view.shot = won === 'draw' ? null : { at: sides[won].mech.root.position.clone().multiplyScalar(0.55).setY(0.9), near: 0.14 };
  $('result').textContent = won === 'draw' ? 'A draw' : won === 0 ? 'You win' : 'You lose';
  $('how').textContent = won === 'draw' ? `Both still stand after ${bout.round - 1} rounds.` : `${NAMES[won]} is the one standing, in round ${bout.round}.`;
  $('over').hidden = false;
  $('orders').hidden = true;
  $('again').focus({ preventScroll: true });
}

// ---- The panels ----

function refresh() {
  for (const r of bout.robots) {
    const box = $(`robot-${r.id}`);
    const { left, most } = percentile.health(r);
    box.querySelector('.bar i').style.width = `${(100 * left) / most}%`;
    box.querySelector('.bar').setAttribute('aria-valuenow', left);
    box.querySelector('.bar').setAttribute('aria-valuemax', most);
    box.querySelector('.hull').textContent = `${left} / ${most}`;
    box.querySelector('.state').textContent = r.out ? 'Out of the fight' : cap(percentile.status(r).join(', ')) || ' ';
    box.querySelector('.hurt').innerHTML = Object.entries(r.parts).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).map(([part, c]) => `<li data-level="${c}">${cap(PARTS[part].name)}: ${CONDITIONS[c]}</li>`).join('');
  }
  $('round').textContent = `Round ${bout.round}`;
}

function drawOrders() {
  const r = current(bout);
  const yours = Boolean(r && !busy && !auto && r.spec.side === 0);
  $('orders').dataset.yours = yours;
  const foe = bout.robots[1];
  $('orders').innerHTML = ORDERS.map((o, i) => {
    const odds = yours && !o.guard ? percentile.odds(bout, r, orderOf(o, foe)) : null;
    const says = o.guard ? '+50 defence' : odds ? `${Math.round(100 * odds.hit)}% to hit` : '&nbsp;';
    return `<button type="button" data-order="${i}" title="${o.does} (${i + 1})" ${yours ? '' : 'disabled'}><b>${o.name}</b><span>${says}</span>${odds ? `<span class="crit">${Math.round(100 * odds.critical)}% critical</span>` : ''}</button>`;
  }).join('');
}

function say({ text, detail }) {
  $('said').textContent = text;
  $('sum').textContent = detail ?? '';
}

// ---- The page ----

function begin(seed) {
  turn++;
  for (const w of waits.splice(0)) void w;
  bout = newBout(seed);
  history.replaceState(null, '', `?seed=${seed}${auto ? '&watch' : ''}${location.hash}`);
  effects.sweep();
  dark.length = 0;
  for (const s of sides) studio.scene.remove(s.mech.root);
  sides = [0, 1].map((side) => {
    const mech = new Mech(file, maps, side);
    studio.scene.add(mech.root);
    const fighter = new Fighter(mech, { x: side ? APART : -APART, yaw: side ? -Math.PI / 2 : Math.PI / 2 });
    return { mech, fighter, rockets: new Rockets(mech.joints.maul, LIVERIES[side].light), breath: Math.random() };
  });
  speed = 1;
  slow = 0;
  view.shot = null;
  busy = false;
  studio.prepare();
  $('over').hidden = true;
  $('orders').hidden = false;
  say({ text: `${NAMES[0]} is yours. The first to act: ${NAMES[bout.order[0]]}.` });
  next();
}

const [up, top] = [new T.Vector3(), new T.Vector3()];
/** Moves everything on by `real` seconds. */
function tick(real, clock) {
  if (slow > 0) { slow -= real; if (slow <= 0) speed = Math.max(speed, 0.3); } else speed += (1 - speed) * (1 - Math.exp(-real * 5));
  const dt = real * speed;
  for (const w of [...waits]) if ((w.left -= dt) <= 0 && waits.includes(w)) { waits.splice(waits.indexOf(w), 1); w.done(); }
  sides.forEach((s) => {
    s.fighter.update(dt);
    s.rockets.update(dt, s.fighter.burning && s.mech.joints.maul.visible);
    s.mech.cool(dt);
    // The exhausts breathe, and roar in a blow.
    const roar = s.fighter.burning || (s.fighter.move === MOVES.cheer && s.fighter.time > 1.1 && s.fighter.time < 2.6);
    s.breath -= dt * (s.fighter.stance === 'fallen' ? 0.5 : 1);
    if (s.breath < 0) {
      s.breath = roar ? 0.03 : 0.16;
      for (const side of [-1, 1]) {
        s.mech.joints.torso.localToWorld(top.set(side * 1.17, 4.75, -1.86));
        up.set(side * 0.08, 1, -0.16).transformDirection(s.mech.joints.torso.matrixWorld);
        effects.exhaust(top, up, roar ? 1 : 0);
      }
    }
  });
  for (const d of dark) {
    d.left -= dt;
    const flicker = d.left > 0 ? (Math.random() < 0.35 ? 0.15 : Math.min(1, d.left)) : 0;
    d.mech.power(flicker);
  }
  effects.update(dt);
  studio.spark.intensity *= Math.exp(-dt * 13);
  studio.flash *= Math.exp(-real * 11);
  placeCamera(real, clock);
}

/** Draws less if this device can't keep up. */
const pace = { sum: 0, count: 0, skip: 12 };
function keepUp(ms) {
  if (localStorage.getItem('duel-quality') !== null || asked.has('quality')) return;
  if (pace.skip-- > 0) return;
  pace.sum += Math.min(ms, 400);
  // A second of a fast one, or a few pictures of one that is far too slow.
  if (++pace.count < 45 && pace.sum < 1800) return;
  const mean = pace.sum / pace.count;
  Object.assign(pace, { sum: 0, count: 0, skip: 4 });
  if (mean > 30 && studio.level < QUALITY.length - 1) {
    studio.set(studio.level + 1);
    $('quality').value = studio.level;
  }
}

async function main() {
  if (!can3d()) {
    $('loading').innerHTML = 'The duel needs a browser with WebGL 2. <a href="stat-lab.html?fight=1-0">The combat lab</a> has the same fight without it.';
    return;
  }
  const chosen = asked.get('quality') ?? localStorage.getItem('duel-quality');
  const level = QUALITY[chosen] ? Number(chosen) : matchMedia('(pointer: coarse)').matches ? 2 : 1;
  [maps, file] = await Promise.all([pictures(FILES), fetch(`${FILES}taurus.bin`).then((r) => { if (!r.ok) throw new Error('Can\'t load the robot'); return unpacked(r); }).then(readMech)]);
  studio = new Studio($('view'), maps, level);
  effects = new Effects(studio.scene, maps);
  $('quality').innerHTML = QUALITY.map((q, i) => `<option value="${i}" ${i === level ? 'selected' : ''}>${q.name}</option>`).join('');
  studio.resize(innerWidth, innerHeight);
  resetView();
  steer($('view'));
  const seed = Number(asked.get('seed'));
  begin(Number.isInteger(seed) && seed > 0 ? seed : 1 + Math.floor(Math.random() * 999999));
  document.body.dataset.ready = 'true';
  let [before, clock] = [performance.now(), 0];
  const frame = (now) => {
    const ms = now - before;
    before = now;
    const real = Math.min(0.06, Math.max(0, ms / 1000));
    clock += real;
    studio.resize(innerWidth, innerHeight);
    tick(real, clock);
    studio.draw(real);
    keepUp(ms);
    requestAnimationFrame(frame);
  };
  if (!asked.has('still')) requestAnimationFrame(frame);
  // For checks: the duel moved on by hand.
  else globalThis.DUEL = { effects, tick, draw: () => { studio.resize(innerWidth, innerHeight); studio.draw(0.016); }, order, get bout() { return bout; }, get busy() { return busy; }, sides, view, studio, get sidesNow() { return sides; } };
}

$('orders').addEventListener('click', (e) => { const b = e.target.closest('[data-order]'); if (b) order(Number(b.dataset.order)); });
$('again').addEventListener('click', () => begin(1 + Math.floor(Math.random() * 999999)));
$('auto').addEventListener('click', () => {
  auto = !auto;
  $('auto').setAttribute('aria-pressed', auto);
  if (!busy && bout.winner === null) next();
});
$('auto').setAttribute('aria-pressed', auto);
$('quality').addEventListener('change', () => { localStorage.setItem('duel-quality', $('quality').value); studio.set(Number($('quality').value)); });
$('centre').addEventListener('click', resetView);
document.addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.target.tagName !== 'SELECT' && '1234'.includes(e.key)) order(Number(e.key) - 1); });

main().catch((error) => {
  console.error(error);
  $('loading').textContent = `The duel can't start: ${error.message}.`;
});
