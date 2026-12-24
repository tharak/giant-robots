// Units off the map: a picture of one, for a card or a legend, and one on a turntable, to go round with the mouse or a finger. Each
// is its model (models/), with its parts in the condition they are in; where there is no 3D, its wireframe (combat/wireframe.js).

import * as T from '../vendor/three.js';
import { wireframeOf, nameOfPart, conditionOf } from '../combat/wireframe.js';
import { sideColour, FACTION_COLOURS, SPACE, css } from '../game/colours.js';
import { usualGround } from '../map/ground.js';
import { ZOMBIES } from '../sim/constants.js';
import { partModel } from '../models/robot.js';
import { can3d, printer, lights, geometryOf, modelMaterial } from './gl.js';
import { figure, modelOf } from './figures.js';
import { ringOf } from './ribbons.js';
import { land, leave, rims, middle } from './land.js';
import { layout } from '../ascii/view.js';

const LENS = (24 * Math.PI) / 180;
/** How a unit is seen in its picture: from its left and a little above. */
const LOOK = { yaw: -0.5, tilt: 0.16 };
/** A ship or a creature is seen more from above than a robot. */
const LOW = { yaw: -0.62, tilt: 0.42 };
const lookOf = (wire) => (typeof wire === 'string' && wire !== 'tower' ? LOW : LOOK);

const partMaterial = modelMaterial();

let stage = null;
/** The scene all of them are shown in, one at a time. */
function theStage() {
  if (!stage) {
    const scene = new T.Scene();
    const lit = lights({ shadow: 1024, reach: 8 });
    scene.add(lit.group);
    stage = { scene, lit, camera: new T.PerspectiveCamera((LENS * 180) / Math.PI, 1, 0.1, 500) };
  }
  return stage;
}

/**
 * How far the camera must be, looking at the middle of `box` from `tilt` above, for all of it to be in a picture `aspect` as wide as
 * tall, however the box is turned to one of `yaws`: { at, far }.
 */
export function framing({ min, max }, yaws, tilt, aspect) {
  const at = min.map((v, i) => (v + max[i]) / 2);
  if (yaws.length > 1) [at[0], at[2]] = [0, 0];
  const lens = Math.tan(LENS / 2);
  let far = 0;
  for (const yaw of yaws) {
    const [s, c, st, ct] = [Math.sin(yaw), Math.cos(yaw), Math.sin(tilt), Math.cos(tilt)];
    for (const x of [min[0] - at[0], max[0] - at[0]]) for (const y of [min[1] - at[1], max[1] - at[1]]) for (const z of [min[2] - at[2], max[2] - at[2]]) {
      const right = x * c - z * s;
      const near = x * s + z * c;
      const up = y * ct - near * st;
      const ahead = y * st + near * ct;
      far = Math.max(far, Math.abs(right) / (lens * aspect) + ahead, Math.abs(up) / lens + ahead);
    }
  }
  return { at, far };
}

/** Takes a picture of `object`, whose size is `box`, `w` by `h` px, on the shared renderer: its canvas, until the next. */
function shoot(object, box, { yaw, tilt }, w, h, around = [yaw]) {
  const { scene, lit, camera } = theStage();
  const { at, far } = framing(box, around, tilt, w / h);
  const gl = printer();
  gl.setPixelRatio(1);
  gl.setSize(Math.round(w), Math.round(h), false);
  const reach = Math.max(...box.max.map((v, i) => v - box.min[i])) * 0.75;
  // The camera goes round it, and the sun with the camera.
  camera.aspect = w / h;
  camera.near = far * 0.2;
  camera.far = far * 3;
  camera.position.set(at[0] + Math.sin(yaw) * Math.cos(tilt) * far * 1.04, at[1] + Math.sin(tilt) * far * 1.04, at[2] + Math.cos(yaw) * Math.cos(tilt) * far * 1.04);
  camera.lookAt(...at);
  camera.updateProjectionMatrix();
  const a = yaw - 0.75;
  lit.sun.position.set(at[0] + Math.sin(a) * reach * 2, at[1] + reach * 2.2, at[2] + Math.cos(a) * reach * 2);
  lit.sun.target.position.set(...at);
  Object.assign(lit.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 6 });
  lit.sun.shadow.camera.updateProjectionMatrix();
  scene.add(object);
  gl.render(scene, camera);
  scene.remove(object);
  return gl.domElement;
}

