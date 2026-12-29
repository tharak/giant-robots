// A robot of the duel, to be drawn: its limbs on their joints, the plates that can be shot off them, the pistons between them, and
// how badly each limb is hurt. What it looks like is paint.js; how it moves, moves.js.

import * as T from '../vendor/three.js';
import { FIELDS, MARK } from './mech-file.js';
import { lostOf, pieces } from './pieces.js';
import { MATERIALS, coat, metal, stencil, onSheet } from './paint.js';

const NORMAL = { place: true, normal: true, atlas: true, tile: true, kind: true };

/** The limbs that wear with each part of the rules' robot (combat/robots.js PARTS); not every robot has a tail, or hind legs. */
export const LIMBS_OF = Object.freeze({
  sensor: ['head'], head: ['head'], chest: ['torso'], waist: ['pelvis', ...Array.from({ length: 8 }, (_, i) => `tail${i + 1}`)],
  armR: ['padR', 'upR', 'foreR'], handR: ['handR', 'weapon'], armL: ['padL', 'upL', 'foreL'], handL: ['handL'],
  legR: ['thighR', 'shinR', 'thighHR', 'shinHR'], footR: ['footR', 'footHR'], legL: ['thighL', 'shinL', 'thighHL', 'shinHL'], footL: ['footL', 'footHL'],
});

/** What is smaller than this across is a bolt, not a plate: 0.3 m, in the numbers a place is stored in. */
const LEAST = (0.3 / 8) * 32767;
/** How worn a limb looks by its part's condition, 0 to 4. */
const HURT = [0, 0.3, 0.52, 0.74, 1];
/** The set of plates that can't come off, and the one that is no plate: what is only to be seen once some are off (tools/mech/kit.py FRAME). */
const [BODY, FRAME] = [0, 4];

const rodShape = new Map();
/** A cylinder a metre long, from the origin along +y, of the material `name`. */
function cylinder(name) {
  if (!rodShape.has(name)) {
    const n = 18;
    const g = new T.BufferGeometry();
    const place = [], normal = [], tile = [], index = [];
    const rings = [[0.86, 0, 0], [1, 0.012, 1], [1, 0.988, 1], [0.86, 1, 0]];
    rings.forEach(([r, y]) => {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        place.push(Math.sin(a) * r, y, Math.cos(a) * r);
        normal.push(Math.sin(a), 0, Math.cos(a));
        tile.push(i / n / 24, y / 16);
      }
    });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
      const a = k * (n + 1) + i;
      index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
    }
    const count = place.length / 3;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(place), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('atlas', new T.BufferAttribute(new Float32Array(count * 2).fill(0.004), 2));
    g.setAttribute('tile', new T.BufferAttribute(new Float32Array(tile), 2));
    const kind = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) kind[i * 4] = MATERIALS.indexOf(name);
    g.setAttribute('kind', new T.BufferAttribute(kind, 4, true));
    g.setIndex(index);
    rodShape.set(name, g);
  }
  return rodShape.get(name);
}

const shapes = new WeakMap();
/** The geometry of every plate of every limb of the robot in `file` (mech-file.js), made once for all robots of its kind. */
function shapesOf(file) {
  if (shapes.has(file)) return shapes.get(file);
  const out = {};
  for (const [name, limb] of Object.entries(file.limbs)) {
    if (limb.mirrors) continue;
    const at = {};
    for (const field of Object.keys(FIELDS)) at[field] = new T.BufferAttribute(limb.corners[field], FIELDS[field][1], NORMAL[field]);
    out[name] = Object.entries(limb.plates).map(([plate, index]) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', at.place);
      for (const field of ['normal', 'atlas', 'tile', 'kind']) g.setAttribute(field, at[field]);
      g.setIndex(new T.BufferAttribute(index, 1));
      // Where this plate is, by its own corners.
      const box = new T.Box3();
      const p = new T.Vector3();
      for (let i = 0; i < index.length; i += 3) box.expandByPoint(p.fromBufferAttribute(at.place, index[i]));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new T.Sphere());
      g.userData.large = limb.large[plate];
      return { plate: Number(plate), geometry: g };
    });
  }
  shapes.set(file, out);
  return out;
}

/** Frees the geometry of the robot in `file`, when none of its kind is left. */
export function forget(file) {
  for (const { geometry } of Object.values(shapes.get(file) ?? {}).flat()) geometry.dispose();
  shapes.delete(file);
}

/** Shadows, and the mirror (its camera's userData.coarse), are drawn without the bolts and hoses, the last of a set's triangles. */
function coarse(_gl, _scene, camera, shadow) {
  const g = this.geometry;
  g.setDrawRange(0, shadow?.isCamera || camera.userData.coarse ? g.userData.large ?? Infinity : Infinity);
}

