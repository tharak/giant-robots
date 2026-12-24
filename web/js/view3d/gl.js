// What every 3D view shares: whether the browser can draw one, the material of the models, and the models as three.js geometry.

import * as T from '../vendor/three.js';
import { lookOf } from '../models/paints.js';

let able = null;
/** Whether 3D can be drawn here: a browser with WebGL 2, unless the page is asked for the flat map (`?flat`). */
export function can3d() {
  if (able !== null) return able;
  if (typeof document === 'undefined') return (able = false);
  if (new URLSearchParams(location.search).has('flat')) return (able = false);
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    able = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    able = false;
  }
  return able;
}

/** A renderer on a canvas of its own, clear behind. */
export function renderer({ shadows = true } = {}) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = shadows;
  r.shadowMap.type = T.PCFShadowMap;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  r.setClearColor(0x000000, 0);
  return r;
}

/** The lights of every view: a cool sky over a warm sun. Returns { group, sun }. */
export function lights({ shadow = 0, reach = 20 } = {}) {
  const group = new T.Group();
  group.add(new T.HemisphereLight(0xc4d2ff, 0x3a2f5c, 2.1));
  const sun = new T.DirectionalLight(0xfff0dc, 3.1);
  sun.position.set(-0.5, 1.15, 0.75);
  const fill = new T.DirectionalLight(0x7f9bff, 0.9);
  fill.position.set(0.9, 0.4, -0.8);
  group.add(sun, sun.target, fill);
  if (shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadow, shadow);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 6 });
  }
  return { group, sun };
}

/**
 * The material of the models: each corner has its colour, and `look`: how much of its own light it gives, and how much like
 * metal it is. An edge seen aslant is lit, so a dark robot stands out of the dark. `fade`, 0 to 1, how much of it shows.
 */
export function modelMaterial({ fade = 1, grey = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0, transparent: fade < 1, opacity: fade });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 look;\nvarying vec2 vLook;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLook;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - 0.42 * vLook.y;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * vLook.x * 1.5;
        float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(0.32, 0.42, 0.85) * rim * 0.4 * (1.0 - vLook.x);`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), ${grey.toFixed(2)});`);
  };
  m.customProgramCacheKey = () => `model ${grey}`;
  return m;
}

const colour = new T.Color();
/**
 * A model as geometry. `pieces`: { mesh, make, level, at }, each in the colours of the set `make` for a side of colour `side`, its
 * part in the condition `level`, moved to `at` if given.
 */
export function geometryOf(pieces, side) {
  const corners = pieces.reduce((n, p) => n + p.mesh.at.length / 3, 0);
  const position = new Float32Array(corners * 3);
  const colours = new Float32Array(corners * 3);
  const look = new Float32Array(corners * 2);
  let v = 0;
  for (const { mesh, make = null, level = 0, at = null } of pieces) {
    const looks = new Map();
    mesh.paint.forEach((name, i) => {
      if (!looks.has(name)) {
        const l = lookOf(name, make, side, level);
        colour.set(l.colour);
        looks.set(name, [colour.r, colour.g, colour.b, l.light, l.metal]);
      }
      const [r, g, b, light, metal] = looks.get(name);
      for (let k = 0; k < 3; k++, v++) {
        for (let j = 0; j < 3; j++) position[v * 3 + j] = mesh.at[i * 9 + k * 3 + j] + (at ? at[j] : 0);
        colours[v * 3] = r;
        colours[v * 3 + 1] = g;
        colours[v * 3 + 2] = b;
        look[v * 2] = light;
        look[v * 2 + 1] = metal;
      }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(position, 3));
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  g.setAttribute('look', new T.BufferAttribute(look, 2));
  g.computeVertexNormals();
  return g;
}

let shared = null;
/** The one renderer of all that is drawn once and kept as a picture: a page has room for few. Its picture is copied off at once. */
export const printer = () => (shared ??= renderer());
