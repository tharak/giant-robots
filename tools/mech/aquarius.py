"""Aquarius, the water bearer: deep blue and pale steel, a diver's helmet with light in it, a chest like an urn, tanks on its
shoulders, a jar for a forearm, pipes all over, and a cannon on its right shoulder."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, cage, cover, dressed, fold, guards, hand, hips, leg_bones, limbs, look, lying, marks, nape, pipe, shell, sockets, sole, spine, tiles, grown
from kit import V, TAU, Mech, along, at, box, heads, hose, hull, lathe, ngon, plate, placed, ring, shrink, slab, sweep

K = 0.98
q = math.radians


def build():
    m = Mech(limbs(shoulder=(2.28, 2.1, -0.05), hip=1.02, neck=(0, 2.82, 0.2), grip=0.7, weapon=('torso', (-1.35, 3.25, -0.55))))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    cannon(m)
    marks(m, ('torso', 0, (0, 1.95, -4), (0, 0, 1), (0, 1, 0), 'name', 0.8), ('torso', 1, (0.95, 2.05, 4), (0, 0, -1), (0, 1, 0), 'number', 0.36), pads=0.62, pad_y=-0.1)
    return m


def wave(m, f, y, d0, d1, r=0.045, high=0.09, n=9, lift=0.07, place=None, plate_=1, material='trim'):
    """A band on the surface `f` that goes up and down like water."""
    pts = [f((q(d) * f.r, y + high * math.sin(d * n / 57.3), lift)) for d in range(d0, d1 + 1, 3)]
    m.add(material, sweep(pts, r, 8), m=place, plate=plate_)


def trunk(m):
    hips(m, K, 1.0)
    m.on('pelvis')
    f = Turned([(0.7, -0.9), (0.98, -0.5), (1.06, -0.1), (0.98, 0.3)], wide=1.12, deep=0.84)
    for d0, d1, mat, pl in ((-36, 0, 'paint', 1), (0, 36, 'paint', 1), (144, 180, 'under', 2), (180, 216, 'under', 2)):
        cover(m, f, [[(q(d0) * f.r + 0.018, 0.06), (q(d1) * f.r - 0.018, 0.06), (q(d1) * f.r - 0.018, f.long - 0.04), (q(d0) * f.r + 0.018, f.long - 0.04)]], look(kind='panel', k=0.95)['layers'], mat, pl)
    wave(m, f, 0.72, -34, 34, 0.04, 0.07, 14)
    for _, s in SIDES:
        # A small tank at each hip.
        place = at(1.12 * s, 0.18, -0.62, rx=8)
        m.add('trim', lathe([(0.04, -0.62), (0.2, -0.56), (0.25, -0.42), (0.25, 0.3), (0.2, 0.44), (0.04, 0.5)], 28, 0.012), m=place, plate=2)
        m.add('gilt', *[placed(ring(0.255, 0.028, 28, 8), place @ at(0, y, 0)) for y in (-0.36, 0.22)], plate=2)
        m.add('brass', hose([place @ V((0, 0.48, 0)), place @ V((0, 0.7, 0.05)), V((0.8 * s, 1.0, -0.6)), V((0.6 * s, 1.2, -0.5))], 0.04, 0))
    spine(m, K, wide=(0.74, 1.15, 1.35, 1.1), deep=(0.58, 0.74, 0.72, 0.58))
    sockets(m, K)
    m.on('torso')
    # The urn: narrow at its foot, broad at its shoulder, a lip about the neck.
    f = Turned([(0.86, 0.5), (0.98, 0.72), (1.38, 1.2), (1.68, 1.75), (1.66, 2.2), (1.3, 2.62), (0.86, 2.84)], wide=1.06, deep=0.92)
    cage(m, f, 0.11, 6, 16)
    r = f.r
    y0, y1, y2, y3 = 0.05, 0.8, 1.7, f.long - 0.04
    for s in (1, -1):
        low = [[(q(a) * r * s, b) for a, b in o] for o in (((1.2, y0), (28, y0), (28, y1), (1.2, y1)), ((30.5, y0), (64, y0), (64, y1), (30.5, y1)), ((112, y0), (142, y0), (142, y1), (112, y1)))]
        cover(m, f, low, look(kind='line', k=0.92)['layers'], 'under', 3)
        mid = [[(q(a) * r * s, b) for a, b in o] for o in (((15, y1 + 0.05), (58, y1 + 0.05), (58, y2), (15, y2)),)]
        cover(m, f, mid, look(kind='panel', k=1.1)['layers'], 'paint', 1, None, 'bolt')
        top = [[(q(a) * r * s, b) for a, b in o] for o in (((1.2, y2 + 0.05), (52, y2 + 0.05), (52, y3), (1.2, y3)), ((54.5, y2 + 0.2), (120, y2 + 0.2), (120, y3), (54.5, y3)), ((122.5, y2 + 0.05), (178.8, y2 + 0.05), (178.8, y3), (122.5, y3)))]
        cover(m, f, top, look(kind='panel', k=1.0)['layers'], 'paint', 2, None, 'bolt')
        cover(m, f, [[(q(a) * r * s, b) for a, b in ((122, y1 + 0.05), (150, y1 + 0.05), (150, y2), (122, y2))]], look(kind='panel', k=1.0)['layers'], 'under', 2, None, 'bolt')
        wave(m, f, y1 + 0.24, *((17, 56) if s > 0 else (-56, -17)), 0.05, 0.08, 15, 0.13)
        wave(m, f, y1 + 0.42, *((17, 56) if s > 0 else (-56, -17)), 0.035, 0.07, 15, 0.13)
    # Between them a gauge glass: a column of light, up the front.
    m.add('gun', hull([f((q(a) * r, b, z)) for a in (-12, 12) for b in (y1 + 0.08, 1.2, 1.5, y2 - 0.02) for z in (-0.05, 0.1)], 0.03))
    top_, low_ = f((0, y2 - 0.1, 0.17)), f((0, y1 + 0.16, 0.17))
    m.add('core', lying(0.13, low_, top_, 24, 0.03))
    m.add('gilt', *[placed(ring(0.17, 0.045, 28, 8), along(low_, top_) @ at(0, (top_ - low_).length * t, 0)) for t in (0.02, 0.5, 0.98)], plate=1)
    m.add('steel', *[lying(0.022, low_ + V((x, 0, z)), top_ + V((x, 0, z)), 10, 0.003) for x, z in ((0.16, 0.05), (-0.16, 0.05), (0.08, 0.15), (-0.08, 0.15))], plate=1)
    m.add('trim', lathe([(0.92, 2.72), (1.02, 2.76), (1.04, 2.88), (0.92, 2.94), (0.8, 2.9)], 48, 0.014), m=kit.Matrix.Diagonal((1.06, 1, 0.92, 1)), plate=2)
    # The pump on its back: two cylinders, pipes from them over its shoulders.
    for _, s in SIDES:
        place = at(0.48 * s, 0.95, -1.42)
        m.add('paint', lathe([(0.05, 0.0), (0.34, 0.06), (0.4, 0.22), (0.4, 1.3), (0.34, 1.46), (0.05, 1.54)], 32, 0.014), m=place, plate=2)
        m.add('gilt', *[placed(ring(0.41, 0.04, 34, 8), place @ at(0, y, 0)) for y in (0.3, 0.76, 1.22)], plate=2)
        m.add('steel', lathe([(0.08, 1.5), (0.13, 1.52), (0.13, 1.66), (0.06, 1.7)], 18, 0.006), m=place)
        for i, (dx, r_, mat) in enumerate(((0.0, 0.075, 'brass'), (0.24, 0.055, 'steel'))):
            m.add(mat, hose([(0.48 * s, 2.6, -1.42), ((0.6 + dx) * s, 2.95, -1.2), ((0.86 + dx) * s, 3.05, -0.4), ((0.95 + dx) * s, 2.78, 0.5), ((0.92 + dx) * s, 2.45, 0.98)], r_, 0))
            m.add('steel', placed(lathe([(r_ * 1.2, -0.1), (r_ * 1.8, -0.08), (r_ * 1.8, 0.04), (r_ * 1.2, 0.06)], 18, 0.005), along((( 0.92 + dx) * s, 2.45, 0.98), ((0.93 + dx) * s, 2.6, 0.9))))
    m.add('cast', box(0.5, 1.2, 0.5, 0.05), m=at(0, 1.7, -1.3))
    # A valve wheel.
    m.add('trim', placed(ring(0.26, 0.035, 32, 8), at(0, 1.75, -1.62, rx=90)), *[placed(box(0.5, 0.035, 0.035, 0.008, 1), at(0, 1.75, -1.62, rz=a)) for a in (0, 60, 120)])
    m.add('steel', lathe([(0.06, -0.12), (0.07, 0.04), (0.02, 0.06)], 16, 0.005), m=at(0, 1.75, -1.62, ry=180) @ X90)
    m.info['vents'] = [pipe(m, (1.02 * s, 1.5, -1.05), (0.7 * s, 0.35, -0.6), 0.7, 0.14) for _, s in SIDES]
    nape(m, 0.42, 8, 0.3)


def head(m):
    """A diver's helmet: a bowl of brass and steel, round windows behind bars, light inside like water with the sun in it."""
    m.on('head')
    c = at(0, 0.62, 0.02)
    m.add('gun', lathe([(0.02, -0.5), (0.4, -0.44), (0.54, -0.2), (0.56, 0.0), (0.5, 0.26), (0.34, 0.44), (0.02, 0.52)], 40), m=c)
    f = Turned([(0.5, 0.18), (0.62, 0.4), (0.65, 0.66), (0.56, 0.94), (0.34, 1.14), (0.04, 1.22)], deep=1.0)
    r = f.r
    for s in (1, -1):
        cover(m, f, [[(q(a) * r * s, b) for a, b in o] for o in (((34, 0.06), (50, 0.04), (50, 0.72), (34, 0.72)), ((126, 0.04), (178.5, 0.04), (178.5, 0.76), (126, 0.76)))], look(kind='soft', k=0.7)['layers'], 'paint', 1, None, 'rivet', size={'r': 0.016})
        cover(m, f, [[(q(a) * r * s, b) for a, b in ((1.5, 0.82), (178.5, 0.82), (178.5, 1.18), (90, 1.22), (1.5, 1.18))]], look(kind='soft', k=0.7)['layers'], 'paint', 1, None, None)
    m.add('gilt', sweep([f((q(a) * r, 0.775, 0.045)) for a in range(-180, 181, 8)], 0.032, 8), plate=1)
    # The windows: a large one before, one on each side.
    for turn, size in ((0, 0.4), (88, 0.26), (-88, 0.26)):
        w = at(0, 0.58, 0, ry=turn) @ at(0, 0, 0.56 if turn == 0 else 0.6)
        m.add('gilt', lathe([(size + 0.02, -0.16), (size + 0.09, -0.12), (size + 0.09, 0.03), (size + 0.03, 0.09), (size - 0.03, 0.06), (size - 0.03, -0.02)], 44, 0.01), m=w @ X90)
        m.add('steel', heads(ngon(12 if turn == 0 else 8, size + 0.045), 'bolt', 0.07, r=0.022, h=0.022), m=w, small=True)
        m.add('eye', lathe([(size, -0.04), (size * 0.8, 0.02), (size * 0.42, 0.055), (0.004, 0.065)], 40), m=w @ X90)
        bars = [placed(box(2 * size, 0.03, 0.035, 0.008, 1), at(0, y, 0.085)) for y in ((-0.13, 0.13) if turn == 0 else (0,))] + [placed(box(0.03, 2 * size, 0.035, 0.008, 1), at(x, 0, 0.085)) for x in ((-0.13, 0.13) if turn == 0 else (0,))]
        m.add('gun', *bars, m=w)
    m.add('paint', plate([(-0.34, 0.0), (0.34, 0.0), (0.42, 0.12), (0.2, 0.2), (-0.2, 0.2), (-0.42, 0.12)], slab(0.22, 0.03), bend=0.7), m=at(0, 1.02, 0.52, rx=-38), plate=1)
    # A collar with clamps, a lamp on the top, the valve of its breath.
    m.add('trim', lathe([(0.5, 0.0), (0.7, 0.03), (0.72, 0.14), (0.56, 0.2)], 44, 0.012), plate=1)
    m.add('steel', *[placed(box(0.1, 0.14, 0.12, 0.014), at(math.sin(a) * 0.7, 0.1, math.cos(a) * 0.7, ry=math.degrees(a))) for a in (TAU * (i + 0.5) / 8 for i in range(8))])
    m.add('cast', lathe([(0.05, 0), (0.16, 0.02), (0.18, 0.1), (0.18, 0.3), (0.14, 0.34), (0.12, 0.3)], 24, 0.008), m=at(0, 1.28, 0.1) @ at(0, 0.12, -0.05, rx=90))
    m.add('core', lathe([(0.13, 0.28), (0.08, 0.32), (0.004, 0.335)], 22), m=at(0, 1.28, 0.1) @ at(0, 0.12, -0.05, rx=90))
    m.add('steel', box(0.12, 0.2, 0.16, 0.02), m=at(0, 1.24, 0.14))
    for s in (1, -1):
        m.add('rubber', hose([(0.3 * s, 0.22, 0.58), (0.5 * s, 0.06, 0.78), (0.72 * s, -0.12, 0.5), (0.7 * s, -0.2, 0.05)], 0.065, 16))
    grown(m, 'head', 1.1)


