"""Cancer, the crab: rust red over sand, a shell as broad as it is high, eyes on stalks, one claw larger than its arm, small legs at
its sides, and a hammer to crack others' shells."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, arm_bones, belly, cage, cover, dressed, fold, hand, hips, horn, leg_bones, limbs, look, louvre, lying, marks, pipe, reactor, segment, shell, sockets, sole, spike, spine, ankle
from kit import V, TAU, Mech, along, at, bevel, box, facing, hub, hull, lathe, plate, placed, ring, skin, slab, sweep

K = 1.0
q = math.radians


def build():
    m = Mech(limbs(shoulder=(2.35, 1.95, 0.05), hip=1.08, neck=(0, 2.3, 1.15), grip=0.72))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    claw(m, 'L', 1)
    crusher(m)
    marks(m, ('torso', 0, (0, 1.9, -4), (0, 0, 1), (0, 1, 0), 'name', 0.8), pads=0.7, pad_y=0.02)
    return m


def scallops(m, f, rows, place=None, mats=('paint',), plate_=1, k=1.0, gap=0.04, knobs=True):
    """Shells of armor over the surface `f`: rows of (from, to, first angle, last angle, how many)."""
    for j, (a, b, d0, d1, n) in enumerate(rows):
        for i in range(n):
            u0, u1 = (q(d0 + (d1 - d0) * i / n)) * f.r + gap / 2, (q(d0 + (d1 - d0) * (i + 1) / n)) * f.r - gap / 2
            w, mid = u1 - u0, (u0 + u1) / 2
            low = (b - a) * 0.16
            pts = [(u0, a + low), (u0 + w * 0.25, a + low * 0.2), (mid, a - low * 0.3), (u1 - w * 0.25, a + low * 0.2), (u1, a + low), (u1, b), (u0, b)]
            cover(m, f, [pts], look(kind='soft', k=k)['layers'], mats[(i + j) % len(mats)], plate_, place, None, lift=0.03 + 0.05 * (j % 2))
            if knobs:
                for x, y in ((mid, a + (b - a) * 0.34), (mid - w * 0.24, a + (b - a) * 0.62), (mid + w * 0.24, a + (b - a) * 0.62)):
                    m.add('trim', lathe([(0.085, -0.02), (0.08, 0.03), (0.045, 0.07), (0.004, 0.085)], 14), m=(place or at()) @ f.frame(x, y, 0.08 + 0.05 * (j % 2)) @ X90, plate=plate_)


def trunk(m):
    hips(m, K, 1.05)
    m.on('pelvis')
    f = Turned([(0.5, -0.95), (0.86, -0.6), (1.06, -0.1), (1.0, 0.34)], wide=1.18, deep=0.86)
    scallops(m, f, [(0.02, 0.5, -34, 34, 2), (0.44, 0.92, -40, 40, 2), (0.86, 1.34, -46, 46, 2)], None, ('trim',), 1, 0.85, knobs=False)
    scallops(m, f, [(0.44, 0.92, 146, 214, 2), (0.86, 1.34, 140, 220, 2)], None, ('under',), 2, 0.85, knobs=False)
    for _, s in SIDES:
        # Three small legs a side.
        for i in range(3):
            a = V((1.02 * s, 0.2, 0.3 - 0.42 * i))
            b = a + V((0.95 * s, 0.42, 0.24 - 0.42 * i))
            c = b + V((0.42 * s, -1.75, 0.12 - 0.24 * i))
            m.add('steel', placed(ring(0.18, 0.07, 22, 8), facing(a, b - a) @ X90))
            segment(m, a, b, 0.17, 0.14, 2)
            m.add('steel', placed(lathe([(0.13, -0.14), (0.16, -0.12), (0.16, 0.12), (0.13, 0.14)], 20, 0.008), at(b.x, b.y, b.z, rx=90)))
            segment(m, b, b.lerp(c, 0.56), 0.15, 0.1, 2, 'paint', 'trim')
            m.add('horn', horn([b.lerp(c, 0.52), b.lerp(c, 0.78) + V((0.05 * s, 0, 0)), c], 0.1, 0, n=14, steps=6))
    spine(m, K, wide=(0.8, 1.15, 1.35, 1.1), deep=(0.6, 0.72, 0.7, 0.6))
    belly(m, ((0.52, 0.5, 0.36, 0.86, 14), (0.84, 0.62, 0.42, 1.02, 14)), 'trim', 1.4, 'soft')
    sockets(m, K)
    # The under shell: segments like a crab's belly, a light behind them.
    m.on('torso')
    under = Turned([(0.98, 0.84), (1.46, 1.2), (1.74, 1.72)], wide=1.0, deep=0.84)
    m.add('gun', under.core(0.08, 40))
    scallops(m, under, [(0.02, 0.36, -58, 58, 4), (0.34, 0.72, -60, 60, 4), (0.7, 1.04, -62, 62, 4)], None, ('trim',), 1, 0.85, knobs=False)
    reactor(m, at(0, 1.4, 1.5, rx=20), 0.34)
    # The shell: a dome from shoulder to shoulder, with a rim of points.
    f = Turned([(2.02, 1.62), (2.06, 1.82), (1.86, 2.36), (1.36, 2.86), (0.7, 3.12), (0.06, 3.18)], wide=0.92, deep=0.86)
    place = at(0, 0, -0.18, rx=-5)
    m.add('gun', f.core(0.14, 48), m=place)
    # Open at the front, where its eyes are, and at the sides for its arms.
    scallops(m, f, [(0.62, 1.2, 62, 298, 6), (1.16, 1.74, 28, 332, 7), (1.7, 2.4, 0, 360, 6)], place, ('paint',), 2, 1.0)
    scallops(m, f, [(0.04, 0.66, 128, 232, 3)], place, ('paint',), 2, 1.0)
    for d0, d1 in ((26, 62), (-62, -26)):
        scallops(m, f, [(0.5, 1.18, d0, d1, 1)], place, ('paint',), 1, 1.0)
    for i in range(13):
        deg = 42 + i * (276 / 12)
        if deg < 104 or deg > 256:
            continue
        root = place @ f((q(deg) * f.r, 0.1, 0.02))
        out = V((math.sin(q(deg)), 0.12, math.cos(q(deg))))
        m.add('horn', horn([root, root + out * 0.24, root + out * 0.46 + V((0, 0.12, 0))], 0.13, 0, n=14, steps=5), plate=2)
    m.add('trim', sweep([place @ f((q(a) * f.r, 0.12, 0.05)) for a in range(98, 263, 8)], 0.085, 10), plate=2)
    m.info['vents'] = [pipe(m, (0.75 * s, 2.6, -1.05), (0.25 * s, 0.8, -0.6), 0.85, 0.17) for _, s in SIDES]
    louvre(m, at(0, 1.3, -1.05, ry=180, rx=-10), 1.2, 0.62, 5, 0.1, 'under')


def head(m):
    """Only a brow under the shell's edge, a mouth of plates, and two eyes on stalks."""
    m.on('torso')
    m.add('cast', lathe([(0.62, -0.3), (0.62, 0.02), (0.5, 0.1), (0.4, 0.1)], 32, 0.014), m=at(0, 2.3, 1.1, rx=80))
    m.on('head')
    m.add('gun', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.6, 0.3, -0.2), (0.62, 0.0, -0.2), (0.6, 0.22, 0.4), (0.5, -0.3, 0.32), (0.42, 0.36, 0.3))], 0.04))
    brow = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.78, 0.36, -0.1), (0.74, 0.16, 0.3), (0.42, 0.5, 0.2), (0.4, 0.24, 0.66), (0.3, 0.42, 0.52), (0.7, 0.06, -0.1))]
    shell(m, 'head', brow, lambda f: None if f['n'].z < -0.6 or f['n'].y < -0.5 else look('paint', 1, 'soft', 0.8), 0.8)
    m.on('head')
    for _, s in SIDES:
        # The mouth: three plates a side, that close like doors.
        for i, (x, w, h) in enumerate(((0.12, 0.2, 0.5), (0.33, 0.18, 0.42), (0.51, 0.14, 0.32))):
            pts = [(-w / 2, h * 0.4), (w / 2, h * 0.4), (w / 2, -h * 0.4), (0, -h * 0.62), (-w / 2, -h * 0.4)]
            m.add('trim' if i % 2 == 0 else 'under', plate(pts, look(kind='soft', k=0.62)['layers']), m=at(x * s, 0.0, 0.52 - 0.1 * i, ry=(6 + 18 * i) * s, rx=10), plate=1)
        m.add('horn', horn([(0.62 * s, -0.06, 0.24), (0.66 * s, -0.24, 0.5), (0.4 * s, -0.38, 0.74), (0.16 * s, -0.36, 0.76)], 0.09, 0, n=14, steps=8))
        # The stalks, each on a joint, and the eyes.
        a, b = V((0.34 * s, 0.42, 0.28)), V((0.52 * s, 1.02, 0.46))
        m.add('steel', placed(lathe([(0.12, -0.12), (0.15, -0.1), (0.15, 0.1), (0.12, 0.12)], 20, 0.008), at(a.x, a.y, a.z, rz=90)))
        segment(m, a, b, 0.13, 0.11, 3, 'paint', 'trim', 1)
        place = at(b.x, b.y + 0.12, b.z, ry=10 * s)
        m.add('cast', lathe([(0.02, -0.22), (0.16, -0.18), (0.23, -0.06), (0.24, 0.08), (0.2, 0.14), (0.17, 0.1)], 28, 0.008), m=place @ X90)
        m.add('eye', lathe([(0.19, 0.06), (0.15, 0.15), (0.07, 0.2), (0.004, 0.21)], 28), m=place @ X90)
        m.add('gun', *[placed(ring(0.13, 0.016, 26, 6), place @ at(0, 0, 0.165, rx=90)), placed(box(0.03, 0.3, 0.03, 0.006, 1), place @ at(0, 0, 0.19))])
        m.add('paint', plate([(-0.22, -0.04), (0.22, -0.04), (0.27, 0.1), (0.12, 0.2), (-0.12, 0.2), (-0.27, 0.1)], slab(0.12, 0.025), bend=0.5), m=place @ at(0, 0.14, 0.14, rx=-40), plate=1)
        m.add('gilt', sweep([V((0.16 * s, 0.42, 0.5)), V((0.2 * s, 0.75, 0.72)), V((0.36 * s, 1.0, 1.0)), V((0.6 * s, 1.1, 1.2))], lambda t: 0.03 * (1 - 0.7 * t), 8), plate=1)


