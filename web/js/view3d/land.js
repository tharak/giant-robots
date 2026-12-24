// The ground of the 3D board: a tile for each hex, in the colour of who holds it, and what grows and stands on it.

import * as T from '../vendor/three.js';
import { FACTION_COLOURS, BELOW_LAND, NEBULA, GRID, TURN } from '../game/colours.js';
import { TERRAIN } from '../map/mapgen.js';
import { SCENERY } from '../models/things.js';
import { ring, loft } from '../models/mesh.js';
import { mix } from '../models/paints.js';
import { geometryOf, modelMaterial } from './gl.js';
import { HEX_WIDTH } from './camera.js';
import { ribbons } from './ribbons.js';
import { outlines } from '../ascii/borders.js';

/** The scale of the scenery on the board, whose models have a hex about 5.4 from its middle to an edge. */
const SCENERY_SCALE = 0.15;
/** How thick a tile is, and how low water and open space lie. */
const THICK = 0.3;
const WATER_Y = -0.16;
const DEEP_Y = -0.42;
/** The colours of the ground, before its owner's is mixed in. */
const GROUND = { open: 0x1c1a36, forest: 0x143226, nebula: 0x281850, water: 0x0f4a78, space: 0x0a1030, asteroids: 0x15142e, mountains: 0x2d2f4a };
/** How much of its owner's colour a tile takes. */
const TINT = 0.24;
/** How much of its yellow (TURN) shows in the tile under the unit whose turn it is. */
const LIT = 0.85;

/** A pointy-top hex `r` to its corners at the height `y`: mesh.js's ring has its first corner between two of ours. */
const hexRing = (r, y) => ring(r, 6, y);
const TILE = loft([hexRing(0.95, -THICK), hexRing(0.985, -THICK + 0.05), hexRing(0.985, -0.045), hexRing(0.945, 0)], 'snow');
const PLATE = loft([hexRing(0.99, -0.03), hexRing(0.99, 0)], 'snow');

const shared = new Map();
const once = (name, make) => {
  if (!shared.has(name)) shared.set(name, make());
  return shared.get(name);
};
/** The geometry of a tile: white, to take the colour of each. */
const tileShape = (name, mesh) => once(name, () => {
  const g = geometryOf([{ mesh }], 0xffffff);
  g.deleteAttribute('color');
  g.deleteAttribute('look');
  return g;
});
const tileMaterial = once('tile material', () => new T.MeshStandardMaterial({ flatShading: true, roughness: 0.62, metalness: 0.05 }));
const seaMaterial = once('sea material', () => new T.MeshStandardMaterial({ flatShading: true, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.86 }));
const sceneryMaterial = modelMaterial();
/** A soft round patch of haze. */
const haze = () => once('haze', () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.75)');
  g.addColorStop(0.5, 'rgba(255,255,255,.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
});

/** Where the middle of a cell is on the board. */
export const middle = (c) => ({ x: (c.col + (c.odd ? 0.5 : 0)) * HEX_WIDTH, z: c.row * 1.5 });
/** How high the ground of a cell is: what stands in water stands low. */
export const heightOf = (c) => (c.terrain !== TERRAIN.BELOW_LAND ? 0 : c.ground === 'water' ? WATER_Y : DEEP_Y);
/** How far in from its hex's edge a line runs, as a share of the hex. */
const RIM = 0.955;
/** The corner of an edge (borders.js EDGES), `share` of the way from the middle `m` of its hex: [x, z]. */
export const corner = (m, [fx, fy], share = RIM) => [m.x + (fx - 0.5) * HEX_WIDTH * share, m.z + (fy - 0.5) * 2 * share];

/** The outlines of `cells`, and the borders of the hexes a unit can go to and of the one whose turn it is, as lines of light; `bold`, how much wider than on the board. */
export function rims(cells, bold = 1) {
  const all = ribbons();
  for (const l of outlines(cells)) {
    const m = middle(l.cell);
    const quiet = l.colour === GRID;
    // A mark is a border too, but a bolder one, a little over the others.
    const width = l.bold ? 0.14 : l.marked ? (quiet ? 0.055 : 0.085) : quiet ? 0.028 : 0.06;
    all.line(corner(m, l.edge.from), corner(m, l.edge.to), l.colour, { width: width * bold, alpha: quiet && !l.marked ? 0.75 : 1, dashed: l.dashed, y: heightOf(l.cell) + (l.bold ? 0.04 : l.marked ? 0.035 : 0.02) });
  }
  const mesh = all.mesh();
  mesh.renderOrder = 1;
  return mesh;
}

/** A number from the hex `h` alone, the same at every draw, to pick the way its scenery is drawn. */
function hash(h) {
  let x = Math.imul(h.q, 73856093) ^ Math.imul(h.r, 19349663);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x ^ (x >>> 16)) >>> 0;
}
const deep = (c) => c.ground === 'space' || c.ground === 'asteroids';

/** The colour of the tile of the cell `c`, `tint` of it its owner's; lit under the unit whose turn it is. */
export function tileColour(c, tint = TINT) {
  const own = GROUND[c.ground] ?? (c.terrain === TERRAIN.BELOW_LAND ? BELOW_LAND : GROUND.open);
  if (c.acting) return mix(own, TURN, LIT);
  const owner = c.owner === null || c.owner === undefined ? undefined : FACTION_COLOURS[c.owner];
  return owner === undefined ? own : mix(own, owner, c.ground === 'water' ? tint * 0.6 : tint);
}

const spot = new T.Matrix4();
const paint = new T.Color();

