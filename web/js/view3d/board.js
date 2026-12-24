// The hex map in 3D: the same map as the flat one draws (ascii/view.js emojiHexes), as a board with its land, its units' models
// and its lines of light, under a camera that goes round it. What is written on it (levels, the order, the hull left, minerals,
// hits) is HTML over the picture, so it stays sharp. It works out nothing of the game, and tells `hooks` what the mouse does.
//
// It is drawn when something changes or moves, and rests otherwise.

import * as T from '../vendor/three.js';
import { FACTION_COLOURS, sideColour } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';
import { EDGES, fencedBy, place, across } from '../ascii/borders.js';
import { delayOf } from '../ascii/shown.js';
import { scrapElement, scrapSpot, scrapSize } from '../ascii/scrap.js';
import { renderer, printer, lights } from './gl.js';
import { figure, stride } from './figures.js';
import { ribbons, ringOf } from './ribbons.js';
import { land, leave, landName, middle, heightOf, fence, rims, corner } from './land.js';
import { strikeOf, drop, lunge, recoil, isShot } from './effects.js';
import { HEX_WIDTH, TILT, TILTS, project, sight, ground, holding, whole, filled, stand, passes } from './camera.js';

/** The scale of each unit on the board, whose models are in one scale (models/things.js): a robot is about ten high in it. */
const SCALE = 0.178;
const SCALES = { base: 0.122, tower: 0.155, parasite: 0.18, nest: 0.18, scavenger: 0.21 };
/** How wide the ring round a unit is. */
const RING = 0.66;
const BASE_RING = 0.82;
/** How far, in px, the mouse moves before a press is a drag. */
const SLOP = 5;
/** Which way a unit looks when nothing says: to us, a little aside. */
const REST = -0.42;
/** How far from facing us a unit may stand, so its front shows. */
const ASIDE = 1.15;

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const same = (a, b) => Boolean(a && b && a.q === b.q && a.r === b.r);
const name = (h) => `${h.q},${h.r}`;

/** How long a walking unit takes to cross one hex, in ms (game/session.js glideTime). */
let glideMs = 160;
export function setGlideMs(ms) {
  glideMs = ms;
}
/** When each walk and each strike began to be shown (its event -> time), so a redraw carries it on. */
const began = new WeakMap();
const since = (event, now) => {
  if (!began.has(event)) began.set(event, now);
  return now - began.get(event);
};

let shared = null;

/**
 * A board in the element `box`. `live`: a map played on, with a renderer of its own; the maps of the pages that show many
 * (rules.html) share one.
 */
export class Board {
  constructor(box, { live = false } = {}) {
    this.box = box;
    this.live = live;
    this.view = { x: 0, z: 0, hex: 60, yaw: 0, tilt: TILT };
    this.map = null;
    this.hooks = {};
    this.units = new Map();
    this.effects = [];
    this.hover = null;
    this.point = null;
    this.placed = false;
    this.quality = 0;
    this.slow = 0;

    // The picture lies behind the box, which takes the pointer, and what is written lies over both.
    const layer = document.createElement('div');
    layer.className = 'board3d';
    this.gl = live ? renderer() : printer();
    this.canvas = live ? this.gl.domElement : document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.marks = document.createElement('div');
    this.marks.className = 'hexmap-marks';
    layer.append(this.canvas, this.marks);
    this.layer = layer;
    box.classList.add('has-board3d');
    box.append(layer);

    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, 0.5, 400);
    // The maps that only show something share their lights too: each has a picture of its own for the shadows.
    this.lit = live ? lights({ shadow: 2048, reach: 12 }) : (shared ??= lights({ shadow: 1024, reach: 12 }));
    this.ground = { name: '', land: null };
    this.lines = null;
    this.walls = [];
    this.paths = null;
    this.way = null;
    this.beacon = new T.Group();
    this.scene.add(this.beacon);
    this.floater = null;
    this.pinched = false;

