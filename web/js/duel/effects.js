// What flies about in the duel: sparks, smoke and dust, shots and what sticks out of whom, the fire of a hammer's rockets, and the plates
// that come off.

import * as T from '../vendor/three.js';

const SPARKS = 700;
const PUFFS = 220;
const GRAVITY = -9.8;

const any = (lo, hi) => lo + Math.random() * (hi - lo);
const v = new T.Vector3();

/** Many small things drawn at once: `fields` are the numbers each has, by name and how many. */
function crowd(most, fields, material) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = {};
  for (const [name, size] of Object.entries(fields)) {
    at[name] = new T.InstancedBufferAttribute(new Float32Array(most * size), size);
    at[name].setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, at[name]);
  }
  g.instanceCount = 0;
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, at, geometry: g };
}

/** What is shot: how long and wide a streak of light it is, `smoke` behind it, and the `shaft` (its length) that sticks where it lands. */
const SHOTS = {
  harpoon: { long: 1.6, wide: 0.05, light: 0.5, smoke: true, shaft: 1.7 },
  bolt: { long: 2.6, wide: 0.05, light: 0.62, shaft: 1.9 },
  shell: { long: 3.2, wide: 0.17, light: 1, smoke: true },
  tracer: { long: 1.7, wide: 0.06, light: 0.8 },
};
/** How many shafts stay in the robots. */
const STUCK = 14;

let shaftShape = null;
/** A shaft a metre long along +z, its point at the origin: only what is behind the barbs is to be seen of it. */
function shaft() {
  if (shaftShape) return shaftShape;
  const rings = [[0, 0.02], [0.028, -0.16], [0.012, -0.2], [0.016, -0.24], [0.016, -0.9], [0.03, -0.905], [0.03, -0.95], [0.012, -1]];
  const n = 12;
  const [place, normal, index] = [[], [], []];
  rings.forEach(([r, z], k) => {
    const [a, b] = [rings[Math.max(0, k - 1)], rings[Math.min(rings.length - 1, k + 1)]];
    const slope = new T.Vector3(a[1] - b[1], 0, b[0] - a[0]).normalize();
    for (let i = 0; i <= n; i++) {
      const [c, d] = [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)];
      place.push(c * r, d * r, z);
      normal.push(c * slope.x, d * slope.x, slope.z);
    }
  });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  shaftShape = new T.BufferGeometry();
  shaftShape.setAttribute('position', new T.BufferAttribute(new Float32Array(place), 3));
  shaftShape.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3));
  shaftShape.setIndex(index);
  return shaftShape;
}

