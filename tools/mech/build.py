#!/usr/bin/env python3
"""Makes a realistic robot for the duel (web/duel.html): python tools/mech/build.py aries [--size 2048] [--no-bake]

Out of aries.py, or whichever of ROBOTS it is asked for, it writes, in web/assets/duel/:
  aries.bin        the triangles, gzipped (js/duel/mech-file.js reads it), after a header in JSON: limbs, plates, pistons, decals,
                   and what the game must know of its weapon and of where it can be struck
  aries-masks.jpg  what the paint does where: red, how near an edge (it chips there); green, how open to the sky;
                   blue, how open close by (dirt gathers where it is not)

It needs Blender as a module (pip install bpy), numpy and pillow. See tools/mech/README.md.
"""

import argparse
import gzip
import importlib
import json
import math
import random
import struct
import sys
import time
from pathlib import Path

import bpy  # noqa: I001 (bmesh is only there once bpy is)
import bmesh
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFile, ImageFilter

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import kit  # noqa: E402
from body import PICTURES  # noqa: E402

# A grainy picture is larger than Pillow thinks it can be.
ImageFile.MAXBLOCK = 1 << 24

OUT = here.parent.parent / 'web' / 'assets' / 'duel'
ROBOTS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces']
# The order is the shader's (web/js/duel/paint.js MATERIALS).
MATERIALS = ['paint', 'under', 'mark', 'steel', 'gun', 'cast', 'forged', 'rubber', 'horn', 'dark', 'burnt', 'brass', 'eye', 'core', 'lamp', 'glass', 'rod', 'trim', 'gilt']
# The left one of these is the right one's mirror image, and has its triangles. A robot may have its own (its module's TWINS).
TWINS = {'thighL': 'thighR', 'shinL': 'shinR', 'footL': 'footR', 'upL': 'upR'}
# What each corner of a triangle has: its place, its normal, where it is on the masks and on the tiled textures, and its material and tone.
FIELDS = [('place', '<i2', 4), ('normal', 'i1', 4), ('atlas', '<u2', 2), ('tile', '<i2', 2), ('kind', 'u1', 4)]
METRES = 8.0  # what the largest number of a place stands for
# Where a blow for each part of the rules' robot lands: on which limb, through what place on it (each number a share of the limb's half
# size from its middle, or in metres below its joint as ('at', x, y, z)), and which way a swung weapon strikes there, for one who faces the robot.
STRUCK = {
    'sensor': ('head', (0, 0.1, 0.3), (0, -1, 0.35)), 'head': ('head', (0, 0, 0), (0, -1, 0.3)),
    'chest': ('torso', ('at', 0, 1.75, 0), (0, -0.7, 0.75)), 'waist': ('pelvis', ('at', 0.2, 0.05, 0), (0.75, -0.1, 0.65)),
    'armR': ('padR', (0.1, 0, 0.1), (0.05, -1, 0.35)), 'handR': ('foreR', ('at', 0, -1.1, 0), (0.7, -0.5, 0.6)),
    'armL': ('padL', (0, 0, 0.1), (0.95, -0.15, 0.3)), 'handL': ('foreL', ('at', 0, -1.2, 0), (0.9, -0.2, 0.4)),
    'legR': ('shinR', ('at', 0, 0, 0), (0.25, -0.7, 0.65)), 'footR': ('footR', ('at', 0, -0.4, 0.75), (0.15, -1, 0.3)),
    'legL': ('shinL', ('at', 0, 0, 0), (0.35, -0.65, 0.65)), 'footL': ('footL', ('at', 0, -0.4, 0.75), (0.15, -1, 0.3)),
}
TILE = 16.0  # and of a place on the tiled textures, in metres


def lap(t0, what):
    print(f'{time.time() - t0:6.1f} s  {what}', flush=True)


