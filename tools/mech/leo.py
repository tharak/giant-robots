"""Leo, the lion: old gold over brown, a mane of blades round its face, paws, a tail, a broadsword and a shield."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, backpack, belly, cage, cover, dressed, flanks, flip, fold, grown, guards, hand, hips, horn, leg_bones, lens, limbs, look, louvre, lying, marks, nape, pipe, reactor, segment, shell, shield, sockets, sole, spine, sword, tail, tiles
from kit import V, Mech, at, bolt, facing, heads, hull, lathe, plate, placed, raised, ring, slab, spots

K = 0.88


def build():
    m = Mech(limbs(shoulder=(2.1, 2.28, -0.05), hip=1.0, neck=(0, 2.82, 0.5), grip=0.64))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    tail_(m)
    m.on('weapon')
    sword(m, 3.5, 0.5, 0.13, 0.66, 0.6, [(-0.62, -0.16), (-0.5, -0.2), (0, -0.1), (0.5, -0.2), (0.62, -0.16), (0.56, 0.02), (0.2, 0.12), (0, 0.34), (-0.2, 0.12), (-0.56, 0.02)])
    shield(m, 'L', 1, [(-0.8, 0.85), (-0.5, 1.02), (0, 0.94), (0.5, 1.02), (0.8, 0.85), (0.86, 0.1), (0.62, -0.72), (0, -1.36), (-0.62, -0.72), (-0.86, 0.1)], materials=('paint', 'trim', 'gilt'))
    marks(m, ('torso', 0, (0, 2.3, -4), (0, 0, 1), (0, 1, 0), 'name', 0.7), ('foreL', 1, (3, -0.62, 0), (-1, 0, 0), (0, 1, 0), 'sign', 0.62), ('foreR', 1, (0.0, -1.0, 3), (0, 0, -1), (0, 1, 0), 'warning', 0.36),
          pad_y=-0.1, chest=(0.86, 2.2, 0.4))
    return m


def trunk(m):
    hips(m, K, 0.94)
    m.on('pelvis')
    # Plates like a short kilt.
    for i, (turn, mat, l) in enumerate(((0, 'trim', 1.05), (38, 'paint', 0.95), (76, 'under', 0.85), (180, 'trim', 0.95), (142, 'paint', 0.9))):
        for s in ((1, -1) if turn not in (0, 180) else (1,)):
            a = math.radians(turn) * s
            place = at(math.sin(a) * 0.98, 0.26, math.cos(a) * 0.66, ry=turn * s, rx=-7)
            pts = [(-0.24, 0.12), (0.24, 0.12), (0.33, -l * 0.5), (0, -l), (-0.33, -l * 0.5)]
            m.add(mat, plate(pts, look(kind='line' if i % 2 else 'panel', k=0.8)['layers'], ridge=0.08), m=place, plate=1 if turn == 0 else 2)
            m.add('steel', heads([(-0.15, 0.02), (0.15, 0.02)], 'bolt', ridge=0.08, r=0.026, h=0.022), m=place, plate=1 if turn == 0 else 2, small=True)
    m.add('gilt', lathe([(0.8, 0.2), (0.88, 0.22), (0.88, 0.32), (0.8, 0.34)], 40, 0.01), m=kit.Matrix.Diagonal((1.16, 1, 0.82, 1)))
    spine(m, K, wide=(0.66, 1.1, 1.45, 1.2), deep=(0.5, 0.7, 0.78, 0.6))
    belly(m, ((0.5, 0.44, 0.34, 0.72, 14), (0.8, 0.5, 0.36, 0.82, 12), (1.12, 0.54, 0.4, 0.92, 12)), bend=1.1)
    flanks(m, ((0.7, 0.86, 0.5, 0.42, 0.36), (1.12, 1.1, 0.58, 0.44, 0.42)), 'under')
    sockets(m, K)
    # The chest, carried high: two plates like a breast, and a heart of gold between them.
    for _, s in SIDES:
        x = lambda v: v * s
        pts = [(x(0.22), 1.32, 1.12), (x(0.9), 1.4, 1.02), (x(1.4), 1.72, 0.66), (x(0.2), 1.75, 1.56), (x(0.86), 1.8, 1.48), (x(1.52), 2.05, 0.92), (x(0.22), 2.32, 1.5), (x(0.92), 2.42, 1.34), (x(1.5), 2.5, 0.8), (x(0.25), 2.68, 1.05), (x(1.2), 2.74, 0.62), (x(0.25), 1.5, 0.4), (x(1.4), 1.9, 0.2), (x(1.3), 2.66, 0.25)]
        shell(m, 'torso', pts, lambda f, s=s: None if f['n'].z < -0.3 or f['n'].x * s < -0.6 else look('paint', 1 if f['n'].z > 0.7 else 2, 'panel' if f['area'] > 0.34 else 'soft', 0.95, 0.16), 0.95)
        m.on('torso')
        louvre(m, at(1.5 * s, 1.3, -0.15, ry=90 * s, rx=17), 0.8, 0.62, 6)
    m.add('cast', hull([(a * x, y, z) for x in (1, -1) for a, y, z in ((0.2, 1.3, 1.02), (0.2, 1.9, 1.5), (0.2, 2.5, 1.34), (0.2, 1.3, 0.5), (0.2, 2.6, 0.5))], 0.03))
    heart = [(0, -0.74), (0.3, -0.3), (0.42, 0.24), (0.3, 0.56), (0, 0.44), (-0.3, 0.56), (-0.42, 0.24), (-0.3, -0.3)]
    m.add('gilt', plate(heart, raised(0.16, 0.04, 0.07, 0.05), ridge=0.05), m=at(0, 2.02, 1.66, rx=-2), plate=1)
    m.add('steel', heads(spots(heart, 0.05, 0.4), 'bolt', ridge=0.05, r=0.022, h=0.018), m=at(0, 2.02, 1.66, rx=-2), plate=1, small=True)
    reactor(m, at(0, 2.06, 1.8, rx=-2), 0.27)
    # The mane goes on down its back.
    m.on('torso')
    for row, (y, z, n, l, out) in enumerate(((2.86, -0.1, 9, 0.85, 40), (2.7, -0.42, 7, 0.95, 24))):
        for i in range(n):
            deg = 180 + (i - (n - 1) / 2) * (230 / n)
            a = math.radians(deg)
            pts = [(-0.19, 0.08), (0.19, 0.08), (0.2, -l * 0.5), (0, -l), (-0.2, -l * 0.5)]
            m.add('trim' if (i + row) % 2 else 'paint', plate(pts, look(kind='soft', k=0.7)['layers'], ridge=0.08), m=at(math.sin(a) * (0.95 + 0.1 * row), y, z + math.cos(a) * 0.62, ry=deg, rx=-out), plate=2)
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.72, 0.95, -0.75), (0.92, 1.25, -1.1), (0.95, 2.05, -1.22), (0.75, 2.5, -1.0), (1.05, 1.3, -0.5), (1.05, 2.3, -0.5))]
    backpack(m, pts, 0.85, 'under', 2, (0.62, 0.62))
    m.info['vents'] = [pipe(m, (0.95 * s, 1.55, -1.02), (0.55 * s, 0.25, -0.8), 0.8, 0.17) for _, s in SIDES]
    nape(m, 0.4, 24, 0.4)


def head(m):
    m.on('head')
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.5, 0.95, 0.0), (0.46, 1.02, 0.36), (0.56, 0.6, 0.36), (0.52, 0.12, 0.1), (0.44, 0.02, 0.5), (0.3, 0.78, 0.66), (0.44, 0.4, 0.66), (0.5, 0.4, -0.2))]
    shell(m, 'head', pts, lambda f: None if f['n'].z < -0.6 or f['n'].y < -0.6 else look('paint', 1, 'line' if f['area'] > 0.2 else 'soft', 0.6), 0.7)
    # The muzzle: broad and square, a dark nose, whisker plates.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.2, 0.74, 0.6), (0.17, 0.56, 1.06), (0.3, 0.38, 1.08), (0.32, 0.12, 1.02), (0.36, 0.14, 0.55), (0.34, 0.44, 0.55))]
    shell(m, 'head', pts, lambda f: None if f['n'].z < -0.6 or f['n'].y < -0.6 else look('gilt' if abs(f['n'].x) < 0.3 and f['n'].y > 0.5 else 'paint', 1, 'soft', 0.55), 0.6)
    m.on('head')
    m.add('dark', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.14, 0.58, 1.08), (0.17, 0.5, 1.13), (0.05, 0.38, 1.17), (0.1, 0.55, 1.0), (0.04, 0.36, 1.05))], 0.018))
    m.add('gun', *[lying(0.012, (x * 0.31, 0.3 + d, 0.98), (x * 0.33, 0.29 + d, 0.98)) for x in (1, -1) for d in (-0.08, 0.0, 0.08)])
    for _, s in SIDES:
        eye = facing((0.36 * s, 0.64, 0.665), (0.42 * s, 0.12, 0.9), (0.3 * s, 1, 0))
        lens(m, eye, flip([(-0.16, -0.045), (0.1, -0.07), (0.18, 0.05), (-0.13, 0.055)], s), (flip([(-0.22, -0.05), (0.2, -0.02), (0.28, 0.08), (0.1, 0.1), (-0.2, 0.04)], s), 0.14, 'gilt'))
        # Fangs, up and down.
        m.add('horn', horn([(0.2 * s, 0.16, 0.98), (0.21 * s, 0.02, 1.04), (0.2 * s, -0.16, 1.0)], 0.055, 0, n=12, steps=4), horn([(0.15 * s, -0.12, 0.96), (0.155 * s, 0.0, 1.0), (0.15 * s, 0.1, 0.98)], 0.042, 0, n=12, steps=4))
        m.add('under', plate(flip([(-0.1, -0.12), (0.12, -0.12), (0.16, 0.12), (0, 0.26), (-0.12, 0.12)], s), slab(0.08, 0.02), bend=0.4), m=at(0.4 * s, 1.08, 0.12, ry=18 * s, rz=-18 * s, rx=-12), plate=2)
    m.add('under', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.4, 0.04, 0.2), (0.34, -0.2, 0.3), (0.24, -0.06, 1.0), (0.2, -0.24, 0.92))], 0.024), plate=1)
    # The mane: three rings of blades, each behind the last.
    for ring_, (n, r, l, w, z, lean, mat) in enumerate(((13, 0.56, 0.6, 0.17, 0.26, 26, 'gilt'), (15, 0.6, 0.92, 0.2, 0.06, 38, 'paint'), (15, 0.6, 1.2, 0.22, -0.16, 52, 'trim'))):
        for i in range(n):
            deg = (i + (ring_ % 2) * 0.5) * 360 / n
            if 158 < deg % 360 < 202:
                continue
            long = l * (1 - 0.22 * (1 - math.cos(math.radians(deg))) / 2) * (1 + 0.1 * (i % 2))
            pts = [(-w * 0.8, 0), (w * 0.8, 0), (w, long * 0.42), (w * 0.35, long * 0.86), (0, long), (-w * 0.35, long * 0.86), (-w, long * 0.42)]
            place = at(0, 0.56, z) @ at(rz=-deg) @ at(0, r - 0.12, 0, rx=-lean)
            m.add(mat, plate(pts, look(kind='soft', k=0.62)['layers'], ridge=0.07), m=place, plate=2 if ring_ else 1)
            if ring_ == 0:
                m.add('steel', heads([(0, 0.12)], 'rivet', ridge=0.07, r=0.02), m=place, plate=1, small=True)
    m.add('cast', lathe([(0.5, -0.28), (0.62, -0.2), (0.62, 0.22), (0.52, 0.3)], 32, 0.015), m=at(0, 0.56, 0) @ X90)
    # The back of its helmet.
    louvre(m, at(0, 0.6, -0.34, ry=180), 0.5, 0.46, 5, 0.08, 'trim')
    grown(m, 'head', 1.12)


def shoulder(m, name, s):
    # Three bands over one another, the lowest the widest.
    limb = f'pad{name}'
    m.on(limb)
    q = math.radians
    f = Turned([(1.02, -0.62), (1.08, -0.2), (0.98, 0.3), (0.68, 0.7), (0.14, 0.94)], wide=1.0, deep=1.02)
    place = at(0.14 * s, 0.02, 0, rz=-10 * s)
    cage(m, f, 0.12, 3, 10, place)
    side = lambda v: (90 + v if s > 0 else 270 + v)
    for y0, y1, lift, mat, wide in ((0.02, 0.62, 0.0, 'paint', 104), (0.5, 1.1, 0.07, 'paint', 100), (0.98, 1.62, 0.14, 'trim', 96)):
        xs = [q(side(v)) * f.r for v in (-wide, -34, 34, wide)]
        cover(m, f, [o for _, _, o in tiles(xs, [y0, y1], 0.03, 0.1)], look(kind='panel', k=0.9)['layers'], mat, 1 if y0 < 0.9 else 2, place, 'bolt', lift=lift)
    # A crest of three claws.
    for z in (-0.42, 0.0, 0.42):
        root = f((q(side(0)) * f.r + z, 1.2, 0.12))
        m.add('horn', horn([place @ root, place @ (root + V((0.3 * s, 0.32, z * 0.3))), place @ (root + V((0.34 * s, 0.72, z * 0.5)))], 0.12, 0.4, n=14, steps=8), plate=2)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    ways = {'front': look('paint', 1, 'panel', 0.8), 'out': look('paint', 1, 'panel', 0.8), 'edge': look('trim', 2, 'soft', 0.7), 'back': look('under', 2, 'line', 0.7), 'rear': look('under', 2, 'soft', 0.7)}
    e = m.limbs[f'fore{name}'][1][0]
    shell(m, f'up{name}', fold(((-0.62, 0.4, 0.42, 0.06, 0), (-1.02, 0.44, 0.46, 0.14, 0), (-1.38, 0.38, 0.38, e, 0)), s), dressed(s, ways), 0.8)
    shell(m, f'fore{name}', fold(((-0.4, 0.46, 0.5), (-0.8, 0.62, 0.66), (-1.3, 0.56, 0.58), (-1.74, 0.42, 0.44)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.7)}), 0.85)
    hand(m, name, s, 0.9, 0.13 if s < 0 else 0.1, claws=0.0 if s < 0 else 0.3, back='trim')
    m.on(f'fore{name}')
    # Three blades along the outside, like the claws of a paw drawn in.
    if s < 0:
        m.add('trim', plate([(-0.44, 0.5), (0.44, 0.5), (0.54, 0.0), (0.4, -0.62), (-0.4, -0.62), (-0.54, 0.0)], raised(0.12, 0.03, 0.08, 0.05), bend=1.3), m=at(0.68 * s, -0.92, 0, ry=90 * s), plate=1)
        for z in (-0.26, 0.0, 0.26):
            m.add('steel', horn([(0.78 * s, -0.72, z), (0.84 * s, -1.3, z * 1.1), (0.74 * s, -2.05, z * 1.2)], 0.09, 0, n=14, steps=8))
    m.add('gilt', lathe([(0.5, -1.72), (0.56, -1.7), (0.56, -1.6), (0.5, -1.58)], 32, 0.012), plate=2)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'panel', 0.88), 'out': look('paint', 2, 'panel', 0.88), 'edge': look('trim', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.75), 'rear': look('under', 2, 'soft', 0.75)}
    shell(m, f'thigh{name}', fold(((-0.34, 0.54, 0.58, 0.05, 0), (-0.9, 0.62, 0.68, 0.08, 0.03), (-1.48, 0.44, 0.48, e, 0.06)), s), dressed(s, ways), 0.92)
    shell(m, f'shin{name}', fold(((-0.5, 0.46, 0.5, 0, -0.02), (-0.88, 0.6, 0.72, 0, -0.08), (-1.55, 0.4, 0.44, 0, -0.02)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.75), 'back': None}), 0.9)
    m.on(f'shin{name}')
    louvre(m, at(0, -0.9, -0.82, ry=180), 0.48, 0.52, 5, 0.09, 'under')
    knee = [(-0.26, 0.42), (0, 0.56), (0.26, 0.42), (0.4, 0.05), (0.2, -0.34), (0, -0.54), (-0.2, -0.34), (-0.4, 0.05)]
    m.add('gilt', plate(knee, raised(0.15, 0.04, 0.08, 0.05), ridge=0.16), m=at(0, 0.02, 0.48, rx=-4), plate=1)
    m.add('steel', heads(spots(knee, 0.06), 'bolt', ridge=0.16, r=0.024, h=0.02), m=at(0, 0.02, 0.48, rx=-4), plate=1, small=True)
    paw(m, name, s, K)


def paw(m, name, s, k):
    ankle(m, name, k)
    limb = f'foot{name}'
    pts = [(a * j * k, y, z * k) for j in (1, -1) for a, y, z in ((0.36, 0.08, 0.2), (0.62, -0.2, 0.25), (0.7, -0.52, 0.2), (0.66, -0.52, 0.95), (0.55, -0.22, 0.9), (0.34, -0.06, 0.8), (0.5, -0.5, -0.5), (0.4, -0.1, -0.35))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 or f['n'].z < -0.6 else look('paint', 1, 'panel' if f['area'] > 0.25 else 'soft', 0.72), 0.8)
    m.on(limb)
    for i, x in enumerate((-0.54, -0.19, 0.19, 0.54)):
        long = 1.42 if i in (1, 2) else 1.24
        toe = [(x * k + a * j * k, y, z * k) for j in (1, -1) for a, y, z in ((0.14, -0.2, 0.82), (0.17, -0.56, 0.8), (0.11, -0.26, long - 0.16), (0.15, -0.56, long), (0.1, -0.4, long))]
        m.add('trim', hull(toe, 0.05, 2), plate=1)
        root = V((x * k, -0.34, (long - 0.06) * k))
        m.add('horn', horn([root, root + V((0, 0.05, 0.16)), root + V((0, -0.1, 0.34)), root + V((0, -0.32, 0.42))], 0.085, 0, n=14, steps=5))
        m.add('steel', placed(bolt(0.03, 0.026), facing((x * k, -0.21, 1.0 * k), (0, 1, 0.12))), small=True)
    m.add('trim', hull([(a * j * k, y, z * k) for j in (1, -1) for a, y, z in ((0.3, -0.12, -0.4), (0.42, -0.56, -0.38), (0.24, -0.26, -0.82), (0.32, -0.56, -0.92))], 0.05, 2), plate=1)
    sole(m, name, [(a * k, b * k) for a, b in ((-0.42, -0.86), (0.42, -0.86), (0.68, 0.1), (0.7, 1.12), (0.3, 1.36), (-0.3, 1.36), (-0.7, 1.12), (-0.68, 0.1))])
    guards(m, name, s, k, ('paint', 'under'))


def tail_(m):
    names = tail(m, 'pelvis', [(0, 0.1, -0.72), (0, 0.06, -0.72), (0, 0.14, -0.7), (0, 0.34, -0.6), (0, 0.5, -0.42)])
    m.on('pelvis')
    m.add('cast', lathe([(0.34, -0.2), (0.34, 0.04), (0.27, 0.12), (0.2, 0.14)], 26, 0.012), m=at(0, 0.1, -0.62, rx=-90))
    for i, name in enumerate(names):
        m.on(name)
        r = 0.21 - 0.026 * i
        m.add('steel', placed(ring(r * 0.9, r * 0.3, 24, 8), at(rx=90)))
        if i < len(names) - 1:
            segment(m, (0, 0, 0), m.limbs[names[i + 1]][1], r, r - 0.026)
        else:
            # The tuft: blades about a core.
            for k in range(9):
                pts = [(-0.08, 0), (0.08, 0), (0.15, 0.4), (0, 1.0 - 0.12 * (k % 2)), (-0.15, 0.4)]
                m.add('trim' if k % 2 else 'gilt', plate(pts, slab(0.045, 0.014), ridge=0.05), m=at(rx=-38) @ at(ry=k * 40) @ at(0, 0, 0.1, rx=13))
