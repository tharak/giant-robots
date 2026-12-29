"""Gemini, the twins: one half white, the other blue, two faces in one helmet, two cores in its chest, discs on its shoulders, and
four drones on its back that fight for it."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, belly, blade, cover, dressed, flip, fold, grown, guards, hand, hips, lampset, leg_bones, lens, limbs, look, louvre, lying, nape, pipe, reactor, shell, sockets, sole, spine, tiles
from kit import V, TAU, Mech, at, bevel, box, heads, hull, lathe, octa, panel, plate, placed, raised, ring, skin, slab, spots, sweep

K = 0.72
q = math.radians
# Its halves have each their own colour, so its left is not its right's image.
TWINS = {}
COAT = {1: ('trim', 'paint'), -1: ('paint', 'trim')}  # by side: its own, and the other's

PERCH = [(1.0, 0.62), (0.62, 1.5)]  # where the drones sit on their rack


def build():
    more = {f'drone{i}': ('weapon', (s * x, y, -0.3)) for i, (s, (x, y)) in enumerate((s, p) for p in PERCH for s in (-1, 1))}
    m = Mech(limbs(shoulder=(1.72, 2.3, 0), hip=0.8, neck=(0, 2.82, 0.12), elbow=0.18, knee=0.08, grip=0.58, weapon=('torso', (0, 2.2, -0.95)), more=more))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    rack(m)
    d = m.decals.append
    for name, s in SIDES:
        d((f'pad{name}', 1, (3 * s, 0, 0), (-s, 0, 0), (0, 1, 0), 'sign', 0.6))
        d((f'thigh{name}', 2, (3 * s, -0.75, 0), (-s, 0, 0), (0, 1, 0), 'hydraulic', 0.3))
        d((f'shin{name}', 1, (0, -1.05, 3), (0, 0, -1), (0, 1, 0), 'number', 0.3))
        d(('torso', 1, (0.7 * s, 1.55, 3), (0, 0, -1), (0, 1, 0), 'number', 0.32))
    return m


def trunk(m):
    hips(m, K, 0.78, 0.84)
    m.on('pelvis')
    # The belt: two rings linked.
    for _, s in SIDES:
        m.add('gilt', placed(ring(0.25, 0.05, 36, 10), at(0.15 * s, 0.24, 0.56 + 0.02 * s, rx=90, ry=9 * s)))
        front = flip([(0.015, 0.02), (0.34, 0.1), (0.4, -0.2), (0.12, -0.95), (0.015, -1.05)], s)
        for z, turn in ((0.44, 0), (-0.42, 180)):
            pts = front if turn == 0 else flip(front, -1)
            m.add(COAT[s][0], plate(pts, look(kind='soft', k=0.8)['layers']), m=at(0, -0.02, z, rx=6 if z > 0 else -6, ry=turn), plate=1)
        skirt = flip([(-0.28, 0.32), (0.28, 0.32), (0.34, -0.1), (0.1, -0.72), (-0.24, -0.5), (-0.32, -0.05)], s)
        for z, turn in ((0.36, 40), (-0.36, 140)):
            place = at(0.74 * s, -0.06, z, ry=turn * s, rx=5)
            m.add(COAT[s][0], plate(skirt, look(kind='double', k=0.75)['layers']), m=place, plate=2)
            m.add('steel', heads(spots(skirt, 0.08, 0.5), 'rivet', r=0.016), m=place, plate=2, small=True)
    spine(m, 0.78, wide=(0.5, 0.78, 1.06, 0.92), deep=(0.42, 0.54, 0.58, 0.46))
    belly(m, ((0.52, 0.34, 0.3, 0.58, 10), (0.8, 0.38, 0.32, 0.66, 10)), 'under', 0.8, k=0.7)
    sockets(m, 0.78)
    # A chest in two halves, a core in each.
    for _, s in SIDES:
        x = lambda v: v * s
        own, other = COAT[s]
        pts = [(x(0.07), 1.0, 0.74), (x(0.62), 1.06, 0.62), (x(0.07), 1.55, 1.08), (x(0.72), 1.6, 0.98), (x(1.08), 1.8, 0.56), (x(0.07), 2.3, 1.08), (x(0.74), 2.32, 0.98), (x(1.12), 2.4, 0.52), (x(0.07), 2.7, 0.72), (x(0.92), 2.7, 0.4), (x(0.07), 1.1, 0.2), (x(1.02), 1.8, 0.1), (x(0.95), 2.68, 0.05)]
        shell(m, 'torso', pts, lambda f, s=s, own=own: None if f['n'].z < -0.2 or f['n'].x * s < -0.6 else look(own, 1 if f['n'].z > 0.7 else 2, 'soft' if f['area'] < 0.4 else 'panel', 0.8, 0.15), 0.85)
        m.on('torso')
        reactor(m, at(0.46 * s, 2.02, 1.27, ry=5 * s), 0.27, (0, 90) if s > 0 else (45, 135))
        m.add(other, placed(ring(0.335, 0.07, 44, 10), at(0, -0.02, 0)), m=at(0.46 * s, 2.02, 1.27, ry=5 * s) @ X90, plate=1)
        louvre(m, at(0.98 * s, 1.35, 0.0, ry=90 * s, rx=24), 0.62, 0.5, 5, material=own)
        # Vanes that stand up behind its neck.
        vane = flip([(0, -0.2), (0.3, -0.1), (0.5, 1.05), (0.24, 0.9), (0.02, 0.35)], s)
        m.add(own, plate(vane, look(kind='line', k=0.7)['layers']), m=at(0.5 * s, 2.72, -0.42, ry=20 * s, rx=-16, rz=-8 * s), plate=2)
        m.add('gilt', sweep([V((0.5 * s, 2.66, -0.02)), V((0.72 * s, 2.78, 0.2)), V((0.42 * s, 2.86, 0.42))], 0.03, 8), plate=2)
    m.add('gun', hull([(a, y, z) for a in (-0.06, 0.06) for y, z in ((1.0, 0.72), (1.55, 1.1), (2.3, 1.1), (2.72, 0.7), (1.0, 0), (2.7, 0))], 0.01))
    m.add('core', *[placed(box(0.05, 0.3, 0.03, 0.006, 1), at(0, y, 1.105)) for y in (1.68, 2.05, 2.42)] )
    # The spine the rack is fixed to.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.42, 0.95, -0.56), (0.55, 1.6, -0.86), (0.55, 2.4, -0.84), (0.4, 2.7, -0.6), (0.6, 1.5, -0.3), (0.62, 2.4, -0.3))]
    shell(m, 'torso', pts, lambda f: None if f['n'].z < -0.9 else look('under' if f['n'].y < 0.2 else 'paint', 0, 'line', 0.7), 0.75)
    m.on('torso')
    m.info['vents'] = [pipe(m, (0.42 * s, 1.35, -0.78), (0.5 * s, -0.2, -0.85), 0.62, 0.12) for _, s in SIDES]
    nape(m, 0.3, 8, 0.36)


def head(m):
    """Two faces, each turned a little its own way."""
    m.on('head')
    m.add('gun', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.34, 0.05, 0.2), (0.3, 0.05, -0.34), (0.42, 0.7, 0.3), (0.42, 0.7, -0.45), (0.22, 1.2, 0.05), (0.22, 1.2, -0.35))], 0.03))
    for _, s in SIDES:
        own, other = COAT[s]
        turn = at(0.2 * s, 0, 0, ry=21 * s)
        x = lambda v: v * s
        pts = [turn @ V((x(a), y, z)) for a, y, z in ((-0.2, 0.02, 0.44), (0.2, 0.05, 0.36), (-0.22, 0.42, 0.62), (0.32, 0.46, 0.42), (-0.22, 0.66, 0.6), (0.34, 0.7, 0.36), (-0.2, 1.06, 0.4), (0.26, 1.06, 0.16), (-0.18, 1.3, 0.0), (0.2, 1.2, -0.22), (0.36, 0.6, -0.36), (0.24, 0.05, -0.2), (-0.2, 0.1, -0.2), (-0.18, 1.2, -0.3))]
        shell(m, 'head', pts, lambda f, own=own, s=s: None if f['n'].z < -0.75 or f['n'].x * s < -0.75 or f['n'].y < -0.75 else look(own, 1, 'soft', 0.58), 0.6)
        m.on('head')
        # Its visor: one band, round the outside.
        eye = turn @ at(0.03 * s, 0.56, 0.66, rx=-2)
        slit = flip([(-0.2, -0.05), (0.2, -0.075), (0.26, 0.05), (-0.18, 0.06)], s)
        lens(m, eye, slit, (flip([(-0.23, -0.03), (0.28, -0.02), (0.3, 0.05), (-0.2, 0.08)], s), 0.13, other), k=0.9)
        m.add('gun', *[placed(box(0.14, 0.02, 0.05, 0.005, 1), turn @ at(0.0, 0.2 + 0.07 * i, 0.55 + 0.028 * i, rx=-18)) for i in range(3)])
        # Its ear: a small disc like those on the shoulders, and an aerial.
        m.add('gilt', lathe([(0.17, -0.06), (0.17, 0.03), (0.13, 0.06), (0.06, 0.06), (0.05, 0.1), (0.02, 0.1)], 28, 0.006), m=at(0.5 * s, 0.6, -0.08, rz=-90 * s), plate=2)
        m.add(own, plate(flip([(-0.07, -0.1), (0.09, -0.06), (0.05, 0.9), (0.0, 1.0)], s), slab(0.05, 0.014)), m=at(0.56 * s, 0.68, -0.12, ry=90 * s, rx=0, rz=0) @ at(rz=12 * s), plate=2)
    m.add('gilt', blade([(-0.05, 0), (0.05, 0), (0.09, 0.42), (0, 0.62), (-0.09, 0.42)], 0.07, 0.035), m=at(0, 1.08, 0.12, rx=-16) @ at(ry=90))
    grown(m, 'head', 1.14)


def shoulder(m, name, s):
    """Discs, one in the other: its own colour, with the other's rim."""
    own, other = COAT[s]
    limb = f'pad{name}'
    m.on(limb)
    side = at(0.1 * s, 0.06, 0, ry=90 * s)
    m.add('gun', lathe([(0.7, -0.2), (0.78, 0.0), (0.78, 0.3), (0.6, 0.42), (0.02, 0.44)], 40, 0.01), m=side @ X90)
    for r0, r1, z, n, mat, pl, turn in ((0.44, 0.92, 0.36, 5, own, 1, 0.3), (0.16, 0.4, 0.5, 3, own, 2, 0.0)):
        for i in range(n):
            a0, a1 = TAU * i / n + turn, TAU * (i + 1) / n + turn
            g0, g1 = 0.02 / r0, 0.02 / r1
            pts = [(r0 * math.cos(a), r0 * math.sin(a)) for a in (a1 - g0 - (a1 - a0 - 2 * g0) * k / 6 for k in range(7))] + [(r1 * math.cos(a), r1 * math.sin(a)) for a in (a0 + g1 + (a1 - a0 - 2 * g1) * k / 9 for k in range(10))]
            bm = skin([[(px, py, z_) for px, py in pts] for z_ in (z - 0.16, z - 0.02)])
            m.add(mat, bevel(bm, 0.022, 2), m=side, plate=pl)
        m.add('steel', heads([(math.cos(a) * (r1 - 0.07), math.sin(a) * (r1 - 0.07)) for a in (TAU * k / (n * 4) for k in range(n * 4))], 'rivet', z - 0.02, r=0.018), m=side, plate=pl, small=True)
    m.add(other, placed(ring(0.96, 0.055, 56, 10), X90), m=side @ at(0, 0, 0.26), plate=1)
    m.add('gilt', placed(ring(0.43, 0.035, 40, 8), X90), m=side @ at(0, 0, 0.42), plate=2)
    m.add('core', lathe([(0.12, 0.0), (0.1, 0.05), (0.02, 0.07)], 24), m=side @ at(0, 0, 0.48) @ X90)
    # The cowl over it, in the other's colour.
    f = Turned([(1.02, -0.36), (1.06, 0.0), (1.02, 0.36)], smooth=4)
    turn = at(0.1 * s, 0.06, 0, rz=-90 * s)
    a0 = 180
    cover(m, f, [o for _, _, o in tiles([q(a0 + v) * f.r for v in (-62, -21, 21, 62)] if s > 0 else [q(a0 + v) * f.r for v in (-62, -21, 21, 62)], [0.05, 0.62], 0.03, 0.08)], look(kind='line', k=0.7)['layers'], other, 2, turn @ at(ry=90 if s > 0 else -90))