const FLAME_NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`;

export class Effects {
  constructor(scene, maps) {
    this.scene = scene;
    this.sparks = [];
    this.puffs = [];
    this.scraps = [];
    this.shots = [];
    this.stuck = [];
    this.jets = [];
    this.iron = new T.MeshStandardMaterial({ color: 0x6d6a66, metalness: 0.95, roughness: 0.38, side: T.DoubleSide });
    this.time = { value: 0 };
    this.hot = crowd(SPARKS + 60, { spot: 3, going: 3, look: 3, dye: 3 }, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false,
      vertexShader: `attribute vec3 spot, going, look, dye; varying vec2 at; varying vec2 heat; varying vec3 of;
        void main() {
          vec4 p = viewMatrix * vec4(spot, 1.0); vec3 way = mat3(viewMatrix) * going * look.z;
          float long_ = max(length(way), 0.001); vec3 dir = way / long_; vec3 side = normalize(cross(dir, normalize(p.xyz)));
          p.xyz += dir * (position.y * (long_ + look.x)) + side * position.x * look.x; at = position.xy * 2.0; heat = vec2(look.y, 1.0); of = dye;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying vec2 at; varying vec2 heat; varying vec3 of;
        void main() { float f = pow(max(0.0, 1.0 - abs(at.x)), 1.5) * max(0.0, 1.0 - at.y * at.y); vec3 c = mix(vec3(1.0, 0.13, 0.02), vec3(1.0, 0.62, 0.24), heat.x) * (1.5 + 26.0 * heat.x * heat.x); gl_FragColor = vec4(c * of * f, f); }`,
    }));
    this.soft = crowd(PUFFS, { spot: 3, look: 4, tint: 4 }, new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { tGrunge: { value: maps.grunge } },
      vertexShader: `attribute vec3 spot; attribute vec4 look, tint; varying vec2 at; varying vec4 col; varying vec2 seed; varying float turn;
        void main() {
          vec4 p = viewMatrix * vec4(spot, 1.0); float c = cos(look.y), s = sin(look.y);
          p.xy += mat2(c, s, -s, c) * position.xy * look.x; at = position.xy * 2.0; col = tint; seed = vec2(look.z, look.w); turn = look.y;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `uniform sampler2D tGrunge; varying vec2 at; varying vec4 col; varying vec2 seed; varying float turn;
        void main() {
          float r = length(at); if (r > 1.0) discard;
          float a = texture2D(tGrunge, at * 0.055 + seed, 2.5).b, b = texture2D(tGrunge, at * 0.13 + seed * 1.7, 2.0).b;
          float thick = smoothstep(1.0, 0.15, r + (0.5 - a) * 0.75 + (0.5 - b) * 0.3);
          // Lit from above and the left, as the robots are.
          float c = cos(turn), s = sin(turn); vec2 up = mat2(c, s, -s, c) * at;
          float lit = 0.55 + 0.45 * clamp(up.y * 0.7 - up.x * 0.4 + (a - 0.5), -1.0, 1.0);
          gl_FragColor = vec4(col.rgb * lit, thick * col.a);
        }`,
    }));
    scene.add(this.soft.mesh, this.hot.mesh);
  }

  /** `n` sparks from `at`, most of them going `way`, as fast as `speed`. */
  burst(at, way, n = 60, speed = 14, spread = 0.8) {
    for (let i = 0; i < n; i++) {
      const go = new T.Vector3(any(-1, 1), any(-0.6, 1), any(-1, 1)).normalize().multiplyScalar(spread).add(way).normalize().multiplyScalar(speed * any(0.25, 1.15));
      this.sparks.push({ at: at.clone().addScaledVector(go, 0.004), go, life: 0, most: any(0.25, 1.15) ** 1.4 + 0.15, size: any(0.018, 0.05) });
    }
    if (this.sparks.length > SPARKS) this.sparks.splice(0, this.sparks.length - SPARKS);
  }

  /** A puff of smoke, or of dust: `tint` its colour, `size` how large it is at first and at last. */
  puff(at, go, { tint = [0.1, 0.095, 0.09], alpha = 0.35, size = [0.4, 2.2], life = 2.2, rise = 0.5 } = {}) {
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ at: at.clone(), go: go.clone(), tint, alpha, size, most: life * any(0.75, 1.25), life: 0, turn: any(0, 6.28), spin: any(-0.5, 0.5), seed: [Math.random(), Math.random()], rise });
  }

  /** Dust thrown up round a foot that comes down. */
  dust(at, force = 1) {
    for (let i = 0; i < 9 * force; i++) {
      const a = any(0, 6.283);
      this.puff(v.set(at.x + Math.cos(a) * 0.5, 0.12, at.z + Math.sin(a) * 0.5), new T.Vector3(Math.cos(a) * any(0.8, 2.4), any(0.1, 0.6), Math.sin(a) * any(0.8, 2.4)).multiplyScalar(force), { tint: [0.13, 0.115, 0.098], alpha: 0.2, size: [0.35, 1.6 * force], life: 1.3, rise: 0.1 });
    }
  }

  /** The breath of an exhaust. */
  exhaust(at, up, hard = 0) {
    this.puff(at, up.clone().multiplyScalar(1.6 + hard * 4).add(v.set(any(-0.2, 0.2), 0, any(-0.2, 0.2))), { tint: hard ? [0.035, 0.033, 0.032] : [0.085, 0.083, 0.082], alpha: hard ? 0.34 : 0.12, size: [0.22, 1.3 + hard], life: 1.4 + hard * 0.6, rise: 1.0 });
  }

  /** The fire at the muzzle `at` of what shoots `way`: `size` 1 for a gun, more for a cannon. */
  muzzle(at, way, size = 1) {
    this.burst(at, way, Math.round(26 * size), 16 + 6 * size, 0.35);
    for (let i = 0; i < 3 + 3 * size; i++) this.puff(v.copy(at).addScaledVector(way, i * 0.16 * size), way.clone().multiplyScalar(any(5, 14) * size), { tint: [2.6, 1.15, 0.34], alpha: 0.85, size: [0.24 * size, 0.8 * size], life: 0.1, rise: 0 });
    for (let i = 0; i < 5 + 5 * size; i++) this.puff(at, way.clone().multiplyScalar(any(1, 7) * size).add(new T.Vector3(any(-1, 1), any(-0.3, 1), any(-1, 1)).multiplyScalar(size)), { tint: [0.15, 0.145, 0.14], alpha: 0.2, size: [0.25 * size, 1.5 * size], life: 1.5, rise: 0.5 });
  }

  /** Something of `kind` (SHOTS) flies from `from` to `to` in `time` seconds, and on if it is `past`; `light`: its colour. */
  shoot(kind, from, to, time, { past = false, light = null } = {}) {
    const go = to.clone().sub(from).divideScalar(Math.max(time, 0.02));
    const own = SHOTS[kind];
    const shot = { ...own, at: from.clone(), go, left: past ? time + 1.2 : time, dye: light ? [0.35 + light.r, 0.35 + light.g, 0.35 + light.b] : [1, 1, 1], trail: 0 };
    if (own.shaft) {
      shot.mesh = new T.Mesh(shaft(), this.iron);
      shot.mesh.scale.set(own.shaft * 1.3, own.shaft * 1.3, own.shaft);
      shot.mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), go.clone().normalize());
      shot.mesh.position.copy(from);
      this.scene.add(shot.mesh);
    }
    this.shots.push(shot);
  }

  /** The flame of a small engine at `at`, blowing `way`, in the next picture only. */
  jet(at, way, long, light) {
    this.jets.push({ at: at.clone().addScaledVector(way, long / 2), way: way.clone(), long, dye: [0.25 + light.r, 0.25 + light.g, 0.25 + light.b] });
  }

  /** Leaves the shaft of a shot of `kind` that flew `way` in the limb `joint`, at `at`. */
  stick(kind, joint, at, way) {
    const { shaft: long } = SHOTS[kind] ?? {};
    if (!long) return;
    const mesh = new T.Mesh(shaft(), this.iron);
    mesh.scale.set(long * 1.3, long * 1.3, long);
    mesh.position.copy(at).addScaledVector(way, long * any(0.28, 0.42));
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), way);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    joint.attach(mesh);
    this.stuck.push(mesh);
    if (this.stuck.length > STUCK) this.stuck.shift().removeFromParent();
  }

  /** What a shell does where it lands; `hard` 0 to 1. */
  shellBurst(at, back, hard) {
    for (let i = 0; i < 12 + 16 * hard; i++) {
      const go = new T.Vector3(any(-1, 1), any(-0.6, 1), any(-1, 1)).normalize().addScaledVector(back, 0.7).multiplyScalar(any(1.5, 6 + 4 * hard));
      const fire = i % 3 === 0;
      this.puff(v.copy(at).addScaledVector(go, 0.06), go, { tint: fire ? [2.1, 0.75, 0.18] : [0.04, 0.038, 0.036], alpha: fire ? 0.8 : 0.5, size: [0.4, fire ? 1.4 + hard : 2.4 + 1.6 * hard], life: fire ? 0.3 : 2, rise: 1.2 });
    }
  }

  /** A reactor that blows. */
  blast(at) {
    this.burst(at, new T.Vector3(0, 0.7, 0), 420, 26, 1.4);
    for (let i = 0; i < 46; i++) {
      const go = new T.Vector3(any(-1, 1), any(-0.3, 1), any(-1, 1)).normalize().multiplyScalar(any(1.5, 7));
      this.puff(v.copy(at).addScaledVector(go, 0.12), go, { tint: i % 3 ? [0.03, 0.028, 0.027] : [1.9, 0.62, 0.14], alpha: i % 3 ? 0.65 : 0.8, size: [0.8, i % 3 ? 4.5 : 2.4], life: i % 3 ? 3.4 : 0.55, rise: 1.6 });
    }
  }

  /** A plate that has come off ({ geometry, material, matrixWorld }): it flies `way`, falls, and lies where it stops. */
  scrap(mesh, way, speed = 6) {
    const loose = new T.Mesh(mesh.geometry, mesh.material);
    const centre = mesh.geometry.boundingBox.getCenter(new T.Vector3());
    const held = new T.Group();
    mesh.matrixWorld.decompose(held.position, held.quaternion, held.scale);
    held.position.copy(centre.clone().applyMatrix4(mesh.matrixWorld));
    loose.position.copy(centre).negate();
    held.add(loose);
    loose.castShadow = loose.receiveShadow = true;
    this.scene.add(held);
    // How thick it lies: the least of its sides.
    const box = mesh.geometry.boundingBox.getSize(new T.Vector3()).multiplyScalar(Math.abs(held.scale.y));
    const go = way.clone().normalize().multiplyScalar(speed * any(0.6, 1.1)).add(new T.Vector3(any(-2, 2), any(2, 5.5), any(-2, 2)));
    this.scraps.push({ held, go, axis: new T.Vector3(any(-1, 1), any(-1, 1), any(-1, 1)).normalize(), spin: any(3, 8), low: Math.min(box.x, box.y, box.z) * 0.5 + 0.06, tall: Math.max(box.x, box.y, box.z) * 0.5, still: false });
  }

  /** Clears the floor of what fell. */
  sweep() {
    for (const s of this.scraps) this.scene.remove(s.held);
    for (const s of this.shots) if (s.mesh) this.scene.remove(s.mesh);
    for (const mesh of this.stuck) mesh.removeFromParent();
    this.scraps = [];
    this.shots = [];
    this.stuck = [];
    this.sparks = [];
    this.puffs = [];
    this.jets = [];
  }

  /** Moves the shots on by `dt`, and has them and the engines drawn as streaks, after the sparks. Returns how many there are. */
  #fly(dt) {
    const { spot, going, look, dye } = this.hot.at;
    this.shots = this.shots.filter((s) => {
      if (s.left > 0) return true;
      if (s.mesh) this.scene.remove(s.mesh);
      return false;
    }).slice(-60);
    this.shots.forEach((s, k) => {
      const i = this.sparks.length + k;
      const by = Math.min(dt, s.left);
      s.at.addScaledVector(s.go, by);
      s.left -= dt;
      s.mesh?.position.copy(s.at);
      const fast = s.go.length();
      const long = Math.min(s.long, fast * 0.1);
      v.copy(s.at).addScaledVector(s.go, -long / 2 / fast);
      spot.setXYZ(i, v.x, v.y, v.z);
      going.setXYZ(i, s.go.x, s.go.y, s.go.z);
      look.setXYZ(i, s.wide, s.light, long / fast);
      dye.setXYZ(i, ...s.dye);
      if (s.smoke && (s.trail -= dt) <= 0) { s.trail = 0.012; this.puff(s.at, s.go.clone().multiplyScalar(0.02), { tint: [0.16, 0.155, 0.15], alpha: 0.16, size: [0.14, 0.7], life: 0.9, rise: 0.2 }); }
    });
    this.jets.forEach((j, k) => {
      const i = this.sparks.length + this.shots.length + k;
      spot.setXYZ(i, j.at.x, j.at.y, j.at.z);
      going.setXYZ(i, j.way.x, j.way.y, j.way.z);
      look.setXYZ(i, 0.2, 0.55, j.long);
      dye.setXYZ(i, ...j.dye);
    });
    const count = this.shots.length + this.jets.length;
    this.jets = [];
    return count;
  }

  update(dt) {
    this.time.value += dt;
    this.sparks = this.sparks.filter((s) => (s.life += dt) < s.most);
    const { spot, going, look, dye } = this.hot.at;
    this.sparks.forEach((s, i) => {
      s.go.y += GRAVITY * dt;
      s.go.multiplyScalar(1 - 0.9 * dt);
      s.at.addScaledVector(s.go, dt);
      if (s.at.y < 0.03) { s.at.y = 0.03; s.go.y = Math.abs(s.go.y) * 0.42; s.go.x *= 0.7; s.go.z *= 0.7; }
      const heat = 1 - s.life / s.most;
      spot.setXYZ(i, s.at.x, s.at.y, s.at.z);
      going.setXYZ(i, s.go.x, s.go.y, s.go.z);
      look.setXYZ(i, s.size * (0.4 + 0.6 * heat), heat, 0.028);
      dye.setXYZ(i, 1, 1, 1);
    });
    const shots = this.#fly(dt);
    this.puffs = this.puffs.filter((p) => (p.life += dt) < p.most);
    const soft = this.soft.at;
    this.puffs.forEach((p, i) => {
      const t = p.life / p.most;
      p.go.multiplyScalar(Math.exp(-dt * 1.7));
      p.go.y += p.rise * dt;
      p.at.addScaledVector(p.go, dt);
      p.turn += p.spin * dt;
      soft.spot.setXYZ(i, p.at.x, Math.max(p.at.y, 0.1), p.at.z);
      soft.look.setXYZW(i, p.size[0] + (p.size[1] - p.size[0]) * Math.sqrt(t), p.turn, p.seed[0], p.seed[1]);
      soft.tint.setXYZW(i, ...p.tint, p.alpha * Math.min(1, t * 9) * (1 - t) ** 1.4);
    });
    for (const [group, count] of [[this.hot, this.sparks.length + shots], [this.soft, this.puffs.length]]) {
      group.geometry.instanceCount = count;
      group.mesh.visible = count > 0;
      for (const a of Object.values(group.at)) a.needsUpdate = true;
    }
    for (const s of this.scraps) {
      if (s.still) continue;
      s.go.y += GRAVITY * dt;
      s.held.position.addScaledVector(s.go, dt);
      s.held.rotateOnWorldAxis(s.axis, s.spin * dt);
      if (s.held.position.y < s.low + (s.tall - s.low) * Math.min(1, Math.max(0, (Math.abs(s.go.y) - 1.2) * 0.3))) {
        if (s.go.y < 0) { s.go.y *= -0.34; s.go.x *= 0.62; s.go.z *= 0.62; s.spin *= 0.55; }
        s.held.position.y = Math.max(s.held.position.y, s.low);
        if (Math.abs(s.go.y) < 0.6) { s.still = true; s.held.position.y = s.low; }
      }
    }
  }
}