/**
 * The land of `cells` (view.js): { group, colour }. `colour(cells)` colours the tiles anew, for the same hexes with other owners,
 * without making them again. `tint`, how much of its owner's colour a tile takes.
 */
export function land(cells, tint = TINT) {
  const group = new T.Group();
  const kinds = [
    { list: cells.filter((c) => !deep(c) && c.ground !== 'water'), shape: () => tileShape('tile', TILE), material: tileMaterial, y: 0 },
    { list: cells.filter((c) => c.ground === 'water'), shape: () => tileShape('plate', PLATE), material: seaMaterial, y: WATER_Y },
    { list: cells.filter(deep), shape: () => tileShape('plate', PLATE), material: once('deep material', () => new T.MeshStandardMaterial({ flatShading: true, roughness: 1, transparent: true, opacity: 0.62 })), y: DEEP_Y },
  ].filter((k) => k.list.length);
  const tiles = new Map(); // the name of a hex -> which tile is its
  for (const k of kinds) {
    const mesh = new T.InstancedMesh(k.shape(), k.material, k.list.length);
    k.list.forEach((c, i) => {
      const { x, z } = middle(c);
      mesh.setMatrixAt(i, spot.makeTranslation(x, k.y, z));
      tiles.set(`${c.h.q},${c.h.r}`, { mesh, i });
    });
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  // Each way of drawing each scenery is one mesh, however many hexes have it.
  for (const [ground, ways] of Object.entries(SCENERY)) {
    ways.forEach((make, n) => {
      const list = cells.filter((c) => c.ground === ground && c.h && hash(c.h) % ways.length === n);
      if (!list.length) return;
      const shape = once(`${ground} ${n}`, () => geometryOf([{ mesh: make() }], 0xffffff));
      const mesh = new T.InstancedMesh(shape, sceneryMaterial, list.length);
      list.forEach((c, i) => {
        const { x, z } = middle(c);
        spot.makeScale(SCENERY_SCALE, SCENERY_SCALE, SCENERY_SCALE);
        spot.setPosition(x, ground === 'asteroids' ? DEEP_Y + 0.1 : 0, z);
        mesh.setMatrixAt(i, spot);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    });
  }
  // A nebula: puffs of haze over its hex.
  const clouds = cells.filter((c) => c.ground === 'nebula');
  if (clouds.length) {
    const position = [];
    const colours = [];
    for (const c of clouds) {
      const { x, z } = middle(c);
      const n = hash(c.h);
      for (let i = 0; i < 7; i++) {
        const a = n + i * 2.4;
        const r = 0.2 + ((n >> i) % 5) * 0.1;
        position.push(x + Math.cos(a) * r, 0.12 + (i % 4) * 0.13, z + Math.sin(a) * r);
        paint.set(i % 3 === 0 ? 0x5cc8ff : NEBULA);
        colours.push(paint.r, paint.g, paint.b);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(colours), 3));
    const puffs = new T.Points(g, new T.PointsMaterial({ map: haze(), size: 1.25, vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true }));
    puffs.frustumCulled = false;
    puffs.renderOrder = 4;
    group.add(puffs);
  }
  const colour = (now) => {
    for (const c of now) {
      const t = tiles.get(`${c.h.q},${c.h.r}`);
      // Brighter than the light makes it, under the unit whose turn it is.
      if (t) t.mesh.setColorAt(t.i, paint.set(tileColour(c, tint)).multiplyScalar(c.acting ? 1.8 : 1));
    }
    for (const mesh of new Set([...tiles.values()].map((t) => t.mesh))) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  colour(cells);
  return { group, colour };
}

/** What tells one land from another: its hexes and their grounds, whoever holds them. */
export const landName = (cells) => cells.map((c) => `${c.h.q},${c.h.r}${c.ground}`).join(' ');

/** The honeycomb of the fences: light in the shape of small hexagons, brightest at its foot. */
const comb = () => once('comb', () => {
  const [w, h] = [128, 74];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff';
  x.lineWidth = 3.4;
  const r = h / 3;
  for (let row = -1; row < 4; row++) for (let col = -1; col < 5; col++) {
    const [cx, cy] = [(col + (row % 2 ? 0.5 : 0)) * r * HEX_WIDTH, row * r * 1.5];
    x.beginPath();
    for (let i = 0; i <= 6; i++) x.lineTo(cx + r * Math.cos(((i + 0.5) * Math.PI) / 3), cy + r * Math.sin(((i + 0.5) * Math.PI) / 3));
    x.stroke();
  }
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,.05)');
  g.addColorStop(1, 'rgba(255,255,255,.4)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  return new T.CanvasTexture(c);
});

/** A fence: a low wall of light along each of `edges` ([a, b], points [x, z]), in the colour `side`. */
export function fence(edges, side, height = 0.36) {
  const position = [];
  const uv = [];
  for (const [a, b] of edges) {
    for (const [p, y] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) {
      position.push(p[0], y * height, p[1]);
      uv.push(p === b ? 1 : 0, y);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
  const wall = new T.Mesh(g, once(`wall ${side}`, () => new T.MeshBasicMaterial({ map: comb(), color: side, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false })));
  wall.frustumCulled = false;
  wall.renderOrder = 2;
  return wall;
}

/** Takes what was made for the land `group` alone out of the graphics card: where its tiles and its scenery stand. */
export function leave(group) {
  for (const o of group.children) {
    if (o.isInstancedMesh) o.dispose();
    else if (o.isPoints) o.geometry.dispose();
  }
}
