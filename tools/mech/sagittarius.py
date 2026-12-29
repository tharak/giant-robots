"""Sagittarius, the archer: forest green and leather brown, a hood over one long eye, a horse's back and hind legs behind it, a
quiver of shells, and a rifle with the arms of a bow."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, arm_bones, belly, blade, cage, cover, dressed, flip, fold, grown, hand, hips, leg_bones, limbs, look, louvre, lying, marks, nape, pipe, reactor, sheet, shell, sockets, spine, tiles
from kit import V, TAU, Mech, along, at, bevel, box, facing, heads, hull, lathe, plate, placed, raised, ring, shrink, skin, slab, spots, sweep

K = 0.72
q = math.radians
# Where its hind legs hang, from its hips.
HIND = (0.6, -0.1, -2.55)


def build():
    more = {}
    for name, s in SIDES:
        x, y, z = HIND
        more |= {f'thighH{name}': ('pelvis', (x * s, y, z)), f'shinH{name}': (f'thighH{name}', (0.05 * s, -1.95, -0.12)), f'footH{name}': (f'shinH{name}', (0, -1.95, 0.12))}
    m = Mech(limbs(shoulder=(1.68, 2.28, 0), hip=0.76, neck=(0, 2.76, 0.16), elbow=0.17, knee=0.07, grip=0.57, more=more))
    m.info['hind'] = True
    trunk(m)
    barrel(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
        hind(m, name, s)
    quiver(m)
    rifle(m)
    marks(m, ('pelvis', 2, (3, 0.0, -1.55), (-1, 0, 0), (0, 1, 0), 'name', 0.6), ('pelvis', 2, (-3, 0.0, -1.55), (1, 0, 0), (0, 1, 0), 'name', 0.6), ('torso', 1, (0.52, 2.1, 3), (0, 0, -1), (0, 1, 0), 'number', 0.28), pads=0.5, pad_y=-0.05)
    return m


def trunk(m):
    hips(m, K, 0.74, 0.8)
    m.on('pelvis')
    # A long flap before, two at the sides, like an archer's coat; a belt of pouches.
    front = [(-0.24, 0.3), (0.24, 0.3), (0.3, -0.1), (0.24, -1.05), (0, -1.2), (-0.24, -1.05), (-0.3, -0.1)]
    m.add('trim', plate(front, look(kind='double', k=0.8)['layers']), m=at(0, -0.02, 0.46, rx=6), plate=1)
    for _, s in SIDES:
        skirt = flip([(-0.28, 0.32), (0.26, 0.32), (0.36, -0.2), (0.24, -0.95), (-0.2, -0.75), (-0.32, -0.1)], s)
        place = at(0.66 * s, -0.02, 0.38, ry=42 * s, rx=7)
        m.add('paint', plate(skirt, look(kind='panel', k=0.8)['layers']), m=place, plate=2)
        m.add('steel', heads(spots(skirt, 0.06, 0.4), 'rivet', r=0.016), m=place, plate=2, small=True)
        for a in (24, 62, 96):
            p = at(math.sin(q(a)) * 0.8 * s, 0.34, math.cos(q(a)) * 0.62, ry=a * s)
            m.add('trim', box(0.24, 0.26, 0.16, 0.03), m=p)
            m.add('gilt', box(0.1, 0.1, 0.04, 0.012), m=p @ at(0, 0.0, 0.09))
    spine(m, 0.74, wide=(0.46, 0.7, 1.02, 0.9), deep=(0.4, 0.5, 0.56, 0.44))
    belly(m, ((0.52, 0.34, 0.3, 0.58, 10), (0.8, 0.38, 0.32, 0.66, 10)), 'trim', 0.8, k=0.7)
    sockets(m, 0.75)
    for _, s in SIDES:
        x = lambda v: v * s
        pts = [(x(0.05), 1.02, 0.74), (x(0.6), 1.08, 0.62), (x(0.05), 1.6, 1.0), (x(0.76), 1.64, 0.9), (x(1.04), 1.85, 0.5), (x(0.05), 2.32, 0.98), (x(0.74), 2.34, 0.9), (x(1.06), 2.42, 0.46), (x(0.05), 2.68, 0.66), (x(0.9), 2.68, 0.36), (x(0.05), 1.1, 0.2), (x(1.0), 1.85, 0.05), (x(0.92), 2.66, 0.0)]
        shell(m, 'torso', pts, lambda f, s=s: None if f['n'].z < -0.2 or f['n'].x * s < -0.6 else look('paint', 1 if f['n'].z > 0.7 else 2, 'soft' if f['area'] < 0.36 else 'panel', 0.8, 0.15), 0.85)
        m.on('torso')
        louvre(m, at(0.96 * s, 1.38, 0.0, ry=90 * s, rx=24), 0.6, 0.48, 5)
    reactor(m, at(0, 1.98, 1.12, rx=-2), 0.25, (45, 135))
    # The belt over its shoulder, with shells in it.
    way = [V(p) for p in ((-0.82, 2.72, 0.42), (-0.62, 2.42, 1.02), (-0.2, 1.72, 1.2), (0.32, 1.2, 0.98), (0.72, 0.98, 0.42))]
    line = kit.spline(way, 8)
    m.add('trim', kit.skin([[p + V((dx, dx * 0.55, dz)) for dx, dz in ((-0.11, 0), (0.11, 0), (0.11, 0.05), (-0.11, 0.05))] for p in line]), plate=1)
    for p, n in zip(line[3:-3:2], line[5::2]):
        d = (n - p).normalized()
        c = V((d.y, -d.x, 0)).normalized()
        m.add('gilt', placed(lathe([(0.004, -0.16), (0.036, -0.08), (0.04, 0.12), (0.045, 0.13), (0.045, 0.16), (0.01, 0.16)], 12, 0.002), along(p + V((0, 0, 0.075)), p + V((0, 0, 0.075)) + c)), plate=1)
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.42, 0.95, -0.52), (0.52, 1.6, -0.8), (0.52, 2.35, -0.8), (0.38, 2.66, -0.56), (0.58, 1.5, -0.3), (0.6, 2.35, -0.3))]
    shell(m, 'torso', pts, lambda f: None if f['n'].z < -0.9 else look('under' if f['n'].y < 0.2 else 'paint', 0, 'line', 0.7), 0.75)
    m.on('torso')
    louvre(m, at(0, 1.7, -0.84, ry=180), 0.7, 0.6, 5, 0.09, 'under')
    # A short cloak of plates over its shoulders.
    for i in range(5):
        deg = 180 + (i - 2) * 34
        a = q(deg)
        pts = [(-0.26, 0.08), (0.26, 0.08), (0.36, -0.75), (0.2, -1.05 + 0.08 * abs(i - 2)), (0, -0.92), (-0.2, -1.05 + 0.08 * abs(i - 2)), (-0.36, -0.75)]
        m.add('paint' if i % 2 == 0 else 'under', plate(pts, look(kind='soft', k=0.7)['layers'], ridge=0.05), m=at(math.sin(a) * 0.86, 2.68, math.cos(a) * 0.56, ry=deg, rx=-20), plate=2)
    nape(m, 0.28, 10, 0.34)


def barrel(m):
    """The horse's back, from its hips to its hind legs."""
    m.on('pelvis')
    m.add('cast', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.42, 0.16, -0.3), (0.42, -0.46, -0.3), (0.5, 0.2, -1.4), (0.46, -0.62, -1.3), (0.5, 0.28, -2.7), (0.4, -0.42, -2.75), (0.3, 0.05, -3.0))], 0.04))
    f = Turned([(0.55, 0.35), (0.72, 0.75), (0.76, 1.4), (0.8, 2.0), (0.74, 2.6), (0.46, 3.0)], wide=0.96, deep=0.86)
    # The surface lies along -z: its front is the back's top.
    lie = at(0, -0.12, 0) @ at(rx=-90)
    m.add('gun', f.core(0.1, 36), m=lie)
    r = f.r
    for i, (a, b) in enumerate(((0.12, 0.86), (0.9, 1.62), (1.66, 2.36))):
        for x0, x1, mat, kind in ((-26, 26, 'trim' if i == 0 else 'paint', 'panel'), (29, 78, 'paint', 'panel'), (-78, -29, 'paint', 'panel'), (81, 128, 'under', 'line'), (-128, -81, 'under', 'line')):
            cover(m, f, [[(q(x0) * r, a), (q(x1) * r, a), (q(x1) * r, b), (q(x0) * r, b)]], look(kind=kind, k=0.85)['layers'], mat, 2, lie, 'rivet', lift=0.02 * (2 - i))
    # The strap about it, and what it carries.
    m.add('gilt', sweep([lie @ f((q(a) * r, 0.88, 0.1)) for a in range(-180, 181, 10)], 0.035, 8), plate=2)
    for _, s in SIDES:
        m.add('trim', box(0.24, 0.5, 0.66, 0.05), m=at(0.86 * s, -0.36, -0.95), plate=2)
        m.add('gilt', *[placed(box(0.05, 0.34, 0.07, 0.012), at(0.985 * s, -0.28, -0.95 + d)) for d in (-0.18, 0.18)], plate=2)
        m.add('steel', lathe([(0.3, -0.12), (0.44, -0.1), (0.44, 0.12), (0.36, 0.2), (0.1, 0.22)], 32, 0.012), m=at(0.52 * s, -0.1, HIND[2]) @ at(rz=-90 * s))
    m.info['ventsOn'] = 'pelvis'
    m.info['vents'] = [pipe(m, (0.62 * s, 0.3, -2.0), (0.42 * s, 0.7, -0.75), 0.6, 0.1) for _, s in SIDES]
    # Its tail: a horse's, of thin bands of steel.
    for i in range(7):
        a = (i - 3) / 3
        way = [(0.06 * a, 0.12, -2.95), (0.12 * a, 0.3, -3.35), (0.3 * a, -0.2, -3.85 - 0.1 * (i % 2)), (0.36 * a, -1.2, -4.0), (0.3 * a, -2.3 + 0.25 * abs(a), -3.75 + 0.1 * (i % 2))]
        m.add('trim' if i % 2 else 'under', sheet(way, lambda t: 0.17 * (0.5 + 0.9 * math.sin(math.pi * min(1, t + 0.12))) * (1 - 0.6 * t), 0.045, 0.05, 6), thin=True)
    m.add('gilt', placed(ring(0.13, 0.05, 24, 8), along((0, 0.16, -3.0), (0, 0.3, -3.3)) @ at(0, 0.1, 0)))


