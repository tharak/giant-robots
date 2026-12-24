// A robot put together out of its parts' models (body.js) and what it carries (gear.js): each part from its own set, where the
// others hold it. The pieces come limb by limb, so what draws them can move an arm or a leg.

import { MOUNTS, BODY_SLOTS, WEAPONS } from '../combat/robots.js';
import { BODY, HIP, WAIST } from './body.js';
import { WEAPON, fixed } from './gear.js';
import { move, mirror, turnX, turnY, turnZ, scale, bounds, join, reach } from './mesh.js';

/** The limbs a robot moves by: its body with the head on it, two arms and two legs. */
export const LIMBS = Object.freeze(['body', 'armR', 'armL', 'legR', 'legL']);

const made = new Map();
/** The model of the part in `slot` of the set `make` (null for a bare frame): see body.js BODY. Made once. */
export function partModel(make, slot) {
  const set = make in BODY ? make : 'Frame';
  const name = `${set} ${slot}`;
  if (!made.has(name)) made.set(name, BODY[set][slot]());
  return made.get(name);
}

const isWeapon = (kind) => kind in WEAPONS && kind !== 'ram';
/** These stay on the back, and shoot from there. */
const ON_BACK = new Set(['cannon', 'drones']);

/**
 * Where the weapons and attachments of `spec` go: { right, left, fixed }. The first weapon is in the right hand and the next in
 * the left, or in the hand of the arm it is fixed on; a shield is on the left arm. What no hand is free for, and all the rest, is
 * `fixed` on its mount. Each is { kind, on }.
 */
export function carried(spec) {
  const all = spec.attachments?.length ? spec.attachments : [spec.main, spec.off].filter((kind) => kind && isWeapon(kind)).map((kind) => ({ kind, on: ON_BACK.has(kind) ? 'onBack' : null }));
  const out = { right: null, left: null, fixed: [] };
  for (const a of [...all.filter((x) => x.kind === 'shield'), ...all.filter((x) => x.kind !== 'shield')]) {
    const first = a.on === 'onArmL' || (a.kind === 'shield' && a.on !== 'onArmR') ? 'left' : 'right';
    const hand = [first, first === 'left' ? 'right' : 'left'].find((h) => out[h] === null);
    if (isWeapon(a.kind) && !ON_BACK.has(a.kind) && hand) out[hand] = a;
    else out.fixed.push(a);
  }
  return out;
}

/** What the right hand holds, at its grip. */
function inHand(kind) {
  if (kind === 'shield') return move(turnY(WEAPON.shield(), -28), -0.25, 0.35, 0.1);
  if (kind === 'rifle' || kind === 'gun') return turnX(WEAPON[kind](), 6);
  // A blade leans forward and out.
  return turnZ(turnX(WEAPON[kind](), kind === 'lance' ? 16 : 24), kind === 'lance' ? 5 : 12);
}

/** Where on each mount a thing is fixed: the limb, the place on it and which way it stands out, given the models of the parts. */
const PLACES = Object.freeze({
  onHead: ({ head, neck }) => ({ limb: 'body', at: add(neck, head.top), turn: (m) => scale(turnX(m, -90), 0.8) }),
  onChest: ({ chest, trunk }) => ({ limb: 'body', at: add(trunk, chest.front), turn: (m) => scale(m, 0.8) }),
  onWaist: ({ waist }) => ({ limb: 'body', at: add([0, HIP, 0], waist.front), turn: (m) => scale(m, 0.7) }),
  onBack: ({ chest, trunk }) => ({ limb: 'body', at: add(trunk, chest.back), turn: (m) => turnY(m, 180) }),
  onArmR: ({ armR }) => onSide('armR', armR.arm, -1, -1.35, 0.3),
  onArmL: ({ armL }) => onSide('armL', armL.arm, 1, -1.35, 0.3),
  onLegR: ({ legR }) => onSide('legR', legR.leg, -1, -1.1, 0.05),
  onLegL: ({ legL }) => onSide('legL', legL.leg, 1, -1.1, 0.05),
});
/** The outer side of a limb, at the height `y`: `s` is -1 for a right one and 1 for a left one. A thin limb is met nearer the middle. */
function onSide(limb, mesh, s, y, z) {
  const met = [z, 0].map((at) => ({ at, t: reach(mesh, [s * 9, y, at], [-s, 0, 0]) })).find(({ t }) => t !== null) ?? { at: 0, t: 8.6 };
  return { limb, at: [s * (9 - met.t - 0.06), y, met.at], turn: (m) => scale(turnY(m, s * 90), 0.78) };
}
const add = (a, b) => a.map((v, i) => v + b[i]);

