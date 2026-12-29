// Where the duel is seen: the lights, the floor (there is no scenery yet), the camera's picture and what is done to it before it is
// shown: the shade where things meet, the glow of what is bright, and film.

import * as T from '../vendor/three.js';

/** How much is drawn, from the best down. `pixels`: the most in the picture, in millions; `shadow`: how fine the shadows are; `shade`: the shade where things meet; `mirror`: the floor's reflection. */
export const QUALITY = [
  { name: 'Ultra', pixels: 4.2, samples: 4, shadow: 4096, shade: true, mirror: true },
  { name: 'High', pixels: 2.1, samples: 4, shadow: 2048, shade: true, mirror: true },
  { name: 'Medium', pixels: 1.2, samples: 4, shadow: 2048, shade: true, mirror: false },
  { name: 'Low', pixels: 0.65, samples: 2, shadow: 1024, shade: false, mirror: false },
];

const FOG = [0.017, 0.02, 0.0245];

const texture = (url, { colour = false, tiled = false } = {}) => new Promise((done, failed) => {
  const image = new Image();
  image.onload = () => {
    const t = new T.Texture(image);
    t.colorSpace = colour ? T.SRGBColorSpace : '';
    if (tiled) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    done(t);
  };
  image.onerror = () => failed(new Error(`Can't load ${url}`));
  image.src = url;
});

/** The pictures all robots of the duel share, from the folder `from`. */
export async function pictures(from) {
  const [grunge, surface, decals, studio] = await Promise.all([
    texture(`${from}grunge.jpg`, { tiled: true }), texture(`${from}surface.jpg`, { tiled: true }), texture(`${from}decals.webp`, { colour: true }), texture(`${from}studio.jpg`)]);
  return { grunge, surface, decals, studio };
}
/** The robot `sign`'s own picture: where it is worn, open and dirty (tools/mech/build.py). */
export const masksOf = (from, sign) => texture(`${from}${sign.toLowerCase()}-masks.jpg`);

const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** A pass over the whole picture. */
function pass(fragmentShader, uniforms, more = {}) {
  return new T.ShaderMaterial({ vertexShader: FULL, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false, ...more });
}

const SHADE = /* glsl */`
  uniform sampler2D tDepth; uniform mat4 back; uniform vec2 size; uniform float scale;
  vec3 place(vec2 uv) { vec4 p = back * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    if (d >= 1.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
    vec3 p = place(vUv);
    vec2 e = 1.0 / size;
    vec3 r = place(vUv + vec2(e.x, 0.0)) - p, l = p - place(vUv - vec2(e.x, 0.0)), u = place(vUv + vec2(0.0, e.y)) - p, w = p - place(vUv - vec2(0.0, e.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(w.z) ? u : w));
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
    float reach = 0.85, sum = 0.0;
    float across = scale * reach / -p.z;
    for (int i = 0; i < 14; i++) {
      float a = (float(i) + 0.5) / 14.0;
      float t = turn + a * 6.2831 * 5.0;
      vec3 v = place(vUv + vec2(cos(t), sin(t)) * across * a * vec2(size.y / size.x, 1.0)) - p;
      float vv = dot(v, v), vn = dot(v, n);
      float f = max(reach * reach - vv, 0.0);
      sum += f * f * f * max((vn - 0.012 + p.z * 0.0006) / (0.012 + vv), 0.0);
    }
    float open = max(0.0, 1.0 - sum * 5.0 / (pow(reach, 6.0) * 14.0) * 0.9);
    gl_FragColor = vec4(open, -p.z / 200.0, 0.0, 1.0);
  }`;

const SMOOTH = /* glsl */`
  uniform sampler2D tShade; uniform vec2 step_;
  void main() {
    vec2 mid = texture2D(tShade, vUv).xy;
    float sum = mid.x, all = 1.0;
    for (int i = -4; i <= 4; i++) {
      if (i == 0) continue;
      vec2 s = texture2D(tShade, vUv + step_ * float(i)).xy;
      float w = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(s.y - mid.y) * 900.0);
      sum += s.x * w; all += w;
    }
    gl_FragColor = vec4(sum / all, mid.y, 0.0, 1.0);
  }`;