def body_of(m, limb):
    """The limb as one mesh object, with what each corner needs: its material, plate, tone and place on the tiled textures."""
    rng = random.Random(limb)
    whole = bmesh.new()
    names = [('mat', 'int'), ('plate', 'int'), ('tone', 'float'), ('small', 'int'), ('thin', 'float')]
    lay = {n: getattr(whole.faces.layers, kind).new(n) for n, kind in names}
    tile = whole.loops.layers.uv.new('tile')
    whole.loops.layers.uv.new('atlas')
    me = bpy.data.meshes.new(limb)
    for of, material, plate, bm, small in m.shapes:
        if of != limb:
            continue
        start = len(whole.faces)
        tmp = bpy.data.meshes.new('tmp')
        bm.to_mesh(tmp)
        whole.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
        whole.faces.ensure_lookup_table()
        whole.normal_update()
        thin = float(id(bm) in m.thin)
        tone, du, dv = rng.random(), rng.uniform(0, 5), rng.uniform(0, 5)
        for f in whole.faces[start:]:
            f[lay['mat']], f[lay['plate']], f[lay['tone']], f[lay['small']], f[lay['thin']] = MATERIALS.index(material), plate, tone, int(small), thin
            f.smooth = True
            # Laid flat along the axis it faces most, upright, so that what runs down it runs down.
            n = [abs(v) for v in f.normal]
            axis = n.index(max(n))
            for loop in f.loops:
                p = loop.vert.co
                u, v = ((p.z, p.y), (p.x, p.z), (p.x, p.y))[axis]
                loop[tile].uv = (u + du, v + dv)
    for e in whole.edges:
        if not e.is_manifold or e.calc_face_angle(0) > math.radians(48):
            e.smooth = False
    whole.to_mesh(me)
    whole.free()
    o = bpy.data.objects.new(limb, me)
    o.location = m.joint(limb)
    bpy.context.scene.collection.objects.link(o)
    return o


def chart(o, reach=66):
    """
    Lays the object's faces flat in charts: each grows from the largest face left over what joins it and is turned less than
    `reach` degrees from it, so a plate's rounded edges stay with its front. Bolts and hoses share a corner of the picture.
    """
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv['atlas']
    small = bm.faces.layers.int['small']
    plate = bm.faces.layers.int['plate']
    limit = math.cos(math.radians(reach))
    done = set()
    count = 0
    for seed in sorted(bm.faces, key=lambda f: -f.calc_area()):
        if seed.index in done:
            continue
        # A face of no size faces nowhere.
        if seed[small] or seed.normal.length < 0.5:
            done.add(seed.index)
            for loop in seed.loops:
                loop[uv].uv = (-1, -1)
            seed.select = False
            continue
        inv = kit.facing((0, 0, 0), seed.normal).inverted().to_3x3()
        done.add(seed.index)
        todo, faces = [seed], []
        # The walls of a pocket under the plates are too small to have places of their own: they get their edge's.
        near = -0.1 if seed[plate] == kit.FRAME else limit
        while todo:
            f = todo.pop()
            faces.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in done and not g[small] and g.normal.dot(seed.normal) > near:
                        done.add(g.index)
                        todo.append(g)
        count += 1
        away = 40.0 * count  # apart, so that no two charts are taken for one
        for f in faces:
            f.select = True
            # What the plates hide is drawn half as fine.
            fine = 0.5 if f[plate] == kit.FRAME else 1.0
            for loop in f.loops:
                p = inv @ loop.vert.co
                loop[uv].uv = (p.x * fine + away, p.y * fine)
    bm.to_mesh(o.data)
    bm.free()
    return count


def unwrap(objects, margin=0.0011):
    """Lays the faces of all of them flat on one picture."""
    n = sum(chart(o) for o in objects)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.data.uv_layers.active = o.data.uv_layers['atlas']
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    tools = bpy.context.scene.tool_settings
    tools.mesh_select_mode = (False, False, True)
    tools.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, shape_method='CONCAVE', margin_method='FRACTION', margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')
    used = 0
    for o in objects:
        me = o.data
        uv = np.zeros(len(me.loops) * 2, dtype=np.float32)
        me.uv_layers['atlas'].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        small = np.zeros(len(me.polygons), dtype=np.int32)
        me.attributes['small'].data.foreach_get('value', small)
        total = np.zeros(len(me.polygons), dtype=np.int32)
        me.polygons.foreach_get('loop_total', total)
        # The picture's first corner is left to the small parts.
        uv = uv * 0.985 + 0.0125
        uv[np.repeat(small, total) == 1] = (0.004, 0.004)
        me.uv_layers['atlas'].data.foreach_set('uv', uv.reshape(-1))
        for p in me.polygons:
            if not small[p.index]:
                c = uv[p.loop_start:p.loop_start + p.loop_total]
                used += abs(np.dot(c[:, 0], np.roll(c[:, 1], 1)) - np.dot(c[:, 1], np.roll(c[:, 0], 1))) / 2
    print(f'{n} charts on {used:.0%} of the picture')


