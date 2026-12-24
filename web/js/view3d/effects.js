// The blows of a fight in 3D: a blade swung, a beam, a shell, drones that fly to the enemy, shoot and come back, and what is
// seen where they hit. Each lasts as long as the strike's text (game/session.js STRIKE_MS), or less.

import * as T from '../vendor/three.js';
import { DRONE } from '../models/gear.js';
import { geometryOf, modelMaterial } from './gl.js';

const STRIKE_MS = 900;
/** The weapons that shoot; any other strikes hand to hand. */
const SHOOTS = new Set(['rifle', 'gun', 'cannon', 'drones']);
export const isShot = (weapon) => SHOOTS.has(weapon);
/** When the blow lands, as a share of the strike's time. */
export const LANDS = { rifle: 0.24, gun: 0.24, cannon: 0.42, drones: 0.5, melee: 0.34 };

const glow = (colour, opacity = 1) => new T.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
/** A ball of light, brightest in its middle and gone at its rim. */
const flare = (colour) => new T.ShaderMaterial({
  uniforms: { colour: { value: new T.Color(colour) }, strength: { value: 1 } },
  vertexShader: 'varying vec3 n; varying vec3 at; void main() { n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); at = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 colour; uniform float strength; varying vec3 n; varying vec3 at; void main() { float f = max(0.0, dot(normalize(n), normalize(-at))); gl_FragColor = vec4(mix(colour, vec3(1.0), pow(f, 6.0) * 0.8), min(1.0, pow(f, 2.2) * strength));\n#include <colorspace_fragment>\n}',
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
});
const ballShape = new T.SphereGeometry(1, 24, 16);
const boltShape = new T.SphereGeometry(1, 6, 5);
const droneMaterial = modelMaterial();
const drones = new Map();
const droneShape = (side) => {
  if (!drones.has(side)) drones.set(side, geometryOf([{ mesh: DRONE() }], side));
  return drones.get(side);
};
const ease = (t) => t * t * (3 - 2 * t);
const between = (a, b, t) => a.clone().lerp(b, t);
/** A repeatable number from 0 to 1. */
const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); };