def shoulder(m, name, s):
    limb = f'pad{name}'
    m.on(limb)
    big = 1.12 if s > 0 else 1.0
    f = Turned([(1.02 * big, -0.62), (1.08 * big, -0.2), (0.96 * big, 0.3), (0.62 * big, 0.7), (0.08, 0.9)], wide=1.0)
    place = at(0.2 * s, -0.06, 0, rz=-22 * s)
    cage(m, f, 0.11, 3, 10, place)
    d = 90 if s > 0 else 270
    scallops(m, f, [(0.02, 0.62, d - 96, d + 96, 4), (0.56, 1.12, d - 90, d + 90, 3), (1.06, 1.66, d - 90, d + 90, 2)], place, ('paint',), 1, 0.95)
    for i in range(5):
        root = place @ f((q(d + (i - 2) * 38) * f.r, 0.1, 0.03))
        out = V((math.sin(q(d + (i - 2) * 38)), -0.1, math.cos(q(d + (i - 2) * 38))))
        m.add('horn', horn([root, root + out * 0.18, root + out * 0.34 + V((0, 0.12, 0))], 0.11, 0, n=12, steps=5), plate=2)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.9), 'out': look('paint', 1, 'soft', 0.9), 'edge': look('trim', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.8), 'rear': look('under', 2, 'soft', 0.8)}
    shell(m, f'up{name}', fold(((-0.66, 0.44, 0.46, 0.06, 0), (-1.38, 0.44, 0.44, e, 0)), s), dressed(s, ways), 0.88)
    m.on(f'fore{name}')
    k = 1.22 if s > 0 else 1.0
    f = Turned([(0.46 * k, -1.8), (0.62 * k, -1.45), (0.74 * k, -0.95), (0.66 * k, -0.5), (0.48 * k, -0.26)], deep=1.06)
    cage(m, f, 0.1, 3, 10)
    n = 3
    d = f.long / n
    scallops(m, f, [(d * i + 0.02, d * (i + 1) + 0.04, -60 + 25 * s, 300 + 25 * s, 5) for i in range(n)], None, ('paint', 'paint', 'under'), 1, 0.88, knobs=False)
    for y in (0.42, 0.95, 1.4):
        root = f((q(90 * s) * f.r, y, 0.03))
        m.add('horn', horn([root, root + V((0.2 * s, 0, 0)), root + V((0.4 * s, 0.14, 0))], 0.12, 0, n=14, steps=5), plate=2)
    if s < 0:
        hand(m, name, s, 1.0, 0.13, fingers=3)


