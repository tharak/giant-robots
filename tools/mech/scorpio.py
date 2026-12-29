"""Scorpio, the scorpion: violet chitin in bands, six eyes, a tail over its head with a sting on it, a pincer, talons, and a knife
that drips."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, cage, cover, dressed, fold, grown, hand, haft, hips, horn, leg_bones, limbs, look, louvre, lying, marks, nape, pipe, segment, shell, shield, sockets, sole, spike, spine, tail, talon
from kit import V, TAU, along, at, box, facing, hull, lathe, octa, plate, placed, raised, ring, slab, sweep, Mech

K = 0.72
q = math.radians


def build():
    m = Mech(limbs(shoulder=(1.72, 2.12, 0.02), hip=0.86, neck=(0, 2.5, 0.62), elbow=0.2, knee=0.1, grip=0.58))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    tail_(m)
    knife(m)
    marks(m, ('torso', 0, (0, 1.9, -4), (0, 0, 1), (0, 1, 0), 'name', 0.5), ('torso', 1, (0.62, 1.95, 3), (0, 0, -1), (0, 1, 0), 'number', 0.28), pads=0.46, pad_y=0.02)
    return m


def bands(m, f, rows, spread, mats=('paint', 'paint', 'under'), plate_=1, place=None, k=0.8, split=(0,), lift=0.05):
    """Bands of chitin round the surface `f`, each lying over the one under it: rows of (from, to) up along it, `spread` degrees to each side of the front."""
    for j, (a, b) in enumerate(rows):
        lean = lift + 0.035 * (j % 2)
        w = spread(j) if callable(spread) else spread
        cuts = [-w, *split, w]
        for x0, x1 in zip(cuts, cuts[1:]):
            g = 0.018 / f.r
            u0, u1 = (q(x0) + g) * f.r, (q(x1) - g) * f.r
            mid = (u0 + u1) / 2
            dip = 0.1 * (b - a)
            pts = [(u0, a + dip), (mid, a - dip) if len(cuts) == 2 else (mid, a), (u1, a + dip), (u1, b - 0.02), (u0, b - 0.02)]
            if len(cuts) == 3:
                inner = u1 if x1 == split[0] else u0
                outer_ = u0 if x1 == split[0] else u1
                pts = [(outer_, a + dip), (inner, a - dip), (inner, b - dip - 0.02), (outer_, b + dip - 0.02)]
            cover(m, f, [pts], look(kind='soft', k=k)['layers'], mats[j % len(mats)], plate_, place, None, lift=lean)


def trunk(m):
    hips(m, K, 0.8, 0.86)
    m.on('pelvis')
    f = Turned([(0.42, -0.72), (0.66, -0.36), (0.8, 0.06), (0.76, 0.36)], wide=1.14, deep=0.8)
    bands(m, f, [(0.06, 0.4), (0.36, 0.74), (0.7, 1.08)], 38, plate_=1)
    bands(m, f, [(0.4, 0.74), (0.7, 1.08)], 32, plate_=2, place=at(ry=180))
    for _, s in SIDES:
        # Its small legs, folded at its sides.
        for i, (z, out, down) in enumerate(((-0.42, 1.25, 0.15), (-0.62, 1.0, 0.45))):
            a, b, c = V((0.62 * s, 0.22, z)), V(((0.62 + out) * s, 0.5 - 0.3 * i, z - 0.55 - 0.2 * i)), V(((0.72 + out * 1.05) * s, -1.15 - down, z - 0.75 - 0.3 * i))
            m.add('steel', placed(ring(0.14, 0.05, 20, 8), facing(a, b - a) @ X90))
            segment(m, a, b, 0.115, 0.09, 3)
            m.add('steel', placed(lathe([(0.1, -0.1), (0.12, -0.08), (0.12, 0.08), (0.1, 0.1)], 18, 0.005), at(b.x, b.y, b.z, rx=90)))
            segment(m, b, b.lerp(c, 0.66), 0.09, 0.06, 3, 'under', 'paint')
            m.add('horn', horn([b.lerp(c, 0.62), b.lerp(c, 0.82) + V((0.03 * s, 0, -0.03)), c], 0.062, 0, n=12, steps=6))
    spine(m, 0.74, wide=(0.46, 0.7, 1.02, 0.9), deep=(0.4, 0.5, 0.58, 0.46))
    sockets(m, 0.76)
    m.on('torso')
    f = Turned([(0.5, 0.4), (0.62, 0.8), (0.86, 1.3), (1.06, 1.8), (1.02, 2.2), (0.72, 2.56), (0.4, 2.72)], wide=1.14, deep=0.96)
    cage(m, f, 0.09, 6, 12)
    steps = [0.06 + 0.31 * i for i in range(8)]
    rows = [(a, a + 0.35) for a in steps]
    bands(m, f, rows, lambda j: 40 + 5 * j if j < 5 else 60, plate_=1, k=0.82)
    bands(m, f, rows[:7], 26, ('under', 'paint'), 2, at(ry=180), 0.75, (), 0.04)
    # Light between its bands, and down the middle a slit of it.
    m.add('gun', hull([f((q(a) * f.r, y, -0.05)) for a in (-9, 9) for y in (1.05, 1.3, 1.6, 1.9, 2.15)] + [f((q(a) * f.r, y, 0.16)) for a in (-5, 5) for y in (1.1, 1.5, 1.8, 2.1)], 0.02))
    m.add('core', *[placed(plate([(-0.045, -0.09), (0.045, -0.09), (0.065, 0.09), (-0.065, 0.09)], slab(0.05, 0.012)), f.frame(0, y, 0.18)) for y in (1.18, 1.42, 1.66, 1.9, 2.1)])
    m.add('gilt', *[sweep([f((q(a) * f.r, y, 0.1)) for y in (0.98, 1.2, 1.6, 2.0, 2.26)], 0.035, 8) for a in (-10, 10)], plate=1)
    for _, s in SIDES:
        # Spines beside its neck, and vials of what is in its sting.
        for i in range(3):
            root = V(((0.42 + 0.24 * i) * s, 2.58 - 0.1 * i, -0.32))
            m.add('horn', horn([root, root + V((0.08 * s, 0.34, -0.16)), root + V((0.24 * s, 0.62 - 0.08 * i, -0.52))], 0.1 - 0.012 * i, 0.2, n=14, steps=7), plate=2)
        place = at(0.62 * s, 1.35, -0.86, rz=10 * s)
        m.add('core', lathe([(0.02, 0.0), (0.12, 0.02), (0.13, 0.1), (0.13, 0.72), (0.02, 0.76)], 22, 0.006), m=place)
        m.add('steel', lathe([(0.04, -0.12), (0.17, -0.1), (0.17, 0.08), (0.12, 0.1)], 22, 0.008), lathe([(0.12, 0.68), (0.17, 0.7), (0.17, 0.86), (0.04, 0.92)], 22, 0.008), *[lying(0.018, (0.155 * math.cos(a), 0, 0.155 * math.sin(a)), (0.155 * math.cos(a), 0.75, 0.155 * math.sin(a)), 8, 0.002) for a in (TAU * i / 5 for i in range(5))], m=place)
        m.add('rubber', kit.hose([place @ V((0, 0.9, 0)), place @ V((0, 1.15, -0.12)), V((0.2 * s, 2.0, -1.0)), V((0.12 * s, 1.2, -0.98))], 0.035, 14))
    louvre(m, at(0, 1.12, -0.82, ry=180, rx=-14), 0.5, 0.42, 4, 0.09, 'under')
    m.info['vents'] = [pipe(m, (0.36 * s, 1.0, -0.66), (0.75 * s, -0.5, -0.7), 0.5, 0.095) for _, s in SIDES]
    nape(m, 0.27, 38, 0.36)


def head(m):
    """Low and broad, no neck to be seen: a shell over six eyes."""
    m.on('head')
    m.add('gun', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.44, 0.1, 0.1), (0.36, 0.1, 0.62), (0.5, 0.42, 0.05), (0.4, 0.4, 0.66), (0.4, 0.2, -0.4), (0.3, 0.62, -0.2), (0.24, 0.6, 0.4))], 0.03))
    f = Turned([(0.86, 0.3), (0.8, 0.46), (0.56, 0.68), (0.2, 0.8), (0.04, 0.82)], wide=0.84, deep=1.08)
    bands_ = [[(a, 0.0), (b, 0.0), (b, 0.3), (a, 0.3)] for a, b in ((-56, 0), (0, 56), (56, 122), (238, 304))]
    for pts in bands_:
        cover(m, f, [[(q(a) * f.r + (0.012 if i in (0, 3) else -0.012), y) for i, (a, y) in enumerate(pts)]], look(kind='soft', k=0.6)['layers'], 'paint', 1, None, 'rivet', size={'r': 0.014}, bev=0.01)
    for a, b in ((-60, 0), (0, 60), (60, 180), (180, 300)):
        cover(m, f, [[(q(a) * f.r + 0.012, 0.32), (q(b) * f.r - 0.012, 0.32), (q(b) * f.r - 0.06, 0.78), (q(a) * f.r + 0.06, 0.78)]], look(kind='soft', k=0.6)['layers'], 'under' if abs(a - 60) < 121 and a >= 60 else 'paint', 1, None, None, lift=0.03, bev=0.01)
    m.add('gilt', sweep([f((0, y, 0.055)) for y in (0.02, 0.2, 0.4, 0.6, 0.85)], lambda t: 0.055 * (1 - 0.5 * t), 10), plate=1)
    for _, s in SIDES:
        # Eyes: three to a side, the first the largest.
        for x, y, z, r, turn in ((0.17, 0.24, 0.76, 0.1, 8), (0.4, 0.26, 0.66, 0.075, 34), (0.57, 0.28, 0.42, 0.06, 62)):
            place = at(x * s, y, z, ry=turn * s, rx=8)
            m.add('gun', lathe([(r * 1.3, -0.08), (r * 1.36, 0.02), (r * 1.1, 0.045), (r, 0.0)], 22, 0.004), m=place @ X90)
            m.add('eye', lathe([(r, 0.0), (r * 0.8, 0.035), (r * 0.4, 0.055), (0.004, 0.06)], 20), m=place @ X90)
        # Jaws like tongs.
        m.add('paint', hull([(x * s, y, z) for x, y, z in ((0.12, 0.16, 0.55), (0.42, 0.18, 0.5), (0.4, -0.06, 0.52), (0.16, -0.04, 0.6), (0.22, 0.1, 0.94), (0.36, 0.1, 0.9), (0.32, -0.06, 0.88), (0.2, -0.04, 0.92))], 0.035, 3), plate=1)
        m.add('horn', horn([(0.29 * s, 0.02, 0.86), (0.3 * s, -0.02, 1.12), (0.18 * s, -0.12, 1.26), (0.05 * s, -0.2, 1.22)], 0.075, 0, n=14, steps=8))
        m.add('horn', horn([(0.24 * s, -0.02, 0.84), (0.2 * s, -0.12, 0.98), (0.08 * s, -0.26, 1.04)], 0.05, 0, n=12, steps=6))
        # Feelers.
        m.add('gilt', sweep([V((0.3 * s, 0.72, 0.3)), V((0.42 * s, 1.0, 0.42)), V((0.62 * s, 1.2, 0.3)), V((0.84 * s, 1.34, -0.1))], lambda t: 0.026 * (1 - 0.75 * t), 8), plate=2)
    grown(m, 'head', 1.16)


def shoulder(m, name, s):
    limb = f'pad{name}'
    m.on(limb)
    f = Turned([(0.84, -0.42), (0.86, -0.1), (0.74, 0.3), (0.46, 0.6), (0.08, 0.74)], wide=1.02)
    place = at(0.1 * s, 0, 0, rz=-14 * s)
    cage(m, f, 0.09, 3, 8, place)
    turn = at(ry=90 * s)
    bands(m, f, [(0.02, 0.42), (0.36, 0.76), (0.7, 1.08), (1.02, 1.36)], 104, ('under', 'paint', 'paint', 'paint'), 1, place @ turn, 0.8, (-36, 36), 0.05)
    # Spines on it, the largest at its top.
    for y, x, long, r in ((1.12, 0.0, 0.85, 0.13), (0.78, 0.42, 0.55, 0.09), (0.78, -0.42, 0.55, 0.09), (0.46, 0.0, 0.5, 0.085)):
        root = place @ turn @ f((x, y, 0.06))
        out = V((0.75 * s, 0.75, 0))
        m.add('horn', horn([root, root + out * long * 0.5, root + V((0.55 * s * long, 1.0 * long, -0.1))], r, 0.25, n=14, steps=7), plate=2)
    m.add('trim', sweep([place @ turn @ f((q(a) * f.r, 0.05, 0.1)) for a in range(-100, 101, 8)], 0.03, 8), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.7), 'out': look('paint', 1, 'soft', 0.7), 'edge': look('under', 2, 'soft', 0.6), 'back': look('under', 2, 'line', 0.6), 'rear': look('under', 2, 'soft', 0.6)}
    shell(m, f'up{name}', fold(((-0.62, 0.29, 0.31, 0.04, 0), (-1.0, 0.34, 0.36, 0.1, 0), (-1.38, 0.29, 0.29, e, 0)), s), dressed(s, ways), 0.68)
    m.on(f'fore{name}')
    k = 1.0 if s < 0 else 1.22
    f = Turned([(0.32 * k, -1.78), (0.4 * k, -1.4), (0.5 * k, -0.9), (0.46 * k, -0.5), (0.34 * k, -0.28)], deep=1.08)
    cage(m, f, 0.07, 3, 8)
    n = 5
    d = f.long / n
    bands(m, f, [(d * i + 0.02, d * (i + 1) + 0.05) for i in range(n)], 118, ('paint', 'under'), 1, at(ry=70 * s), 0.72, (-38, 38), 0.04)
    if s < 0:
        for y in (-0.6, -1.0, -1.38):
            m.add('horn', horn([(0.42 * s, y, -0.12), (0.66 * s, y + 0.02, -0.2), (0.82 * s, y + 0.2, -0.32)], 0.075, 0, n=12, steps=5), plate=2)
        hand(m, name, s, 0.8, 0.12, claws=0.28)
        return
    # A small shield of chitin, and its left hand a pincer.
    shield(m, name, s, [(-0.42, 0.9), (0, 1.12), (0.42, 0.9), (0.62, 0.3), (0.5, -0.5), (0, -1.05), (-0.5, -0.5), (-0.62, 0.3)], materials=('paint', 'under', 'trim'), bend=1.0, x=0.72, k=0.85, rim=0.1, boss=False)
    for y in (0.55, 0.05, -0.45):
        m.add('horn', horn([(0.9 * s, y - 0.95, 0), (1.1 * s, y - 0.93, 0), (1.26 * s, y - 0.72, 0)], 0.09, 0.2, n=14, steps=6), plate=2)
    pincer(m, name, s)


def pincer(m, name, s, k=1.0):
    """A claw of two jaws, the inner one on a hinge."""
    limb = f'hand{name}'
    first = len(m.shapes)
    m.on(limb)
    m.add('gun', lathe([(0.02, -0.12), (0.3, -0.1), (0.34, 0.02), (0.28, 0.14), (0.02, 0.16)], 28))
    palm = [(x * s, y, z * j) for j in (1, -1) for x, y, z in ((-0.2, 0.05, 0.2), (0.24, 0.05, 0.22), (-0.42, -0.42, 0.24), (0.5, -0.36, 0.28), (-0.4, -0.72, 0.18), (0.44, -0.78, 0.22), (0.02, -0.5, 0.34))]
    shell(m, limb, palm, lambda f: None if f['n'].y > 0.6 or f['n'].y < -0.6 else look('paint', 1, 'soft', 0.72), 0.78)
    m.on(limb)
    for side, x0, lean, long, w in ((1, 0.27, 1, 1.35, 0.34), (-1, -0.27, 1, 1.12, 0.26)):
        # Each jaw is a crescent, with teeth on its inside.
        n = 9
        ring_ = []
        for i in range(n):
            t = i / (n - 1)
            y = -0.66 - long * t
            mid = (x0 + side * 0.27 * math.sin(math.pi * min(1, t * 1.02)) - side * 0.2 * t * t) * s
            half = w * (1 - t) ** 0.7 * 0.5 + 0.012
            deep = 0.21 * (1 - t) ** 0.75 + 0.012
            ring_.append([V((mid + half * math.cos(a), y, deep * math.sin(a))) for a in (TAU * j / 10 for j in range(10))])
        m.add('paint' if side > 0 else 'under', kit.skin(ring_), plate=0)
        for i in range(2, 7):
            t = i / (n - 1)
            c = ring_[i]
            inner = min(c, key=lambda p: p.x * side * s)
            m.add('horn', placed(spike(0.05, 0.12, 10), along(inner + V((0.02 * side * s, 0, 0)), inner - V((side * s, 0.25, 0)))))
        m.add('steel', placed(lathe([(0.02, -0.3), (0.13, -0.29), (0.13, 0.29), (0.02, 0.3)], 22, 0.012), at(x0 * s, -0.68, 0) @ X90))
    m.add('core', box(0.1, 0.05, 0.2, 0.012), m=at(0, -0.8, 0))
    for of, _, _, bm, _ in m.shapes[first:]:
        placed(bm, kit.Matrix.Diagonal((k, k, k, 1)))


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.76), 'out': look('paint', 2, 'soft', 0.76), 'edge': look('under', 2, 'soft', 0.68), 'back': look('under', 2, 'line', 0.64), 'rear': look('under', 2, 'soft', 0.64)}
    shell(m, f'thigh{name}', fold(((-0.34, 0.4, 0.43, 0.03, 0), (-0.85, 0.46, 0.5, 0.06, 0.03), (-1.5, 0.32, 0.36, e, 0.06)), s), dressed(s, ways), 0.76)
    m.on(f'thigh{name}')
    for y in (-0.6, -1.05):
        m.add('horn', horn([(0.5 * s, y, 0.05), (0.76 * s, y + 0.05, 0.0), (0.92 * s, y + 0.28, -0.08)], 0.085, 0.2, n=14, steps=6), plate=2)
    m.on(f'shin{name}')
    f = Turned([(0.3, -1.68), (0.38, -1.3), (0.48, -0.9), (0.46, -0.6), (0.36, -0.42)], deep=1.18)
    c = at(0, 0, -0.03)
    cage(m, f, 0.07, 3, 8, c)
    d = f.long / 4
    bands(m, f, [(d * i + 0.02, d * (i + 1) + 0.05) for i in range(4)], 110, ('paint', 'under'), 1, c, 0.72, (0,), 0.04)
    knee = [(0, 0.66), (0.17, 0.3), (0.3, 0.02), (0.14, -0.34), (0, -0.44), (-0.14, -0.34), (-0.3, 0.02), (-0.17, 0.3)]
    m.add('paint', plate(knee, look(kind='soft', k=0.7)['layers'], ridge=0.16), m=at(0, 0.02, 0.38, rx=-10), plate=1)
    m.add('horn', horn([(0, 0.2, 0.52), (0, 0.42, 0.74), (0, 0.74, 0.82)], 0.085, 0.2, n=14, steps=6), plate=1)
    # Three talons before, one behind.
    ankle(m, name, K)
    limb = f'foot{name}'
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.22, 0.1, 0.2), (0.36, -0.2, 0.2), (0.4, -0.5, 0.1), (0.34, -0.5, 0.62), (0.2, -0.24, 0.6), (0.3, -0.5, -0.42), (0.22, -0.14, -0.34))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 else look('paint' if f['n'].y > 0.1 else 'under', 1, 'soft', 0.62), 0.68)
    m.on(limb)
    for turn, long in ((-24, 0.86), (0, 1.0), (24, 0.86)):
        d = V((math.sin(q(turn)), 0, math.cos(q(turn))))
        a, b, c = d * 0.42 + V((0, -0.36, 0.04)), d * (0.42 + long * 0.5) + V((0, -0.3, 0)), d * (0.42 + long * 1.12) + V((0, -0.68, 0))
        segment(m, a, b, 0.15, 0.115, 2)
        m.add('steel', placed(lathe([(0.11, -0.12), (0.13, -0.1), (0.13, 0.1), (0.11, 0.12)], 18, 0.006), at(b.x, b.y, b.z, ry=turn) @ at(rz=90)))
        m.add('horn', horn([b, b.lerp(c, 0.5) + V((0, 0.16, 0)), c], 0.12, 0, n=14, steps=7))
    talon(m, (0, -0.32, -0.42), (0, -0.68, -1.05), 0.11, 0.12)
    sole(m, name, [(x, z + 0.06) for x, z in octa(0.62, 0.9, 0.16)])


def tail_(m):
    """Up behind its back and over its head."""
    points = [(0, 0.1, -0.62), (0, 0.0, -1.55), (0, 0.6, -2.4), (0, 1.75, -2.85), (0, 3.05, -2.85), (0, 4.35, -2.45), (0, 5.4, -1.6), (0, 5.75, -0.5)]
    names = tail(m, 'pelvis', [points[0], *[tuple(V(b) - V(a)) for a, b in zip(points, points[1:])]])
    m.on('pelvis')
    m.add('cast', lathe([(0.42, -0.2), (0.42, 0.04), (0.34, 0.12), (0.26, 0.14)], 26, 0.012), m=at(0, 0.1, -0.52, rx=-90))
    for i, name in enumerate(names):
        m.on(name)
        r = 0.36 - 0.022 * i
        axle = along((0, 0, 0), (1, 0, 0))
        m.add('steel', lathe([(r * 0.6, -r * 0.95), (r * 0.72, -r * 0.9), (r * 0.72, r * 0.9), (r * 0.6, r * 0.95)], 24, 0.01), m=axle)
        if i == len(names) - 1:
            break
        to = V(m.limbs[names[i + 1]][1])
        way, d = along((0, 0, 0), to), to.length
        m.add('cast', lathe([(r * 0.66, d * 0.04), (r * 0.6, d * 0.96)], 20), m=way)
        # A bead of armor: plates round it, a keel along its back, a line of light on each side.
        f = Turned([(r * 0.74, d * 0.12), (r * 1.12, d * 0.3), (r * 1.14, d * 0.62), (r * 0.82, d * 0.86)], smooth=4)
        g = 0.02
        for a0, a1, mat in ((-60, 0, 'paint'), (0, 60, 'paint'), (68, 172, 'under'), (188, 292, 'under')):
            cover(m, f, [[(q(a0) * f.r + g, 0.02), (q(a1) * f.r - g, 0.02), (q(a1) * f.r - g, f.long - 0.02), (q(a0) * f.r + g, f.long - 0.02)]], look(kind='soft', k=0.62)['layers'], mat, 2, way @ at(ry=180), None, lift=0.02, bev=0.01)
        m.add('core', *[placed(box(0.03, d * 0.3, 0.05, 0.008, 1), way @ at(rx=0, ry=64 * j + 180) @ at(0, d * 0.48, r * 1.09)) for j in (1, -1)])
        root = way @ V((0, d * 0.5, -r * 1.16))
        back = (way @ V((0, d * 0.5, -1)) - way @ V((0, d * 0.5, 0))).normalized()
        m.add('horn', horn([root, root + back * 0.16, root + back * 0.32 + to.normalized() * 0.14], 0.075, 0, n=12, steps=5), plate=2)
    # The sting: a bulb of venom in a cage, and the hook.
    way = along((0, 0, 0), (0, -0.25, 1))
    bulb = [(0.18, 0.1), (0.34, 0.24), (0.42, 0.46), (0.36, 0.72), (0.2, 0.9)]
    m.add('core', lathe([(a * 0.8, b) for a, b in bulb], 28), m=way)
    f = Turned(bulb, smooth=5)
    for i in range(5):
        c = i * 72
        cover(m, f, [[(q(c - 25) * f.r, 0.03), (q(c + 25) * f.r, 0.03), (q(c + 27) * f.r, f.long * 0.55), (q(c + 18) * f.r, f.long - 0.03), (q(c - 18) * f.r, f.long - 0.03), (q(c - 27) * f.r, f.long * 0.55)]], look(kind='soft', k=0.6)['layers'], 'paint', 0, way, None, bev=0.01)
    m.add('gilt', *[placed(ring(r, 0.035, 26, 8), way @ at(0, y, 0)) for r, y in ((0.24, 0.12), (0.24, 0.88))])
    tip = [way @ V((0, 0.84, 0)), way @ V((0, 1.25, 0.14)), way @ V((0, 1.7, 0.02)), way @ V((0, 2.05, 0.42))]
    m.add('forged', horn(tip, 0.2, 0, n=18, steps=12))
    m.info['sting'] = names[-1]


def knife(m):
    m.on('weapon')
    haft(m, -0.62, 0.5, 0.095, (-0.3, 0.42))
    lay = kit.Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    # A hooked blade: its outside ground, its inside toothed, a channel for the venom.
    n = 11
    rings = []
    for i in range(n):
        t = i / (n - 1)
        z = 0.55 + 2.1 * t
        mid = -0.34 * math.sin(t * 1.9) + 0.42 * t * t
        half = 0.23 * (1 - t ** 2.2) + 0.006
        thick = 0.055 * (1 - 0.6 * t)
        rings.append([(mid - half, z, 0.004), (mid - half * 0.3, z, thick), (mid + half * 0.6, z, thick), (mid + half, z, 0.012), (mid + half, z, -0.012), (mid + half * 0.6, z, -thick), (mid - half * 0.3, z, -thick), (mid - half, z, -0.004)])
    m.add('forged', kit.bevel(kit.skin(rings), 0.004, 1), m=lay)
    for k in (1, -1):
        m.add('core', sweep([lay @ V((-0.34 * math.sin(t * 1.9) + 0.42 * t * t, 0.55 + 2.1 * t, k * 0.055 * (1 - 0.6 * t))) for t in (0.05, 0.2, 0.35, 0.5, 0.65, 0.8)], lambda t: 0.026 * (1 - 0.6 * t), 6))
    for i in range(4):
        t = 0.12 + 0.13 * i
        y = -0.34 * math.sin(t * 1.9) + 0.42 * t * t + 0.22 * (1 - t ** 2.2)
        m.add('forged', placed(spike(0.06, 0.17, 8), at(0, y - 0.02, 0.55 + 2.1 * t, rx=24)))
    m.add('gilt', plate([(-0.42, -0.1), (-0.16, -0.12), (0.16, -0.12), (0.46, 0.06), (0.2, 0.16), (-0.2, 0.18)], raised(0.18, 0.03, 0.05, 0.03)), m=lay @ at(0, 0.5, 0.09))
    m.add('gilt', plate([(-0.42, -0.1), (-0.16, -0.12), (0.16, -0.12), (0.46, 0.06), (0.2, 0.16), (-0.2, 0.18)][::-1], raised(0.02, 0.03, 0.05, 0.03)), m=lay @ at(0, 0.5, -0.09) @ kit.Matrix.Diagonal((1, 1, -1, 1)))
    m.add('core', lathe([(0.07, 0), (0.07, 0.22), (0.02, 0.26)], 16), m=at(0, 0, -0.66, rx=-90))
    m.info['weapon'] = {'kind': 'knife', 'face': (0, -0.1, 2.35), 'goes': (0, -0.45, 0.9)}