/** The fire of the rockets of a hammer, at the places `jets` of its limb `joint`. `power` 0 to 1. */
export class Rockets {
  constructor(joint, colour, jets) {
    this.power = 0;
    const shape = new T.BufferGeometry();
    const [n, m] = [20, 10];
    const place = [], index = [];
    for (let k = 0; k <= m; k++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      place.push(Math.cos(a), k / m, Math.sin(a));
    }
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    shape.setAttribute('position', new T.BufferAttribute(new Float32Array(place), 3));
    shape.setIndex(index);
    this.uniforms = { power: { value: 0 }, time: { value: 0 }, colour: { value: new T.Color(colour) } };
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false, uniforms: this.uniforms,
      vertexShader: `uniform float power, time; varying float along; varying float round_; varying vec3 n, at;
        void main() {
          along = position.y; round_ = atan(position.z, position.x);
          float w = 0.115 * (1.0 + 0.5 * sin(along * 3.0)) * (1.0 - along * 0.9);
          vec3 p = vec3(position.x * w, along * 2.5 * power, position.z * w); n = normalMatrix * vec3(position.x, 0.15, position.z);
          vec4 v = modelViewMatrix * vec4(p, 1.0); at = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `uniform float power, time; uniform vec3 colour; varying float along; varying float round_; varying vec3 n, at;
        ${FLAME_NOISE}
        void main() {
          float into = abs(dot(normalize(n), normalize(-at)));
          float licks = noise(vec2(round_ * 2.0, along * 6.0 - time * 26.0)) * 0.6 + noise(vec2(round_ * 5.0, along * 14.0 - time * 44.0)) * 0.4;
          float rings = 0.6 + 0.4 * cos(along * 34.0);
          float f = pow(into, 1.6) * smoothstep(1.0, 0.1, along + (licks - 0.5) * 0.6) * power;
          vec3 c = mix(vec3(1.0, 0.3, 0.06), mix(vec3(1.0, 0.8, 0.55), colour * 1.4, 0.45), smoothstep(0.75, 0.0, along)) * (1.2 + 7.0 * (1.0 - along) * (1.0 - along) * rings);
          gl_FragColor = vec4(c * f, f);
        }`,
    });
    this.flames = jets.map((at) => {
      const flame = new T.Mesh(shape, material);
      flame.position.set(...at);
      flame.frustumCulled = false;
      flame.renderOrder = 6;
      joint.add(flame);
      return flame;
    });
    this.lamp = new T.PointLight(0xff8a3a, 0, 16, 1.8);
    const mid = jets[jets.length >> 1];
    this.lamp.position.set(mid[0], mid[1] + 0.8, mid[2]);
    joint.add(this.lamp);
  }

  update(dt, lit) {
    this.power += ((lit ? 1 : 0) - this.power) * (1 - Math.exp(-dt * (lit ? 22 : 9)));
    this.uniforms.power.value = this.power * any(0.86, 1.05);
    this.uniforms.time.value += dt;
    this.lamp.intensity = this.power * 260 * any(0.7, 1.1);
    for (const f of this.flames) f.visible = this.power > 0.02;
  }
}