def claw(m, name, s):
    """The great claw: two jaws of forged steel in a red shell, a ram between them."""
    limb = f'hand{name}'
    m.on(limb)
    m.add('gun', lathe([(0.02, -0.12), (0.4, -0.1), (0.46, 0.02), (0.38, 0.16), (0.02, 0.18)], 32))
    palm = Turned([(0.42, -0.02), (0.74, -0.34), (0.82, -0.8), (0.66, -1.24), (0.4, -1.42)][::-1], wide=1.12, deep=0.72)
    m.add('gun', palm.core(0.1, 36))
    scallops(m, palm, [(0.04, 0.6, -90, 90, 3), (0.54, 1.1, -90, 90, 3), (1.02, palm.long - 0.03, -90, 90, 2)], None, ('paint',), 1, 0.9)
    scallops(m, palm, [(0.04, 0.6, 90, 270, 3), (0.54, 1.1, 90, 270, 3), (1.02, palm.long - 0.03, 90, 270, 2)], None, ('under', 'paint'), 1, 0.9)
    for side, x0, long, w, deep, out in ((1, 0.5, 1.75, 0.66, 0.42, 0.4), (-1, -0.42, 1.45, 0.5, 0.36, 0.42)):
        n = 11
        rings = []
        for i in range(n):
            t = i / (n - 1)
            y = -1.0 - long * t
            mid = (x0 + side * out * math.sin(math.pi * min(1, t * 0.95 + 0.04)) - side * 0.36 * t * t) * s
            half = w * (1 - t) ** 0.62 * 0.5 + 0.015
            d = deep * (1 - t) ** 0.7 + 0.015
            rings.append([V((mid + half * math.cos(a), y, d * math.sin(a))) for a in (TAU * j / 14 for j in range(14))])
        m.add('paint' if side > 0 else 'trim', skin(rings), plate=0)
        # A cap of dark steel on its tip, and teeth inside.
        m.add('forged', skin([[p * 1 + (p - sum(r, V()) / len(r)) * 0.09 + V((0, -0.02, 0)) for p in r] for r in rings[6:]]))
        for i in range(2, 9):
            inner = min(rings[i], key=lambda p: p.x * side * s)
            size = 0.13 * (1 - 0.06 * i)
            m.add('horn', placed(spike(size * 0.8, size * 1.5, 12), along(inner + V((0.04 * side * s, 0, 0)), inner - V((side * s, 0.3, 0)))))
        for i in (1, 3, 5):
            outer_ = max(rings[i], key=lambda p: p.x * side * s)
            m.add('horn', placed(spike(0.1, 0.24, 12), along(outer_ - V((0.03 * side * s, 0, 0)), outer_ + V((side * s, 0.25, 0)))))
        h = hub(0.3, 0.12, 8)
        for z in (1, -1):
            m.add('steel', kit.merge(h['disc'].copy(), h['bolts'].copy()), m=at(x0 * 0.9 * s, -1.02, 0.44 * z, ry=-90 * z))
    m.add('core', box(0.34, 0.08, 0.3, 0.02), m=at(0.03 * s, -1.42, 0))
    m.add('steel', *[lying(0.05, (0.08 * j, -1.2, 0.3), (0.42 * j * s, -1.9, 0.26), 12, 0.006) for j in (1, -1)])


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 1.0), 'out': look('paint', 2, 'soft', 1.0), 'edge': look('trim', 2, 'soft', 0.9), 'back': look('under', 2, 'line', 0.85), 'rear': look('under', 2, 'soft', 0.85)}
    shell(m, f'thigh{name}', fold(((-0.36, 0.56, 0.6, 0.05, 0), (-0.95, 0.66, 0.7, 0.08, 0.03), (-1.48, 0.5, 0.54, e, 0.06)), s), dressed(s, ways), 1.0)
    m.on(f'shin{name}')
    f = Turned([(0.56, -1.66), (0.72, -1.3), (0.78, -0.9), (0.66, -0.55), (0.52, -0.42)], deep=1.08)
    c = at(0, 0, -0.04)
    cage(m, f, 0.1, 3, 10, c)
    d = f.long / 3
    scallops(m, f, [(d * i + 0.02, d * (i + 1) + 0.04, -108, 108, 3) for i in range(3)], c, ('paint',), 1, 0.9, knobs=False)
    scallops(m, f, [(d * i + 0.02, d * (i + 1) + 0.04, 112, 248, 2) for i in range(3)], c, ('under',), 2, 0.9, knobs=False)
    m.add('paint', plate([(-0.24, 0.44), (0.24, 0.44), (0.44, 0.1), (0.34, -0.28), (0, -0.5), (-0.34, -0.28), (-0.44, 0.1)], look(kind='soft', k=1.0)['layers'], ridge=0.14), m=at(0, 0.02, 0.54, rx=-4), plate=1)
    m.add('horn', horn([(0, 0.1, 0.68), (0, 0.16, 0.92), (0, 0.32, 1.06)], 0.12, 0, n=14, steps=5), plate=1)
    # A foot like the shell of a clam, three points before it.
    ankle(m, name, K)
    limb = f'foot{name}'
    foot = Turned([(0.92, -0.6), (0.96, -0.42), (0.78, -0.16), (0.46, 0.04)], wide=0.86, deep=1.12, smooth=5)
    c = at(0, 0, 0.18)
    m.add('gun', foot.core(0.07, 36), m=c)
    scallops(m, foot, [(0.04, 0.46, -180, 180, 8), (0.42, foot.long - 0.03, -157.5, 202.5, 6)], c, ('paint',), 1, 0.82, knobs=False)
    m.on(limb)
    for turn in (-32, 0, 32):
        d_ = V((math.sin(q(turn)) * 0.86, 0, math.cos(q(turn)) * 1.12))
        a = d_ * 0.8 + V((0, -0.42, 0.18))
        m.add('horn', horn([a, a + d_ * 0.36 + V((0, 0.05, 0)), a + d_ * 0.72 + V((0, -0.22, 0))], 0.17, 0, n=16, steps=6))
    sole(m, name, [(math.sin(a) * 0.78, 0.18 + math.cos(a) * 1.02) for a in (TAU * i / 24 for i in range(24))])