/** The size of the figure `f`: { min, max }. */
function sizeOf(f) {
  const b = new T.Box3().setFromObject(f.object);
  return { min: b.min.toArray(), max: b.max.toArray() };
}

/** The pictures taken lately, by what they show. */
const KEPT = 160;
const taken = new Map();
function kept(name, make) {
  const url = taken.get(name) ?? make();
  taken.delete(name);
  taken.set(name, url);
  if (taken.size > KEPT) taken.delete(taken.keys().next().value);
  return url;
}

/**
 * The URL of a picture, `w` by `h` px, of the unit `wire` (as in view.js: a robot's spec, or the name of another unit), its parts in the
 * conditions `parts`, of the side `side`.
 */
export function picture(wire, parts = {}, { side = 0, w = 104, h = 128 } = {}) {
  const colour = sideColour(side);
  const name = JSON.stringify([typeof wire === 'string' ? wire : modelOf(wire).name, parts, colour, w, h]);
  return kept(name, () => {
    const f = figure(wire, parts, colour);
    return shoot(f.object, sizeOf(f), lookOf(wire), w * 2, h * 2).toDataURL();
  });
}

/** The part of the set `make`, or of the bare frame, for the body slot `slot`, alone, as an object of three.js. */
export function partObject(make, slot, colour) {
  const object = new T.Group();
  for (const [name, mesh] of Object.entries(partModel(make, slot))) {
    if (mesh?.paint) object.add(Object.assign(new T.Mesh(geometryOf([{ mesh, make }], colour), partMaterial), { name, castShadow: true, receiveShadow: true }));
  }
  return object;
}
/** The URL of a picture of it. */
export function partPicture(make, slot, { colour = FACTION_COLOURS[0], w = 84, h = 84 } = {}) {
  return kept(JSON.stringify(['part', make, slot, colour, w, h]), () => {
    const object = partObject(make, slot, colour);
    const url = shoot(object, sizeOf({ object }), LOOK, w * 2, h * 2).toDataURL();
    for (const m of object.children) m.geometry.dispose();
    return url;
  });
}

/** The URL of a picture of one hex of the ground `ground`, on `terrain` (map/mapgen.js TERRAIN). */
export function tilePicture(ground, terrain, w = 56, h = 44) {
  return kept(`tile ${ground} ${terrain}`, () => {
    const { group } = land([{ h: { q: 0, r: 0 }, col: 0, row: 0, ground, terrain }]);
    return shoot(group, { min: [-0.86, -0.4, -0.95], max: [0.86, 0.45, 0.95] }, { yaw: 0, tilt: 0.8 }, w * 2, h * 2).toDataURL();
  });
}

/** The creatures of a map as it is drawn (map/islands.js extras), by the name of their figure. */
const EXTRAS = { zombie: 'parasite', ladderZombie: 'parasite', hauntedBase: 'nest' };

/**
 * Draws the map `map` ({ tiles, extras }, before a game on it) on `canvas`, to fill it, `sharpness` px to each of its CSS px: its land, a
 * mothership in the middle of each home, and what lives there, larger than on the board so they show.
 */
