// What the robots of the duel are painted with. One material does all of it: a corner of a triangle says which of MATERIALS it is, a
// baked picture how near an edge each point is and how open it lies, and two tiled ones where paint chips, scratches and holds dirt.
// So it is sharp from any distance, each robot can have its own colours, and a limb wears further as it is hurt.

import * as T from '../vendor/three.js';

/** In the order tools/mech/build.py numbers them. */
export const MATERIALS = ['paint', 'under', 'mark', 'steel', 'gun', 'cast', 'forged', 'rubber', 'horn', 'dark', 'burnt', 'brass', 'eye', 'core', 'lamp', 'glass', 'rod', 'trim', 'gilt'];

/** What is under the paint, or has none: { colour, metal, rough, chips, bumps, glow }. `chips`: how readily its coat comes off (0: it has none). */
const PLAIN = {
  paint: { colour: 0x8a2a17, rough: 0.46, chips: 1, bumps: 0.32 },
  under: { colour: 0x26272a, rough: 0.52, chips: 0.75, bumps: 0.4 },
  mark: { colour: 0x2e6fb0, rough: 0.5, chips: 0.5, bumps: 0.32 },
  steel: { colour: 0x8c8b88, metal: 1, rough: 0.36, bumps: 0.3 },
  gun: { colour: 0x3b3c40, metal: 0.9, rough: 0.46, bumps: 0.45 },
  cast: { colour: 0x4b4a49, metal: 0.85, rough: 0.6, bumps: 1.0 },
  forged: { colour: 0x7d7a75, metal: 1, rough: 0.4, bumps: 0.75 },
  rubber: { colour: 0x141414, rough: 0.78, bumps: 0.35 },
  horn: { colour: 0xa3947c, rough: 0.42, bumps: 0.35 },
  dark: { colour: 0x040404, rough: 0.95, bumps: 0 },
  burnt: { colour: 0x6b5646, metal: 1, rough: 0.42, bumps: 0.4 },
  brass: { colour: 0xa57a38, metal: 1, rough: 0.34, bumps: 0.3 },
  eye: { colour: 0x0a0d10, rough: 0.12, glow: 1 },
  core: { colour: 0x0a0d10, rough: 0.2, glow: 0.8 },
  lamp: { colour: 0x20201e, rough: 0.1, glow: 1.6 },
  glass: { colour: 0x07090c, rough: 0.06, metal: 0.2 },
  rod: { colour: 0xb9bcc0, metal: 1, rough: 0.16, bumps: 0.08 },
  trim: { colour: 0xb98a2a, rough: 0.48, chips: 0.6, bumps: 0.32 },
  gilt: { colour: 0xb8893c, metal: 1, rough: 0.32, bumps: 0.3 },
};

/**
 * How each robot is painted: the colours of its materials, and of its light. The first is its own; the second is what one wears against
 * another of its kind. The colours are its set's (models/paints.js), as they look on old machines.
 */