def head(m):
    """A hood, and in its shade one long eye and a mask."""
    m.on('head')
    m.add('gun', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.26, 0.02, 0.3), (0.24, 0.05, -0.3), (0.38, 0.5, 0.36), (0.38, 0.55, -0.35), (0.3, 0.95, 0.28), (0.26, 1.0, -0.3), (0.16, 0.12, 0.5), (0.2, 0.42, 0.52))], 0.03))
    mask = [(0, -0.26), (0.18, -0.1), (0.3, 0.2), (0.12, 0.28), (-0.12, 0.28), (-0.3, 0.2), (-0.18, -0.1)]
    m.add('trim', plate(mask, look(kind='soft', k=0.6)['layers'], ridge=0.16), m=at(0, 0.32, 0.48, rx=6), plate=1)
    m.add('gun', *[placed(box(0.02, 0.14, 0.05, 0.004, 1), at(x, 0.24, 0.6 - abs(x) * 0.5, rx=6)) for x in (-0.12, -0.06, 0.06, 0.12)])
    # The hood: plates that meet in a ridge and come to a point before and behind.
    rows = [[(0.0, 1.06, 0.86), (0.36, 0.86, 0.68), (0.52, 0.5, 0.52), (0.44, 0.0, 0.3)], [(0.0, 1.34, 0.2), (0.4, 1.12, 0.16), (0.6, 0.6, 0.08), (0.54, -0.04, 0.0)], [(0.0, 1.28, -0.4), (0.34, 1.0, -0.42), (0.5, 0.5, -0.42), (0.46, -0.06, -0.34)], [(0.0, 0.98, -0.98), (0.16, 0.78, -0.84), (0.26, 0.4, -0.66), (0.28, -0.02, -0.54)]]
    for _, s in SIDES:
        for a, b in zip(rows, rows[1:]):
            for i in range(3):
                corner = [V((x * s, y, z)) for x, y, z in (a[i], b[i], b[i + 1], a[i + 1])]
                c = sum(corner, V()) / 4
                n = (corner[2] - corner[0]).cross(corner[3] - corner[1])
                n = n if n.dot(c - V((0, 0.5, -0.1))) > 0 else -n
                place = facing(c, n)
                flat = [tuple((place.inverted() @ p)[:2]) for p in corner]
                m.add('paint' if i < 2 else 'trim', plate(shrink(kit.ccw(flat), 0.012), [(0, -0.09), (0, 0.02), (0.02, 0.04), (0.06, 0.04), (0.07, 0.028)], 0.01), m=place, plate=1)
        m.add('gilt', sweep([V((x * s, y, z + 0.03)) for x, y, z in rows[0]], 0.035, 8), plate=1)
    m.add('gilt', sweep([V((x, y + 0.05, z)) for x, y, z in (r[0] for r in rows)], lambda t: 0.045 * (1 - 0.3 * t), 8), plate=1)
    # The eye: a barrel of lenses on its right, a small lamp on its left.
    place = at(-0.17, 0.66, 0.5)
    m.add('cast', lathe([(0.15, -0.2), (0.17, 0.0), (0.17, 0.18), (0.14, 0.2), (0.14, 0.42), (0.16, 0.44), (0.16, 0.56), (0.12, 0.56), (0.11, 0.46)], 28, 0.006), m=place @ X90)
    m.add('gilt', placed(ring(0.165, 0.02, 28, 8), at(0, 0, 0.1, rx=90)), placed(ring(0.155, 0.018, 28, 8), at(0, 0, 0.5, rx=90)), m=place)
    m.add('eye', lathe([(0.118, 0.46), (0.08, 0.5), (0.004, 0.515)], 24), m=place @ X90)
    m.add('eye', plate([(-0.1, -0.03), (0.09, -0.045), (0.12, 0.03), (-0.09, 0.04)], slab(0.04, 0.01)), m=at(0.17, 0.66, 0.5, ry=12))
    m.add('gun', lathe([(0.05, 0), (0.05, 0.3), (0.04, 0.3)], 14, 0.004), m=at(-0.34, 0.78, 0.5) @ X90)
    m.add('core', lathe([(0.036, 0.29), (0.004, 0.31)], 12), m=at(-0.34, 0.78, 0.5) @ X90)
    # A feather, for the wind.
    for i, (long, turn) in enumerate(((1.25, 0), (0.95, 16))):
        pts = [(-0.02, 0), (0.05, 0), (0.15, long * 0.35), (0.11, long * 0.75), (0, long), (-0.09, long * 0.7), (-0.1, long * 0.3)]
        m.add('mark' if i == 0 else 'trim', blade(pts, 0.035, 0.03), m=at(0.54, 0.62, -0.2, rx=-42 - turn, rz=-14) @ at(ry=90), plate=2)
    grown(m, 'head', 1.14)


