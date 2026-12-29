"""Pisces, the fishes: sea green over scales, coral fins, a gilled mask, ribbons that trail behind it, flippers, a harpoon gun and a
shield like a fish's tail."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, backpack, blade, cage, cover, dressed, finned, flip, fold, grown, guards, hand, hips, leg_bones, limbs, look, lying, marks, nape, pipe, reactor, scales, sheet, shell, shield, sockets, sole, spine
from kit import V, Mech, along, at, box, facing, heads, hose, hull, lathe, octa, plate, placed, raised, ring, slab, spline, spots, sweep, bevel

K = 0.84
q = math.radians


def build():
    m = Mech(limbs(shoulder=(2.0, 2.24, -0.05), hip=0.94, neck=(0, 2.8, 0.3), grip=0.62))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    gun(m)
    shield(m, 'L', 1, [(-0.62, 0.98), (0, 0.84), (0.62, 0.98), (0.8, 0.5), (0.5, -0.3), (0.86, -1.5), (0.4, -1.32), (0, -0.92), (-0.4, -1.32), (-0.86, -1.5), (-0.5, -0.3), (-0.8, 0.5)],
           [(-0.4, 0.62), (0, 0.54), (0.4, 0.62), (0.46, 0.36), (0, -0.44), (-0.46, 0.36)], ('paint', 'trim', 'gilt'), 2.0, rim=0.09)
    marks(m, ('torso', 0, (0, 2.1, -4), (0, 0, 1), (0, 1, 0), 'name', 0.66), ('weapon', 0, (3, -1.35, 0.42), (-1, 0, 0), (0, 0, 1), 'name', 0.6), pad_y=0.0, pads=0.5)
    return m


def trunk(m):
    hips(m, K, 0.9)
    m.on('pelvis')
    front = [(-0.34, 0.34), (0.34, 0.34), (0.42, 0.0), (0.2, -0.7), (0, -1.0), (-0.2, -0.7), (-0.42, 0.0)]
    for z, turn in ((0.56, 0), (-0.54, 180)):
        place = at(0, -0.06, z, rx=6 if z > 0 else -6, ry=turn)
        m.add('paint', plate(front, look(kind='double', k=0.9)['layers'], ridge=0.1), m=place, plate=1)
        m.add('gilt', heads(spots(front, 0.1, 0.4), 'rivet', ridge=0.1, r=0.018), m=place, plate=1, small=True)
    for _, s in SIDES:
        skirt = flip([(-0.34, 0.38), (0.32, 0.38), (0.42, 0.0), (0.16, -0.8), (-0.26, -0.55), (-0.38, -0.1)], s)
        for z, turn in ((0.46, 38), (-0.46, 142)):
            place = at(0.88 * s, -0.08, z, ry=turn * s, rx=5)
            m.add('paint', plate(skirt, look(kind='panel', k=0.85)['layers']), m=place, plate=2)
            m.add('steel', heads(spots(skirt, 0.06, 0.5), 'rivet', r=0.02), m=place, plate=2, small=True)
        # Two ribbons a side, long bands of thin steel.
        for x0, x1, l, mat, w in ((0.5, 0.95, 1.0, 'trim', 0.42), (0.24, 0.5, 1.35, 'paint', 0.36)):
            way = [(x0 * s, 0.3, -0.5), (x1 * 1.0 * s, 0.05, -1.0), (x1 * 0.95 * s, -0.7, -1.35 * l), (x1 * 1.35 * s, -1.4, -1.55 * l), (x1 * 1.25 * s, -2.4 * l, -2.1 * l)]
            m.add(mat, sheet(way, lambda t, w=w: w * (0.6 + 0.6 * math.sin(math.pi * min(1, t * 1.15)) ** 0.6) * (1 - 0.82 * max(0, t - 0.7) / 0.3), 0.045, 0.12, 9), plate=2, thin=True)
            m.add('gilt', sweep([p + V((0, 0.012, -0.03)) for p in spline(way, 8)], lambda t: 0.024 * (1 - 0.6 * t), 6), plate=2)
            m.add('steel', box(w * 0.8, 0.16, 0.12, 0.02), m=at(x0 * s, 0.32, -0.54, rx=20))
    spine(m, K, wide=(0.6, 0.95, 1.32, 1.1), deep=(0.48, 0.62, 0.7, 0.55))
    # Its body, in scales, from the waist to the shoulders.
    m.on('torso')
    f = Turned([(0.74, 0.44), (0.98, 0.9), (1.24, 1.5), (1.32, 2.05), (1.12, 2.5), (0.72, 2.84), (0.44, 2.94)], wide=1.12, deep=0.9)
    cage(m, f, 0.1, 5, 14)
    rows = [(0.2 + 0.27 * i, n) for i, n in enumerate((16, 16, 16, 16, 16, 16, 14, 12, 10))]
    # Not under the arms, nor where the engine sits, nor round the light of its core.
    scales(m, f, rows[:8], h=0.44, skip=lambda d, y: (62 < abs(d) < 118 and y > 1.15) or (abs(d) > 142 and 0.5 < y < 2.0) or (abs(d) < 18 and 1.1 < y < 1.75))
    sockets(m, K)
    reactor(m, at(0, 1.72, 1.24, rx=-6), 0.38)
    m.add('trim', lathe([(0.47, -0.1), (0.52, 0.0), (0.47, 0.06), (0.44, 0.02)], 40, 0.01), m=at(0, 1.72, 1.24, rx=-6) @ X90)
    # The plates of its collar, like gill covers.
    for _, s in SIDES:
        for i in range(3):
            pts = flip([(-0.5 + 0.06 * i, -0.13), (0.42, -0.2), (0.62, 0.0), (0.4, 0.2), (-0.5 + 0.06 * i, 0.13)], s)
            m.add('paint' if i != 1 else 'trim', plate(pts, look(kind='soft', k=0.75)['layers'], bend=1.4), m=at(0.72 * s, 2.42 + 0.19 * i, 1.0 - 0.17 * i, ry=32 * s, rx=-24 - 9 * i, rz=-8 * s), plate=1)
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.5, 0.95, -0.72), (0.72, 1.4, -1.05), (0.72, 2.2, -1.12), (0.5, 2.62, -0.8), (0.8, 1.4, -0.5), (0.8, 2.3, -0.5))]
    backpack(m, pts, 0.85, 'under', 1, (0.6, 0.6))
    m.info['vents'] = [pipe(m, (0.7 * s, 1.5, -1.0), (0.4 * s, -0.25, -0.9), 0.75, 0.17) for _, s in SIDES]
    # The fin down its back.
    finned(m, at(0, 2.42, -1.02, rx=-20) @ at(ry=90), 1.0, 1.25, 0.05, 6, 0.55)
    nape(m, 0.36, 16, 0.4)


def head(m):
    m.on('head')
    # A fish's face: narrow and high, drawn out before.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.36, 1.08, -0.1), (0.24, 1.0, 0.62), (0.5, 0.72, 0.0), (0.46, 0.66, 0.46), (0.5, 0.3, 0.0), (0.4, 0.26, 0.6), (0.14, 0.62, 1.12), (0.16, 0.36, 1.2), (0.3, 0.02, 0.2), (0.22, 0.06, 0.8), (0.34, 0.9, -0.42), (0.36, 0.2, -0.36))]
    shell(m, 'head', pts, lambda f: None if f['n'].z < -0.7 or f['n'].y < -0.7 else look('paint', 1, 'soft', 0.62), 0.66)
    m.on('head')
    m.add('trim', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.17, 0.42, 1.16), (0.15, 0.6, 1.1), (0.06, 0.5, 1.3), (0.08, 0.36, 1.26), (0.12, 0.34, 1.0))], 0.03, 3))
    m.add('under', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.3, 0.06, 0.1), (0.24, -0.16, 0.25), (0.13, 0.2, 1.14), (0.1, 0.02, 1.0))], 0.024), plate=1)
    for _, s in SIDES:
        # A large round eye, behind glass, in a ring.
        eye = facing((0.435 * s, 0.7, 0.5), (0.86 * s, 0.22, 0.5))
        m.add('gilt', lathe([(0.13, -0.1), (0.21, -0.06), (0.225, 0.03), (0.19, 0.07), (0.15, 0.04)], 32, 0.008), m=eye @ X90)
        m.add('eye', lathe([(0.15, 0.0), (0.12, 0.05), (0.06, 0.075), (0.01, 0.08)], 28), m=eye @ X90)
        m.add('gun', *[placed(box(0.02, 0.34, 0.03, 0.006, 1), eye @ at(0, 0, 0.09, rz=a)) for a in (45, 135)])
        # Gills: four slats that lie open.
        for i in range(4):
            pts = flip([(-0.05, -0.28 + 0.03 * i), (0.07, -0.24 + 0.03 * i), (0.1, 0.0), (0.07, 0.24 - 0.02 * i), (-0.05, 0.28 - 0.03 * i)], s)
            m.add('trim' if i % 2 else 'paint', plate(pts, slab(0.05, 0.014)), m=at((0.5 + 0.02 * i) * s, 0.46, 0.18 - 0.15 * i, ry=62 * s), plate=2)
        finned(m, at(0.48 * s, 0.6, -0.3, rz=-66 * s) @ at(ry=-90), 0.5, 0.85, 0.036, 5, 0.4, 2)
        m.add('gun', *[lathe([(0.03, 0), (0.03, 0.02)], 10)], m=facing((0.13 * s, 0.56, 1.2), (0.4 * s, 0.2, 1)) @ X90)
    # The crest.
    finned(m, at(0, 1.0, 0.1, rx=-6) @ at(ry=90), 0.95, 1.0, 0.045, 7, 0.55, 1)
    grown(m, 'head', 1.12)


def shoulder(m, name, s):
    limb = f'pad{name}'
    m.on(limb)
    f = Turned([(0.96, -0.6), (1.0, -0.2), (0.9, 0.28), (0.6, 0.66), (0.1, 0.86)], wide=0.98)
    place = at(0.12 * s, 0, 0, rz=-8 * s)
    cage(m, f, 0.1, 3, 10, place)
    # A whole plate in front of the rows of scales, for its sign.
    xs = [q((90 if s > 0 else 270) + v) * f.r for v in (-52, 52)]
    scales(m, f, [(0.2, 14), (0.46, 14), (0.74, 13), (1.02, 12), (1.28, 10)], h=0.42, place=place, plate_=1, skip=lambda d, y: not (-104 < ((d - 90 * s + 180) % 360) - 180 < 104) or (abs(((d - 90 * s + 180) % 360) - 180) < 34 and y < 0.9))
    cover(m, f, [[((xs[0] + xs[1]) / 2 + a, b + 0.5) for a, b in octa(1.06, 0.92, 0.2)]], look(kind='panel', k=0.95)['layers'], 'paint', 1, place, 'bolt')
    for i, (y, tip, lean) in enumerate(((0.92, 1.15, 38), (0.62, 0.95, 62), (0.3, 0.75, 88))):
        finned(m, at((0.6 + 0.17 * i) * s, y - 0.18, -0.1, rz=-lean * s) @ at(ry=90), 0.9, tip, 0.045, 5, 0.5, 2)
    pts = [(-0.52, 0.22), (-0.46, -0.12), (0, -0.34), (0.46, -0.12), (0.52, 0.22)]
    m.add('under', plate(pts, look(kind='line', k=0.8)['layers'], bend=1.5), m=at(0.96 * s, -0.8, 0, ry=90 * s, rx=12), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.85), 'out': look('paint', 1, 'panel', 0.8), 'edge': look('paint', 2, 'soft', 0.7), 'back': look('under', 2, 'line', 0.7), 'rear': look('under', 2, 'soft', 0.7)}
    shell(m, f'up{name}', fold(((-0.62, 0.36, 0.38, 0.06, 0), (-1.02, 0.4, 0.42, 0.12, 0), (-1.38, 0.36, 0.36, e, 0)), s), dressed(s, ways), 0.8)
    f = Turned([(0.38, -1.8), (0.48, -1.5), (0.58, -1.0), (0.6, -0.6), (0.5, -0.36)], deep=1.06)
    m.on(f'fore{name}')
    cage(m, f, 0.08, 3, 8)
    scales(m, f, [(0.2 + 0.25 * i, n) for i, n in enumerate((8, 8, 9, 9, 9, 8))], h=0.4, plate_=1)
    if s < 0:
        finned(m, at(0.5 * s, -1.05, -0.2, rz=-90 * s) @ at(ry=90), 1.2, 0.8, 0.045, 6, -0.5, 2)
    m.add('gilt', placed(ring(0.46, 0.045, 36, 10), at(0, -1.7, 0)), plate=2)
    hand(m, name, s, 0.86, 0.13 if s < 0 else 0.1)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    m.on(f'thigh{name}')
    f = Turned([(0.42, -1.52), (0.54, -1.1), (0.58, -0.7), (0.5, -0.3)], deep=1.08)
    place = at(0.06 * s, 0, 0.02)
    cage(m, f, 0.08, 3, 8, place)
    scales(m, f, [(0.18 + 0.26 * i, 9) for i in range(5)], h=0.42, place=place, skip=lambda d, y: (d * s < -40 and d * s > -130))
    ways = {'front': look('paint', 1, 'panel', 0.88), 'out': look('paint', 2, 'panel', 0.88), 'edge': look('paint', 2, 'soft', 0.8), 'in': look('under', 2, 'line', 0.75), 'rear': look('under', 2, 'soft', 0.75)}
    shell(m, f'shin{name}', fold(((-0.48, 0.42, 0.46, 0, 0), (-0.9, 0.54, 0.62, 0, -0.06), (-1.55, 0.36, 0.42, 0, -0.02)), s), dressed(s, ways), 0.9)
    m.on(f'shin{name}')
    knee = [(-0.24, 0.36), (0, 0.5), (0.24, 0.36), (0.36, 0.0), (0, -0.5), (-0.36, 0.0)]
    m.add('trim', plate(knee, raised(0.14, 0.036, 0.08, 0.05), ridge=0.14), m=at(0, 0.02, 0.46, rx=-4), plate=1)
    m.add('gilt', heads(spots(knee, 0.06), 'bolt', ridge=0.14, r=0.024, h=0.02), m=at(0, 0.02, 0.46, rx=-4), plate=1, small=True)
    finned(m, at(0, -0.9, -0.55, rx=-90) @ at(ry=90), 1.0, 0.95, 0.045, 6, -0.45, 2)
    # A flipper: a fish's tail, spread on the floor.
    ankle(m, name, 0.88)
    limb = f'foot{name}'
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.3, 0.08, 0.2), (0.46, -0.2, 0.15), (0.5, -0.56, 0.1), (0.46, -0.56, 0.95), (0.36, -0.36, 0.98), (0.26, -0.08, 0.7), (0.42, -0.56, -0.62), (0.32, -0.2, -0.5))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 or f['n'].z < -0.6 else look('paint', 1, 'soft', 0.72), 0.8)
    m.on(limb)
    rays = 7
    foot = [(0.42 * (i / (rays - 1) * 2 - 1), 0.75) for i in range(rays)]
    tips = [(1.0 * (i / (rays - 1) * 2 - 1), 1.95 - 0.42 * (1 - abs(i / (rays - 1) * 2 - 1)) ** 1.0) for i in range(rays)]
    edge = []
    for a, b in zip(tips, tips[1:]):
        edge += [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.12)]
    edge.append(tips[-1])
    m.add('trim', placed(plate(foot + edge[::-1], slab(0.06, 0.015), 0.006, 1), at(0, -0.55, 0, rx=90) @ at(ry=180)), plate=1, thin=True)
    m.add('gilt', *[sweep([V((a[0], -0.44, a[1])), V(((a[0] + b[0]) / 2, -0.46, (a[1] + b[1]) / 2)), V((b[0], -0.6, b[1]))], lambda t: 0.075 * (1 - 0.55 * t), 8) for a, b in zip(foot, tips)], plate=1)
    sole(m, name, [(-0.4, -0.66), (0.4, -0.66), (0.48, 0.2), (0.78, 1.5), (0.3, 1.35), (-0.3, 1.35), (-0.78, 1.5), (-0.48, 0.2)])
    guards(m, name, s, 0.86, ('paint', 'under'))


def gun(m):
    """The harpoon gun: held by a grip along z, its barrel along -y."""
    m.on('weapon')
    m.add('rubber', lathe([(0.13, -0.4), (0.15, -0.36), (0.13, 0.0), (0.14, 0.3)], 16), m=X90)
    body = [(-0.2, 0.36), (0.2, 0.36), (0.22, 0.6), (0.14, 0.78), (-0.14, 0.78), (-0.22, 0.6)]
    from kit import skin
    lay = lambda y0, y1, k=1.0: bevel(skin([[(a * k, y, 0.55 + (b - 0.55) * k) for a, b in body] for y in (y0, y1)]), 0.03, 2)
    m.add('gun', lay(0.75, -2.0))
    for y0, y1, mat in ((0.7, -0.1, 'paint'), (-0.18, -0.95, 'paint'), (-1.03, -1.75, 'paint')):
        m.add(mat, lay(y0, y1, 1.22))
    for y in (-0.14, -0.99):
        m.add('core', lay(y - 0.02, y + 0.02, 1.14))
    m.add('steel', *[lying(0.035, (x, 0.3, 0.8), (x, -2.2, 0.8), 12, 0.004) for x in (-0.12, 0.12)])
    m.add('steel', lathe([(0.17, -0.02), (0.17, 1.0), (0.2, 1.02), (0.2, 1.16), (0.12, 1.16), (0.12, 0.2), (0.02, 0.2)], 24, 0.005), m=along((0, -1.95, 0.55), (0, -3.2, 0.55)))
    # The harpoon in it: a barbed head.
    m.add('forged', lathe([(0.055, 0), (0.055, 1.35)], 14), m=along((0, -2.0, 0.55), (0, -3.6, 0.55)))
    m.add('forged', blade([(-0.05, 0), (0.05, 0), (0.05, 0.16), (0.24, 0.02), (0.13, 0.4), (0, 0.78), (-0.13, 0.4), (-0.24, 0.02), (-0.05, 0.16)], 0.09, 0.05), m=along((0, -3.3, 0.55), (0, -4.0, 0.55)))
    # The reel of its line under the barrel, and the tank behind.
    m.add('gilt', lathe([(0.3, -0.17), (0.3, -0.12), (0.2, -0.1), (0.2, 0.1), (0.3, 0.12), (0.3, 0.17), (0.08, 0.2)], 32, 0.008), m=at(0, -1.0, 0.12, rz=90))
    m.add('rubber', *[placed(ring(0.215, 0.022, 28, 6), at(x, -1.0, 0.12, rz=90)) for x in (-0.07, -0.02, 0.03, 0.08)])
    m.add('trim', lathe([(0.05, 0), (0.16, 0.05), (0.19, 0.14), (0.19, 0.62), (0.16, 0.7), (0.05, 0.75)], 24, 0.01), m=along((0, 0.72, 0.55), (0, 1.5, 0.55)))
    m.add('brass', hose([(0, 1.4, 0.55), (0, 1.5, 0.3), (0, 1.1, 0.1), (0, 0.6, 0.34)], 0.03, 0))
    m.add('gun', box(0.06, 0.3, 0.12, 0.01), m=at(0, 0.1, 0.84))
    finned(m, at(0, -0.6, 0.8, rx=0) @ at(ry=90) @ at(rz=-90), 0.7, 0.42, 0.026, 5, -0.4, 0)
    m.info['weapon'] = {'kind': 'gun', 'face': (0, -3.2, 0.55), 'goes': (0, -1, 0), 'shot': 'harpoon'}