def arm(m, name, s):
    own, other = COAT[s]
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look(own, 1, 'soft', 0.7), 'out': look(own, 1, 'line', 0.68), 'edge': look(own, 2, 'soft', 0.6), 'back': look(other, 2, 'line', 0.6), 'rear': look(other, 2, 'soft', 0.6)}
    shell(m, f'up{name}', fold(((-0.62, 0.29, 0.31, 0.04, 0), (-1.36, 0.3, 0.3, e, 0)), s), dressed(s, ways), 0.68)
    shell(m, f'fore{name}', fold(((-0.4, 0.34, 0.36), (-0.8, 0.44, 0.47), (-1.7, 0.33, 0.34)), s), dressed(s, {**ways, 'in': look(other, 2, 'line', 0.6)}), 0.72)
    m.on(f'fore{name}')
    # A vane from the elbow down.
    m.add(other, blade([(-0.1, 0.42), (0.12, 0.2), (0.34, -0.1), (0.22, -1.1), (0.02, -1.6), (-0.1, -0.4)], 0.07, 0.05), m=at(0, -0.36, -0.42, ry=90), plate=2)
    m.add('gilt', placed(ring(0.36, 0.035, 32, 8), at(0, -1.74, 0)), plate=2)
    body = plate(octa(0.34, 0.5, 0.08), raised(0.08, 0.02, 0.04, 0.03))
    m.add('gun', body, m=at(0.42 * s, -1.0, 0, ry=90 * s), plate=1)
    m.add('core', box(0.03, 0.26, 0.05, 0.008, 1), m=at(0.47 * s, -1.0, 0), plate=1)
    hand(m, name, s, 0.8, 0.06, own)