def shoulder(m, name, s):
    limb = f'pad{name}'
    m.on(limb)
    f = Turned([(0.76, -0.5), (0.8, -0.1), (0.68, 0.32), (0.38, 0.58), (0.06, 0.68)], wide=1.02)
    place = at(0.08 * s, 0, 0, rz=-8 * s)
    cage(m, f, 0.09, 3, 8, place)
    side = 90 if s > 0 else 270
    cover(m, f, [o for _, _, o in tiles([q(side + v) * f.r for v in (-112, -50, 50, 112)], [0.03, 0.62], 0.03, 0.09)], look(kind='panel', k=0.8)['layers'], 'paint', 1, place, 'rivet')
    cover(m, f, [o for _, _, o in tiles([q(side + v) * f.r for v in (-104, -36, 36, 104)], [0.56, 1.0], 0.03, 0.09)], look(kind='soft', k=0.76)['layers'], 'paint', 2, place, 'rivet', lift=0.05)
    cover(m, f, [o for _, _, o in tiles([q(side + v) * f.r for v in (-90, 0, 90)], [0.94, 1.3], 0.03, 0.09)], look(kind='soft', k=0.7)['layers'], 'trim', 2, place, None, lift=0.1)
    m.add('gilt', sweep([place @ f((q(side + a) * f.r, 0.04, 0.09)) for a in range(-108, 109, 9)], 0.03, 8), plate=1)
    # Straps that hang from it.
    for i in range(5):
        a = q(side + (i - 2) * 30)
        d = V((math.sin(a) * 1.02, 0, math.cos(a)))
        p = place @ (d * 0.8 + V((0, -0.5, 0)))
        m.add('trim' if i % 2 else 'under', plate([(-0.16, 0.05), (0.16, 0.05), (0.17, -0.42), (0, -0.55), (-0.17, -0.42)], look(kind='soft', k=0.6)['layers']), m=at(p.x, p.y, p.z, ry=side + (i - 2) * 30, rx=-6), plate=2)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.7), 'out': look('paint', 1, 'line', 0.68), 'edge': look('under', 2, 'soft', 0.6), 'back': look('under', 2, 'line', 0.6), 'rear': look('under', 2, 'soft', 0.6)}
    shell(m, f'up{name}', fold(((-0.66, 0.28, 0.3, 0.04, 0), (-1.36, 0.29, 0.29, e, 0)), s), dressed(s, ways), 0.68)
    shell(m, f'fore{name}', fold(((-0.4, 0.34, 0.36), (-0.85, 0.42, 0.45), (-1.72, 0.32, 0.33)), s), dressed(s, {**ways, 'front': look('trim', 1, 'line', 0.68), 'in': look('under', 2, 'line', 0.6)}), 0.72)
    m.on(f'fore{name}')
    # A bracer, laced.
    guard_ = [(-0.3, 0.55), (0.3, 0.55), (0.36, 0.1), (0.24, -0.62), (-0.24, -0.62), (-0.36, 0.1)]
    place = at(0.47 * s, -1.05, 0, ry=90 * s)
    m.add('trim', plate(guard_, look(kind='double', k=0.7)['layers'], bend=0.7), m=place, plate=1)
    m.add('gilt', *[lying(0.02, place @ V((-0.14 * j, y, 0.1)), place @ V((0.14 * j, y - 0.18, 0.1)), 8, 0.003) for y in (0.38, 0.14, -0.1, -0.34) for j in (1, -1)], plate=1)
    m.add('gilt', placed(ring(0.35, 0.032, 32, 8), at(0, -1.74, 0)), plate=2)
    hand(m, name, s, 0.79, 0.11 if s < 0 else 0.13)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.76), 'out': look('paint', 2, 'panel', 0.76), 'edge': look('under', 2, 'soft', 0.68), 'back': look('under', 2, 'line', 0.64), 'rear': look('under', 2, 'soft', 0.64)}
    shell(m, f'thigh{name}', fold(((-0.34, 0.4, 0.44, 0.03, 0), (-0.95, 0.42, 0.48, 0.04, 0.03), (-1.5, 0.32, 0.36, e, 0.06)), s), dressed(s, ways), 0.76)
    shell(m, f'shin{name}', fold(((-0.48, 0.34, 0.38, 0, 0), (-0.9, 0.4, 0.5, 0, -0.06), (-1.6, 0.27, 0.31, 0, 0)), s), dressed(s, {**ways, 'front': look('trim', 1, 'line', 0.76), 'in': look('under', 2, 'line', 0.64)}), 0.76)
    m.on(f'shin{name}')
    knee = [(0, 0.44), (0.2, 0.3), (0.28, 0.0), (0.12, -0.3), (0, -0.5), (-0.12, -0.3), (-0.28, 0.0), (-0.2, 0.3)]
    m.add('gilt', plate(knee, look(kind='soft', k=0.7)['layers'], ridge=0.14), m=at(0, 0.03, 0.4, rx=-4), plate=1)
    from body import hoof
    hoof(m, name, s, K, long=1.05, instep='paint')