export const LIVERIES = Object.freeze({
  Aries: [
    { paint: 0xb9ad93, under: 0x5a2420, mark: 0x8a2f24, trim: 0x8a2f24, gilt: 0xa07c48, horn: 0xb59a6c, light: 0xff7a26 },
    { paint: 0x4a4440, under: 0x27231f, mark: 0xb9ad93, trim: 0x9c7430, gilt: 0x9a9690, horn: 0x6d6152, light: 0x5cc4ff },
  ],
  Taurus: [
    { paint: 0x6e2a1c, under: 0x292625, mark: 0xb98a2a, light: 0xff4d14 },
    { paint: 0x24404f, under: 0x24272a, mark: 0xb9b6a8, light: 0x4fc0ff },
  ],
  Gemini: [
    { paint: 0xb4bcc8, under: 0x2b4384, mark: 0xb4bcc8, trim: 0x2b4384, gilt: 0xc9ccd2, light: 0x7fb4ff },
    { paint: 0x33363d, under: 0x8f2f3a, mark: 0x33363d, trim: 0x8f2f3a, gilt: 0x8d8f94, light: 0xff5a62 },
  ],
  Cancer: [
    { paint: 0x8a3a20, under: 0x451f18, mark: 0xa88a68, trim: 0xa88a68, gilt: 0x8a6a48, horn: 0x9a5a38, light: 0x59e0d0 },
    { paint: 0x2c4a52, under: 0x1c2a30, mark: 0xb2a890, trim: 0xb2a890, gilt: 0x7d8288, horn: 0x5f7076, light: 0xffa23a },
  ],
  Leo: [
    { paint: 0x9a6c1e, under: 0x46281a, mark: 0xb9b09a, trim: 0x64281a, gilt: 0xa8834a, horn: 0xb9ab90, light: 0xffb030 },
    { paint: 0x33302e, under: 0x211c1a, mark: 0x9c3324, trim: 0x9c3324, gilt: 0x9d9992, horn: 0x8a8378, light: 0xff4a30 },
  ],
  Virgo: [
    { paint: 0xb3a983, under: 0x3c5a32, mark: 0x47703a, trim: 0x47703a, gilt: 0xc39a3e, horn: 0xb4a071, light: 0xa8f070 },
    { paint: 0x5a4a5c, under: 0x2c2430, mark: 0xb08a4a, trim: 0x8c5a3c, gilt: 0xa88d5a, horn: 0x9b8a72, light: 0xffc060 },
  ],
  Libra: [
    { paint: 0x4b6274, under: 0x2a323a, mark: 0xaaa28c, trim: 0xaaa28c, gilt: 0xb48f38, light: 0xffe08a },
    { paint: 0x7d7566, under: 0x37332c, mark: 0x7c2a24, trim: 0x7c2a24, gilt: 0x9aa0a6, light: 0xff6a50 },
  ],
  Scorpio: [
    { paint: 0x3b2752, under: 0x1b1724, mark: 0x7da03a, trim: 0x7da03a, gilt: 0x6e6a78, horn: 0x4d4658, light: 0xa4f53c },
    { paint: 0x6b2320, under: 0x241614, mark: 0xb3a05e, trim: 0xb3a05e, gilt: 0x857a70, horn: 0x5a4038, light: 0xffb52e },
  ],
  Sagittarius: [
    { paint: 0x345a42, under: 0x4d3620, mark: 0xa4977a, trim: 0x6e4c2a, gilt: 0xa88a4e, horn: 0x8f7a58, light: 0x7dffb0 },
    { paint: 0x5e4630, under: 0x2e2a26, mark: 0xa8a28e, trim: 0x3f5a48, gilt: 0x92908a, horn: 0x7a6a54, light: 0xffa04a },
  ],
  Capricorn: [
    { paint: 0x63676f, under: 0x33373f, mark: 0x9f9377, trim: 0x9f9377, gilt: 0x8c7a58, horn: 0x9c8b6c, light: 0x9fc8ff },
    { paint: 0x6b5a48, under: 0x35302a, mark: 0x4d6c78, trim: 0x4d6c78, gilt: 0x8b8780, horn: 0x7f7363, light: 0xff9040 },
  ],
  Aquarius: [
    { paint: 0x27608a, under: 0x24343f, mark: 0xa9c0c8, trim: 0xa9c0c8, gilt: 0x9da7ad, light: 0x48d8ff },
    { paint: 0x8a8e8c, under: 0x3a4244, mark: 0x9a4a22, trim: 0x9a4a22, gilt: 0xa27e4a, light: 0xff8a3c },
  ],
  Pisces: [
    { paint: 0x1c6460, under: 0x27474c, mark: 0xb8c4b8, trim: 0xb4563c, gilt: 0x9fb0ac, light: 0x54ffe0 },
    { paint: 0x39406e, under: 0x23263a, mark: 0xb9b2c6, trim: 0x9a5a86, gilt: 0x9a9cb0, light: 0xff7ac0 },
  ],
});
/** The livery of the robot `sign` on `side` (0 or 1) against `foe`. */
export const liveryOf = (sign, side, foe) => ({ ...LIVERIES[sign][side === 1 && sign === foe ? 1 : 0], number: side ? 'number2' : 'number' });