    this.frame = this.frame.bind(this);
    this.asleep = true;
    new ResizeObserver(() => this.wake()).observe(box);
    if (!live) new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake(); }).observe(box);
    else this.seen = true;
    this.canvas.addEventListener?.('webglcontextrestored', () => this.wake());
  }

  /** The size of the box, in px. */
  get size() {
    return { w: Math.max(1, this.box.clientWidth), h: Math.max(1, this.box.clientHeight) };
  }

  /** Where the cells of the map are on the board: { left, right, top, bottom }. */
  extent(map = this.map) {
    const w = map.cols * HEX_WIDTH + (map.odd ? HEX_WIDTH / 2 : 0);
    return { left: -HEX_WIDTH / 2, right: w - HEX_WIDTH / 2, top: -1, bottom: (map.rows - 1) * 1.5 + 1 };
  }

  // ---------------------------------------------------------------- What is on it

  /** Shows the map `map` (view.js emojiHexes) with a hex `hex` px wide in the middle of the screen. */
  draw(map, hex, hooks = {}) {
    this.map = map;
    this.hooks = hooks;
    // Fingers that pinch it have the say.
    if (!this.pinched) this.view.hex = hex;
    this.cells = new Map(map.cells.filter((c) => c.h).map((c) => [name(c.h), c]));
    const ground = landName(map.cells);
    if (ground !== this.ground.name) {
      if (this.ground.land) {
        this.scene.remove(this.ground.land.group);
        leave(this.ground.land.group);
      }
      this.ground = { name: ground, land: land(map.cells) };
      this.scene.add(this.ground.land.group);
      this.placed = false;
    } else this.ground.land.colour(map.cells);
    if (!this.placed) this.centre();
    this.drawLines();
    this.drawPaths();
    this.drawUnits();
    this.drawMarks();
    this.drawStrikes();
    this.drawFloater();
    this.drawBeacon();
    // What is written goes on the screen at once, the picture with the next frame.
    this.placeMarks();
    this.wake();
  }

  /** The outlines, the borders of the hexes a unit can go to and of the one whose turn it is, and the fences. */
  drawLines() {
    // As the held unit goes from hex to hex they stay as they were: only what they are drawn from is looked at.
    const known = this.map.cells.map((c) => `${c.owner ?? ''}${c.acting ? '*' : ''}${c.mark ?? ''}${c.danger ? '!' : ''}${c.chance ?? ''} ${c.fence && !c.held ? `${c.side} ${c.range}` : ''}`).join() + this.ground.name;
    if (known === this.lined) return;
    this.lined = known;
    this.swap('lines', () => rims(this.map.cells));
    for (const w of this.walls) this.remove(w);
    this.walls = [];
    const at = new Map(this.map.cells.map((c) => [place(c), c]));
    for (const [side, places] of fencedBy(this.map.cells)) {
      const edges = [];
      for (const p of places) {
        const c = at.get(p);
        const m = middle(c);
        for (const e of EDGES) if (!places.has(across(c, e))) edges.push([corner(m, e.from, 0.9), corner(m, e.to, 0.9)]);
      }
      if (!edges.length) continue;
      const wall = fence(edges, sideColour(side));
      this.walls.push(wall);
      this.scene.add(wall);
    }
  }

  /** The way of the unit held (`way`): a line from hex to hex with an arrow at its end, dashed where it takes a roll. */
  drawPaths() {
    this.swap('paths', () => {
      const all = ribbons();
      for (const p of this.way ? [this.way] : []) {
        const at = p.points.map((h) => this.cells.get(name(h))).filter(Boolean).map((c) => ({ ...middle(c), y: heightOf(c) }));
        if (at.length < 2) continue;
        const colour = FACTION_COLOURS[p.side] ?? FACTION_COLOURS[0];
        const y = 0.09;
        for (let i = 1; i < at.length; i++) {
          const [a, b] = [at[i - 1], at[i]];
          const last = i === at.length - 1;
          const end = last ? [b.x + (a.x - b.x) * 0.2, b.z + (a.z - b.z) * 0.2] : [b.x, b.z];
          all.line([a.x, a.z], end, colour, { width: 0.1, y, dashed: i > (p.sure ?? Infinity), dash: 0.2, gap: 0.16 });
        }
        const [a, b] = at.slice(-2);
        const n = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [dx, dz] = [(b.x - a.x) / n, (b.z - a.z) / n];
        const tail = [b.x - dx * 0.4, b.z - dz * 0.4];
        all.head([b.x, b.z], [tail[0] - dz * 0.22, tail[1] + dx * 0.22], [tail[0] + dz * 0.22, tail[1] - dx * 0.22], colour, y + 0.005);
      }
      const mesh = all.mesh();
      mesh.renderOrder = 3;
      return mesh;
    });
  }

  /** Puts what `make` returns in place of `this[slot]`. */
  swap(slot, make) {
    if (this[slot]) this.remove(this[slot]);
    this[slot] = make();
    this.scene.add(this[slot]);
  }
  remove(object) {
    this.scene.remove(object);
    object.geometry?.dispose();
  }

  /** The units: each keeps its figure from one draw to the next, unless it looks another way. */
  drawUnits() {
    const now = new Map();
    for (const c of this.map.cells) {
      if ((c.wire || c.model) && c.emoji) now.set(`${c.entity ?? 'held'}${c.held ? ' held' : ''}`, c);
    }
    for (const [id, unit] of this.units) if (!now.has(id)) {
      // One the strike being shown puts out stands until the blow lands, and falls.
      unit.falls = (this.map.strikes ?? []).find((s) => s.out && s.target === unit.entity)?.event ?? null;
      unit.walk = null;
      if (unit.falls) continue;
      this.scene.remove(unit.root);
      this.units.delete(id);
    }
    for (const [id, c] of now) {
      const was = this.units.get(id);
      const unit = this.dress(was, c);
      unit.at = { ...middle(c), y: heightOf(c) };
      unit.cell = c;
      unit.entity = c.entity;
      unit.falls = null;
      unit.slumps = Boolean(c.still);
      const glide = (c.glides ?? []).find((g) => g.unit === c.entity);
      unit.walk = glide ? { event: glide.event, points: glide.points.map((h) => this.cells.get(name(h))).filter(Boolean).map((o) => ({ ...middle(o), y: heightOf(o) })) } : null;
      this.units.set(id, unit);
    }
  }

  /** The figure of the unit `u` of a cell, in place of `was`, if it looks another way now: { root, body, figure, look }. */
  dress(was, u) {
    const wire = u.wire ?? u.model;
    const look = u.lifted ? 'ghost' : u.hiding ? 'hiding' : u.acted || u.still ? 'dim' : 'solid';
    const known = JSON.stringify([wire, u.parts, u.side, u.size, look]);
    if (was?.known === known) return was;
    const root = was?.root ?? new T.Group();
    root.clear();
    const f = figure(wire, u.parts, sideColour(u.side), look);
    const scale = (typeof wire === 'string' ? SCALES[wire] : SCALE) * (u.size ?? 1);
    f.object.scale.setScalar(scale);
    const body = new T.Group();
    body.add(f.object);
    root.add(body);
    const ring = ringOf(wire === 'base' ? BASE_RING : RING, sideColour(u.side), { dashes: u.hiding ? 9 : 0, fill: look === 'ghost' ? 0.06 : 0.17, width: look === 'ghost' ? 0.03 : 0.05 });
    root.add(ring);
    if (!was) this.scene.add(root);
    return { ...was, known, root, body, ring, figure: f, scale, height: f.height * scale, yaw: was?.yaw ?? REST };
  }

  drawStrikes() {
    const events = new Set((this.map.strikes ?? []).map((s) => s.event));
    this.effects = this.effects.filter((e) => {
      if (events.has(e.strike.event)) return true;
      this.scene.remove(e.group);
      drop(e.group);
      return false;
    });
    for (const s of this.map.strikes ?? []) {
      if (this.effects.some((e) => e.strike.event === s.event)) continue;
      const [a, b] = [s.from, s.to].map((h) => this.cells.get(name(h))).map((c) => ({ ...middle(c), y: heightOf(c) }));
      const e = { strike: s, a, b, ...strikeOf(s, a, b, sideColour(this.unitOf(s.unit)?.cell.side ?? 0)) };
      this.scene.add(e.group);
      this.effects.push(e);
    }
  }
  unitOf(entity) {
    return this.units.get(String(entity));
  }

  /** The unit held: it floats over the pointer, its shadow on the board. */
  drawFloater() {
    if (this.floater) this.scene.remove(this.floater.root);
    const u = this.map.floating;
    this.floater = u ? this.dress(null, { ...u, lifted: false }) : null;
  }

  /** The ring on the hovered hex, in the colour of the side playing; a dot on ground no unit can enter. */
  drawBeacon() {
    const colour = FACTION_COLOURS[this.map.viewer ?? 0] ?? FACTION_COLOURS[0];
    const c = this.hover && this.cells.get(name(this.hover));
    const closed = c && c.terrain !== TERRAIN.LAND;
    const known = `${colour} ${closed}`;
    if (this.beacon.name !== known) {
      this.beacon.clear();
      this.beacon.name = known;
      this.beacon.add(ringOf(closed ? 0.12 : 0.62, colour, { width: closed ? 0.06 : 0.045, fill: closed ? 0.6 : 0.12 }));
    }
    this.beacon.visible = Boolean(c);
    if (!c) return;
    const { x, z } = middle(c);
    this.beacon.position.set(x, heightOf(c) + 0.03, z);
  }

  // ---------------------------------------------------------------- What is written on it

  /** Makes the marks: each knows where it is (`spot`), from the middle of its hex: to the right, towards us and up. */
  drawMarks() {
    const all = [];
    const put = (c, className, text, size, [right, near, up], title = '') => {
      const el = document.createElement('span');
      el.className = className;
      el.textContent = text;
      if (title) el.title = title;
      const m = middle(c);
      all.push({ el, size, least: 9, spot: { x: m.x, y: heightOf(c) + up, z: m.z, right, near } });
      return el;
    };
    for (const c of this.map.cells) {
      const tall = this.unitOf(c.entity)?.height ?? 1.5;
      const scrap = scrapElement(c);
      if (scrap) all.push({ el: scrap, size: scrapSize(c), least: 11, spot: { x: middle(c).x, y: heightOf(c), z: middle(c).z, right: scrapSpot(c)[0], near: scrapSpot(c)[1] } });
      if (c.label) put(c, 'label', c.label, 0.27, [0, 0.98, 0]);
      if (c.level > 1 || c.state) put(c, 'level', `${c.level > 1 ? `L${c.level}` : ''}${c.state ?? ''}`, 0.27, [-0.5, 0.5, 0], [c.name, c.level > 1 ? `level ${c.level}` : '', c.hurt].filter(Boolean).join(', '));
      if (c.turn) {
        const el = put(c, 'turn', c.turn, 0.25, [0.52, 0.5, 0], `${c.name}: number ${c.turn} to act this round`);
        if (c.acting) el.dataset.now = '';
      }
      if (c.maxHull > 0 && c.emoji && c.entity) {
        const left = c.hull / c.maxHull;
        const el = put(c, 'hull-bar', '', 0.09, [0, 0.68, 0], `Hull ${c.hull} of ${c.maxHull}`);
        el.dataset.level = left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
        const fill = document.createElement('i');
        fill.style.width = `${Math.round(100 * left)}%`;
        el.append(fill);
        Object.assign(all.at(-1), { least: 3, bar: 0.78 });
      }
      (c.floats ?? []).forEach((f, i) => {
        put(c, `float-text float-${f.kind}`, f.text, 0.5, [0, 0, tall + 0.1 + i * 0.36]).style.animationDelay = delayOf(f.event, f.late);
        all.at(-1).least = 14;
      });
    }
    this.marked = all;
    this.marks.replaceChildren(...all.map((m) => m.el));
  }

  /** Puts the marks where the camera shows their hexes. */
  placeMarks() {
    const { size, view } = this;
    const [s, c] = [Math.sin(view.yaw), Math.cos(view.yaw)];
    for (const { el, spot, size: tall, least, bar } of this.marked ?? []) {
      const p = project(view, size, [spot.x + spot.right * c + spot.near * s, spot.y, spot.z - spot.right * s + spot.near * c]);
      const out = !p || p.x < -80 || p.y < -80 || p.x > size.w + 80 || p.y > size.h + 80;
      el.hidden = out;
      if (out) continue;
      el.style.left = `${p.x.toFixed(1)}px`;
      el.style.top = `${p.y.toFixed(1)}px`;
      if (bar) {
        el.style.width = `${(bar * p.scale).toFixed(1)}px`;
        el.style.height = `${Math.max(least, tall * p.scale).toFixed(1)}px`;
      } else el.style.fontSize = `${Math.max(least, tall * p.scale).toFixed(1)}px`;
    }
  }

  // ---------------------------------------------------------------- Where things are

  /** A point of the page in the board's own px. */
  local(x, y) {
    const r = this.box.getBoundingClientRect();
    return { x: x - r.left - this.box.clientLeft, y: y - r.top - this.box.clientTop };
  }
  /** The point of the board under the point (x, y) of the page, or null. */
  under(x, y) {
    const p = this.local(x, y);
    return ground(this.view, this.size, p.x, p.y);
  }
  /** The cell whose middle is nearest to `at` on the board, if `at` is on it. */
  cellOn(at) {
    if (!at || !this.map) return null;
    let best = null;
    let gap = Infinity;
    for (const c of this.cells.values()) {
      const m = middle(c);
      const d = Math.hypot(m.x - at.x, m.z - at.z);
      if (d < gap) [best, gap] = [c, d];
    }
    if (!best) return null;
    const m = middle(best);
    return Math.abs(at.x - m.x) <= HEX_WIDTH / 2 + 0.01 && gap <= 1.001 ? best : null;
  }
  /**
   * The hex under the point (x, y) of the page, or null. A unit is taller than its hex, so one that is pointed at counts for the
   * hex it stands on, but not over a hex the held unit can go to.
   */
  hexAt(x, y) {
    if (!this.map) return null;
    const p = this.local(x, y);
    const on = this.cellOn(ground(this.view, this.size, p.x, p.y));
    if (on?.mark === 'ring') return on.h;
    const look = sight(this.view, this.size, p.x, p.y);
    let best = null;
    for (const u of this.units.values()) {
      if (u.falls || !u.cell.h || u.walking) continue;
      const { gap, far } = passes(look, u.at.x, u.at.z, u.height * 0.92);
      if (gap < 0.36 && (!best || far < best.far)) best = { far, h: u.cell.h };
    }
    return best?.h ?? on?.h ?? null;
  }
  /** Where the middle of the hex `h` shows on the page: { x, y, scale }, or null. */
  spotOf(h) {
    const c = this.cells?.get(name(h));
    if (!c) return null;
    const { x, z } = middle(c);
    const p = project(this.view, this.size, [x, heightOf(c), z]);
    if (!p) return null;
    const r = this.box.getBoundingClientRect();
    return { x: p.x + r.left + this.box.clientLeft, y: p.y + r.top + this.box.clientTop, scale: p.scale };
  }
  /** The hexes by how far their middles are from the point (x, y) of the page, the nearest first: { h, d }. */
  near(x, y) {
    return [...this.cells.values()].map((c) => ({ h: c.h, p: this.spotOf(c.h) })).filter((o) => o.p).map(({ h, p }) => ({ h, d: Math.hypot(p.x - x, p.y - y) })).sort((a, b) => a.d - b.d);
  }

  // ---------------------------------------------------------------- The camera

  /** Brings the middle of the map to the middle of the screen. */
  centre() {
    if (!this.map) return;
    const v = whole(this.extent(), this.size, this.view.tilt);
    this.placed = true;
    // Seen from the side, its middle is its middle.
    const e = this.extent();
    this.view.x = v.x;
    this.view.z = this.view.yaw === 0 && this.view.hex <= v.hex * 1.01 ? v.z : (e.top + e.bottom) / 2;
    this.wake();
  }
  /** Brings the hex `h` to the middle of the screen, or as near as it can with the map filling it from top to bottom. */
  lookAt(h) {
    const c = this.cells.get(name(h));
    if (!c) return;
    const there = { ...this.view, ...middle(c) };
    this.go(this.view.yaw === 0 ? filled(this.extent(), there, this.size) : there);
  }
  /** Moves the board under the pointer by (dx, dy) px. Returns whether it moved. */
  pan(dx, dy) {
    const { size, view } = this;
    const from = ground(view, size, size.w / 2, size.h / 2);
    const moved = holding(view, size, from, size.w / 2 + dx, size.h / 2 + dy);
    return this.go(moved);
  }
  /** Takes the view to `to`, its middle kept on the map. Returns whether that moved it. */
  go(to) {
    const e = this.extent();
    const was = { ...this.view };
    this.view = { ...to, x: Math.max(e.left, Math.min(e.right, to.x)), z: Math.max(e.top, Math.min(e.bottom, to.z)), tilt: Math.max(TILTS[0], Math.min(TILTS[1], to.tilt)) };
    this.wake();
    return Math.abs(was.x - this.view.x) + Math.abs(was.z - this.view.z) > 1e-6;
  }
  /** Keeps the point `at` of the board under the point (x, y) of the page, after the view has changed. */
  hold(at, x, y) {
    const p = this.local(x, y);
    this.go(holding(this.view, this.size, at, p.x, p.y));
  }
  /** Takes the camera round by `turn` and up by `tilt`, in radians, about the middle of the screen. */
  orbit(turn, tilt = 0) {
    this.go({ ...this.view, yaw: this.view.yaw + turn, tilt: this.view.tilt + tilt });
  }
  /** The same by `turn`, little by little. */
  spin(turn) {
    this.turning = { to: (this.turning?.to ?? this.view.yaw) + turn };
    if (calm()) this.view.yaw = this.turning.to;
    this.wake();
  }

  // ---------------------------------------------------------------- Drawing it

  /** Draws it at the next frame, and goes on for as long as something moves. */
  wake() {
    if (!this.asleep || !this.map || !this.seen) return;
    this.asleep = false;
    this.last = null;
    requestAnimationFrame(this.frame);
  }

  frame() {
    this.asleep = true;
    const { w, h } = this.size;
    // Not on the screen: it is drawn when it is.
    if (this.box.clientWidth === 0 || this.box.clientHeight === 0) return;
    const now = performance.now();
    const moving = this.animate(now);
    this.aim(w, h);
    if (this.lit.group.parent !== this.scene) this.scene.add(this.lit.group);
    if (this.live) this.gl.render(this.scene, this.camera);
    else {
      this.gl.render(this.scene, this.camera);
      const c = this.canvas;
      [c.width, c.height] = [this.gl.domElement.width, this.gl.domElement.height];
      c.getContext('2d').drawImage(this.gl.domElement, 0, 0);
    }
    this.placeMarks();
    if (!moving) return;
    this.pace(now);
    this.asleep = false;
    requestAnimationFrame(this.frame);
  }

  /** A device too slow for it gets fewer pixels, then no shadows. */
  pace(now) {
    if (this.last !== null && this.live) {
      this.slow = now - this.last > 34 ? this.slow + 1 : Math.max(0, this.slow - 1);
      if (this.slow > 24 && this.quality < 3) {
        this.quality += 1;
        this.slow = 0;
        if (this.quality === 3) this.lit.sun.castShadow = false;
      }
    }
    this.last = now;
  }

  /** Sets the camera and the sun for a picture `w` by `h`. */
  aim(w, h) {
    const sharp = Math.min(window.devicePixelRatio || 1, [2, 1.5, 1, 1][this.quality]);
    const known = `${w} ${h} ${sharp}`;
    if (!this.live || this.sized !== known) {
      this.sized = known;
      this.gl.setPixelRatio(sharp);
      this.gl.setSize(w, h, false);
    }
    const s = stand(this.view, { w, h });
    const { camera } = this;
    camera.fov = (2 * Math.atan(h / 2 / s.lens) * 180) / Math.PI;
    camera.aspect = w / h;
    camera.near = Math.max(0.2, s.far * 0.3);
    camera.far = s.far * 4;
    camera.position.set(...s.eye);
    camera.up.set(...s.up);
    camera.lookAt(this.view.x, 0, this.view.z);
    camera.updateProjectionMatrix();
    // The sun lights what is in sight, and goes round with the camera, so units are always lit from our left.
    const reach = Math.min(26, Math.max(4, (Math.max(w, h) / this.view.hex) * HEX_WIDTH * 0.75));
    const { sun } = this.lit;
    const [a, b] = [Math.cos(this.view.yaw), Math.sin(this.view.yaw)];
    const [x, z] = [-0.55, 0.62];
    sun.position.set(this.view.x + (x * a + z * b) * reach * 2, reach * 2.3, this.view.z + (z * a - x * b) * reach * 2);
    sun.target.position.set(this.view.x, 0, this.view.z);
    if (sun.userData.reach !== reach) {
      sun.userData.reach = reach;
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 6 });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }

  /** Puts everything that moves where it is at `now`. Returns whether anything goes on moving. */
  animate(now) {
    let moving = false;
    if (this.turning) {
      const left = this.turning.to - this.view.yaw;
      this.view.yaw = Math.abs(left) < 0.004 ? this.turning.to : this.view.yaw + left * 0.22;
      if (this.view.yaw === this.turning.to) this.turning = null;
      else moving = true;
    }
    for (const u of this.units.values()) moving = this.stand(u, now) || moving;
    for (const e of this.effects) moving = this.strike(e, now) || moving;
    if (this.floater) moving = this.float(now) || moving;
    if (this.beacon.visible && !calm()) {
      this.beacon.scale.setScalar(1 + 0.035 * Math.sin(now / 250));
      moving = moving || this.live;
    }
    return moving;
  }

  /** Puts a unit where it is on its walk, or where it stands. Returns whether it goes on walking. */
  stand(u, now) {
    const { root, body, figure: f } = u;
    let { x, y, z } = u.at;
    u.walking = false;
    let step = 0;
    if (u.walk?.points.length > 1) {
      const t = since(u.walk.event, now) / glideMs;
      const legs = u.walk.points.length - 1;
      const i = Math.min(legs - 1, Math.floor(t));
      const [a, b] = [u.walk.points[i], u.walk.points[i + 1]];
      u.yaw = Math.atan2(b.x - a.x, b.z - a.z);
      if (t < legs) {
        const k = t - i;
        [x, y, z] = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k];
        // It leaps to what is higher or lower.
        if (a.y !== b.y) y += Math.sin(Math.PI * k) * 0.5;
        u.walking = true;
        step = t;
      }
    }
    root.position.set(x, y, z);
    // At rest it does not turn its back on us.
    const aside = Math.atan2(Math.sin(u.yaw - this.view.yaw), Math.cos(u.yaw - this.view.yaw));
    body.rotation.set(0, u.walking ? u.yaw : this.view.yaw + Math.max(-ASIDE, Math.min(ASIDE, aside)), 0);
    body.position.set(0, 0, 0);
    f.object.rotation.set(0, 0, 0);
    f.object.position.set(0, 0, 0);
    if (f.robot) {
      stride(f, step * 0.9, u.walking ? 1 : 0);
      if (u.walking && !calm()) body.position.y = Math.abs(Math.sin(step * 0.9 * 2 * Math.PI)) * 0.05;
    } else if (typeof u.cell.wire === 'string' && u.cell.wire === 'base') f.object.position.y = 0.06;
    const blow = u.falls && this.effects.find((e) => e.strike.event === u.falls);
    const down = blow ? Math.min(1, Math.max(0, (since(u.falls, now) / blow.time - blow.lands) / 0.4)) : u.falls ? 1 : 0;
    root.visible = down < 1;
    root.scale.setScalar(1 - down * down);
    if (down > 0) {
      // Put out: over on its back, and there is only its parts left (ascii/scrap.js).
      f.object.rotation.x = -1.42 * down;
    } else if (u.slumps && f.robot) {
      // Off: it hangs its head and arms.
      f.limbs.body.rotation.x = 0.16;
      f.limbs.armR.rotation.x = 0.5;
      f.limbs.armL.rotation.x = 0.5;
    }
    return u.walking;
  }

  /** Shows a strike as it is at `now`, and moves those in it. Returns whether it goes on. */
  strike(e, now) {
    const t = since(e.strike.event, now) / e.time;
    e.group.visible = t < 1;
    if (t >= 1) return false;
    e.update(t);
    const by = this.unitOf(e.strike.unit);
    const to = this.unitOf(e.strike.target);
    const [dx, dz] = [e.b.x - e.a.x, e.b.z - e.a.z];
    const n = Math.hypot(dx, dz) || 1;
    const way = Math.atan2(dx, dz);
    if (by) {
      by.yaw = way;
      by.body.rotation.y = way;
      const { limbs, robot } = by.figure;
      if (isShot(e.strike.weapon)) {
        // It holds the gun up, and its kick throws it back.
        if (robot) limbs.armR.rotation.x = -0.75 * Math.min(1, t * 8) * (t > 0.7 ? (1 - t) / 0.3 : 1);
        const kick = recoil((t - 0.08) / 0.3) * 0.1;
        by.body.position.set((-dx / n) * kick, 0, (-dz / n) * kick);
      } else {
        const { lean, swing } = lunge(t);
        by.body.position.set((dx / n) * lean * 0.75, 0, (dz / n) * lean * 0.75);
        if (robot) {
          limbs.armR.rotation.x = swing < 0 ? swing * 1.7 : -1.7 + swing * 2.1;
          limbs.body.rotation.y = -swing * 0.35;
        }
      }
    }
    if (to && !e.strike.miss) {
      const back = recoil((t - e.lands) / 0.4) * (e.strike.out ? 0.34 : 0.18);
      to.body.position.x += (dx / n) * back;
      to.body.position.z += (dz / n) * back;
    }
    return true;
  }

  /** Puts the held unit over the pointer. Returns whether it bobs. */
  float(now) {
    const { root, body, ring } = this.floater;
    const h = this.point?.hex;
    const at = h ? this.cells.get(name(h)) && middle(this.cells.get(name(h))) : this.point && this.under(this.point.x, this.point.y);
    root.visible = Boolean(at);
    if (!at) return false;
    root.position.set(at.x, 0, at.z);
    body.position.y = 0.5 + (calm() ? 0 : 0.05 * Math.sin(now / 260));
    body.rotation.y = this.view.yaw + REST;
    ring.visible = false;
    return !calm();
  }
}

