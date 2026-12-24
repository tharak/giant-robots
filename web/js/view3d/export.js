// The models as files: a robot or a part of one as binary glTF (.glb), which Blender and every other 3D program opens. Each part is an
// object with a name of its own, each paint a material.

import * as T from '../vendor/three.js';
import { GLTFExporter } from '../vendor/three.js';
import { lookOf } from '../models/paints.js';
import { partModel, robotModel } from '../models/robot.js';

/** `mesh` in the paints of the set `make`, for a side of the colour `side`, in the condition `level`: a three.js mesh called `name`. */
export function solid(mesh, name, make, side, level = 0) {
  const paints = [...new Set(mesh.paint)];
  const at = new Float32Array(mesh.at.length);
  const g = new T.BufferGeometry();
  let n = 0;
  paints.forEach((paint, i) => {
    const from = n;
    mesh.paint.forEach((p, k) => {
      if (p !== paint) return;
      at.set(mesh.at.slice(k * 9, k * 9 + 9), n * 3);
      n += 3;
    });
    g.addGroup(from, n - from, i);
  });
  g.setAttribute('position', new T.BufferAttribute(at, 3));
  g.computeVertexNormals();
  const materials = paints.map((paint) => {
    const { colour, light, metal } = lookOf(paint, make, side, level);
    const m = new T.MeshStandardMaterial({ color: colour, roughness: 0.72 - 0.42 * metal, metalness: metal * 0.6, emissive: light > 0 ? colour : 0, emissiveIntensity: 1 });
    m.name = `${make ?? 'Frame'} ${paint}${level ? ` ${level}` : ''}`;
    return m;
  });
  return Object.assign(new T.Mesh(g, materials), { name });
}

/** The part of the set `make` (null: the bare frame's) for the body slot `slot`, about its joint. */
export function solidPart(make, slot, side) {
  const group = new T.Group();
  group.name = `${make ?? 'Frame'} ${slot}`;
  for (const [name, mesh] of Object.entries(partModel(make, slot))) if (mesh?.paint) group.add(solid(mesh, name, make, side));
  return group;
}

/** The robot `spec`: its limbs about their joints, and in each its parts and what it carries. */
export function solidRobot(spec, parts, side) {
  const { pieces, joints } = robotModel(spec);
  const robot = new T.Group();
  robot.name = spec.name;
  for (const [limb, at] of Object.entries(joints)) {
    const group = new T.Group();
    group.name = limb;
    group.position.set(...at);
    for (const p of pieces.filter((o) => o.limb === limb)) group.add(solid(p.mesh, p.gear ?? `${p.make ?? 'Frame'} ${p.part}`, p.make, side, parts?.[p.part] ?? 0));
    robot.add(group);
  }
  return robot;
}

/** `object` as the bytes of a .glb file. */
export const glb = (object) => new GLTFExporter().parseAsync(object, { binary: true });

/** Has the browser save `object` as the file `name`.glb. */
export async function save(object, name) {
  const url = URL.createObjectURL(new Blob([await glb(object)], { type: 'model/gltf-binary' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.glb` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