const SMALLER = /* glsl */`
  uniform sampler2D tFrom; uniform vec2 texel; uniform float first;
  vec3 at(float x, float y) { vec3 c = texture2D(tFrom, vUv + texel * vec2(x, y)).rgb; return first > 0.5 ? min(c, vec3(24.0)) : c; }
  vec3 fair(vec3 c) { return c / (1.0 + first * max(c.r, max(c.g, c.b))); }
  void main() {
    vec3 c = fair(at(0.0, 0.0)) * 0.125;
    c += (fair(at(-1.0, -1.0)) + fair(at(1.0, -1.0)) + fair(at(-1.0, 1.0)) + fair(at(1.0, 1.0))) * 0.125;
    c += (fair(at(-2.0, 0.0)) + fair(at(2.0, 0.0)) + fair(at(0.0, -2.0)) + fair(at(0.0, 2.0))) * 0.0625;
    c += (fair(at(-2.0, -2.0)) + fair(at(2.0, -2.0)) + fair(at(-2.0, 2.0)) + fair(at(2.0, 2.0))) * 0.03125;
    gl_FragColor = vec4(first > 0.5 ? c / max(0.05, 1.0 - max(c.r, max(c.g, c.b))) : c, 1.0);
  }`;

const LARGER = /* glsl */`
  uniform sampler2D tFrom; uniform vec2 texel;
  vec3 at(float x, float y) { return texture2D(tFrom, vUv + texel * vec2(x, y)).rgb; }
  void main() {
    gl_FragColor = vec4((at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0 + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) / 16.0, 0.85);
  }`;

// AgX, after Troy Sobotka's, in Benjamin Wrensch's short form.
const FILM = /* glsl */`
  uniform sampler2D tPicture, tShade, tGlow; uniform float time, flash, shaded; uniform vec2 size;
  vec3 agx(vec3 v) {
    v = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * v;
    v = clamp((log2(max(v, vec3(1e-10))) + 12.47393) / 16.5, 0.0, 1.0);
    vec3 x2 = v * v, x4 = x2 * x2;
    v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
    // The look: more contrast and more colour.
    float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
    v = pow(max(v, 0.0), vec3(1.38));
    v = luma + 1.16 * (v - luma);
    v = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * v;
    return clamp(v, 0.0, 1.0);
  }
  void main() {
    vec2 off = vUv - 0.5;
    float far = dot(off, off);
    // The lens: its colours part a little at the rim.
    vec2 part = off * far * 0.006;
    vec3 c = vec3(texture2D(tPicture, vUv - part).r, texture2D(tPicture, vUv).g, texture2D(tPicture, vUv + part).b);
    if (shaded > 0.5) c *= mix(vec3(1.0), vec3(0.03, 0.028, 0.03) + 0.97 * texture2D(tShade, vUv).x, 0.9);
    c = mix(c, texture2D(tGlow, vUv).rgb, 0.075);
    c = c * (1.0 + flash) + flash * vec3(0.05, 0.035, 0.02);
    c = agx(c * 1.12);
    c *= 1.0 - smoothstep(0.12, 0.62, far) * 0.55;
    float grain = fract(sin(dot(gl_FragCoord.xy + mod(time * 61.0, 97.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    c += grain * 0.016 * (1.0 - 0.6 * c);
    // What AgX gives is already for the eye.
    gl_FragColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
  }`;

// Timothy Lottes's FXAA, its short form: the samples of the picture leave bright edges jagged.
const EDGES = /* glsl */`
  uniform sampler2D tPicture; uniform vec2 texel;
  void main() {
    vec4 m = texture2D(tPicture, vUv);
    float nw = texture2D(tPicture, vUv + texel * vec2(-0.5, -0.5)).a, ne = texture2D(tPicture, vUv + texel * vec2(0.5, -0.5)).a;
    float sw = texture2D(tPicture, vUv + texel * vec2(-0.5, 0.5)).a, se = texture2D(tPicture, vUv + texel * vec2(0.5, 0.5)).a;
    float least = min(m.a, min(min(nw, ne), min(sw, se))), most = max(m.a, max(max(nw, ne), max(sw, se)));
    if (most - least < max(0.05, most * 0.11)) {
      // Not an edge: a little sharper.
      vec3 round = (texture2D(tPicture, vUv + texel * vec2(1.0, 0.0)).rgb + texture2D(tPicture, vUv - texel * vec2(1.0, 0.0)).rgb + texture2D(tPicture, vUv + texel * vec2(0.0, 1.0)).rgb + texture2D(tPicture, vUv - texel * vec2(0.0, 1.0)).rgb) * 0.25;
      gl_FragColor = vec4(clamp(m.rgb + (m.rgb - round) * 0.22, 0.0, 1.0), 1.0);
      return;
    }
    vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    float cut = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078125));
    dir = clamp(dir * cut, -8.0, 8.0) * texel;
    vec3 a = 0.5 * (texture2D(tPicture, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tPicture, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec4 b = vec4(a, 0.0) * 0.5 + 0.25 * (texture2D(tPicture, vUv - dir * 0.5) + texture2D(tPicture, vUv + dir * 0.5));
    float luma = dot(b.rgb, vec3(0.299, 0.587, 0.114));
    gl_FragColor = vec4(luma < least || luma > most ? a : b.rgb, 1.0);
  }`;