def leg(m, name, s):
    own, other = COAT[s]
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look(own, 1, 'soft', 0.76), 'out': look(own, 2, 'panel', 0.76), 'edge': look(own, 2, 'soft', 0.7), 'back': look(other, 2, 'line', 0.65), 'rear': look(other, 2, 'soft', 0.65)}
    shell(m, f'thigh{name}', fold(((-0.34, 0.4, 0.43, 0.03, 0), (-0.95, 0.42, 0.47, 0.04, 0.03), (-1.5, 0.33, 0.37, e, 0.06)), s), dressed(s, ways), 0.78)
    shell(m, f'shin{name}', fold(((-0.48, 0.34, 0.38, 0, 0), (-0.9, 0.42, 0.52, 0, -0.06), (-1.6, 0.28, 0.32, 0, 0)), s), dressed(s, {**ways, 'in': look(other, 2, 'line', 0.65)}), 0.76)
    m.on(f'shin{name}')
    knee = [(-0.2, 0.36), (0, 0.46), (0.2, 0.36), (0.29, 0.05), (0.14, -0.34), (0, -0.46), (-0.14, -0.34), (-0.29, 0.05)]
    m.add(other, plate(knee, look(kind='double', k=0.7)['layers'], ridge=0.12), m=at(0, 0.03, 0.4, rx=-4), plate=1)
    b, g = lampset(0.08)
    m.add('gilt', b, m=at(0, 0.06, 0.52), plate=1)
    m.add('core', g, m=at(0, 0.06, 0.52), plate=1)
    m.add(other, blade([(0, 0.35), (0.2, 0.2), (0.32, -0.2), (0.1, -0.9), (-0.06, -0.3)], 0.06, 0.04), m=at(0, -0.72, -0.5, ry=90), plate=2)
    # A long, narrow boot.
    ankle(m, name, K)
    limb = f'foot{name}'
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.24, 0.1, 0.18), (0.38, -0.2, 0.15), (0.42, -0.58, 0.05), (0.36, -0.58, 0.95), (0.2, -0.58, 1.34), (0.17, -0.42, 1.3), (0.28, -0.24, 0.85), (0.36, -0.58, -0.62), (0.24, -0.16, -0.45), (0.2, -0.4, -0.74))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 else look(own if f['n'].y > 0.2 else other, 1, 'soft', 0.62), 0.68)
    sole(m, name, [(-0.3, -0.7), (0.3, -0.7), (0.4, 0.1), (0.34, 0.95), (0.16, 1.32), (-0.16, 1.32), (-0.34, 0.95), (-0.4, 0.1)])
    guards(m, name, s, 0.72, (own, own), 'soft')