def crusher(m):
    """The hammer: a haft, and a boulder of steel with knuckles of a shell on both faces."""
    from body import haft
    m.on('weapon')
    haft(m, -1.4, 2.4, 0.125, (-0.7, 0.75))
    h = at(0, 0, 3.0)
    ngon_ = lambda r, y, n=10: [(r * math.cos(TAU * (i + 0.5) / n), y, r * math.sin(TAU * (i + 0.5) / n)) for i in range(n)][::-1]
    m.add('cast', lathe([(0.14, 2.05), (0.24, 2.12), (0.28, 2.42), (0.34, 2.5), (0.34, 2.66)], 28, 0.01), m=X90)
    m.add('cast', bevel(skin([ngon_(0.42, -0.62), ngon_(0.42, 0.62)]), 0.02, 2), m=h)
    for y in (-0.34, 0.0, 0.34):
        m.add('gun', bevel(skin([ngon_(0.5, y - 0.1), ngon_(0.5, y + 0.1)]), 0.025, 2), m=h)
    m.add('core', *[skin([ngon_(0.455, y - 0.04), ngon_(0.455, y + 0.04)]) for y in (-0.17, 0.17)], m=h)
    for k in (1, -1):
        m.add('forged', bevel(skin([ngon_(r, y * k)[:: k] for r, y in ((0.46, 0.5), (0.66, 0.62), (0.72, 0.82), (0.66, 1.04), (0.46, 1.14))]), 0.03, 2), m=h)
        # Knuckles.
        for r, n in ((0.0, 1), (0.34, 6)):
            for i in range(n):
                a = TAU * i / n
                m.add('forged', placed(lathe([(0.14, -0.05), (0.13, 0.04), (0.07, 0.11), (0.004, 0.13)], 14), h @ at(r * math.cos(a), 1.13 * k, r * math.sin(a), rx=0 if k > 0 else 180)))
        m.add('trim', placed(ring(0.7, 0.05, 40, 8), h @ at(0, 0.6 * k, 0)))
    f = Turned([(0.52, -0.42), (0.58, 0.0), (0.52, 0.42)], smooth=4)
    scallops(m, f, [(0.06, 0.8, 30, 150, 2), (0.06, 0.8, 210, 330, 2)], h, ('paint',), 0, 0.7)
    m.add('horn', horn([(0, 0, 3.5), (0, 0, 3.8), (0, -0.05, 4.05)], 0.2, 0.4, n=18, steps=8))
    m.info['weapon'] = {'kind': 'hammer', 'face': (0, -1.24, 3.0), 'goes': (0, -1, 0)}