/** The single plates of a set, found once. */
const single = new WeakMap();
function piecesOf(geometry) {
  if (!single.has(geometry)) single.set(geometry, pieces(geometry.attributes.position.array, geometry.index.array, LEAST));
  return single.get(geometry);
}
/** The corners of `whole` with only the triangles `index`; `known`: its single plates, if it is to be told apart again. */
function part(whole, index, known = null) {
  const g = new T.BufferGeometry();
  for (const [name, a] of Object.entries(whole.attributes)) g.setAttribute(name, a);
  g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1));
  g.boundingBox = new T.Box3();
  const p = new T.Vector3();
  for (const i of index) g.boundingBox.expandByPoint(p.fromBufferAttribute(whole.attributes.position, i));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere());
  if (known) single.set(g, known);
  return g;
}
const middle = ({ lo, hi }) => new T.Vector3(...lo.map((v, k) => (v + hi[k]) / 2 / 32767));
/** How far the plate `piece` of `set` is from `at`, in the space of their limb. */
function gap({ set, piece }, at) {
  const box = new T.Box3(new T.Vector3(...piece.lo).divideScalar(32767).multiply(set.mesh.scale), new T.Vector3(...piece.hi).divideScalar(32767).multiply(set.mesh.scale));
  return new T.Box3().setFromPoints([box.min, box.max]).distanceToPoint(at);
}

const UP = new T.Vector3(0, 1, 0);
const [v0, v1, v2] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];

export class Mech {
  /** The robot `sign` out of its `file`, in `livery` (paint.js liveryOf), painted with `maps`: the pictures all share (studio.js pictures), and its own `masks`. */
  constructor(sign, file, maps, livery) {
    this.sign = sign;
    this.file = file;
    this.info = file.info;
    this.light = new T.Color(livery.light);
    this.root = new T.Group();
    this.paint = coat(livery, maps);
    this.joints = {};
    this.plates = []; // { limb, plate, mesh }
    this.hurts = {};
    this.lost = {}; // by limb, its single plates: { set, piece, gone }
    const made = shapesOf(file);
    for (const [name, limb] of Object.entries(file.limbs)) {
      const joint = new T.Group();
      joint.name = name;
      joint.position.set(...limb.at);
      joint.rest = joint.position.clone();
      (limb.parent ? this.joints[limb.parent] : this.root).add(joint);
      this.joints[name] = joint;
      const own = this.hurts[name] = { uHurt: { value: 0 }, uHeat: { value: 0 } };
      const material = metal(this.paint, own);
      for (const { plate, geometry } of made[limb.mirrors ?? name]) {
        const mesh = new T.Mesh(geometry, material);
        mesh.scale.set(limb.mirrors ? -file.metres : file.metres, file.metres, file.metres);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.onBeforeShadow = mesh.onBeforeRender = coarse;
        mesh.visible = plate !== FRAME;
        joint.add(mesh);
        this.plates.push({ limb: name, plate, mesh });
      }
    }
    for (const d of file.decals) this.#mark(d, maps.decals, livery);
    this.pistons = file.pistons.map(([a, at, b, to, r]) => {
      const part = (material, w) => {
        const mesh = new T.Mesh(cylinder(material), metal(this.paint, this.hurts[a]));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.scale.set(w, 1, w);
        this.root.add(mesh);
        return mesh;
      };
      return { a: this.joints[a], at: new T.Vector3(...at), b: this.joints[b], to: new T.Vector3(...to), barrel: part('gun', r), rod: part('rod', r * 0.62), length: null };
    });
  }