def masks_of(size, samples):
    """The material that shows what is baked: how near an edge, how open to the sky, and how open close by; and the picture it goes on."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    image = bpy.data.images.new('masks', size, size, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new('masks')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out, emit, join = (nt.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeCombineColor'))
    for i, (inside, reach, local) in enumerate(((True, 0.075, True), (False, 1.5, False), (False, 0.22, False))):
        ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
        ao.inside, ao.only_local, ao.samples = inside, local, 4
        ao.inputs['Distance'].default_value = reach
        last = ao.outputs['AO']
        if inside:
            sub = nt.nodes.new('ShaderNodeMath')
            sub.operation = 'SUBTRACT'
            sub.inputs[0].default_value = 1.0
            nt.links.new(last, sub.inputs[1])
            # Less of it on what is thin all over.
            thin, less = nt.nodes.new('ShaderNodeAttribute'), nt.nodes.new('ShaderNodeMath')
            thin.attribute_name = 'thin'
            less.operation = 'MULTIPLY_ADD'
            less.inputs[1].default_value, less.inputs[2].default_value = -0.72, 1.0
            nt.links.new(thin.outputs['Fac'], less.inputs[0])
            last = nt.nodes.new('ShaderNodeMath')
            last.operation = 'MULTIPLY'
            nt.links.new(sub.outputs[0], last.inputs[0])
            nt.links.new(less.outputs[0], last.inputs[1])
            last = last.outputs[0]
        nt.links.new(last, join.inputs[i])
    nt.links.new(join.outputs[0], emit.inputs[0])
    nt.links.new(emit.outputs[0], out.inputs[0])
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nt.nodes.active = tex
    return mat, image


def with_plates(o, wanted):
    """A copy of the object with only the plates that `wanted` says yes to."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    plate = bm.faces.layers.int['plate']
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not wanted(f[plate])], context='FACES')
    me = bpy.data.meshes.new(o.name)
    bm.to_mesh(me)
    bm.free()
    c = bpy.data.objects.new(o.name, me)
    c.location = o.location
    bpy.context.scene.collection.objects.link(c)
    return c