/**
 * The robot of `spec` (combat/robots.js) in 3D: { pieces, joints, height }. A piece is { part, slot, limb, make, mesh, gear }: `part`,
 * the robot's part whose condition it shows, `slot` the body part it is on, `make` the set that is from, and `gear` the kind of an attachment, null for a part
 * of the body. Its mesh is placed from its limb's joint; `joints` says where on the robot each limb's is.
 */
export function robotModel(spec) {
  const make = (slot) => spec.makes?.[slot] ?? null;
  const m = Object.fromEntries(BODY_SLOTS.map((slot) => [slot, partModel(make(slot), slot)]));
  const trunk = [0, HIP + WAIST, 0];
  const neck = add(trunk, m.chest.neck);
  const [sx, sy, sz] = m.chest.shoulder;
  const { hip } = m.waist;
  const joints = { body: [0, 0, 0], armR: add(trunk, [sx, sy, sz]), armL: add(trunk, [-sx, sy, sz]), legR: [-hip, HIP, 0], legL: [hip, HIP, 0] };
  const pieces = [];
  const put = (part, slot, limb, mesh, gear = null) => pieces.push({ part, slot, limb, make: make(slot), mesh, gear });
  put('waist', 'waist', 'body', move(m.waist.waist, 0, HIP, 0));
  put('chest', 'chest', 'body', move(m.chest.chest, ...trunk));
  put('head', 'head', 'body', move(m.head.head, ...neck));
  put('sensor', 'head', 'body', move(m.head.sensor, ...neck));
  for (const s of ['R', 'L']) {
    put(`arm${s}`, `arm${s}`, `arm${s}`, m[`arm${s}`].arm);
    put(`hand${s}`, `arm${s}`, `arm${s}`, m[`arm${s}`].hand);
    put(`leg${s}`, `leg${s}`, `leg${s}`, m[`leg${s}`].leg);
    put(`foot${s}`, `leg${s}`, `leg${s}`, m[`leg${s}`].foot);
  }
  const held = carried(spec);
  const inRight = held.right && inHand(held.right.kind);
  const inLeft = held.left && mirror(inHand(held.left.kind));
  // A weapon shows the condition of what carries it: its mount's part, or the hand of an arm.
  const partOf = (a, hand) => (a.on && !a.on.startsWith('onArm') ? MOUNTS[a.on].part : hand);
  if (inRight) put(partOf(held.right, 'handR'), 'armR', 'armR', move(inRight, ...m.armR.grip), held.right.kind);
  if (inLeft) put(partOf(held.left, 'handL'), 'armL', 'armL', move(inLeft, ...m.armL.grip), held.left.kind);
  for (const a of held.fixed) {
    const { limb, at, turn } = PLACES[a.on ?? 'onBack']({ ...m, trunk, neck });
    const { part } = MOUNTS[a.on ?? 'onBack'];
    put(part, part, limb, move(turn(fixed(a.kind)), ...at), a.kind);
  }
  return { pieces, joints };
}

/** The whole of `model` (robotModel) as one mesh, standing as it was made. */
export const whole = ({ pieces, joints }) => join(pieces.map((p) => move(p.mesh, ...joints[p.limb])));
/** The box round `model`: see mesh.js bounds. */
export const sizeOf = (model) => bounds(whole(model));