def hind(m, name, s):
    """A hind leg, its hock to the back."""
    mate = f'H{name}'
    e = 0.05 * s
    m.on(f'thigh{mate}')
    m.add('steel', lathe([(0.3, -0.26), (0.36, -0.24), (0.36, 0.24), (0.3, 0.26)], 28, 0.01), m=at(rz=90))
    m.add('cast', hull([(a * j + e * (y < -1), y, z) for j in (1, -1) for a, y, z in ((0.2, -0.1, 0.26), (0.2, -0.1, -0.3), (0.16, -1.75, 0.1), (0.16, -1.75, -0.34))], 0.03))
    haunch = [(x * s, y, z) for x, y, z in ((0.24, 0.42, 0.4), (0.24, 0.42, -0.5), (0.46, 0.0, 0.62), (0.5, 0.05, -0.62), (0.44, -0.7, 0.5), (0.44, -0.7, -0.5), (0.3, -1.42, 0.2), (0.3, -1.42, -0.42), (-0.18, 0.2, 0.4), (-0.18, 0.2, -0.45), (-0.24, -0.7, 0.44), (-0.24, -0.7, -0.44), (-0.2, -1.42, 0.16), (-0.2, -1.42, -0.38))]
    shell(m, f'thigh{mate}', haunch, lambda f: None if abs(f['n'].y) > 0.8 or f['n'].x * s < -0.8 else look('paint' if f['n'].x * s > 0.3 else 'under', 2, 'panel' if f['area'] > 0.35 else 'soft', 0.8), 0.8)
    m.on(f'thigh{mate}')
    m.add('gilt', lathe([(0.2, -0.05), (0.2, 0.06), (0.14, 0.1), (0.02, 0.1)], 26, 0.008), m=at(0.5 * s, -0.1, 0, rz=-90 * s), plate=2)
    m.pistons.append((f'thigh{mate}', (0, -0.7, 0.42), f'shin{mate}', (0, -0.42, 0.24), 0.05))
    m.on(f'shin{mate}')
    m.add('steel', lathe([(0.22, -0.24), (0.28, -0.22), (0.28, 0.22), (0.22, 0.24)], 26, 0.01), m=at(rz=90))
    m.add('cast', hull([(a * j, y, z) for j in (1, -1) for a, y, z in ((0.17, -0.08, 0.2), (0.17, -0.08, -0.24), (0.13, -1.8, 0.24), (0.13, -1.8, -0.06))], 0.03))
    shell(m, f'shin{mate}', [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.22, 0.22, -0.3), (0.28, -0.3, 0.26), (0.28, -0.3, -0.38), (0.22, -1.5, 0.32), (0.22, -1.5, -0.12))], lambda f: None if abs(f['n'].y) > 0.8 else look('trim' if f['n'].z < -0.4 else 'paint', 2, 'line', 0.7), 0.72)
    m.on(f'shin{mate}')
    m.add('gilt', plate([(0, 0.4), (0.16, 0.1), (0.14, -0.3), (-0.14, -0.3), (-0.16, 0.1)], raised(0.1, 0.03, 0.05, 0.03), ridge=0.1), m=at(0, 0.0, -0.36, ry=180), plate=2)
    m.pistons.append((f'shin{mate}', (0, -0.9, -0.2), f'foot{mate}', (0, -0.05, -0.34), 0.04))
    # Its hoof.
    limb = f'foot{mate}'
    m.on(limb)
    m.add('steel', lathe([(0.17, -0.26), (0.22, -0.24), (0.22, 0.24), (0.17, 0.26)], 24, 0.008), m=at(rz=90))
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.18, 0.12, 0.12), (0.18, 0.1, -0.24), (0.32, -0.3, 0.32), (0.32, -0.3, -0.3))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 else look('paint', 2, 'soft', 0.6), 0.66)
    m.on(limb)
    m.add('forged', hull([(a * j, y, z) for j in (1, -1) for a, y, z in ((0.3, -0.27, 0.32), (0.3, -0.27, -0.3), (0.42, -0.62, 0.62), (0.2, -0.62, 0.78), (0.4, -0.62, -0.4), (0.4, -0.5, 0.6))], 0.04, 3))
    m.add('rubber', placed(plate([(-0.38, -0.36), (0.38, -0.36), (0.38, 0.58), (0.18, 0.74), (-0.18, 0.74), (-0.38, 0.58)], [(0, -0.1), (0, -0.015), (0.015, 0)], 0.01, 1), at(0, -0.6, 0, rx=90)))