def bake_once(objects, others, size, samples, wanted):
    """Bakes the masks of the plates `wanted`, with only those there; -1 where they have nothing on the picture."""
    mat, image = masks_of(size, samples)
    image.pixels.foreach_set(np.full(size * size * 4, -1, np.float32))
    these, those = ([with_plates(o, wanted) for o in group] for group in (objects, others))
    for o in objects + others:
        o.hide_render = True
    for o in these + those:
        o.data.materials.clear()
        o.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    for o in these:
        o.data.uv_layers.active = o.data.uv_layers['atlas']
        o.select_set(True)
    bpy.context.view_layer.objects.active = these[0]
    bpy.ops.object.bake(type='EMIT', margin=max(3, size // 400), margin_type='EXTEND', use_clear=False)
    px = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    for o in these + those:
        bpy.data.objects.remove(o)
    return px.reshape(size, size, 4)[:, :, :3]


def bake(objects, others, size, samples):
    """The masks: of the robot whole, and, for what its plates hide, of the robot without them."""
    whole = bake_once(objects, others, size, samples, lambda k: k != kit.FRAME)
    bare = bake_once(objects, others, size, max(4, samples // 2), lambda k: k in (0, kit.FRAME))
    px = np.where(whole[:, :, :1] < 0, bare, whole)
    # Under a plate: how open it is close by is told without the plate; that it is dark there, the green says.
    under = (whole[:, :, 1] >= 0) & (whole[:, :, 1] < 0.1) & (bare[:, :, 2] >= 0)
    px[under, 2] = bare[under, 2]
    px = np.where(px < 0, 0, px)
    # What the small parts have.
    k = int(size * 0.0085)
    px[:k, :k] = (0.32, 0.82, 0.6)
    return px


def projected(m, limb, plates, origin, way, up, width, height, deep=0.16):
    """The triangles of the limb's shapes under a picture held up to it: [(place, normal, (u, v)), ...], three by three."""
    z = -Vector(way).normalized()
    frame = kit.facing(origin, z, up)
    inv = frame.inverted()
    turn = inv.to_3x3()
    half = (width / 2, height / 2)
    found = []
    for of, material, plate, bm, small in m.shapes:
        if of != limb or plate != plates or small or material in ('steel', 'gun', 'dark'):
            continue
        for f in bm.faces:
            n = turn @ f.normal
            if n.z < 0.35:
                continue
            pts = [inv @ v.co for v in f.verts]
            if min(p.x for p in pts) > half[0] or max(p.x for p in pts) < -half[0] or min(p.y for p in pts) > half[1] or max(p.y for p in pts) < -half[1]:
                continue
            for axis, sign in ((0, 1), (0, -1), (1, 1), (1, -1)):
                kept = []
                for a, b in zip(pts, pts[1:] + pts[:1]):
                    da, db = half[axis] - sign * a[axis], half[axis] - sign * b[axis]
                    if da >= 0:
                        kept.append(a)
                    if da * db < 0:
                        kept.append(a.lerp(b, da / (da - db)))
                pts = kept
                if len(pts) < 3:
                    break
            if len(pts) >= 3:
                found.append((pts, f.normal.copy()))
    if not found:
        return []
    front = max(p.z for pts, _ in found for p in pts)
    out = []
    for pts, n in found:
        if max(p.z for p in pts) < front - deep:
            continue
        for i in range(1, len(pts) - 1):
            for p in (pts[0], pts[i], pts[i + 1]):
                out.append((frame @ p + n * 0.004, n, (p.x / width + 0.5, p.y / height + 0.5)))
    return out


def packed(o):
    """The object's triangles as the game wants them: (corners, as an array with the fields of FIELDS; by plate, (indices, how many are of large parts))."""
    mod = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    mod.weight = 60
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    vi = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    no = np.empty(nl * 3, np.float32)
    me.corner_normals.foreach_get('vector', no)
    uv = {}
    for name in ('atlas', 'tile'):
        a = np.empty(nl * 2, np.float32)
        me.uv_layers[name].data.foreach_get('uv', a)
        uv[name] = a.reshape(-1, 2)
    tri = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    poly = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('polygon_index', poly)
    face = {}
    for name, kind in (('mat', np.int32), ('plate', np.int32), ('small', np.int32), ('tone', np.float32)):
        a = np.empty(len(me.polygons), kind)
        me.attributes[name].data.foreach_get('value', a)
        face[name] = a[poly]
    corner = np.zeros(nt * 3, dtype=FIELDS)
    p = co.reshape(-1, 3)[vi[tri]]
    corner['place'][:, :3] = np.round(p / METRES * 32767)
    normals = no.reshape(-1, 3)[tri]
    # A triangle of no size faces nowhere: up will do.
    normals[np.linalg.norm(normals, axis=1) < 0.5] = (0, 1, 0)
    corner['normal'][:, :3] = np.round(normals * 127)
    corner['atlas'] = np.round(np.clip(uv['atlas'][tri], 0, 1) * 65535)
    corner['tile'] = np.round(uv['tile'][tri] / TILE * 32767)
    corner['kind'][:, 0] = np.repeat(face['mat'], 3)
    corner['kind'][:, 1] = np.repeat(np.round(face['tone'] * 255).astype(np.uint8), 3)
    raw = corner.view(np.dtype((np.void, corner.dtype.itemsize)))
    _, first, back = np.unique(raw, return_index=True, return_inverse=True)
    back = back.reshape(-1)
    # Numbered in the order they are met, so what is drawn together lies together.
    order = np.argsort(np.argsort(first))
    index = order[back].reshape(-1, 3)
    corners = corner[np.sort(first)]
    whole = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])
    parts = {}
    for k in np.unique(face['plate']):
        # The small parts last, so that the shadows and the mirror can do without them.
        large, small = (index[(face['plate'] == k) & (face['small'] == s) & whole].reshape(-1).astype(np.uint32) for s in (0, 1))
        parts[int(k)] = (np.concatenate((large, small)), len(large))
    return corners, parts


def hits(m):
    """Where on the robot a blow for each part lands: { part: { limb, swing: [place, way], thrust: [place, way] } }, the ways the striker's own."""
    out, trees = {}, {}

    def tree(limb):
        if limb not in trees:
            own = [bm for of, material, plate, bm, small in m.shapes if of == limb and plate != kit.FRAME and not small]
            pts = [v.co for bm in own for v in bm.verts]
            lo, hi = (Vector([f(p[k] for p in pts) for k in range(3)]) for f in (min, max))
            trees[limb] = (kit.tree_of(own), (lo + hi) / 2, (hi - lo) / 2)
        return trees[limb]

    def met(limb, p, way):
        # The striker faces the robot: what is right for one is left for the other.
        go = Vector((-way[0], way[1], -way[2])).normalized()
        at, _, _, _ = tree(limb)[0].ray_cast(p - go * 9, go)
        return [round(v, 3) for v in (at or p)]

    for part, (limb, where, way) in STRUCK.items():
        _, mid, half = tree(limb)
        p = Vector(where[1:]) if where[0] == 'at' else mid + Vector([a * b for a, b in zip(where, half)])
        out[part] = {'limb': limb, 'swing': [met(limb, p, way), way], 'thrust': [met(limb, p, (0, -0.06, 1)), (0, -0.06, 1)]}
    # A parry: on the outside of the left forearm, or on the shield there.
    at, _, _, _ = tree('foreL')[0].ray_cast(Vector((9, -1.05, 0)), Vector((-1, 0, 0)))
    out['parry'] = {'limb': 'foreL', 'swing': [[round(v, 3) for v in at], (0, -0.6, 0.8)], 'thrust': [[round(v, 3) for v in at], (0, -0.06, 1)]}
    # The light of its core: where its reactor blows out.
    out['core'] = {'limb': 'torso', 'thrust': [met('torso', Vector((0, 1.8, 0)), (0, 0, 1)), (0, 0, 1)]}
    return out


def small(a):
    """An array of rows as bytes that pack well: each number less the one of the row before, and its high bytes apart from its low ones."""
    a = np.ascontiguousarray(a)
    step = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), a.dtype)).astype(a.dtype).T.copy()
    return step.view(np.uint8).reshape(a.shape[1], len(a), a.dtype.itemsize).transpose(0, 2, 1).tobytes()


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument('robots', nargs='+', choices=ROBOTS)
    ask.add_argument('--size', type=int, default=2048)
    ask.add_argument('--samples', type=int, default=16)
    ask.add_argument('--no-bake', action='store_true')
    ask.add_argument('--out', default=str(OUT))
    a = ask.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for name in a.robots:
        make(name, out, a)