const SKY = /* glsl */`
  varying vec3 way;
  void main() {
    vec3 d = normalize(way);
    float low = exp(-abs(d.y - 0.02) * 5.5);
    vec3 c = vec3(${FOG.join(', ')}) * (0.32 + 1.5 * low);
    c += vec3(0.030, 0.038, 0.050) * exp(-abs(d.y - 0.10) * 4.2) * pow(max(0.0, -d.z * 0.5 + 0.5), 3.0);
    float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(c + n * 0.0012, 1.0);
  }`;

const BLOOMS = 6;

export class Studio {
  /** `canvas` is what it draws on; `maps`, the pictures. */
  constructor(canvas, maps, level = 1) {
    const gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    gl.toneMapping = T.NoToneMapping;
    gl.outputColorSpace = T.LinearSRGBColorSpace;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFShadowMap;
    gl.info.autoReset = false;
    this.gl = gl;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(32, 1, 0.5, 220);
    this.time = 0;
    this.flash = 0;
    this.#light(maps);
    this.#floor(maps);
    this.#passes();
    this.set(level);
  }

  #light(maps) {
    const { scene, gl } = this;
    // What is reflected: the studio, its brightness squeezed into a picture (tools/mech/textures.py squeeze).
    const room = new T.Scene();
    room.add(new T.Mesh(new T.SphereGeometry(10, 48, 32), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, toneMapped: false, uniforms: { tRoom: { value: maps.studio } },
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tRoom; varying vec3 way; void main() { vec3 d = normalize(way); vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); vec3 c = textureLod(tRoom, uv, 0.0).rgb; gl_FragColor = vec4((exp2(c * log2(1.0 + 64.0 * 16.0)) - 1.0) / 16.0, 1.0); }',
    })));
    const maker = new T.PMREMGenerator(gl);
    scene.environment = maker.fromScene(room, 0, 0.1, 50).texture;
    scene.environmentIntensity = 0.5;
    maker.dispose();

    const key = new T.SpotLight(0xffe6c8, 6800, 70, 0.46, 0.55, 2);
    key.position.set(-13, 19, 15);
    key.target.position.set(0, 4, 0);
    const rim = new T.DirectionalLight(0xa9c8ff, 3.4);
    rim.position.set(11, 13, -17);
    rim.target.position.set(0, 4, 0);
    const back = new T.DirectionalLight(0xffb27a, 1.2);
    back.position.set(-16, 7, -13);
    for (const l of [key, rim]) {
      l.castShadow = true;
      l.shadow.bias = -0.00025;
      l.shadow.normalBias = 0.035;
      l.shadow.radius = 3;
    }
    Object.assign(key.shadow.camera, { near: 8, far: 60 });
    Object.assign(rim.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 60 });
    scene.add(key, key.target, rim, rim.target, back, back.target);
    this.key = key;
    this.rim = rim;
    /** The light of a blow. */
    this.spark = new T.PointLight(0xffa04a, 0, 30, 1.8);
    scene.add(this.spark);
  }

  #floor(maps) {
    const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true });
    this.mirror = { tMirror: { value: null }, mirrored: { value: 0 }, toMirror: { value: new T.Matrix4() }, tGrunge: { value: maps.grunge }, tSurface: { value: maps.surface } };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.mirror);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform sampler2D tGrunge, tSurface, tMirror; uniform float mirrored; uniform mat4 toMirror; float wet;')
        .replace('#include <color_fragment>', `
          vec3 g = texture2D(tGrunge, vAt.xz / 3.1).rgb, w = texture2D(tGrunge, vAt.xz / 17.0 + 0.3).rgb, f = texture2D(tGrunge, vAt.xz / 0.9).rgb;
          wet = smoothstep(0.2, 1.05, w.b * 0.85 + g.b * 0.15);
          // Slabs, six metres wide.
          vec2 slab = abs(fract(vAt.xz / 6.0 + 0.5) - 0.5) * 6.0;
          float joint = 1.0 - smoothstep(0.015, 0.05, min(slab.x, slab.y));
          diffuseColor.rgb = mix(vec3(0.034, 0.033, 0.032), vec3(0.06, 0.058, 0.055), g.b * 0.5 + f.b * 0.3 + w.r * 0.2) * (1.0 - 0.35 * wet) + 0.02 * g.g * f.b;
          diffuseColor.rgb *= 1.0 - 0.75 * joint;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.56 + 0.12 * f.b, 0.32 + 0.1 * g.b, wet) + 0.3 * joint;')
        .replace('#include <normal_fragment_maps>', `
          vec2 slope = (texture2D(tSurface, vAt.xz / 1.9).rg - 0.5) * 0.14 * (1.0 - 0.8 * wet);
          normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`)
        .replace('#include <opaque_fragment>', `
          float far = length(vAt.xz);
          if (mirrored > 0.5) {
            // The robots, upside down in the floor: clearer where it is smooth, and blurred the higher they are.
            vec4 there = toMirror * vec4(vAt, 1.0);
            vec2 uv = there.xy / there.w * 0.5 + 0.5 + slope * 0.35;
            float rise = 0.6 + 0.4 * (1.0 - wet);
            vec3 seen = vec3(0.0); float all = 0.0;
            for (int i = -3; i <= 3; i++) for (int k = -1; k <= 1; k++) { float q = exp(-float(i * i) * 0.18 - float(k * k) * 0.5); vec2 to = vec2(float(k) * 0.0022, float(i) * 0.0034) * rise * (1.0 + roughnessFactor * 2.0); seen += min(texture2D(tMirror, uv + to).rgb, vec3(12.0)) * q; all += q; }
            float glance = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
            outgoingLight += seen / all * (0.05 + 0.75 * glance) * mix(0.32, 1.0, wet) * (1.0 - joint);
          }
          diffuseColor.a = 1.0 - smoothstep(12.0, 44.0, far);
          #include <opaque_fragment>`);
    };
    const floor = new T.Mesh(new T.CircleGeometry(90, 64), m);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.floor = floor;
    const sky = new T.Mesh(new T.SphereGeometry(100, 32, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, toneMapped: false, fragmentShader: SKY,
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }));
    sky.renderOrder = -1;
    this.sky = sky;
    this.scene.add(floor, sky);
  }

  #passes() {
    this.stage = new T.Scene();
    this.lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sheet = new T.BufferGeometry();
    sheet.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new T.Mesh(sheet);
    this.sheet.frustumCulled = false;
    this.stage.add(this.sheet);
    const two = () => new T.Vector2();
    this.shade = pass(SHADE, { tDepth: null, back: new T.Matrix4(), size: two(), scale: 1 });
    this.smooth = pass(SMOOTH, { tShade: null, step_: two() });
    this.smaller = pass(SMALLER, { tFrom: null, texel: two(), first: 0 });
    this.larger = pass(LARGER, { tFrom: null, texel: two() }, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
    this.film = pass(FILM, { tPicture: null, tShade: null, tGlow: null, time: 0, flash: 0, shaded: 0, size: two() });
    this.edges = pass(EDGES, { tPicture: null, texel: two() });
    this.targets = [];
  }

  /** Draws by QUALITY[`level`] from now on. */
  set(level) {
    this.level = level;
    this.quality = QUALITY[level];
    for (const l of [this.key, this.rim]) {
      l.shadow.mapSize.set(this.quality.shadow, this.quality.shadow);
      l.shadow.map?.dispose();
      l.shadow.map = null;
    }
    this.width = 0; // so that `resize` makes the targets anew
  }

  /** Fits the picture to `w` by `h` px of the page. */
  resize(w, h) {
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt((this.quality.pixels * 1e6) / Math.max(1, w * h)));
    const [x, y] = [Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio))];
    if (x === this.width && y === this.height) return;
    [this.width, this.height] = [x, y];
    this.gl.setPixelRatio(1);
    this.gl.setSize(x, y, false);
    this.camera.aspect = x / y;
    this.camera.updateProjectionMatrix();
    for (const t of this.targets) t.dispose();
    this.targets = [];
    const make = (tw, th, more = {}) => {
      const t = new T.WebGLRenderTarget(Math.max(1, Math.round(tw)), Math.max(1, Math.round(th)), { type: T.HalfFloatType, depthBuffer: false, ...more });
      this.targets.push(t);
      return t;
    };
    const depth = new T.DepthTexture(x, y, T.UnsignedIntType);
    this.picture = make(x, y, { depthBuffer: true, samples: this.quality.samples, depthTexture: depth });
    this.shades = this.quality.shade ? [make(x / 2, y / 2), make(x / 2, y / 2)] : null;
    this.glows = Array.from({ length: BLOOMS }, (_, i) => make(x / 2 ** (i + 1), y / 2 ** (i + 1)));
    this.shown = make(x, y, { type: undefined });
    this.reflected = this.quality.mirror ? make(x / 2, y / 2, { depthBuffer: true }) : null;
  }

  #run(material, to) {
    this.sheet.material = material;
    this.gl.setRenderTarget(to);
    this.gl.render(this.stage, this.lens);
  }

  /** The robots as the floor shows them: seen by a camera as far under it as the camera is over it. */
  #reflect() {
    this.mirror.mirrored.value = this.reflected ? 1 : 0;
    if (!this.reflected) return;
    const { gl, scene, camera } = this;
    const from = this.under ??= new T.PerspectiveCamera();
    from.userData.coarse = true;
    const e = camera.matrixWorld.elements;
    from.position.set(e[12], -e[13], e[14]);
    from.up.set(e[4], -e[5], e[6]);
    from.lookAt(e[12] - e[8], -(e[13] - e[9]), e[14] - e[10]);
    from.projectionMatrix.copy(camera.projectionMatrix);
    from.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    from.updateMatrixWorld();
    this.mirror.toMirror.value.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse);
    this.floor.visible = this.sky.visible = false;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(this.reflected);
    gl.clear();
    gl.render(scene, from);
    this.floor.visible = this.sky.visible = true;
    // The shadows are now drawn: once is enough.
    gl.shadowMap.autoUpdate = false;
    this.mirror.tMirror.value = this.reflected.texture;
  }

  /** Makes ready what is not seen yet, so that the first spark does not hold the picture up. */
  prepare() {
    this.gl.setRenderTarget(this.picture);
    this.gl.compile(this.scene, this.camera);
    this.gl.setRenderTarget(null);
  }

  draw(dt = 0) {
    const { gl, camera } = this;
    this.time += dt;
    gl.info.reset();
    this.mirror.tMirror.value = null;
    camera.updateMatrixWorld();
    this.#reflect();
    gl.setRenderTarget(this.picture);
    gl.clear();
    gl.render(this.scene, camera);
    gl.shadowMap.autoUpdate = true;
    if (this.shades) {
      const u = this.shade.uniforms;
      u.tDepth.value = this.picture.depthTexture;
      u.back.value.copy(camera.projectionMatrixInverse);
      u.size.value.set(this.shades[0].width, this.shades[0].height);
      u.scale.value = camera.projectionMatrix.elements[5] * 0.5;
      this.#run(this.shade, this.shades[0]);
      for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
        this.smooth.uniforms.tShade.value = this.shades[from].texture;
        this.smooth.uniforms.step_.value.set(x / this.shades[0].width, y / this.shades[0].height);
        this.#run(this.smooth, this.shades[to]);
      }
    }
    let from = this.picture;
    this.glows.forEach((to, i) => {
      this.smaller.uniforms.tFrom.value = from.texture;
      this.smaller.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      this.smaller.uniforms.first.value = i === 0 ? 1 : 0;
      this.#run(this.smaller, to);
      from = to;
    });
    gl.autoClear = false;
    for (let i = this.glows.length - 1; i > 0; i--) {
      this.larger.uniforms.tFrom.value = this.glows[i].texture;
      this.larger.uniforms.texel.value.set(1 / this.glows[i].width, 1 / this.glows[i].height);
      this.#run(this.larger, this.glows[i - 1]);
    }
    gl.autoClear = true;
    const f = this.film.uniforms;
    f.tPicture.value = this.picture.texture;
    f.tShade.value = this.shades?.[0].texture ?? null;
    f.shaded.value = this.shades ? 1 : 0;
    f.tGlow.value = this.glows[0].texture;
    f.time.value = this.time;
    f.flash.value = this.flash;
    this.#run(this.film, this.shown);
    this.edges.uniforms.tPicture.value = this.shown.texture;
    this.edges.uniforms.texel.value.set(1 / this.width, 1 / this.height);
    this.#run(this.edges, null);
  }
}