def quiver(m):
    """On its back, over the left shoulder: shells as long as arrows."""
    m.on('torso')
    place = at(0.42, 1.5, -1.08, rz=-24, rx=-8)
    m.add('trim', lathe([(0.22, -0.55), (0.3, -0.5), (0.3, 1.0), (0.36, 1.02), (0.36, 1.12), (0.27, 1.12), (0.26, 0.9), (0.02, 0.88)], 30, 0.008), m=place, plate=2)
    m.add('gilt', *[placed(ring(0.305, 0.035, 32, 8), place @ at(0, y, 0)) for y in (-0.36, 0.3, 0.84)], plate=2)
    m.add('steel', box(0.3, 0.7, 0.3, 0.03), m=place @ at(0, 0.2, 0.3))
    for i in range(5):
        a = TAU * i / 5
        c = place @ at(0.14 * math.cos(a), 0.9, 0.14 * math.sin(a), rz=4 * math.cos(a))
        long = 0.95 + 0.12 * (i % 3)
        m.add('gun', lathe([(0.045, 0), (0.045, long)], 12), m=c, plate=2)
        for k in range(3):
            m.add('mark' if i % 2 else 'trim', blade([(0.03, long - 0.42), (0.16, long - 0.3), (0.16, long - 0.02), (0.03, long - 0.1)], 0.02, 0.015, 0.002), m=c @ at(ry=120 * k), plate=2, thin=True)