def make(name, out, a):
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    robot = importlib.import_module(name)
    twins = getattr(robot, 'TWINS', TWINS)
    m = robot.build()
    lap(t0, f'{name}: built')
    own = [limb for limb in m.limbs if limb not in twins]
    objects = [body_of(m, limb) for limb in own]
    others = [body_of(m, limb) for limb in twins]
    lap(t0, f'{sum(len(o.data.polygons) for o in objects)} faces')
    unwrap(objects)
    lap(t0, 'unwrapped')
    if not a.no_bake:
        px = bake(objects, others, a.size, a.samples)
        lap(t0, f'baked at {a.size}')
        # The median of nine points: what grain the few samples leave is gone, and the edges stay.
        masks = Image.fromarray((np.clip(px[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
        masks.save(out / f'{name}-masks.jpg', quality=80, subsampling=0, optimize=True)

    blob = bytearray()

    def put(data):
        start = len(blob)
        blob.extend(data)
        return start

    head = {'metres': METRES, 'tile': TILE, 'limbs': {}, 'pistons': [], 'decals': [], 'info': {**m.info, 'hits': hits(m)}}
    count = 0
    for limb, o in zip(own, objects):
        corners, parts = packed(o)
        plates = {}
        for k, (index, large) in parts.items():
            plates[k] = [put(small(index.astype('<i4').reshape(-1, 1))), len(index), large]
            count += len(index) // 3
        parent, joint = m.limbs[limb]
        head['limbs'][limb] = {'parent': parent, 'at': list(joint), 'count': len(corners), 'corners': {f[0]: put(small(corners[f[0]])) for f in FIELDS}, 'plates': plates}
    for limb, twin in twins.items():
        parent, joint = m.limbs[limb]
        head['limbs'][limb] = {'parent': parent, 'at': list(joint), 'mirrors': twin}
    # Parents first.
    head['limbs'] = {limb: head['limbs'][limb] for limb in m.limbs}
    for a_, pa, b_, pb, r in m.pistons:
        head['pistons'].append([a_, [round(v, 3) for v in pa], b_, [round(v, 3) for v in pb], round(r, 3)])
    for limb, plate, origin, way, up, picture, width in m.decals:
        tris = projected(m, limb, plate, origin, way, up, width, width * PICTURES[picture][1] / PICTURES[picture][0])
        if not tris:
            print('nothing there for', picture, limb)
            continue
        data = np.array([[*p, *n, *uv] for p, n, uv in tris], dtype='<f4')
        head['decals'].append({'limb': limb, 'plate': plate, 'picture': picture, 'corners': [put(small(data.view('<i4'))), len(tris)]})
    text = json.dumps(head, separators=(',', ':'), default=lambda v: [float(x) for x in v]).encode()
    data = struct.pack('<4sI', b'MECH', len(text)) + text + bytes(blob)
    with open(out / f'{name}.bin', 'wb') as f:
        f.write(gzip.compress(data, 9, mtime=0))
    lap(t0, f'{count} triangles to store, {len(data) / 1e6:.1f} MB, {(out / f"{name}.bin").stat().st_size / 1e6:.1f} MB packed')


if __name__ == '__main__':
    main()