def shoulder(m, name, s):
    """A tank that lies across the shoulder; the right one also carries the cannon's mounting."""
    limb = f'pad{name}'
    m.on(limb)
    f = Turned([(1.0, -0.6), (1.04, -0.2), (0.92, 0.28), (0.56, 0.62), (0.08, 0.78)], wide=0.98)
    place = at(0.16 * s, 0, 0, rz=-10 * s)
    cage(m, f, 0.1, 3, 10, place)
    d = 90 if s > 0 else 270
    cover(m, f, [o for _, _, o in tiles([q(d + v) * f.r for v in (-112, -44, 44, 112)], [0.04, 0.9], 0.035, 0.1)], look(kind='panel', k=1.0)['layers'], 'paint', 1, place, 'bolt')
    wave(m, f, 0.2, *((d - 40, d + 40)), 0.04, 0.06, 12, 0.13, place)
    # The tank.
    t = at(0.42 * s, 0.86, 0, rx=90) if s > 0 else at(0.5 * s, 0.6, 0, rx=90)
    if s > 0:
        m.add('trim', lathe([(0.05, -1.0), (0.3, -0.94), (0.42, -0.74), (0.44, -0.5), (0.44, 0.5), (0.42, 0.74), (0.3, 0.94), (0.05, 1.0)], 36, 0.014), m=t, plate=2)
        m.add('gilt', *[placed(ring(0.45, 0.045, 36, 8), t @ at(0, y, 0)) for y in (-0.46, 0.0, 0.46)], plate=2)
        m.add('core', *[placed(box(0.06, 0.34, 0.06, 0.012, 1), t @ at(0.44 * s, y, 0)) for y in (-0.23, 0.23)], plate=2)
        m.add('steel', lathe([(0.08, 0.96), (0.14, 0.98), (0.14, 1.1), (0.07, 1.14), (0.07, 1.22), (0.02, 1.22)], 18, 0.006), m=t, plate=2)
        m.add('brass', hose([(0.42 * s, 0.86, 1.18), (0.5 * s, 0.6, 1.45), (0.62 * s, 0.1, 1.22), (0.5 * s, -0.4, 1.0)], 0.05, 0), plate=2)
    else:
        cover(m, f, [o for _, _, o in tiles([q(d + v) * f.r for v in (-100, 0, 100)], [0.95, 1.5], 0.035, 0.1)], look(kind='line', k=0.9)['layers'], 'paint', 2, place, 'bolt')
        m.add('gilt', sweep([place @ f((q(d + a) * f.r, 0.92, 0.07)) for a in range(-108, 109, 9)], 0.036, 8), plate=2)
    pts = [(-0.6, 0.22), (-0.52, -0.16), (-0.3, -0.3), (0.3, -0.3), (0.52, -0.16), (0.6, 0.22)]
    m.add('under', plate(pts, look(kind='line', k=0.9)['layers'], bend=1.7), m=at(1.02 * s, -0.78, 0, ry=90 * s, rx=11), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'panel', 0.9), 'out': look('paint', 1, 'panel', 0.9), 'edge': look('trim', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.8), 'rear': look('under', 2, 'soft', 0.8)}
    shell(m, f'up{name}', fold(((-0.66, 0.43, 0.45, 0.06, 0), (-1.38, 0.43, 0.43, e, 0)), s), dressed(s, ways), 0.88)
    m.on(f'fore{name}')
    if s > 0:
        # The jar: a belly, a neck, two handles, and a lip that pours.
        f = Turned([(0.44, -1.86), (0.4, -1.72), (0.56, -1.5), (0.8, -1.12), (0.82, -0.8), (0.62, -0.45), (0.46, -0.24)], smooth=5)
        cage(m, f, 0.1, 3, 10)
        cover(m, f, [o for _, _, o in tiles([q(a) * f.r for a in (-30, 30, 90, 150, 210, 270, 330)], [0.34, 1.08], 0.035, 0.08)], look(kind='panel', k=0.92)['layers'], 'paint', 1)
        cover(m, f, [o for _, _, o in tiles([q(a) * f.r for a in (-90, 0, 90, 180, 270)], [1.13, f.long - 0.03], 0.035, 0.08)], look(kind='soft', k=0.85)['layers'], 'trim', 2)
        wave(m, f, 0.52, -180, 180, 0.04, 0.06, 8, 0.1)
        m.add('gilt', lathe([(0.42, -1.92), (0.54, -1.9), (0.56, -1.8), (0.44, -1.74)], 40, 0.012), plate=1)
        for z in (1, -1):
            m.add('gilt', sweep([V((0, -0.42, 0.52 * z)), V((0, -0.36, 0.86 * z)), V((0, -0.72, 1.08 * z)), V((0, -1.1, 0.98 * z)), V((0, -1.3, 0.74 * z))], lambda t: 0.075 - 0.02 * t, 10), plate=1)
        m.add('core', *[placed(lathe([(0.1, 0), (0.08, 0.04), (0.004, 0.06)], 20), f.frame(q(90) * f.r + d * 0.4, 0.82, 0.03) @ X90) for d in (-1, 1)], plate=1)
    else:
        shell(m, f'fore{name}', fold(((-0.4, 0.52, 0.56), (-0.8, 0.66, 0.7), (-1.72, 0.48, 0.5)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.8)}), 0.94)
        m.on(f'fore{name}')
        m.add('gilt', placed(ring(0.54, 0.045, 36, 8), at(0, -1.76, 0)), plate=2)
        m.add('brass', hose([(0.6 * s, -0.4, -0.3), (0.86 * s, -0.7, -0.2), (0.82 * s, -1.3, -0.1), (0.52 * s, -1.7, -0.1)], 0.05, 0))
        m.add('trim', lathe([(0.24, -0.06), (0.24, 0.06), (0.2, 0.1), (0.16, 0.06), (0.02, 0.06)], 30, 0.008), m=at(0.74 * s, -1.0, 0.18, rz=-90 * s), plate=1)
        m.add('gun', box(0.02, 0.15, 0.025, 0.004, 1), m=at(0.82 * s, -0.95, 0.18, rx=30), plate=1)
    hand(m, name, s, 1.0, 0.1)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'panel', 1.0), 'out': look('paint', 2, 'panel', 1.0), 'edge': look('trim', 2, 'soft', 0.85), 'back': look('under', 2, 'line', 0.85), 'rear': look('under', 2, 'soft', 0.85)}
    shell(m, f'thigh{name}', fold(((-0.36, 0.56, 0.6, 0.05, 0), (-0.95, 0.64, 0.68, 0.08, 0.03), (-1.48, 0.48, 0.52, e, 0.06)), s), dressed(s, ways), 0.98)
    # A shin like a pillar, wider at its foot.
    m.on(f'shin{name}')
    f = Turned([(0.86, -1.7), (0.8, -1.5), (0.66, -1.1), (0.6, -0.7), (0.6, -0.46)], deep=1.08)
    c = at(0, 0, -0.04)
    cage(m, f, 0.1, 3, 10, c)
    for i, _, o in tiles([q(a) * f.r for a in (-42, 42, 90, 138, 222, 270, 318)], [0.03, 0.62, f.long - 0.02], 0.035, 0.08):
        cover(m, f, [o], look(kind='panel', k=0.92)['layers'], 'under' if i == 3 else 'paint', 1 if i == 0 else 2, c)
    wave(m, f, 0.6, -40, 40, 0.036, 0.05, 14, 0.1, c)
    m.add('trim', lathe([(0.42, -0.14), (0.42, 0.04), (0.36, 0.1), (0.26, 0.1), (0.24, 0.04), (0.02, 0.04)], 36, 0.012), m=at(0, 0.02, 0.56) @ X90, plate=1)
    m.add('core', lathe([(0.2, 0.03), (0.14, 0.07), (0.004, 0.09)], 26), m=at(0, 0.02, 0.56) @ X90, plate=1)
    m.add('steel', heads(ngon(8, 0.34), 'bolt', r=0.024, h=0.02), m=at(0, 0.02, 0.66), plate=1, small=True)
    # A diver's boot.
    ankle(m, name, K)
    limb = f'foot{name}'
    pts = [(a * j, y, z) for j in (1, -1) for a, y, z in ((0.36, 0.08, 0.2), (0.62, -0.18, 0.15), (0.72, -0.5, 0.1), (0.7, -0.5, 1.0), (0.5, -0.5, 1.36), (0.44, -0.24, 1.26), (0.56, -0.12, 0.8), (0.34, 0.0, 0.62), (0.62, -0.5, -0.8), (0.42, -0.1, -0.6))]
    shell(m, limb, pts, lambda f: None if f['n'].y < -0.6 else look('paint', 1, 'panel' if f['area'] > 0.3 else 'soft', 0.85), 0.9)
    m.on(limb)
    sole_ = [(-0.62, -0.86), (0.62, -0.86), (0.76, 0.1), (0.75, 1.05), (0.5, 1.44), (-0.5, 1.44), (-0.75, 1.05), (-0.76, 0.1)]
    m.add('gilt', placed(plate(sole_, [(0, -0.12), (0, 0.0), (0.02, 0.02)], 0.01, 1), at(0, -0.5, 0, rx=90) @ at(rz=0)), plate=1)
    sole(m, name, shrink(sole_, 0.03))
    guards(m, name, s, K, ('trim', 'under'))