def rack(m):
    """What the drones sit on, and the drones."""
    m.on('weapon')
    m.add('gun', box(0.7, 0.5, 0.34, 0.04), m=at(0, 0, 0))
    m.add('paint', plate(octa(0.6, 0.42, 0.08), panel(0.08, 0.025, 0.05, 0.03)), m=at(0, 0, -0.16, ry=180))
    m.add('steel', heads(spots(octa(0.6, 0.42, 0.08), 0.05), 'bolt', r=0.02, h=0.016), m=at(0, 0, -0.16, ry=180), small=True)
    for x, y in PERCH:
        for s in (1, -1):
            end = V((x * s, y - 0.2, -0.26))
            m.add('cast', hull([V((0.2 * s, 0.1, -0.05)) + V(d) for d in ((0.05, 0, 0.06), (-0.05, 0.1, 0.06), (0, 0.05, -0.07))] + [end + V(d) for d in ((0.05, 0, 0.05), (-0.05, 0.04, 0.05), (0, 0.02, -0.05))], 0.015))
            m.add('steel', lying(0.03, (0.1 * s, -0.12, -0.12), end + V((0, -0.05, 0)), 12, 0.004))
            m.add('steel', box(0.24, 0.06, 0.3, 0.012), m=at(end.x, end.y, end.z))
            m.add('gilt', *[placed(box(0.04, 0.14, 0.06, 0.008), at(end.x + dx, end.y + 0.07, end.z)) for dx in (-0.1, 0.1)])
    for i in range(4):
        s = -1 if i % 2 == 0 else 1
        own, other = COAT[s]
        m.on(f'drone{i}')
        nose = [(0.03, 0.92), (0.11, 0.8), (0.18, 0.5), (0.2, 0.0), (0.17, -0.4), (0.12, -0.56), (0.02, -0.56)]
        m.add(own, lathe(nose[::-1], 24, 0.004), m=kit.Matrix.Diagonal((1.15, 0.86, 1, 1)) @ X90)
        m.add('gun', *[placed(ring(0.196, 0.014, 28, 6), kit.Matrix.Diagonal((1.15, 0.86, 1, 1)) @ at(0, 0, z, rx=90)) for z in (0.16, -0.2)])
        m.add('eye', lathe([(0.09, 0), (0.07, 0.04), (0.02, 0.055)], 20), m=at(0, 0.03, 0.8) @ X90)
        m.add('burnt', lathe([(0.1, 0), (0.13, 0.1), (0.15, 0.2), (0.12, 0.2), (0.08, 0.04), (0.02, 0.04)], 20, 0.003), m=at(0, 0, -0.52, rx=-90))
        for k in (1, -1):
            wing = flip([(0, -0.34), (0.62, -0.5), (0.72, -0.36), (0.3, 0.12), (0, 0.3)], k)
            m.add(other, blade(wing, 0.05, 0.04), m=at(0.14 * k, 0, 0, rx=90, rz=0) @ at(0, 0, 0, ry=14 * k))
            m.add('gun', lathe([(0.03, 0), (0.035, 0.1), (0.035, 0.42), (0.022, 0.44), (0.022, 0.78), (0.03, 0.8), (0.03, 0.86), (0.01, 0.86)], 14), m=at(0.3 * k, -0.08, -0.12, rx=90))
        m.add(other, blade([(-0.32, 0), (0.08, 0), (-0.22, 0.34), (-0.36, 0.34)], 0.04, 0.03), m=at(0, 0.14, -0.2, ry=-90))
    m.info['weapon'] = {'kind': 'drones', 'drones': [f'drone{i}' for i in range(4)], 'face': (0, 0, 0.9), 'goes': (0, 0, 1)}