def rifle(m):
    """Along -y of the hand, its sights towards +z; the arms of a bow at its muzzle hold coils, not a string."""
    m.on('weapon')
    m.add('rubber', lathe([(0.1, -0.34), (0.12, -0.3), (0.11, 0.0), (0.12, 0.28)], 16), m=X90)
    z = 0.5
    body = [(-0.15, -0.2), (0.15, -0.2), (0.17, 0.06), (0.09, 0.22), (-0.09, 0.22), (-0.17, 0.06)]
    lay = lambda y0, y1, k=1.0, bev=0.025: bevel(skin([[(a * k, y, z + b * k) for a, b in body] for y in (y0, y1)]), bev, 2)
    m.add('gun', lay(0.7, -1.9))
    m.add('paint', lay(0.62, -0.42, 1.2), lay(-0.5, -1.2, 1.2))
    m.add('trim', lay(-1.28, -1.8, 1.24))
    m.add('core', lay(-0.44, -0.48, 1.12), lay(-1.22, -1.26, 1.12))
    # The stock, back past the elbow.
    m.add('trim', bevel(skin([[(a, y, z + b) for a, b in ((-0.09, b0), (0.09, b0), (0.09, b1), (-0.09, b1))] for y, b0, b1 in ((0.68, -0.14, 0.12), (1.1, -0.2, 0.08), (1.62, -0.42, 0.1))]), 0.03, 2))
    m.add('rubber', box(0.2, 0.08, 0.56, 0.03), m=at(0, 1.66, z - 0.16))
    m.add('gilt', box(0.21, 0.05, 0.58, 0.015), m=at(0, 1.58, z - 0.16))
    # The barrel: a long pair of rails with a tube between them.
    m.add('steel', lathe([(0.075, 0), (0.075, 2.6), (0.05, 2.6), (0.05, 2.3), (0.004, 2.3)], 20, 0.004), m=along((0, -1.85, z + 0.02), (0, -4, z + 0.02)))
    for x in (-0.115, 0.115):
        m.add('gun', placed(box(0.05, 2.3, 0.13, 0.014), at(x, -2.95, z + 0.02)))
    m.add('steel', *[placed(box(0.3, 0.07, 0.2, 0.014), at(0, y, z + 0.02)) for y in (-2.1, -2.6, -3.1, -3.6)])
    m.add('burnt', lathe([(0.1, 0), (0.14, 0.03), (0.14, 0.3), (0.1, 0.34), (0.06, 0.34), (0.055, 0.1)], 22, 0.005), m=along((0, -4.1, z + 0.02), (0, -5, z + 0.02)))
    # The arms of the bow, up and down from the fore-end, and the charge between their tips and the muzzle.
    for k in (1, -1):
        way = [V((0, -1.7, z + 0.16 * k)), V((0, -1.95, z + 0.62 * k)), V((0, -1.72, z + 1.16 * k)), V((0, -1.28, z + 1.56 * k)), V((0, -1.36, z + 1.8 * k))]
        line = kit.spline(way, 7)
        rings = []
        for i, p in enumerate(line):
            t = i / (len(line) - 1)
            d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
            n = V((0, -d.z, d.y))
            w, h = 0.1 * (1 - 0.55 * t), 0.17 * (1 - 0.7 * t)
            rings.append([p + V((1, 0, 0)) * (a * w) + n * (b * h) for a, b in ((-1, -0.6), (-0.4, -1), (0.4, -1), (1, -0.6), (1, 0.6), (0.4, 1), (-0.4, 1), (-1, 0.6))])
        m.add('paint', bevel(skin(rings), 0.01, 1))
        m.add('gilt', *[placed(ring(0.14 * (1 - 0.6 * t), 0.03, 18, 8), along(line[int(t * (len(line) - 1))], line[int(t * (len(line) - 1)) + 1])) for t in (0.18, 0.5, 0.82)])
        m.add('core', sweep([line[-4], V((0, -0.95, z + 0.9 * k)), V((0, -0.55, z + 0.24 * k))], 0.014, 6))
    # The sight.
    m.add('gun', lathe([(0.1, 0), (0.12, 0.03), (0.12, 0.22), (0.085, 0.28), (0.085, 0.8), (0.13, 0.9), (0.13, 1.1), (0.1, 1.1), (0.09, 1.0)], 24, 0.006), m=along((0, 0.45, z + 0.46), (0, -1, z + 0.46)))
    m.add('eye', lathe([(0.1, 1.02), (0.06, 1.05), (0.004, 1.06)], 20), m=along((0, 0.45, z + 0.46), (0, -1, z + 0.46)))
    m.add('steel', *[placed(box(0.09, 0.12, 0.22, 0.014), at(0, y, z + 0.28)) for y in (0.1, -0.3)])
    m.add('gun', box(0.16, 0.3, 0.55, 0.03), m=at(0, -0.42, z - 0.42, rx=10))
    m.info['weapon'] = {'kind': 'rifle', 'face': (0, -4.44, z + 0.02), 'goes': (0, -1, 0), 'hold': (0, -1.5, z - 0.3), 'shot': 'bolt'}