def cannon(m):
    """On its shoulder, by its turning mount: the barrel along +z."""
    m.on('torso')
    m.add('cast', lathe([(0.5, -0.6), (0.5, -0.2), (0.42, -0.08), (0.36, -0.06)], 30, 0.014), m=at(-1.35, 3.25, -0.55))
    m.add('steel', heads(ngon(10, 0.44), 'bolt', r=0.03, h=0.026), m=at(-1.35, 3.07, -0.55, rx=-90), small=True)
    m.on('weapon')
    m.add('steel', lathe([(0.34, -0.1), (0.4, -0.06), (0.4, 0.08), (0.3, 0.14)], 32, 0.012))
    for x in (-0.44, 0.44):
        m.add('gun', hull([(x + d, y, z) for d in (-0.06, 0.06) for y, z in ((0.0, 0.32), (0.0, -0.32), (0.66, 0.2), (0.66, -0.2))], 0.025))
        m.add('steel', placed(lathe([(0.17, -0.06), (0.17, 0.06), (0.11, 0.1), (0.02, 0.1)], 24, 0.01), at(x + (0.1 if x > 0 else -0.1), 0.5, 0, rz=-90 if x > 0 else 90)))
    c = at(0, 0.5, 0)
    b = c @ X90
    m.add('gun', lathe([(0.1, -1.05), (0.3, -1.0), (0.36, -0.86), (0.36, 0.6), (0.28, 0.7), (0.24, 0.72), (0.24, 2.3), (0.3, 2.34), (0.3, 2.66), (0.25, 2.7), (0.19, 2.7), (0.17, 1.9), (0.02, 1.88)], 36, 0.008), m=b)
    f = Turned([(0.42, -0.72), (0.42, 0.5)], smooth=0)
    cover(m, f, [o for _, _, o in tiles([q(a) * 0.42 for a in (-60, 60, 180, 300)], [0.03, 0.58, 1.19], 0.03, 0.06)], look(kind='panel', k=0.8)['layers'], 'paint', 0, b, 'rivet')
    m.add('gilt', *[placed(ring(r, 0.04, 36, 8), b @ at(0, y, 0)) for r, y in ((0.27, 0.86), (0.27, 1.5), (0.27, 2.12), (0.32, 2.4), (0.32, 2.6))])
    m.add('core', *[lathe([(0.25, y - 0.05), (0.262, y - 0.03), (0.262, y + 0.03), (0.25, y + 0.05)], 32) for y in (1.05, 1.18, 1.31)], m=b)
    m.add('burnt', placed(ring(0.245, 0.05, 36, 8), b @ at(0, 2.7, 0)))
    m.add('dark', lathe([(0.18, 1.9), (0.02, 1.91)], 24), m=b)
    # The water it throws comes from its back.
    m.add('rubber', hose([(0.18, 0.5, -1.02), (0.3, 0.45, -1.35), (0.5, -0.1, -1.3), (0.62, -0.7, -0.9)], 0.09, 16))
    m.add('trim', lathe([(0.04, 0), (0.15, 0.04), (0.17, 0.14), (0.17, 0.72), (0.13, 0.82), (0.04, 0.86)], 24, 0.01), m=at(0, 0.98, -0.62) @ X90)
    m.add('steel', *[placed(box(0.1, 0.2, 0.1, 0.014), at(0, 0.88, z)) for z in (-0.42, 0.0)])
    m.info['weapon'] = {'kind': 'cannon', 'face': (0, 0.5, 2.7), 'goes': (0, 0, 1), 'shot': 'shell'}