/** Sparks that fly from `at`, and a flash; more of both the harder the hit. */
function burst(at, colour, size) {
  const group = new T.Group();
  const flash = new T.Mesh(ballShape, flare(colour));
  flash.position.copy(at);
  const n = Math.round(10 + size * 16);
  const ways = Array.from({ length: n }, (_, i) => new T.Vector3(chance(i) - 0.5, chance(i + 40) * 0.9, chance(i + 80) - 0.5).normalize().multiplyScalar(0.5 + chance(i + 120)));
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
  const sparks = new T.Points(g, new T.PointsMaterial({ color: colour, size: 0.1 + size * 0.05, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
  sparks.frustumCulled = false;
  group.add(flash, sparks);
  return {
    group,
    show(t) {
      group.visible = t > 0 && t < 1;
      if (!group.visible) return;
      flash.scale.setScalar(size * (0.35 + ease(Math.min(1, t * 2.4)) * 0.65));
      flash.material.uniforms.strength.value = Math.max(0, 1.3 * (1 - t * 1.6));
      const p = g.attributes.position;
      ways.forEach((w, i) => p.setXYZ(i, at.x + w.x * t * size * 1.7, Math.max(0.05, at.y + w.y * t * size * 1.5 - t * t * 0.9), at.z + w.z * t * size * 1.7));
      p.needsUpdate = true;
      sparks.material.opacity = 1 - t;
    },
  };
}

/** A streak of light from `a` to `b` that is `long` long, seen between `from` and `to` of the strike's time. */
function streak(a, b, colour, from, to, { thick = 0.045, long = 0.9 } = {}) {
  const mesh = new T.Mesh(boltShape, glow(colour));
  const way = b.clone().sub(a);
  const far = way.length();
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), way.clone().normalize());
  mesh.scale.set(thick, thick, Math.min(long, far) / 2);
  return { group: mesh, show(t) {
    const k = (t - from) / (to - from);
    mesh.visible = k >= 0 && k <= 1;
    if (mesh.visible) mesh.position.copy(between(a, b, k));
  } };
}

/**
 * The strike `s` (view.js `strikes`) from the figure at `from` to the one at `to` (points of the board), by a side of the colour
 * `side`: { group, time, update(t), lands }. `t` runs from 0 to 1 over its `time`; `lands` is when it hits.
 */
export function strikeOf(s, from, to, side) {
  const group = new T.Group();
  const parts = [];
  const add = (...p) => p.forEach((x) => { parts.push(x); group.add(x.group); });
  const lands = LANDS[s.weapon] ?? LANDS.melee;
  // A cannon stands on the shoulder.
  const muzzle = new T.Vector3(from.x, from.y + (s.weapon === 'cannon' ? 1.6 : 1.05), from.z);
  const chest = new T.Vector3(to.x, to.y + 0.95, to.z);
  // A miss goes by, over its shoulder.
  const aim = s.miss ? chest.clone().add(new T.Vector3(chest.z - muzzle.z, 0.5, muzzle.x - chest.x).normalize().multiplyScalar(0.62)) : chest;
  const past = s.miss ? aim.clone().add(aim.clone().sub(muzzle).normalize().multiplyScalar(1.4)) : aim;
  muzzle.add(aim.clone().sub(muzzle).normalize().multiplyScalar(0.55));
  if (s.weapon === 'rifle' || s.weapon === 'gun') {
    const shots = s.weapon === 'rifle' ? 1 : 3;
    for (let i = 0; i < shots; i++) add(streak(muzzle, past, side, 0.08 + i * 0.09, lands + i * 0.09, { thick: s.weapon === 'rifle' ? 0.07 : 0.04, long: s.weapon === 'rifle' ? 2.2 : 0.7 }));
    const flash = burst(muzzle, 0xfff2c0, 0.4);
    add({ group: flash.group, show: (t) => flash.show((t - 0.06) / 0.2) });
  } else if (s.weapon === 'cannon') {
    const shell = new T.Mesh(ballShape, flare(0xffa040));
    shell.scale.setScalar(0.24);
    const high = 0.5 + muzzle.distanceTo(past) * 0.12;
    add({ group: shell, show(t) {
      const k = (t - 0.06) / (lands - 0.06);
      shell.visible = k >= 0 && k <= 1;
      if (!shell.visible) return;
      shell.position.copy(between(muzzle, past, k));
      shell.position.y += Math.sin(Math.PI * k) * high;
    } });
    const flash = burst(muzzle, 0xffc27a, 0.7);
    add({ group: flash.group, show: (t) => flash.show((t - 0.04) / 0.28) });
  } else if (s.weapon === 'drones') {
    // Four go out, close round the enemy, shoot and come home.
    const home = new T.Vector3(from.x, from.y + 1.75, from.z);
    for (let i = 0; i < 4; i++) {
      const drone = new T.Mesh(droneShape(side), droneMaterial);
      drone.scale.setScalar(0.24);
      const post = (t) => {
        const a = (i / 4) * 2 * Math.PI + t * 2.6;
        return new T.Vector3(chest.x + Math.cos(a) * 0.95, chest.y + 0.75 + 0.18 * Math.sin(a * 2), chest.z + Math.sin(a) * 0.95);
      };
      const start = home.clone().add(new T.Vector3((i - 1.5) * 0.22, 0, 0));
      const was = start.clone();
      add({ group: drone, show(t) {
        const out = ease(Math.min(1, t / (lands - 0.12)));
        const back = ease(Math.max(0, (t - 0.72) / 0.28));
        const p = between(between(start, post(t), out), start, back);
        p.y += Math.sin(Math.PI * out) * 0.5 * (1 - back) + Math.sin(Math.PI * back) * 0.4;
        drone.position.copy(p);
        // It looks at the enemy while it is there, and where it is going on the way.
        if (out >= 1 && back <= 0) drone.lookAt(aim);
        else if (p.distanceTo(was) > 1e-3) drone.lookAt(p.clone().multiplyScalar(2).sub(was));
        was.copy(p);
      } });
      const fires = lands - 0.05 + i * 0.05;
      add(streak(post(fires), aim, side, fires, fires + 0.07, { thick: 0.035, long: 0.6 }));
    }
  }
  const hit = burst(s.miss ? past : chest, s.miss ? 0x9aa6d8 : s.out ? 0xff7a3a : 0xffd27a, s.miss ? 0.25 : s.out ? 1.9 : s.weapon === 'cannon' ? 1.1 : 0.65);
  add({ group: hit.group, show: (t) => hit.show((t - lands) / (s.out ? 0.55 : 0.36)) });
  return { group, time: STRIKE_MS, lands, update: (t) => parts.forEach((p) => p.show(t)) };
}

/** Takes the shapes and materials made for `group` alone out of the graphics card. */
export function drop(group) {
  group.traverse((o) => {
    if (o.isPoints) o.geometry.dispose();
    if (o.material && o.material !== droneMaterial) o.material.dispose();
  });
}

/** How one who strikes hand to hand moves in it, at `t` of its time: { lean, swing }: how far towards the enemy, 0 to 1, and how far the arm has come round. */
export function lunge(t) {
  const lean = t < LANDS.melee ? ease(t / LANDS.melee) : 1 - ease(Math.min(1, (t - LANDS.melee) / 0.4));
  const swing = t < 0.2 ? -ease(t / 0.2) : t < LANDS.melee ? -1 + 2 * ease((t - 0.2) / (LANDS.melee - 0.2)) : 1 - ease(Math.min(1, (t - LANDS.melee) / 0.4));
  return { lean, swing };
}
/** How one that is hit shakes, at `t` after it, 0 to 1: how far back it is thrown. */
export const recoil = (t) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t));