export function drawIsland(canvas, map, sharpness = 2) {
  const { cells } = layout(map.tiles.map((t) => ({ h: t.hex, terrain: t.terrain, ground: t.ground ?? usualGround(t.terrain), owner: t.region >= 1 && t.region <= FACTION_COLOURS.length ? t.region - 1 : null })));
  const group = new T.Group();
  const lines = rims(cells, 2.4);
  const ground = land(cells, 0.6).group;
  group.add(ground, lines);
  const stand = (kind, spot, colour, scale) => {
    const { object } = figure(kind, {}, colour);
    object.scale.setScalar(scale);
    object.position.set(spot.x, 0.1, spot.z);
    object.rotation.y = LOW.yaw;
    group.add(object);
  };
  for (const [side, colour] of FACTION_COLOURS.entries()) {
    const home = cells.filter((c) => c.owner === side).map(middle);
    if (home.length) stand('base', { x: home.reduce((n, p) => n + p.x, 0) / home.length, z: home.reduce((n, p) => n + p.z, 0) / home.length }, colour, 0.34);
  }
  for (const { hex, kind } of map.extras ?? []) {
    const cell = cells.find((c) => c.h.q === hex.q && c.h.r === hex.r);
    if (cell && EXTRAS[kind]) stand(EXTRAS[kind], middle(cell), sideColour(ZOMBIES), 0.32);
  }
  const at = cells.map(middle);
  const box = { min: [Math.min(...at.map((p) => p.x)) - 1, -0.2, Math.min(...at.map((p) => p.z)) - 1], max: [Math.max(...at.map((p) => p.x)) + 1, 0.4, Math.max(...at.map((p) => p.z)) + 1] };
  const [w, h] = [Math.round(canvas.clientWidth * sharpness), Math.round(canvas.clientHeight * sharpness)];
  if (!w || !h) return;
  const shot = shoot(group, box, { yaw: 0, tilt: 1 }, w, h);
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = css(SPACE);
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(shot, 0, 0);
  lines.geometry.dispose();
  leave(ground);
}

const title = (wire, parts) => {
  const hurt = Object.entries(parts ?? {}).filter(([, level]) => level > 0).map(([p, level]) => `${nameOfPart(wire, p)} ${conditionOf(level)}`);
  const name = typeof wire === 'string' ? { base: 'Mothership', parasite: 'Alien parasite', scavenger: 'Scavenger' }[wire] ?? wire : wire.name;
  return `${name}: ${hurt.length ? hurt.join(', ') : 'every part intact'}`;
};
const escaped = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/** The unit `wire` as markup for a card (see picture). */
export function portrait(wire, parts = {}, options = {}) {
  if (!can3d()) return wireframeOf(wire, parts);
  const ship = wire === 'base';
  return `<img class="wire${ship ? ' wire-base' : ''}" src="${picture(wire, parts, ship ? { w: 150, h: 72, ...options } : options)}" alt="${escaped(title(wire, parts))}">`;
}

const ALL_ROUND = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

/**
 * A unit on a turntable, on the canvas `canvas`: it goes round with a drag. `onPart`, if given, is called with what of it is clicked:
 * { part, slot, gear, level }, the kind of attachment, or null, and the part (combat/robots.js PARTS) and the body slot it is on.
 */
export class Turntable {
  constructor(canvas, { onPart = null, spin = 0, yaw = LOOK.yaw, tilt = LOOK.tilt } = {}) {
    this.canvas = canvas;
    this.spin = spin;
    this.look = { yaw, tilt };
    this.shown = null;
    this.flashes = [];
    this.moved = false;
    canvas.setAttribute('role', 'img');
    canvas.style.touchAction = 'pan-y';
    canvas.classList.add('turntable');
    new ResizeObserver(() => this.wake()).observe(canvas);
    let held = null;
    canvas.addEventListener('pointerdown', (e) => {
      held = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.moved = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!held) {
        const p = this.partAt(e.clientX, e.clientY);
        canvas.title = p ? `${p.gear ? `${p.gear}, ` : ''}${nameOfPart(this.shown.wire, p.part)}${p.level === undefined ? '' : `: ${conditionOf(p.level)}`}` : '';
        return;
      }
      if (e.pointerId !== held.id) return;
      const [dx, dy] = [e.clientX - held.x, e.clientY - held.y];
      if (!this.moved && Math.hypot(dx, dy) < 5) return;
      if (!this.moved) canvas.setPointerCapture(held.id);
      this.moved = true;
      this.spin = 0;
      [held.x, held.y] = [e.clientX, e.clientY];
      this.look.yaw -= dx * 0.012;
      this.look.tilt = Math.max(-0.1, Math.min(1.1, this.look.tilt + dy * 0.008));
      this.wake();
    });
    const end = () => { held = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    // The click at the end of a drag is no click.
    canvas.addEventListener('click', (e) => {
      if (this.moved) e.stopPropagation();
      else if (onPart) {
        const p = this.partAt(e.clientX, e.clientY);
        if (p) onPart(p);
      }
    });
    this.frame = this.frame.bind(this);
  }