/** Where each marking is on decals.webp (tools/mech/textures.py prints it): x, y, width and height in pixels, of SHEET. */
const SHEET = [2048, 1024];
export const DECALS = {
  number: [0, 0, 256, 192], number2: [260, 0, 256, 192], warning: [980, 196, 256, 160], crush: [1240, 196, 256, 160], hydraulic: [1500, 196, 256, 128], stripes: [1548, 788, 256, 96],
  step: [0, 920, 256, 96], tow: [260, 920, 128, 96], 'sign-Aries': [520, 0, 192, 192], 'name-Aries': [0, 392, 512, 128], 'sign-Taurus': [716, 0, 192, 192], 'name-Taurus': [516, 392, 512, 128],
  'sign-Gemini': [912, 0, 192, 192], 'name-Gemini': [1032, 392, 512, 128], 'sign-Cancer': [1108, 0, 192, 192], 'name-Cancer': [0, 524, 512, 128], 'sign-Leo': [1304, 0, 192, 192],
  'name-Leo': [516, 524, 512, 128], 'sign-Virgo': [1500, 0, 192, 192], 'name-Virgo': [1032, 524, 512, 128], 'sign-Libra': [1696, 0, 192, 192], 'name-Libra': [0, 656, 512, 128],
  'sign-Scorpio': [0, 196, 192, 192], 'name-Scorpio': [516, 656, 512, 128], 'sign-Sagittarius': [196, 196, 192, 192], 'name-Sagittarius': [1032, 656, 512, 128], 'sign-Capricorn': [392, 196, 192, 192],
  'name-Capricorn': [0, 788, 512, 128], 'sign-Aquarius': [588, 196, 192, 192], 'name-Aquarius': [516, 788, 512, 128], 'sign-Pisces': [784, 196, 192, 192], 'name-Pisces': [1032, 788, 512, 128],
};

const linear = (hex) => new T.Color(hex);

const NOISE = /* glsl */`
  uniform sampler2D tMasks, tGrunge, tSurface;
  uniform float uHurt, uAge;
`;

const VERTEX_HEAD = /* glsl */`
  attribute vec2 atlas; attribute vec2 tile; attribute vec4 kind;
  varying vec2 vAtlas; varying vec2 vTile; varying vec2 vKind; varying vec3 vRest; varying vec3 vUp;
`;
const VERTEX_BODY = /* glsl */`
  vAtlas = atlas; vTile = tile * TILE; vKind = vec2(kind.x * 255.0, kind.y);
  vRest = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
`;

const FRAGMENT_HEAD = /* glsl */`
  varying vec2 vAtlas; varying vec2 vTile; varying vec2 vKind; varying vec3 vRest; varying vec3 vUp;
  uniform vec3 uColour[${MATERIALS.length}]; uniform vec4 uSort[${MATERIALS.length}]; uniform float uGlows[${MATERIALS.length}];
  uniform vec3 uLight; uniform float uPower, uHeat, uTime;
  ${NOISE}
  float mOpen, mBare, mPrimer, mDirt, mRough, mMetal, mBump, mEdge, mLens; vec3 mGlow;
`;

