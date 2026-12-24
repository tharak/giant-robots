// The units as three.js figures: a robot limb by limb, so it can walk and strike, and anything else whole.

import * as T from '../vendor/three.js';
import { robotModel, sizeOf } from '../models/robot.js';
import { UNITS } from '../models/things.js';
import { bounds, join } from '../models/mesh.js';
import { geometryOf, modelMaterial } from './gl.js';

const solid = modelMaterial();
/** Hidden from its enemies; a place it is to go to, or left; and dimmed, once it has acted. */
const MATERIALS = { solid, hiding: modelMaterial({ fade: 0.5 }), ghost: modelMaterial({ fade: 0.35, grey: 1 }) };
const DIM = modelMaterial();
DIM.color.set(0x8a8a9a);
MATERIALS.dim = DIM;

/** The geometry made lately, by what it shows: a robot unhurt since the last draw is not made again. */
const made = new Map();
const KEPT = 400;
function kept(name, make) {
  if (made.has(name)) {
    const g = made.get(name);
    made.delete(name);
    made.set(name, g);
    return g;
  }
  const g = make();
  made.set(name, g);
  if (made.size > KEPT) {
    const [oldest] = made.keys();
    made.get(oldest).dispose?.();
    made.delete(oldest);
  }
  return g;
}

const models = new Map();
/** The model of the robot `spec`, made once for each way of putting one together. */
export function modelOf(spec) {
  const name = JSON.stringify([spec.makes, spec.attachments?.length ? spec.attachments.map((a) => [a.kind, a.on]) : [spec.main, spec.off]]);
  if (!models.has(name)) models.set(name, { name, ...robotModel(spec) });
  return models.get(name);
}

const things = new Map();
const thingOf = (kind) => {
  if (!things.has(kind)) things.set(kind, UNITS[kind]());
  return things.get(kind);
};

/**
 * The figure of a unit: `wire`, a robot's spec or the name of another unit (models/things.js UNITS), its parts in the
 * conditions `parts`, for a side of the colour `side`. Returns { object, limbs, height }: `limbs` by name (models/robot.js LIMBS),
 * for a robot; a figure stands at the origin and faces +z, in the models' scale. `look`: 'solid', 'dim', 'hiding' or 'ghost'.
 */
export function figure(wire, parts = {}, side = 0x2f7bff, look = 'solid') {
  const object = new T.Group();
  const limbs = {};
  const add = (name, geometry, at) => {
    const mesh = new T.Mesh(geometry, MATERIALS[look]);
    mesh.castShadow = look !== 'ghost';
    mesh.receiveShadow = look !== 'ghost';
    mesh.position.set(...at);
    object.add(mesh);
    limbs[name] = mesh;
  };
  if (typeof wire === 'string') {
    const model = thingOf(wire);
    const levels = Object.keys(model).map((p) => parts?.[p] ?? 0);
    add('body', kept(`${wire} ${levels} ${side}`, () => geometryOf(Object.entries(model).map(([p, mesh], i) => ({ mesh, make: LIVERIES[wire] ?? null, level: levels[i] })), side)), [0, 0, 0]);
    return { object, limbs, height: bounds(join(Object.values(model))).max[1], robot: false };
  }
  const model = modelOf(wire);
  for (const [name, at] of Object.entries(model.joints)) {
    const pieces = model.pieces.filter((p) => p.limb === name);
    const levels = pieces.map((p) => parts?.[p.part] ?? 0);
    add(name, kept(`${model.name} ${name} ${levels} ${side}`, () => geometryOf(pieces.map((p, i) => ({ mesh: p.mesh, make: p.make, level: levels[i] })), side)), at);
  }
  model.height ??= sizeOf(model).max[1];
  return { object, limbs, height: model.height, robot: true };
}
/** The colours of the units that are of no set: a mothership's white hull, the grey of a tower, a scavenger's mix. */
const LIVERIES = { base: 'Gemini', tower: 'Capricorn', scavenger: 'Taurus' };

/** Puts the limbs of the robot's figure `f` in a step of its walk: `phase` in turns, `swing` how wide, 0 when it stands. */
export function stride(f, phase, swing = 1) {
  if (!f.robot) return;
  const s = Math.sin(phase * 2 * Math.PI) * swing;
  f.limbs.legR.rotation.x = s * 0.55;
  f.limbs.legL.rotation.x = -s * 0.55;
  f.limbs.armR.rotation.x = -s * 0.38;
  f.limbs.armL.rotation.x = s * 0.38;
  f.limbs.body.rotation.y = s * 0.06;
}