  /** Shows the unit `wire`, its parts in the conditions `parts`, of the side `side` (or of the colour `colour`). */
  show(wire, parts = {}, { side = 0, colour = sideColour(side) } = {}) {
    const f = figure(wire, parts, colour);
    const object = new T.Group();
    const ring = ringOf(typeof wire === 'string' ? 6 : 3.6, colour ?? FACTION_COLOURS[0], { width: 0.14, fill: 0.16 });
    ring.position.y = -0.05;
    object.add(f.object, ring);
    this.shown = { wire, parts: { ...parts }, f, object, box: sizeOf(f) };
    this.canvas.setAttribute('aria-label', title(wire, parts));
    this.wake();
  }

  /** Lights up the part `part` for a moment: it has been struck. */
  flash(part) {
    const { wire, f } = this.shown;
    if (typeof wire === 'string') return;
    for (const p of modelOf(wire).pieces.filter((o) => o.part === part)) {
      const mesh = new T.Mesh(geometryOf([{ mesh: p.mesh }], 0xffffff), new T.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, blending: T.AdditiveBlending, depthFunc: T.LessEqualDepth }));
      f.limbs[p.limb].add(mesh);
      this.flashes.push({ mesh, limb: f.limbs[p.limb], from: performance.now() });
    }
    this.wake();
  }

  /** The part at the point (x, y) of the page: { part, level }, or null. */
  partAt(x, y) {
    if (!this.shown || !this.drawn || typeof this.shown.wire === 'string') return null;
    const r = this.canvas.getBoundingClientRect();
    const { camera } = theStage();
    camera.copy(this.drawn);
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    const { f, wire, parts } = this.shown;
    const [hit] = ray.intersectObjects(Object.values(f.limbs), false);
    if (!hit) return null;
    // The pieces of a limb are one shape, one after the other.
    const limb = Object.keys(f.limbs).find((k) => f.limbs[k] === hit.object);
    let left = hit.faceIndex;
    for (const p of modelOf(wire).pieces.filter((o) => o.limb === limb)) {
      if (left < p.mesh.paint.length) return { part: p.part, slot: p.slot, gear: p.gear, level: parts[p.part] };
      left -= p.mesh.paint.length;
    }
    return null;
  }

  wake() {
    if (this.waiting || !this.shown) return;
    this.waiting = true;
    requestAnimationFrame(this.frame);
  }

  frame(now) {
    this.waiting = false;
    const { canvas } = this;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h || !canvas.isConnected) return;
    if (this.spin) this.look.yaw += this.spin * Math.min(0.05, (now - (this.last ?? now)) / 1000);
    this.last = now;
    this.flashes = this.flashes.filter((o) => {
      const t = (performance.now() - o.from) / 700;
      o.mesh.material.opacity = Math.max(0, 1 - t) * (0.6 + 0.4 * Math.cos(t * 18));
      if (t < 1) return true;
      o.limb.remove(o.mesh);
      o.mesh.geometry.dispose();
      o.mesh.material.dispose();
      return false;
    });
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    const shot = shoot(this.shown.object, this.shown.box, this.look, w * sharp, h * sharp, ALL_ROUND);
    this.drawn ??= new T.PerspectiveCamera();
    this.drawn.copy(theStage().camera);
    [canvas.width, canvas.height] = [shot.width, shot.height];
    canvas.getContext('2d').drawImage(shot, 0, 0);
    if (this.spin || this.flashes.length) this.wake();
    else this.last = null;
  }
}