// Colour, and what the later steps need, all at once.
const FRAGMENT_COLOUR = /* glsl */`
  {
    int id = int(vKind.x + 0.5);
    vec4 sort = uSort[id];
    vec3 masks = texture2D(tMasks, vAtlas).rgb;
    // What the plates hid lies open once they are off.
    masks.g = max(masks.g, masks.b * 0.85 * smoothstep(0.35, 0.5, uHurt));
    vec3 mid = texture2D(tGrunge, vTile / 1.7).rgb;
    vec3 fine = texture2D(tGrunge, vTile / 0.43 + 0.37).rgb;
    vec3 wide = texture2D(tGrunge, vTile / 7.3 + 0.61).rgb;
    float grain = texture2D(tSurface, vTile / 0.5).b;
    float streak = texture2D(tGrunge, vec2(vTile.x / 0.7, vTile.y / 11.0) + 0.23).b;
    mOpen = masks.g; mEdge = masks.r;
    float upright = 1.0 - abs(vUp.y);
    vec3 own = uColour[id];

    // The coat: gone where an edge rubs, in islands, down to the primer first.
    float n = mid.r * 0.62 + fine.r * 0.38;
    float rub = smoothstep(0.1, 0.75, masks.r);
    float worn = (rub * (0.36 + 0.5 * wide.b) + (uAge - 0.42) * 0.16 + uHurt * (0.12 + 0.36 * wide.r)) * sort.z;
    float gone = (worn + 0.06) - n * 0.92;
    float scratch = max(mid.g * (0.35 + 0.9 * wide.b), fine.g * (0.25 + 0.6 * uHurt)) * (0.7 + uHurt);
    float coat = step(0.001, sort.z);
    mPrimer = coat * smoothstep(-0.055, -0.03, gone + scratch * 0.12);
    mBare = coat * max(smoothstep(0.0, 0.022, gone), smoothstep(0.62, 0.8, scratch));

    vec3 paint = own * (0.86 + 0.26 * vKind.y) * (0.84 + 0.3 * wide.b);
    // The sun has bleached it where it lies open.
    float bleach = clamp(vUp.y * 0.6 + 0.25, 0.0, 1.0) * masks.g * mid.b;
    paint = mix(paint, vec3(dot(paint, vec3(0.3, 0.5, 0.2))) * 1.35 + 0.012, coat * bleach * 0.3);
    paint = mix(paint, paint * 1.7 + 0.012, coat * scratch * 0.35 * (1.0 - mPrimer));
    vec3 primer = vec3(0.105, 0.092, 0.08) * (0.7 + 0.6 * fine.b);
    vec3 steel = mix(vec3(0.33, 0.325, 0.315), vec3(0.5, 0.495, 0.48), fine.b);
    float rust = smoothstep(0.52, 0.9, mid.b * 0.6 + fine.r * 0.25 + (1.0 - masks.b) * 0.4) * (0.35 + 0.4 * uAge);
    vec3 oxide = mix(vec3(0.10, 0.03, 0.012), vec3(0.26, 0.095, 0.03), fine.r);

    vec3 colour = mix(mix(paint, primer, mPrimer), mix(steel, oxide, rust), mBare);
    mMetal = mix(sort.x * (1.0 - 0.5 * rust * sort.x), 1.0 - rust, mBare);
    mRough = mix(mix(sort.y + (grain - 0.5) * 0.16 + (wide.b - 0.5) * 0.14, 0.82, mPrimer), mix(0.32 + 0.24 * fine.b, 0.9, rust), mBare);
    // Bare metal: polished on its edges, rusted a little in its corners, scratched all over.
    float metal = sort.x * (1.0 - coat);
    colour = mix(colour, colour * (0.84 + 0.18 * mid.b + 0.06 * grain), metal);
    colour = mix(colour, oxide, metal * rust * 0.4 * smoothstep(0.35, 1.0, 1.0 - masks.b + mid.b * 0.3));
    colour += metal * (rub * 0.10 + scratch * 0.10);
    mRough = mix(mRough, clamp(mRough + (mid.b - 0.5) * 0.3 - rub * 0.12 + scratch * 0.12, 0.12, 1.0), metal);
    if (id == 8) {
      // Horn: paler to the tip, in long grain.
      float long_ = texture2D(tGrunge, vTile * vec2(0.9, 0.12)).b;
      colour = mix(own * 0.42, own * 1.25, clamp(long_ * 0.55 + masks.g * 0.35 + mid.b * 0.2, 0.0, 1.0));
      colour = mix(colour, vec3(0.05, 0.035, 0.025), smoothstep(0.55, 1.0, fine.g + mid.g) * 0.8);
      mRough = 0.34 + 0.3 * long_;
    }
    if (id == 10) {
      // Burnt: straw, then blue, as steel goes with heat.
      vec3 heat = mix(vec3(0.42, 0.26, 0.13), vec3(0.17, 0.17, 0.26), smoothstep(0.3, 0.8, wide.b * 0.6 + mid.b * 0.4));
      colour = mix(colour, heat, 0.6) * (0.55 + 0.6 * fine.b);
      mRough = 0.36 + 0.4 * mid.b;
    }

    // Dirt: in every corner, down from every ledge, dust on what lies flat and near the ground.
    float lit = step(0.001, uGlows[id]);
    float corner = clamp((1.0 - masks.b) * 1.2 - 0.14, 0.0, 1.0);
    mDirt = clamp(corner * (0.62 + 0.35 * mid.b) + smoothstep(0.58, 0.92, streak) * upright * (0.2 + 0.4 * (1.0 - masks.g)) + smoothstep(0.55, 1.0, wide.b * 0.55 + mid.b * 0.3 + fine.b * 0.15) * mix(0.22, 0.1, metal), 0.0, 1.0) * (0.7 + 0.5 * uAge);
    mDirt = min(mDirt, 0.92) * (1.0 - lit);
    vec3 oil = mix(vec3(0.018, 0.014, 0.011), vec3(0.06, 0.044, 0.03), mid.b);
    colour = mix(colour, oil, mDirt * mix(0.8, 0.6, metal));
    mMetal *= 1.0 - mDirt * mix(0.85, 0.6, metal);
    mRough = mix(mRough, 0.72 + 0.22 * fine.b, mDirt * 0.8);
    float dust = (smoothstep(0.35, 1.0, vUp.y) * 0.3 + smoothstep(2.6, 0.0, vRest.y) * 0.5) * smoothstep(0.25, 0.85, mid.b * 0.6 + wide.b * 0.5) * masks.g * (1.0 - lit) * mix(1.0, 0.55, metal);
    colour = mix(colour, vec3(0.15, 0.125, 0.095), dust);
    mMetal *= 1.0 - dust * mix(1.0, 0.6, metal); mRough = mix(mRough, 0.93, dust);

    // Soot, and what still glows of a blow.
    float burn = smoothstep(0.0, 0.62, uHurt * 1.2 - wide.b * 0.7 - mid.b * 0.35 - fine.b * 0.1);
    colour = mix(colour, vec3(0.009, 0.0085, 0.008), burn * 0.85 * (1.0 - lit));
    mMetal *= 1.0 - burn * 0.7; mRough = mix(mRough, 0.92, burn * 0.75);
    // It lasts longest along torn edges, and in a few dull patches.
    float cinder = smoothstep(0.66, 0.92, mid.b * 0.6 + wide.b * 0.2 + fine.b * 0.2);
    float ember = burn * cinder * (0.25 + 0.9 * rub + 0.5 * mid.g);
    mGlow = vec3(1.0, 0.17, 0.025) * ember * uHeat * uHeat * 1.8 + (id == 14 ? vec3(1.0, 0.78, 0.5) : uLight) * uGlows[id] * uPower;
    mLens = lit;
    mBump = sort.w * (1.0 + uHurt * 0.8) * (1.0 - mDirt * 0.5);
    diffuseColor.rgb = max(colour, vec3(0.0));
  }
`;

