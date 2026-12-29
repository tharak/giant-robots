"""Virgo, the maiden of the harvest: straw and leaf green, a crown of wheat, a skirt of leaves, heels, and a scythe."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, blade, cage, cover, dressed, fold, grown, hand, haft, hips, leg_bones, limbs, look, louvre, marks, nape, pipe, reactor, shell, sockets, sole, spine, tiles
from kit import V, TAU, Mech, along, at, bevel, box, heads, hull, lathe, merge, plate, placed, rect, ring, skin, sweep

K = 0.68
q = math.radians


def build():
    m = Mech(limbs(shoulder=(1.62, 2.34, 0), hip=0.74, neck=(0, 2.9, 0.1), elbow=0.16, knee=0.06, grip=0.56))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    scythe(m)
    marks(m, ('torso', 1, (0.5, 2.18, 3), (0, 0, -1), (0, 1, 0), 'number', 0.28), pads=0.42, pad_y=-0.1)
    return m


def leaf(long, wide, tip=0.3):
    """The outline of a leaf, hanging from the origin."""
    return [(-wide * 0.3, 0.06), (wide * 0.3, 0.06), (wide * 0.5, -long * 0.3), (wide * 0.42, -long * (1 - tip)), (0, -long), (-wide * 0.42, -long * (1 - tip)), (-wide * 0.5, -long * 0.3)]


def wheat(m, foot, tip, size=1.0, grains=7, material='gilt', plate_=1):
    """An ear of wheat from `foot` to `tip`: a stalk, grains to its left, right, front and back, and their beards."""
    foot, tip = V(foot), V(tip)
    way = along(foot, tip)
    long = (tip - foot).length
    m.add(material, lathe([(0.02 * size, 0), (0.014 * size, long)], 8), m=way, plate=plate_)
    grain = lambda: lathe([(0.004, 0), (0.04 * size, 0.045 * size), (0.05 * size, 0.1 * size), (0.028 * size, 0.18 * size), (0.003, 0.23 * size)], 9)
    out = []
    for i in range(grains):
        y = long * (0.4 + 0.6 * i / grains)
        for k in range(4):
            out.append(placed(grain(), at(0, y + (0.03 * size if k % 2 else 0), 0, ry=90 * k) @ at(0, 0, 0.028 * size, rx=24)))
            if i % 2 == 0:
                out.append(placed(lathe([(0.006, 0), (0.001, 0.34 * size)], 5), at(0, y + 0.12 * size, 0, ry=90 * k) @ at(0, 0, 0.05 * size, rx=20)))
    out.append(placed(grain(), at(0, long, 0)))
    m.add(material, merge(*out), m=way, plate=plate_, thin=True)


def trunk(m):
    hips(m, K, 0.72, 0.78)
    m.on('pelvis')
    # The skirt: leaves in two rows, the under one longer.
    for n, r, l, w, y, lean, mats, off, pl in ((9, 0.62, 1.75, 0.62, 0.18, 15, ('under', 'trim', 'under'), 0.5, 2), (9, 0.7, 1.28, 0.56, 0.32, 21, ('paint', 'paint', 'paint'), 0.0, 1)):
        for i in range(n):
            deg = (i + off) * 360 / n
            place = at(math.sin(q(deg)) * r * 1.16, y, math.cos(q(deg)) * r * 0.92, ry=deg, rx=-lean)
            pts = leaf(l, w)
            m.add(mats[i % 3], plate(pts, [(0, -0.09), (0, -0.02), (0.02, 0), (0.05, 0), (0.06, -0.018)], ridge=0.1), m=place, plate=pl, thin=True)
            m.add('gilt', sweep([V((0, 0.02, 0.105)), V((0, -l * 0.45, 0.112)), V((0, -l * 0.9, 0.1))], lambda t: 0.022 * (1 - 0.7 * t), 6), m=place, plate=pl)
            if pl == 1:
                m.add('steel', heads([(0.0, -0.02)], 'bolt', 0.02, ridge=0.1, r=0.026), m=place, plate=pl, small=True)
    # The sash it is tied with: a rope of straw, a knot, two ears hanging.
    for j, y in enumerate((0.3, 0.38)):
        rope = [V((math.sin(a) * 0.88, y + 0.018 * math.sin(a * 14 + j * math.pi), math.cos(a) * 0.72 + 0.018 * math.cos(a * 14 + j * math.pi))) for a in (TAU * i / 112 for i in range(113))]
        m.add('gilt', sweep(rope, 0.05, 8))
    m.add('gilt', placed(ring(0.11, 0.05, 22, 10), at(0.32, 0.32, 0.74, rx=78, ry=16)))
    wheat(m, (0.3, 0.26, 0.78), (0.44, -0.72, 1.06), 1.0)
    wheat(m, (0.36, 0.26, 0.76), (0.62, -0.56, 0.98), 0.9, 6)
    spine(m, 0.74, wide=(0.44, 0.62, 0.96, 0.84), deep=(0.38, 0.46, 0.54, 0.42))
    sockets(m, 0.74)
    m.on('torso')
    # A slim bodice of long plates, over it the robe's collar.
    f = Turned([(0.5, 0.42), (0.54, 0.8), (0.72, 1.35), (0.94, 1.95), (0.94, 2.35), (0.72, 2.7)], wide=1.14, deep=0.94)
    cage(m, f, 0.09, 5, 12)
    r = f.r
    y0, y1, y2 = 0.06, 1.02, f.long - 0.03
    for s in (1, -1):
        lower = [[(q(a) * r * s, b) for a, b in pts] for pts in (((2, y0), (34, y0), (42, y1), (2, y1 - 0.25)), ((37, y0), (74, y0), (74, y1 + 0.1), (45, y1)), ((104, y0), (142, y0), (138, y1), (104, y1 + 0.1)))]
        cover(m, f, lower, look(kind='soft', k=0.75)['layers'], 'paint', 3, None, 'rivet', 0.05, 0.4, {'r': 0.015})
        upper = [[(q(a) * r * s, b) for a, b in pts] for pts in (((19, y1 - 0.12), (44, y1 + 0.05), (66, y1 + 0.35), (60, y2 - 0.3), (24, y2 - 0.12), (15, y1 + 0.35)),)]
        cover(m, f, upper, look(kind='double', k=0.85)['layers'], 'paint', 1, None, 'rivet', 0.1, 0.4, {'r': 0.016})
        cover(m, f, [[(q(a) * r * s, b) for a, b in ((2, y1 - 0.2), (15, y1 - 0.06), (12, y1 + 0.3), (2, y1 + 0.34))]], look(kind='soft', k=0.7)['layers'], 'gilt', 1, None, None)
        back = [[(q(a) * r * s, b) for a, b in ((112, y1 + 0.15), (150, y1 + 0.02), (150, y2 - 0.2), (120, y2 - 0.3))]]
        cover(m, f, back, look(kind='panel', k=0.75)['layers'], 'under', 2, None, 'rivet', 0.06, 0.4, {'r': 0.015})
    reactor(m, at(0, 2.0, 0.92, rx=-8), 0.27, (0, 60, 120), ring_='gilt')
    collar = Turned([(1.18, 2.44), (1.1, 2.62), (0.72, 2.86), (0.42, 2.96)], wide=1.12, deep=0.92, smooth=4)
    m.add('gun', collar.core(0.06, 40))
    for i in range(12):
        deg = (i + 0.5) * 30
        pts = [(q(deg) * collar.r + a, b) for a, b in ((-0.26, 0.12), (0.0, -0.1), (0.26, 0.12), (0.15, collar.long - 0.06), (-0.15, collar.long - 0.06))]
        cover(m, collar, [pts], [(0, -0.1), (0, 0.0), (0.03, 0.03), (0.07, 0.03), (0.08, 0.012)], 'trim' if i % 2 else 'paint', 2, None, None)
    # The engine: a sheaf of pipes between two long leaves like wings folded.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.34, 0.95, -0.5), (0.44, 1.5, -0.8), (0.44, 2.2, -0.86), (0.3, 2.5, -0.62), (0.5, 1.5, -0.35), (0.5, 2.2, -0.4))]
    shell(m, 'torso', pts, lambda f: None if f['n'].z < -0.85 else look('under', 0, 'line', 0.65), 0.7)
    m.on('torso')
    louvre(m, at(0, 1.8, -0.9, ry=180), 0.62, 0.6, 5, 0.09, 'under')
    for _, s in SIDES:
        for i, (l, w, turn, out, mat) in enumerate(((2.3, 0.52, 20, 0.34, 'paint'), (1.9, 0.46, 38, 0.44, 'trim'), (1.45, 0.4, 56, 0.52, 'gilt'))):
            place = at(out * s, 2.32 - 0.12 * i, -0.86 + 0.1 * i, ry=180 - 22 * s, rx=-14) @ at(rz=-turn * s)
            m.add(mat, plate(leaf(l, w, 0.36), [(0, -0.08), (0, -0.02), (0.02, 0), (0.05, 0), (0.06, -0.016)], ridge=0.08), m=place, plate=2, thin=True)
            m.add('steel', heads([(0, -0.04)], 'bolt', ridge=0.08, r=0.03, h=0.024), m=place, plate=2, small=True)
    m.info['vents'] = [pipe(m, (0.26 * s, 1.2, -0.76), (0.2 * s, -0.45, -0.85), 0.55, 0.1) for _, s in SIDES]
    nape(m, 0.26, 4, 0.36)


def head(m):
    m.on('head')
    f = Turned([(0.2, 0.0), (0.34, 0.14), (0.44, 0.5), (0.44, 0.82), (0.32, 1.1), (0.03, 1.22)], wide=0.92, deep=1.04)
    m.add('gun', f.core(0.045, 32))
    r = f.r
    # A mask, closed and calm: brow, cheeks, chin.
    parts = {'paint': [[(4, 0.06), (30, 0.1), (62, 0.28), (62, 0.5), (24, 0.52), (4, 0.42)], [(4, 0.66), (26, 0.76), (62, 0.72), (62, 0.98), (4, 1.0)]], 'under': [[(66, 0.16), (120, 0.16), (120, 0.98), (66, 0.98)], [(124, 0.1), (178, 0.1), (178, 0.98), (124, 0.98)]]}
    for mat, them in parts.items():
        for pts in them:
            for s in (1, -1):
                cover(m, f, [[(q(a) * r * s, b) for a, b in pts]], look(kind='soft', k=0.5)['layers'], mat, 1, None, None, bev=0.008, step=(0.08, 0.08))
    for s in (1, -1):
        slit = [(6, 0.545), (30, 0.555), (54, 0.62), (28, 0.66), (6, 0.6)]
        cover(m, f, [[(q(a) * r * s, b) for a, b in slit]], [(0, -0.05), (0, -0.03), (0.012, -0.022)], 'eye', 0, None, None, bev=0, step=(0.05, 0.05))
        m.add('gilt', sweep([f((q(a) * r * s, b, 0.03)) for a, b in ((4, 0.62), (28, 0.72), (60, 0.67), (74, 0.6))], 0.016, 8), plate=1)
    # A line from the brow to the chin, as on a mask of bronze.
    m.add('gilt', sweep([f((0, b, 0.02)) for b in (0.62, 0.5, 0.42, 0.3, 0.1)], lambda t: 0.028 * (1 - 0.4 * t), 8), plate=1)
    # The band of the crown, and the wheat in it.
    m.add('gilt', lathe([(0.47, 0.86), (0.52, 0.87), (0.54, 0.93), (0.52, 1.0), (0.46, 1.01)], 44, 0.006), m=kit.Matrix.Diagonal((0.95, 1, 1.07, 1)), plate=1)
    for i in range(9):
        deg = (i - 4) * 30
        out = 0.3 + 0.04 * abs(i - 4)
        a = q(deg)
        long = 0.92 - 0.075 * abs(i - 4)
        wheat(m, (math.sin(a) * 0.47, 0.94, math.cos(a) * 0.52), (math.sin(a) * (0.47 + out), 0.94 + long, math.cos(a) * (0.52 + out) - 0.12), 0.92, 6)
    # Its hair: long plates down behind.
    for i in range(7):
        deg = 180 + (i - 3) * 26
        a = q(deg)
        place = at(math.sin(a) * 0.4, 0.96, math.cos(a) * 0.42, ry=deg, rx=-16 + 3 * abs(i - 3))
        m.add('gilt' if i % 2 == 0 else 'trim', plate(leaf(1.75 - 0.16 * abs(i - 3), 0.3, 0.22), [(0, -0.05), (0, -0.012), (0.014, 0.0), (0.04, 0.0), (0.05, -0.012)], bend=0.6), m=place, plate=2, thin=True)
    for _, s in SIDES:
        m.add('gilt', lathe([(0.11, -0.04), (0.11, 0.03), (0.07, 0.06), (0.02, 0.07)], 24, 0.006), m=at(0.41 * s, 0.56, 0.02, rz=-90 * s), plate=1)
    grown(m, 'head', 1.14)


def shoulder(m, name, s):
    limb = f'pad{name}'
    m.on(limb)
    f = Turned([(0.7, -0.4), (0.74, -0.05), (0.62, 0.32), (0.36, 0.56), (0.06, 0.66)])
    place = at(0.06 * s, 0, 0)
    cage(m, f, 0.09, 3, 8, place)
    q0 = 90 if s > 0 else 270
    cover(m, f, [o for _, _, o in tiles([q(q0 + v) * f.r for v in (-120, -60, 0, 60, 120)], [0.62, f.long - 0.12], 0.03, 0.08)], look(kind='soft', k=0.7)['layers'], 'paint', 2, place)
    # Leaves, the longest to the outside, each over the next.
    for i, (l, w, y, out, lean, mat, pl) in enumerate(((1.65, 0.86, 0.1, 0.5, 6, 'under', 1), (1.32, 0.94, 0.3, 0.48, 16, 'trim', 1), (0.95, 0.98, 0.5, 0.42, 30, 'paint', 1))):
        for turn in (-46, 46, 0):
            long = l * (1.0 if turn == 0 else 0.84)
            pts = leaf(long, w * (1 if turn == 0 else 0.86), 0.42)
            a = q(q0 + turn)
            where = at(0.06 * s + math.sin(a) * out, y, math.cos(a) * out, ry=q0 + turn, rx=-lean)
            m.add(mat, plate(pts, [(0, -0.1), (0, -0.02), (0.024, 0), (0.06, 0), (0.072, -0.018)], ridge=0.13), m=where, plate=pl, thin=True)
            m.add('gilt', sweep([V((0, 0.02, 0.135)), V((0, -long * 0.5, 0.14)), V((0, -long * 0.92, 0.12))], lambda t: 0.024 * (1 - 0.7 * t), 6), m=where, plate=pl)
    m.add('gilt', lathe([(0.2, 0.0), (0.2, 0.05), (0.14, 0.1), (0.05, 0.12), (0.03, 0.2), (0.004, 0.3)], 24, 0.006), m=place @ at(0, 0.6, 0), plate=2)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.68), 'out': look('paint', 1, 'soft', 0.68), 'edge': look('paint', 2, 'soft', 0.6), 'back': look('under', 2, 'line', 0.6), 'rear': look('under', 2, 'soft', 0.6)}
    shell(m, f'up{name}', fold(((-0.66, 0.27, 0.29, 0.04, 0), (-1.36, 0.28, 0.28, e, 0)), s), dressed(s, ways), 0.66)
    f = Turned([(0.31, -1.76), (0.35, -1.4), (0.46, -0.8), (0.5, -0.4), (0.58, -0.22)], deep=1.05)
    m.on(f'fore{name}')
    cage(m, f, 0.07, 3, 8)
    cover(m, f, [o for _, _, o in tiles([q(a) * f.r for a in (-60, 60, 180, 300)], [0.05, 0.72, f.long - 0.03], 0.028, 0.07)], look(kind='soft', k=0.68)['layers'], 'paint', 1, None, 'rivet', size={'r': 0.015})
    m.add('gilt', placed(ring(0.59, 0.035, 36, 8), at(0, -0.24, 0)), placed(ring(0.33, 0.035, 30, 8), at(0, -1.76, 0)), plate=2)
    if s < 0:
        # A sickle laid along the arm it reaps with.
        way = [(0, 0.3), (0.2, 0.24), (0.42, -0.1), (0.5, -0.7), (0.36, -1.3), (0.06, -1.72), (0.22, -1.2), (0.28, -0.7), (0.2, -0.16), (0, 0.06)]
        m.add('forged', blade(way, 0.06, 0.07), m=at(0.46 * s, -0.55, 0, ry=90) @ at(ry=0), plate=2)
        m.add('gun', box(0.16, 0.5, 0.24, 0.03), m=at(0.44 * s, -0.62, 0))
    else:
        # A small sheaf on the one it gathers with.
        for i in range(5):
            wheat(m, ((0.42 + 0.05 * (i % 2)) * s, -1.55, 0.2 * (i - 2) * 0.55), ((0.62 + 0.05 * (i % 2)) * s, 0.12, 0.2 * (i - 2) * 1.2), 0.85, 6)
        m.add('trim', placed(ring(0.5, 0.05, 36, 8), at(0.06 * s, -0.95, 0)), plate=1)
    hand(m, name, s, 0.78, 0.105 if s < 0 else 0.08)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'soft', 0.72), 'out': look('paint', 2, 'soft', 0.72), 'edge': look('paint', 2, 'soft', 0.66), 'back': look('under', 2, 'line', 0.62), 'rear': look('under', 2, 'soft', 0.62)}
    shell(m, f'thigh{name}', fold(((-0.34, 0.36, 0.4, 0.03, 0), (-0.95, 0.4, 0.46, 0.04, 0.03), (-1.5, 0.3, 0.34, e, 0.06)), s), dressed(s, ways), 0.74)
    shell(m, f'shin{name}', fold(((-0.44, 0.3, 0.34, 0, 0.02), (-0.86, 0.37, 0.46, 0, -0.05), (-1.62, 0.24, 0.27, 0, 0)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.62)}), 0.72)
    m.on(f'shin{name}')
    # A leaf over the knee, its point up.
    knee = [(0, 0.62), (0.22, 0.22), (0.26, -0.05), (0.14, -0.4), (0, -0.62), (-0.14, -0.4), (-0.26, -0.05), (-0.22, 0.22)]
    m.add('gilt', plate(knee, look(kind='double', k=0.65)['layers'], ridge=0.14), m=at(0, 0.02, 0.36, rx=-4), plate=1)
    m.add('trim', plate(leaf(1.0, 0.34, 0.4), [(0, -0.07), (0, -0.015), (0.018, 0), (0.05, 0), (0.06, -0.014)], ridge=0.09), m=at(0, -0.5, 0.46, rx=4), plate=1, thin=True)
    # A foot on its toes, and a heel.
    ankle(m, name, K * 0.96)
    limb = f'foot{name}'
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.2, 0.12, 0.2), (0.24, -0.08, 0.2), (0.3, -0.44, 0.62), (0.32, -0.62, 0.7), (0.24, -0.62, 1.15), (0.1, -0.62, 1.42), (0.09, -0.5, 1.38), (0.2, -0.34, 0.92), (0.24, -0.3, 0.1))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 or f['n'].z < -0.6 else look('paint' if f['n'].y > 0.1 else 'under', 1, 'soft', 0.58), 0.62)
    m.on(limb)
    m.add('gilt', hull([(a * j, y, z) for j in (1, -1) for a, y, z in ((0.2, -0.05, -0.18), (0.22, -0.1, -0.52), (0.1, -0.66, -0.52), (0.1, -0.66, -0.7), (0.2, 0.02, -0.4))], 0.025))
    m.add('trim', plate([(0, 0.5), (0.2, 0.05), (0.14, -0.34), (-0.14, -0.34), (-0.2, 0.05)], look(kind='soft', k=0.55)['layers'], ridge=0.1), m=at(0, 0.06, 0.32, rx=-32), plate=1)
    sole(m, name, [(-0.26, 0.55), (0.26, 0.55), (0.24, 1.05), (0.08, 1.4), (-0.08, 1.4), (-0.24, 1.05)])
    sole(m, name, rect(0.22, 0.24, 0, -0.6))


def scythe(m):
    m.on('weapon')
    haft(m, -2.1, 3.1, 0.085, (-0.5, 0.5))
    m.add('rubber', lathe([(0.093, 1.1), (0.108, 1.14), (0.108, 1.7), (0.093, 1.74)], 18), m=X90)
    # The head: a socket, a counterweight like a sheaf behind it, and the blade, which cuts on its inside.
    m.add('cast', lathe([(0.11, 2.6), (0.16, 2.66), (0.17, 3.2), (0.13, 3.3), (0.05, 3.36)], 22, 0.01), m=X90)
    m.add('gilt', *[placed(ring(0.17, 0.026, 26, 8), at(0, 0, z, rx=90)) for z in (2.72, 3.12)])
    m.add('gun', box(0.22, 0.62, 0.3, 0.04), m=at(0, 0.06, 2.95))
    out = []
    inner = []
    n = 12
    for i in range(n + 1):
        t = i / n
        a = q(-6 + 104 * t)
        # A curve from the socket out along -y and back towards the hand.
        r0, r1 = 2.5, 2.5 - 0.5 * (1 - t) ** 0.75 - 0.02
        c = (-0.22, 0.72)
        out.append((c[0] - r0 * math.sin(a) * 1.02, c[1] + r0 * math.cos(a) * 0.95))
        inner.append((c[0] - r1 * math.sin(a) * 1.02, c[1] + r1 * math.cos(a) * 0.95))
    lay = kit.Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # (across, along) -> (y, z)
    # In strips, for a blade is not convex: each ground to its edge.
    rings = []
    for (ox, oz), (ix, iz) in zip(out, inner):
        mid = (ox * 0.62 + ix * 0.38, oz * 0.62 + iz * 0.38)
        rings.append([(ox, oz, 0.035), (mid[0], mid[1], 0.05), (ix, iz, 0.004), (ix, iz, -0.004), (mid[0], mid[1], -0.05), (ox, oz, -0.035)])
    m.add('forged', bevel(skin(rings), 0.006, 1), m=lay)
    m.add('core', sweep([lay @ V((ix, iz, 0)) for ix, iz in inner[1:-1]], 0.016, 6))
    m.add('gilt', sweep([lay @ V((ox, oz, 0)) for ox, oz in out[:9]], lambda t: 0.05 * (1 - 0.7 * t), 8))
    for i in range(5):
        wheat(m, (0.05 * (i - 2), 0.3, 2.9 + 0.03 * (i % 2)), (0.2 * (i - 2), 1.25, 3.1 + 0.05 * (i % 2)), 1.0, 6, plate_=0)
    k = 8
    p = lay @ V((inner[k][0], inner[k][1], 0))
    m.info['weapon'] = {'kind': 'axe', 'face': (0, round(p.y, 3), round(p.z, 3)), 'goes': (0, -0.75, -0.66), 'hold': (0, 0, 1.42)}
