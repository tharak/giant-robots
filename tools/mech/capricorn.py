"""Capricorn, the sea goat: slate grey and stone, great ringed horns, a beard, armor like crags, hooves before and a fish's tail
behind, and a pike that is a horn itself."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, arm_bones, backpack, belly, dressed, finned, flanks, flip, fold, haft, hand, hips, hoof, horn, leg_bones, lens, limbs, look, louvre, marks, nape, pipe, reactor, scales, shell, sockets, spine, tail, grown
from kit import V, TAU, Mech, along, at, box, facing, heads, hull, lathe, octa, plate, placed, raised, ring, skin, slab, spots, sweep

K = 1.0
q = math.radians


def build():
    m = Mech(limbs(shoulder=(2.2, 2.2, -0.1), hip=1.04, neck=(0, 2.76, 0.62), grip=0.72))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    tail_(m)
    pike(m)
    marks(m, ('torso', 0, (0, 1.95, -4), (0, 0, 1), (0, 1, 0), 'name', 0.8), ('torso', 1, (0.85, 1.75, 3), (0, 0, -1), (0, 1, 0), 'number', 0.36), pads=0)
    return m


def crag(m, limb, place, w, h, d, seed=0, material='paint', plate_=2, k=1.0, point=0.25):
    """A block of armor like a broken rock, its foot at `place`, `h` high, leaning a little."""
    import random
    r = random.Random(seed)
    j = lambda v: v * r.uniform(0.86, 1.14)
    pts = [place @ V(p) for p in ((-j(w) / 2, 0, j(d) / 2), (j(w) / 2, 0, j(d) / 2), (j(w) / 2, 0, -j(d) / 2), (-j(w) / 2, 0, -j(d) / 2), (-j(w) * 0.42, h * j(0.55), j(d) * 0.4), (j(w) * 0.4, h * j(0.6), j(d) * 0.36), (j(w) * 0.36, h * j(0.62), -j(d) * 0.4),
                                  (-j(w) * 0.34, h * j(0.6), -j(d) * 0.36), (j(w) * point * 0.5, h, j(d) * 0.08), (-j(w) * point * 0.4, h * 0.94, -j(d) * 0.1))]
    foot = (place.to_3x3() @ V((0, -1, 0))).normalized()
    return shell(m, limb, pts, lambda f: None if f['n'].dot(foot) > 0.7 else look(material, plate_, 'soft', 0.8 * k), 0.8 * k)


def trunk(m):
    hips(m, K, 1.0)
    m.on('pelvis')
    front = [(-0.36, 0.34), (0.36, 0.34), (0.46, -0.1), (0.3, -0.85), (0, -1.1), (-0.3, -0.85), (-0.46, -0.1)]
    m.add('trim', plate(front, look(kind='double', k=1.0)['layers'], ridge=0.1), m=at(0, -0.04, 0.64, rx=7), plate=1)
    m.add('gilt', lathe([(0.24, 0), (0.24, 0.05), (0.18, 0.09), (0.02, 0.1)], 28, 0.01), m=at(0, 0.12, 0.78, rx=7) @ X90, plate=1)
    for _, s in SIDES:
        for turn, mat in ((40, 'paint'), (84, 'under')):
            skirt = flip([(-0.4, 0.36), (0.36, 0.36), (0.46, -0.05), (0.2, -0.95), (-0.2, -0.8), (-0.44, -0.2)], s)
            a = q(turn)
            m.add(mat, plate(skirt, look(kind='panel', k=0.95)['layers']), m=at(math.sin(a) * 1.02 * s, -0.04, math.cos(a) * 0.7, ry=turn * s, rx=8), plate=2)
            m.add('steel', heads(spots(skirt, 0.07, 0.45), 'bolt', r=0.024, h=0.02), m=at(math.sin(a) * 1.02 * s, -0.04, math.cos(a) * 0.7, ry=turn * s, rx=8), plate=2, small=True)
    spine(m, K, wide=(0.72, 1.25, 1.55, 1.3), deep=(0.58, 0.78, 0.84, 0.64))
    belly(m, ((0.5, 0.5, 0.36, 0.84, 14), (0.82, 0.56, 0.4, 0.96, 14), (1.14, 0.62, 0.42, 1.1, 12)), 'trim')
    flanks(m, ((0.72, 1.0, 0.56, 0.46, 0.4), (1.14, 1.24, 0.66, 0.5, 0.48)))
    sockets(m, K)
    # The chest: two slabs, a cleft between them where its core is.
    for i, (_, s) in enumerate(SIDES):
        x = lambda v: v * s
        pts = [(x(0.24), 1.36, 1.2), (x(0.98), 1.44, 1.08), (x(1.52), 1.7, 0.72), (x(0.2), 1.9, 1.62), (x(0.9), 2.0, 1.56), (x(1.66), 2.1, 0.94), (x(0.24), 2.42, 1.5), (x(1.05), 2.52, 1.32), (x(1.62), 2.6, 0.75), (x(0.3), 2.76, 0.98), (x(1.3), 2.86, 0.56), (x(0.24), 1.45, 0.4), (x(1.5), 1.9, 0.2), (x(1.4), 2.8, 0.1)]
        shell(m, 'torso', pts, lambda f, s=s: None if f['n'].z < -0.3 or f['n'].x * s < -0.6 else look('paint', 1 if f['n'].z > 0.7 else 2, 'soft' if f['area'] < 0.4 else 'panel', 1.05, 0.17), 1.05)
        m.on('torso')
        louvre(m, at(1.6 * s, 1.3, -0.15, ry=90 * s, rx=17), 0.8, 0.62, 6)
        # Peaks along its back.
        crag(m, 'torso', at(0.82 * s, 2.62, -0.62, rx=-20, rz=-14 * s), 0.72, 0.95, 0.62, 3 + i)
        crag(m, 'torso', at(1.22 * s, 2.45, -0.75, rx=-34, rz=-30 * s), 0.62, 0.7, 0.55, 7 + i, 'under')
        crag(m, 'torso', at(0.4 * s, 2.3, -1.1, rx=-52, rz=-12 * s), 0.6, 0.72, 0.5, 11 + i, 'trim')
    m.on('torso')
    m.add('cast', hull([(a * x, y, z) for x in (1, -1) for a, y, z in ((0.22, 1.32, 1.06), (0.22, 1.95, 1.5), (0.22, 2.5, 1.36), (0.22, 1.3, 0.5), (0.22, 2.6, 0.5))], 0.03))
    reactor(m, at(0, 1.98, 1.66), 0.34, (30, 90, 150))
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.7, 0.95, -0.8), (0.95, 1.3, -1.15), (0.95, 2.05, -1.25), (0.72, 2.42, -1.05), (1.1, 1.3, -0.55), (1.1, 2.3, -0.55))]
    backpack(m, pts, 0.95, 'paint', 2, (0.62, 0.6))
    m.info['vents'] = [pipe(m, (0.95 * s, 1.6, -1.08), (0.7 * s, 0.4, -0.7), 0.85, 0.17) for _, s in SIDES]
    nape(m, 0.42, 28, 0.42)


def head(m):
    m.on('head')
    # A goat's long face.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.34, 1.06, 0.1), (0.3, 1.0, 0.48), (0.5, 0.72, 0.1), (0.44, 0.68, 0.52), (0.4, 0.24, 0.1), (0.22, 0.3, 1.12), (0.26, 0.06, 1.16), (0.24, 0.04, 0.4), (0.3, 0.56, 0.78), (0.4, 0.7, -0.4))]
    shell(m, 'head', pts, lambda f: None if f['n'].z < -0.65 or f['n'].y < -0.65 else look('paint', 1, 'soft', 0.72), 0.75)
    m.on('head')
    m.add('trim', plate([(-0.13, 0.42), (0.13, 0.42), (0.17, 0.1), (0.09, -0.5), (-0.09, -0.5), (-0.17, 0.1)], raised(0.1, 0.025, 0.06, 0.035), ridge=0.05), m=at(0, 0.66, 0.86, rx=-37), plate=1)
    m.add('dark', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.17, 0.26, 1.14), (0.19, 0.12, 1.18), (0.06, 0.1, 1.24), (0.08, 0.27, 1.18), (0.1, 0.2, 1.0))], 0.02))
    m.add('under', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.26, 0.02, 0.2), (0.2, -0.2, 0.3), (0.19, -0.02, 1.08), (0.14, -0.18, 0.98))], 0.026), plate=1)
    for _, s in SIDES:
        eye = facing((0.4 * s, 0.66, 0.64), (0.78 * s, 0.1, 0.62), (0.2 * s, 1, 0))
        lens(m, eye, flip([(-0.15, -0.055), (0.12, -0.08), (0.18, 0.04), (-0.13, 0.065)], s), (flip([(-0.22, -0.02), (0.22, -0.05), (0.24, 0.06), (-0.2, 0.1)], s), 0.13, 'paint'))
        # Ears, that stand out and hang a little.
        ear = flip([(0, -0.1), (0.24, -0.16), (0.62, -0.02), (0.3, 0.12), (0, 0.1)], s)
        m.add('paint', plate(ear, raised(0.07, 0.02, 0.05, 0.025), bend=0.8), m=at(0.46 * s, 0.7, -0.12, ry=-8 * s, rz=-16 * s, rx=-14), plate=2)
        # The horns: up, back and out in one long bow, with rings on them.
        way = [(0.2 * s, 0.7, 0.12)]
        for i in range(13):
            t = i / 12
            a = q(20 + 158 * t)
            r = 1.12
            way.append(((0.27 + 0.62 * t ** 1.3) * s, 0.56 + r * math.sin(a) * 1.02, 0.1 + r * 0.94 * math.cos(a) - r * 0.82))
        m.add('horn', horn(way, 0.23, 2.4, 0, 0.07, 22, 7, 0.02, 0.62))
        for i in range(9):
            t = 0.14 + 0.072 * i
            line = kit.spline([V(p) for p in way], 7)
            k = int(t * (len(line) - 1))
            r = 0.23 * (1 - t) ** 0.62
            m.add('horn', placed(ring(r * 1.02, r * 0.18, 22, 8), along(line[k], line[k + 1])))
        m.add('steel', lathe([(0.26, -0.1), (0.31, -0.06), (0.31, 0.07), (0.25, 0.12)], 26, 0.012), m=along(V(way[0]).lerp(V(way[1]), 0.85), way[1]))
    # Its beard: a braid of chain, bound at the end.
    for i in range(5):
        a = (i - 2) / 2
        way = [(0.1 * a, -0.14, 0.86), (0.13 * a, -0.42, 0.92 - 0.03 * abs(a)), (0.11 * a, -0.78 + 0.1 * abs(a), 0.8), (0.03 * a, -1.12 + 0.24 * abs(a), 0.86)]
        m.add('horn', sweep(kit.spline([V(p) for p in way], 6), lambda t: 0.055 * (1 - 0.75 * t) + 0.006, 8), plate=1)
    m.add('gilt', placed(ring(0.12, 0.04, 22, 8), at(0, -0.66, 0.84)), plate=1)
    grown(m, 'head', 1.12)


def shoulder(m, name, s):
    """A cliff on each shoulder."""
    limb = f'pad{name}'
    x = lambda v: v * s
    main = [(x(a), y, z * j) for j in (1, -1) for a, y, z in ((-0.3, 0.92, 0.5), (0.45, 1.06, 0.55), (1.0, 0.66, 0.66), (1.2, 0.02, 0.62), (1.06, -0.66, 0.46), (-0.3, 0.4, 0.88), (0.56, 0.44, 0.98), (0.74, -0.42, 0.86), (-0.2, -0.16, 0.84))]
    shell(m, limb, main, lambda f: None if f['n'].x * s < -0.5 or f['n'].y < -0.6 else look('paint', 2 if f['n'].y > 0.6 else 1, 'soft', 1.05, 0.18), 1.0)
    for i, (px, py, pz, lean, w, h, mat) in enumerate(((0.32, 0.9, 0.0, -14, 0.8, 1.0, 'paint'), (0.82, 0.68, 0.36, -40, 0.62, 0.72, 'trim'), (0.82, 0.68, -0.38, -42, 0.62, 0.66, 'under'), (1.12, 0.2, 0.0, -72, 0.6, 0.5, 'paint'))):
        crag(m, limb, at(px * s, py, pz, rz=lean * s, rx=10 * (1 if pz > 0 else -1 if pz < 0 else 0)), w, h, 0.6, 21 + i * 3 + (s > 0), mat)
    m.on(limb)
    pts = [(-0.62, 0.22), (-0.5, -0.3), (-0.12, -0.44), (0.12, -0.26), (0.46, -0.42), (0.62, 0.22)]
    m.add('under', plate(pts, look(kind='line', k=0.9)['layers'], bend=1.7), m=at(x(1.0), -0.78, 0, ry=90 * s, rx=11), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.92), 'out': look('paint', 1, 'panel', 0.92), 'edge': look('under', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.8), 'rear': look('under', 2, 'soft', 0.8)}
    shell(m, f'up{name}', fold(((-0.62, 0.44, 0.46, 0.06, 0), (-1.0, 0.5, 0.52, 0.14, 0), (-1.38, 0.43, 0.43, e, 0)), s), dressed(s, ways), 0.9)
    shell(m, f'fore{name}', fold(((-0.4, 0.54, 0.58), (-0.7, 0.72, 0.78), (-1.25, 0.66, 0.68), (-1.74, 0.5, 0.52)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.8)}), 0.95)
    for i, (y, h) in enumerate(((-0.62, 0.55), (-1.12, 0.42))):
        crag(m, f'fore{name}', at(0.62 * s, y, 0, rz=-68 * s), 0.52, h, 0.7, 41 + i + 2 * (s > 0), 'trim' if i else 'paint', 1, 0.9)
    m.on(f'fore{name}')
    m.add('gilt', lathe([(0.52, -1.78), (0.58, -1.76), (0.58, -1.64), (0.52, -1.62)], 8, 0.012), m=at(ry=22.5), plate=2)
    hand(m, name, s, 1.0, 0.15 if s < 0 else 0.13)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 1.0), 'out': look('paint', 2, 'panel', 1.0), 'edge': look('under', 2, 'soft', 0.9), 'back': look('under', 2, 'line', 0.85), 'rear': look('under', 2, 'soft', 0.85)}
    shell(m, f'thigh{name}', fold(((-0.36, 0.58, 0.62, 0.05, 0), (-0.95, 0.68, 0.72, 0.08, 0.03), (-1.48, 0.5, 0.54, e, 0.06)), s), dressed(s, ways), 1.0)
    shell(m, f'shin{name}', fold(((-0.5, 0.52, 0.56, 0, -0.02), (-0.9, 0.68, 0.8, 0, -0.08), (-1.6, 0.46, 0.5, 0, -0.02)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.85), 'back': None}), 0.98)
    m.on(f'shin{name}')
    louvre(m, at(0, -0.92, -0.92, ry=180), 0.54, 0.56, 5, 0.1, 'under')
    crag(m, f'shin{name}', at(0, -0.16, 0.42, rx=62), 0.72, 0.6, 0.66, 61 + (s > 0), 'trim', 1, 0.95)
    # Locks over its hooves, as on a mountain goat's.
    m.on(f'shin{name}')
    for i in range(9):
        deg = i * 40
        a = q(deg)
        pts = [(-0.17, 0.1), (0.17, 0.1), (0.2, -0.22), (0, -0.52 + 0.07 * (i % 2)), (-0.2, -0.22)]
        m.add('trim' if i % 2 else 'horn', plate(pts, slab(0.07, 0.018), ridge=0.05), m=at(math.sin(a) * 0.45, -1.52, math.cos(a) * 0.47 - 0.03, ry=deg, rx=-15), plate=2)
    hoof(m, name, s, K)


def tail_(m):
    points = [(0, 0.05, -0.7), (0, -0.45, -1.5), (0, -1.25, -2.1), (0, -2.05, -2.75), (0, -2.45, -3.65), (0, -2.1, -4.45)]
    names = tail(m, 'pelvis', [points[0], *[tuple(V(b) - V(a)) for a, b in zip(points, points[1:])]])
    m.on('pelvis')
    m.add('cast', lathe([(0.6, -0.25), (0.6, 0.0), (0.5, 0.1), (0.4, 0.12)], 30, 0.014), m=at(0, 0.05, -0.55, rx=-100))
    for i, name in enumerate(names[:-1]):
        m.on(name)
        r0, r1 = 0.62 - 0.095 * i, 0.62 - 0.095 * (i + 1)
        to = V(m.limbs[names[i + 1]][1])
        way, d = along((0, 0, 0), to), to.length
        f = Turned([(r1 * 0.94, d * 1.12), (r1 * 1.06, d * 0.8), (r0 * 1.04, d * 0.3), (r0 * 0.9, -0.06)], smooth=4, wide=0.9)
        m.add('gun', kit.lathe([(r0 * 0.4, -0.2), (r0 * 0.84, -0.08), (r0 * 0.94, d * 0.3), (r1 * 0.94, d * 0.86), (r1 * 0.6, d)], 26), m=way @ kit.Matrix.Diagonal((0.9, 1, 1, 1)))
        n = 11 - i
        scales(m, f, [(0.16 + 0.24 * j, n) for j in range(4)], h=0.42 - 0.03 * i, place=way, mats=('paint', 'under', 'paint'), plate_=2, tilt=0.05)
        # A keel of small fins along its back.
        back = V((0, to.z, -to.y)).normalized()
        back = back if back.y > 0 or back.z < 0 else -back
        finned(m, facing((V((0, 0, 0)) + to * 0.5) + back * r0 * 0.86, (1, 0, 0), back) @ at(rz=0), d * 0.8, 0.42 - 0.04 * i, 0.03, 4, 0.5, 2)
    m.on(names[-1])
    m.add('cast', lathe([(0.12, -0.1), (0.2, 0.0), (0.2, 0.2), (0.1, 0.3)], 22, 0.01), m=along((0, 0, 0), (0, 0.3, -0.9)))
    for s in (1, -1):
        finned(m, at(0, 0.05, -0.1, rx=-96 + 44 * s) @ at(ry=90 * s), 0.5, 1.7, 0.055, 7, 0.32, 2, t=0.06)


def pike(m):
    """A shaft, and a horn of steel twisted to a point; a hook behind it to drag a rival by."""
    m.on('weapon')
    haft(m, -2.7, 2.1, 0.12, (-0.6, 1.9))
    m.add('gilt', lathe([(0.13, 1.95), (0.24, 2.0), (0.26, 2.12), (0.2, 2.2), (0.3, 2.34), (0.33, 2.52), (0.26, 2.62)], 30, 0.01), m=X90)
    # The horn, with a groove that winds round it.
    n, steps = 20, 44
    rings = []
    for i in range(steps + 1):
        t = i / steps
        r = 0.27 * (1 - t) ** 0.8 + 0.008
        z = 2.5 + 2.7 * t
        rings.append([V((r * (1 + 0.16 * math.cos(2 * a - t * 26)) * math.cos(a), r * (1 + 0.16 * math.cos(2 * a - t * 26)) * math.sin(a), z)) for a in (TAU * j / n for j in range(n))])
    m.add('forged', skin(rings))
    m.add('core', *[sweep([V((r * math.cos(a), r * math.sin(a), z)) for r, a, z in ((0.27 * (1 - t) ** 0.8 * 0.93 + 0.004, t * 13 + math.pi / 2 + k * math.pi, 2.5 + 2.7 * t) for t in (i / 50 for i in range(38)))], lambda t: 0.022 * (1 - 0.6 * t), 6) for k in (0, 1)])
    # Hook and hammer behind the point.
    m.add('cast', box(0.34, 0.5, 0.4, 0.04), m=at(0, 0, 2.3))
    m.add('forged', horn([(0, -0.2, 2.3), (0, -0.62, 2.36), (0, -0.98, 2.14), (0, -1.1, 1.78)], 0.17, 0, n=18, steps=9))
    m.add('forged', hull([(x, y, z + 2.3) for x in (0.2, -0.2) for y, z in ((0.22, 0.18), (0.22, -0.18), (0.6, 0.24), (0.6, -0.24), (0.68, 0.16), (0.68, -0.16))], 0.03, 3))
    for k in (1, -1):
        m.add('paint', plate(octa(0.36, 0.42, 0.08), raised(0.1, 0.025, 0.05, 0.03)), m=at(0.17 * k, 0, 2.3, ry=90 * k))
    m.info['weapon'] = {'kind': 'lance', 'face': (0, 0, 5.2), 'goes': (0, 0, 1), 'hold': (0, 0, 1.55)}