const FRAGMENT_NORMAL = /* glsl */`
  {
    // The metal's own small slopes, laid along the tiled texture.
    vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
    vec2 ux = dFdx(vTile), uy = dFdy(vTile);
    vec3 a = cross(normal, py), b = cross(px, normal);
    vec3 t = -(a * ux.x + b * uy.x), u = -(a * ux.y + b * uy.y);
    float most = max(dot(t, t), dot(u, u));
    vec2 slope = (texture2D(tSurface, vTile / 0.8).rg - 0.5) * 0.55 + (texture2D(tSurface, vTile / 3.1 + 0.4).rg - 0.5) * (0.5 + uHurt * 1.6);
    if (most > 0.0) normal = normalize(normal + (t * slope.x + u * slope.y) * (mBump * 0.75 / sqrt(most)));
    // The step down from the paint to the metal.
    float high = -(mPrimer * 0.4 + mBare * 0.6) * 0.0045;
    vec3 sx = -px, sy = -py;
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
    normal = normalize(abs(det) * normal - grad);
  }
`;

const FRAGMENT_OPEN = /* glsl */`
  {
    float ao = mix(0.06, 1.0, pow(mOpen, 1.25));
    reflectedLight.indirectDiffuse *= ao;
    reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
    // A little of the lamps' own light is lost in the corners too.
    reflectedLight.directDiffuse *= mix(0.55, 1.0, mOpen);
    reflectedLight.directSpecular *= mix(0.35, 1.0, mOpen);
  }
`;