  #mark({ limb, plate, picture, corners }, sheet, livery) {
    const n = corners.length / MARK;
    const [place, normal, uv] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 2)];
    const name = picture === 'number' ? livery.number : picture === 'sign' || picture === 'name' ? `${picture}-${this.sign}` : picture;
    for (let i = 0; i < n; i++) {
      const c = corners.subarray(i * MARK, (i + 1) * MARK);
      place.set(c.subarray(0, 3), i * 3);
      normal.set(c.subarray(3, 6), i * 3);
      uv.set(onSheet(name, c[6], c[7]), i * 2);
    }
    const g = new T.BufferGeometry();
    for (const [field, array, size] of [['position', place, 3], ['normal', normal, 3], ['uv', uv, 2]]) g.setAttribute(field, new T.BufferAttribute(array, size));
    const mesh = new T.Mesh(g, stencil(sheet, this.paint, this.hurts[limb]));
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    this.joints[limb].add(mesh);
    g.computeBoundingBox();
    this.plates.push({ limb, plate, mesh, painted: true, middle: g.boundingBox.getCenter(new T.Vector3()) });
  }

  /** Puts the pistons between their limbs, wherever those are now. */
  settle() {
    this.root.updateMatrixWorld(true);
    const back = this.root.matrixWorld.clone().invert();
    for (const p of this.pistons) {
      const from = v0.copy(p.at).applyMatrix4(p.a.matrixWorld).applyMatrix4(back);
      const to = v1.copy(p.to).applyMatrix4(p.b.matrixWorld).applyMatrix4(back);
      const way = v2.subVectors(to, from);
      const long = way.length();
      p.length ??= long;
      way.divideScalar(long || 1);
      p.barrel.quaternion.setFromUnitVectors(UP, way);
      p.rod.quaternion.copy(p.barrel.quaternion);
      p.barrel.position.copy(from);
      p.barrel.scale.y = Math.min(long, p.length * 0.56);
      p.rod.position.copy(from).addScaledVector(way, p.length * 0.1);
      p.rod.scale.y = Math.max(0.01, long - p.length * 0.1);
    }
  }

  /**
   * Shows its `parts` in their conditions (0 to 4). Those of its plates that come off are the nearest to `at`, where it was struck (in the
   * world). Returns them: [{ geometry, material, matrixWorld }, ...], each still where it was.
   */
  hurt(parts, at = null) {
    const worst = {};
    for (const [part, limbs] of Object.entries(LIMBS_OF)) for (const limb of limbs) worst[limb] = Math.max(worst[limb] ?? 0, parts[part] ?? 0);
    const off = [];
    for (const [limb, level] of Object.entries(worst)) {
      if (limb === 'weapon' || !this.joints[limb]) continue;
      const own = this.hurts[limb];
      if (HURT[level] > own.uHurt.value) own.uHeat.value = 1;
      own.uHurt.value = HURT[level];
      off.push(...this.#shed(limb, level, at));
    }
    return off;
  }

  /** Takes the plates off `limb` that it has no more in the condition `level`. */
  #shed(limb, level, at) {
    if (lostOf(9, level) === 0) return [];
    const sets = this.plates.filter((p) => p.limb === limb && !p.painted && p.plate !== BODY && p.plate !== FRAME);
    const all = this.lost[limb] ??= sets.flatMap((set) => piecesOf(set.mesh.geometry).map((piece) => ({ set, piece, gone: false })));
    const want = lostOf(all.length, level) - all.filter((x) => x.gone).length;
    if (want <= 0) return [];
    const near = at && this.joints[limb].worldToLocal(at.clone());
    const away = ({ set, piece }) => (near ? middle(piece).multiply(set.mesh.scale).distanceTo(near) : piece.index.length % 97);
    const going = all.filter((x) => !x.gone).sort((a, b) => away(a) - away(b)).slice(0, want);
    for (const x of going) x.gone = true;
    for (const set of new Set(going.map((x) => x.set))) {
      const left = all.filter((x) => x.set === set && !x.gone);
      set.mesh.visible = left.length > 0;
      if (left.length) set.mesh.geometry = part(set.mesh.geometry, left.flatMap((x) => x.piece.index), piecesOf(set.mesh.geometry));
    }
    for (const p of this.plates) {
      if (p.limb !== limb) continue;
      if (p.plate === FRAME) p.mesh.visible = true;
      // A marking goes with the plate it is on.
      if (p.painted && p.plate !== BODY) {
        const own = all.filter((x) => x.set.plate === p.plate);
        const on = own.reduce((best, x) => (!best || gap(x, p.middle) < gap(best, p.middle) ? x : best), null);
        if (on?.gone) p.mesh.visible = false;
      }
    }
    return going.map(({ set, piece }) => ({ geometry: part(set.mesh.geometry, piece.index), material: set.mesh.material, matrixWorld: set.mesh.matrixWorld.clone() }));
  }

  /** Is its weapon still there to be seen? */
  get holds() {
    return this.joints.weapon.visible;
  }

  /** Takes its weapon away, drones and all. Returns the plates of it, as `hurt` does. */
  drop() {
    const limbs = new Set(['weapon', ...(this.info.weapon.drones ?? [])]);
    this.root.updateMatrixWorld(true);
    this.joints.weapon.visible = false;
    return this.plates.filter((p) => limbs.has(p.limb) && !p.painted && p.plate !== FRAME).map((p) => p.mesh);
  }

  /** Frees what only this robot has: what it was painted with, and the plates that were cut. */
  dispose() {
    const shared = new Set([...Object.values(shapesOf(this.file)).flat().map((x) => x.geometry), ...rodShape.values()]);
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material.dispose();
      if (!shared.has(o.geometry)) o.geometry.dispose();
    });
  }

  /** What was hot cools; `dt` in seconds. */
  cool(dt) {
    for (const own of Object.values(this.hurts)) own.uHeat.value *= Math.exp(-dt * 0.5);
  }

  /** Its lights: 1 as they are, 0 dark. */
  power(x) {
    this.paint.uPower.value = 9 * x;
  }
}