// ---------------------------------------------------------------- The mouse

/**
 * Lets the mouse play on `board`: over a hex, a press on one, a drag of a unit (hooks as for render.js drawEmojiMap), a drag of
 * the board with the left or middle button, and round it with the right one, or with Shift.
 */
export function mouse(board) {
  const { box } = board;
  let press = null;
  const over = (h) => {
    if (same(h, board.hover) || h === board.hover) return;
    board.hover = h;
    board.drawBeacon();
    board.wake();
    if (h) board.hooks.onEnter?.(h);
    else board.hooks.onLeave?.();
  };
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || press || !board.map) return;
    if (e.target.closest('input, textarea, select, a, button')) return;
    const h = board.hexAt(e.clientX, e.clientY);
    const unit = e.button === 0 && !e.shiftKey && Boolean(h && board.hooks.canDrag?.(h));
    press = { id: e.pointerId, button: e.button, x: e.clientX, y: e.clientY, h, at: board.under(e.clientX, e.clientY), does: unit ? 'unit' : e.button === 2 || e.shiftKey ? 'orbit' : 'pan', moved: false };
    if (e.button === 1) e.preventDefault();
  });
  box.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !board.map) return;
    const [dx, dy] = press ? [e.clientX - press.x, e.clientY - press.y] : [0, 0];
    if (press && !press.moved && press.does !== 'unit' && Math.hypot(dx, dy) >= SLOP) {
      press.moved = true;
      // Held from here, so the drag goes on off the map.
      box.setPointerCapture(press.id);
      box.classList.add('dragging');
    }
    if (press?.moved && press.does !== 'unit') {
      [press.x, press.y] = [e.clientX, e.clientY];
      // The ground stays under the pointer.
      if (press.does === 'orbit') board.orbit(-dx * 0.008, dy * 0.006);
      else if (press.at) board.hold(press.at, e.clientX, e.clientY);
      else board.pan(dx, dy);
      return;
    }
    const h = board.hexAt(e.clientX, e.clientY);
    board.point = { x: e.clientX, y: e.clientY };
    // Once the pointer reaches another hex, the unit is picked up.
    if (press?.does === 'unit' && !press.moved && h && !same(h, press.h)) {
      press.moved = true;
      board.hooks.onGrab?.(press.h);
    }
    over(h);
    if (board.floater) board.wake();
  });
  const end = (e) => {
    if (!press || e.pointerId !== press.id || e.button !== press.button) return;
    const { does, moved, h, button } = press;
    press = null;
    box.classList.remove('dragging');
    if (moved && does !== 'unit') return;
    const now = board.hexAt(e.clientX, e.clientY);
    // Let go over another hex, a unit is dropped there; back on its own it stays held.
    if (moved) {
      if (now && !same(now, h)) (board.hooks.onDrop ?? board.hooks.onPress)?.(now, 0);
    } else if (button !== 0 || (now && same(now, h))) board.hooks.onPress?.(now, button);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', () => {
    press = null;
    box.classList.remove('dragging');
  });
  box.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || press?.moved) return;
    board.point = null;
    over(null);
    if (board.floater) board.wake();
  });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  box.addEventListener('dragstart', (e) => e.preventDefault());
}