/** The uniforms of one robot's paint, in the colours of `livery`; `maps`: { masks, grunge, surface }. */
export function coat(livery, maps) {
  const sorts = MATERIALS.map((name) => ({ metal: 0, rough: 0.5, chips: 0, bumps: 0, glow: 0, ...PLAIN[name], colour: livery[name] ?? PLAIN[name].colour }));
  return {
    tMasks: { value: maps.masks }, tGrunge: { value: maps.grunge }, tSurface: { value: maps.surface },
    uColour: { value: sorts.map((s) => linear(s.colour)) },
    uSort: { value: sorts.map((s) => new T.Vector4(s.metal, s.rough, s.chips, s.bumps)) },
    uGlows: { value: sorts.map((s) => s.glow) },
    uLight: { value: linear(livery.light) }, uPower: { value: 9 }, uTime: { value: 0 }, uAge: { value: 0.55 },
  };
}

/** The material of a limb: `shared`, the uniforms of its robot (coat); `own`, its own { uHurt, uHeat }. */
export function metal(shared, own) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.defines = { ...m.defines, TILE: '16.0' };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    const at = (source, where, what, after = true) => source.replace(`#include <${where}>`, after ? `#include <${where}>\n${what}` : `${what}\n#include <${where}>`);
    shader.vertexShader = at(at(shader.vertexShader, 'common', VERTEX_HEAD), 'begin_vertex', VERTEX_BODY);
    let f = at(shader.fragmentShader, 'common', FRAGMENT_HEAD);
    f = at(f, 'color_fragment', FRAGMENT_COLOUR);
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mRough, 0.045, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(mMetal, 0.0, 1.0);');
    f = at(f, 'normal_fragment_maps', FRAGMENT_NORMAL);
    f = at(f, 'emissivemap_fragment', `{
      // A lens is brightest where one looks straight into it.
      float into = saturate(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += mGlow * mix(1.0, 0.12 + 1.5 * pow(into, 5.0), mLens);
    }`);
    f = at(f, 'aomap_fragment', FRAGMENT_OPEN);
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'duel metal';
  return m;
}

/** The material of the markings: sprayed on, so they chip where they are rubbed, as the paint does. */
export function stencil(sheet, shared, own) {
  const m = new T.MeshStandardMaterial({ map: sheet, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 at = vSpot.xy + vSpot.zz * vec2(0.7, 0.4);
        vec3 mid = texture2D(tGrunge, at / 1.3).rgb; vec3 fine = texture2D(tGrunge, at / 0.37).rgb;
        float worn = 0.2 + uHurt * 0.5;
        diffuseColor.a *= smoothstep(worn - 0.05, worn + 0.03, mid.r * 0.6 + fine.r * 0.4) * (1.0 - 0.75 * smoothstep(0.3, 0.7, mid.g)) * 0.94;
        diffuseColor.rgb *= 0.5 + 0.42 * mid.b;
      }`);
  };
  m.customProgramCacheKey = () => 'duel stencil';
  return m;
}

/** The place `u`, `v` on the picture `name`, on the whole sheet. */
export function onSheet(name, u, v) {
  const [x, y, w, h] = DECALS[name];
  return [(x + u * w) / SHEET[0], 1 - (y + (1 - v) * h) / SHEET[1]];
}
