"""Libra, the scales: slate and old gold, a knight's helmet with a pointer over it, a pan on each shoulder, a balance through its
waist, round feet, a long sword and a round shield."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)

from body import SIDES, X90, Turned, ankle, arm_bones, backpack, belly, blade, cage, cover, dressed, flip, fold, grown, hand, hips, leg_bones, limbs, look, louvre, lying, marks, nape, pipe, reactor, shell, shield, sockets, spine, sword, tiles
from kit import V, TAU, Mech, along, at, bolt, box, facing, heads, hub, lathe, merge, ngon, plate, placed, raised, rect, ring, slab, spots, sweep

K = 0.84
q = math.radians


def build():
    m = Mech(limbs(shoulder=(2.05, 2.3, -0.05), hip=0.94, neck=(0, 2.86, 0.12), grip=0.62))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    m.on('weapon')
    sword(m, 3.9, 0.36, 0.12, 0.72, 0.42, [(-0.7, -0.05), (-0.62, -0.13), (-0.12, -0.12), (0, -0.2), (0.12, -0.12), (0.62, -0.13), (0.7, -0.05), (0.62, 0.05), (0.14, 0.08), (0, 0.4), (-0.14, 0.08), (-0.62, 0.05)], taper=0.7)
    # A small pan at each end of its guard.
    for y in (-0.66, 0.66):
        m.add('gilt', lathe([(0.02, -0.12), (0.11, -0.05), (0.13, 0.0), (0.11, 0.0), (0.02, -0.06)], 20, 0.004), m=at(0, y, 0.52) @ X90)
    place = shield(m, 'L', 1, ngon(24, 0.98), materials=('paint', 'under', 'gilt'), bend=2.4, y=-0.92)
    cross = [(-0.5, 0.04), (-0.04, 0.09), (0, 0.5), (0.04, 0.09), (0.5, 0.04), (0.5, -0.02), (0.05, 0.0), (0.05, -0.5), (0.18, -0.58), (-0.18, -0.58), (-0.05, -0.5), (-0.05, 0.0), (-0.5, -0.02)]
    m.add('gilt', plate(cross, slab(0.05, 0.015), bend=2.4), m=place @ at(0, 0.0, 0.19), plate=1)
    marks(m, ('torso', 0, (0, 2.2, -4), (0, 0, 1), (0, 1, 0), 'name', 0.7), ('foreR', 1, (0.0, -1.0, 3), (0, 0, -1), (0, 1, 0), 'warning', 0.34), pads=0, chest=(0.95, 2.35, 0.36))
    return m


def trunk(m):
    hips(m, K, 0.9)
    m.on('pelvis')
    for z, turn in ((0.56, 0), (-0.54, 180)):
        front = [(-0.3, 0.3), (0.3, 0.3), (0.38, -0.1), (0.3, -0.95), (0, -1.15), (-0.3, -0.95), (-0.38, -0.1)]
        place = at(0, -0.06, z, rx=5 if z > 0 else -5, ry=turn)
        m.add('trim', plate(front, look(kind='panel', k=0.9)['layers'], ridge=0.06), m=place, plate=1)
        m.add('gilt', plate([(-0.03, -0.75), (0.03, -0.75), (0.05, -0.1), (0.16, 0.02), (-0.16, 0.02), (-0.05, -0.1)], slab(0.05, 0.012)), m=place @ at(0, 0, 0.06), plate=1)
    for _, s in SIDES:
        skirt = flip([(-0.34, 0.36), (0.3, 0.36), (0.36, -0.05), (0.26, -0.7), (-0.3, -0.62), (-0.36, -0.05)], s)
        for z, turn in ((0.46, 38), (-0.46, 142)):
            place = at(0.86 * s, -0.08, z, ry=turn * s, rx=5)
            m.add('paint', plate(skirt, look(kind='double', k=0.9)['layers']), m=place, plate=2)
            m.add('gilt', heads(spots(skirt, 0.1, 0.5), 'rivet', r=0.02), m=place, plate=2, small=True)
    # The balance: a beam through the belt, its pointer in front, a weight on chains at each end.
    m.add('gilt', lathe([(0.03, -1.86), (0.09, -1.84), (0.1, -1.72), (0.065, -1.68), (0.1, -0.5), (0.13, -0.3), (0.13, 0.3), (0.1, 0.5), (0.065, 1.68), (0.1, 1.72), (0.09, 1.84), (0.03, 1.86)], 20, 0.008), m=at(0, 0.36, 0.78, rz=90))
    m.add('steel', lathe([(0.24, -0.1), (0.26, 0.06), (0.2, 0.12), (0.02, 0.12)], 28, 0.01), m=at(0, 0.36, 0.8) @ X90)
    m.add('steel', heads(ngon(6, 0.17), 'bolt', r=0.026, h=0.02), m=at(0, 0.36, 0.92), small=True)
    for _, s in SIDES:
        x = 1.76 * s
        for k in range(4):
            m.add('steel', placed(ring(0.05, 0.016, 12, 6), at(x, 0.24 - k * 0.075, 0.78, rx=90, ry=90 * (k % 2))), small=True)
        m.add('gilt', lathe([(0.03, -0.62), (0.2, -0.58), (0.26, -0.44), (0.26, -0.18), (0.16, -0.06), (0.06, 0.0)], 26, 0.012), m=at(x, 0.0, 0.78))
        m.add('steel', placed(ring(0.262, 0.016, 28, 6), at(x, -0.3, 0.78)))
    spine(m, K, wide=(0.6, 0.86, 1.4, 1.35), deep=(0.48, 0.6, 0.72, 0.6))
    belly(m, ((0.5, 0.4, 0.32, 0.66, 10), (0.78, 0.42, 0.32, 0.72, 8)), bend=0.8)
    sockets(m, K)
    # The chest comes down to a point: the fulcrum.
    core = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.06, 0.98, 0.92), (0.4, 1.0, 0.72), (0.2, 1.5, 1.24), (0.8, 1.5, 0.94), (0.36, 2.34, 1.32), (1.2, 2.3, 1.02), (1.52, 2.42, 0.55), (0.4, 2.74, 1.0), (1.35, 2.74, 0.5), (0.5, 1.05, 0.2), (1.45, 2.4, 0.1), (1.3, 2.74, 0.0))]
    shell(m, 'torso', core, lambda f: None if f['n'].z < -0.2 or f['n'].y > 0.8 else look('paint', 1 if f['n'].z > 0.8 else 2, 'panel' if f['area'] > 0.4 else 'soft', 0.95, 0.16), 0.95)
    m.on('torso')
    wedge_ = [(0, -0.82), (0.52, 0.5), (0.3, 0.62), (-0.3, 0.62), (-0.52, 0.5)]
    m.add('gilt', plate(wedge_, raised(0.16, 0.04, 0.08, 0.05)), m=at(0, 1.98, 1.32, rx=-6), plate=1)
    m.add('steel', heads(spots(wedge_, 0.06, 0.4), 'bolt', r=0.024, h=0.02), m=at(0, 1.98, 1.32, rx=-6), plate=1, small=True)
    reactor(m, at(0, 2.18, 1.42, rx=-6), 0.3, (0, 90))
    for _, s in SIDES:
        louvre(m, at(1.28 * s, 1.45, 0.05, ry=90 * s, rx=32), 0.8, 0.6, 6)
        m.add('paint', plate(rect(0.9, 0.36), look(kind='line', k=0.8)['layers']), m=at(1.0 * s, 2.82, 0.1, rx=-90, ry=0), plate=2)
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.6, 1.0, -0.7), (0.9, 1.6, -1.0), (1.05, 2.4, -1.05), (0.8, 2.72, -0.85), (0.9, 1.5, -0.4), (1.1, 2.4, -0.4))]
    backpack(m, pts, 0.85, 'paint', 1, (0.7, 0.72))
    m.info['vents'] = [pipe(m, (0.98 * s, 1.85, -0.9), (0.62 * s, 0.5, -0.62), 0.85, 0.14) for _, s in SIDES]
    nape(m, 0.34, 6, 0.34)


def head(m):
    m.on('head')
    f = Turned([(0.42, 0.0), (0.5, 0.2), (0.54, 0.6), (0.48, 0.95), (0.3, 1.2), (0.03, 1.3)], wide=0.94, deep=1.08)
    m.add('gun', f.core(0.05, 36))
    look_ = look(kind='soft', k=0.62)['layers']
    r = f.r
    # A helmet of plates, open in a cross before the face.
    sides = [[(q(a) * r, y) for a, y in pts] for pts in (((14, 0.02), (64, 0.04), (66, 0.62), (52, 0.66), (12, 0.6)), ((66, 0.04), (120, 0.04), (120, 0.62), (68, 0.62)))]
    top = [(q(a) * r, y) for a, y in ((5, 0.92), (52, 0.88), (120, 0.78), (120, 1.22), (5, 1.3))]
    back = [(q(a) * r, y) for a, y in ((122, 0.04), (178, 0.04), (178, 1.22), (122, 1.22))]
    for s in (1, -1):
        for pts, mat in ((sides[0], 'paint'), (sides[1], 'paint'), (top, 'paint'), (back, 'under')):
            cover(m, f, [[(x * s, y) for x, y in pts]], look_, mat, 1, None, 'rivet', 0.045, 0.4, {'r': 0.014}, 0.01, (0.1, 0.1))
    m.add('gilt', *[sweep([f((q(a) * r, 0.9 - 0.0012 * abs(a), 0.05)) for a in range(-120, 121, 8)], 0.03, 8)], plate=1)
    # The light behind it: a bar for the eyes and one for the breath.
    m.add('eye', kit.placed(plate([(-0.36, -0.045), (0.36, -0.045), (0.4, 0.05), (-0.4, 0.05)], slab(0.03, 0.01), bend=0.55), at(0, 0.74, 0.535)))
    m.add('eye', plate([(-0.035, -0.3), (0.035, -0.3), (0.05, 0.2), (-0.05, 0.2)], slab(0.03, 0.01)), m=at(0, 0.42, 0.52, rx=-3))
    m.add('gun', *[placed(box(0.16, 0.022, 0.05, 0.006, 1), at(0, y, 0.54)) for y in (0.2, 0.3, 0.4, 0.5)])
    m.add('paint', plate([(-0.2, -0.1), (0.2, -0.1), (0.26, 0.08), (0.14, 0.16), (-0.14, 0.16), (-0.26, 0.08)], raised(0.08, 0.02, 0.04, 0.025), bend=0.5), m=at(0, 0.1, 0.5), plate=1)
    for _, s in SIDES:
        h = hub(0.2, 0.08, 6)
        m.add('gilt', merge(h['disc'], h['bolts']), m=at(0.5 * s, 0.6, 0.0, ry=0 if s > 0 else 180))
        m.add('cast', h['cap'], m=at(0.5 * s, 0.6, 0.0, ry=0 if s > 0 else 180))
    # The pointer, and the scale it points on.
    m.add('gilt', blade([(-0.1, 0), (0.1, 0), (0.075, 0.5), (0.13, 0.62), (0.05, 0.78), (0.0, 1.5), (-0.05, 0.78), (-0.13, 0.62), (-0.075, 0.5)], 0.1, 0.05), m=at(0, 1.12, 0.3, rx=-10))
    m.add('steel', box(0.26, 0.2, 0.3, 0.03), m=at(0, 1.18, 0.24, rx=-10))
    arc = [(0.86 * math.sin(q(a)), 1.02 + 0.86 * math.cos(q(a)), -0.02) for a in range(-78, 79, 6)]
    m.add('gilt', sweep([V(p) for p in arc], 0.04, 10))
    for a in range(-72, 73, 12):
        long = 0.2 if a % 36 == 0 else 0.11
        m.add('steel', placed(box(0.03, long, 0.05, 0.006, 1), at(0, 1.02, -0.02) @ at(rz=-a) @ at(0, 0.86 + long / 2, 0)))
    m.add('gun', *[lying(0.03, (0.42 * k, 1.0, -0.05), (0.8 * k, 1.2, -0.03), 12, 0.004) for k in (1, -1)])
    grown(m, 'head', 1.12)


def shoulder(m, name, s):
    """A pan: a dish that hangs from a hook over the shoulder, armor under it."""
    limb = f'pad{name}'
    m.on(limb)
    place = at(0.14 * s, 0.0, 0)
    f = Turned([(0.92, -0.72), (1.0, -0.4), (0.98, 0.0), (0.8, 0.32)], wide=0.98)
    cage(m, f, 0.1, 2, 8, place)
    xs = [q((90 if s > 0 else 270) + v) * f.r for v in (-108, -54, 0, 54, 108)]
    cover(m, f, [o for _, _, o in tiles(xs, [0.0, f.long * 0.98], 0.035, 0.12)], look(kind='panel', k=0.92)['layers'], 'paint', 1, place, 'bolt')
    dish = Turned([(0.4, 0.3), (0.9, 0.42), (1.22, 0.66), (1.32, 0.86)], smooth=5)
    out = Turned([(1.32, 0.86), (1.26, 0.88), (0.84, 0.56), (0.35, 0.48)], smooth=4)
    m.add('gilt', lathe([(p.x, p.y) for p in dish.way] + [(p.x, p.y) for p in out.way], 48), m=place, plate=2)
    m.add('steel', placed(ring(1.31, 0.05, 56, 10), at(0, 0.87, 0)), m=place, plate=2)
    m.add('steel', heads(ngon(16, 1.05), 'rivet', r=0.03), m=place @ at(0, 0.7, 0, rx=-90) @ at(0, 0, 0.0), plate=2, small=True)
    m.add('trim', lathe([(0.5, 0.42), (0.5, 0.56), (0.42, 0.62), (0.2, 0.62), (0.16, 0.7), (0.02, 0.72)], 32, 0.012), m=place, plate=2)
    # Its three chains, and the hook they come together in.
    for i in range(3):
        a = TAU * i / 3 + (0.5 if s > 0 else 0.0)
        foot, head_ = V((1.27 * math.sin(a), 0.92, 1.27 * math.cos(a))), V((0.04 * math.sin(a), 1.86, 0.04 * math.cos(a)))
        way = along(foot, head_)
        n = 12
        d = (head_ - foot).length / n
        m.add('steel', *[placed(ring(d * 0.5, 0.017, 10, 5), place @ way @ at(0, d * (k + 0.5), 0, rx=90, ry=0) @ at(ry=0) if k % 2 == 0 else place @ way @ at(0, d * (k + 0.5), 0, rz=90)) for k in range(n)], plate=2, small=True)
        m.add('steel', placed(bolt(0.045, 0.04), place @ facing(foot, (math.sin(a), 0.3, math.cos(a)))), plate=2)
    m.add('gilt', lathe([(0.02, 1.8), (0.08, 1.82), (0.1, 1.9), (0.06, 1.98), (0.12, 2.05), (0.03, 2.2), (0.004, 2.3)], 20, 0.006), m=place, plate=2)
    # What hangs under the pad.
    pts = [(-0.56, 0.24), (-0.5, -0.12), (-0.3, -0.26), (0.3, -0.26), (0.5, -0.12), (0.56, 0.24)]
    m.add('under', plate(pts, look(kind='line', k=0.8)['layers'], bend=1.6), m=at(1.0 * s, -0.86, 0, ry=90 * s, rx=12), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    e = m.limbs[f'fore{name}'][1][0]
    ways = {'front': look('paint', 1, 'double', 0.8), 'out': look('paint', 1, 'panel', 0.8), 'edge': look('paint', 2, 'soft', 0.7), 'back': look('under', 2, 'line', 0.7), 'rear': look('under', 2, 'soft', 0.7)}
    shell(m, f'up{name}', fold(((-0.62, 0.36, 0.38, 0.06, 0), (-1.38, 0.38, 0.38, e, 0)), s), dressed(s, ways), 0.8)
    f = Turned([(0.4, -1.78), (0.5, -1.62), (0.52, -1.2), (0.64, -0.7), (0.66, -0.42)], deep=1.05)
    m.on(f'fore{name}')
    cage(m, f, 0.09, 3, 8)
    xs = [q(a) * f.r for a in (-45, 45, 135, 225, 315)]
    cover(m, f, [o for _, _, o in tiles(xs, [0.2, f.long - 0.05], 0.035, 0.1)], look(kind='panel', k=0.85)['layers'], 'paint', 1, None, 'rivet')
    m.add('gilt', placed(ring(0.53, 0.05, 40, 10), at(0, -1.66, 0)), placed(ring(0.7, 0.045, 40, 10), at(0, -0.4, 0)), plate=2)
    hand(m, name, s, 0.86, 0.13 if s < 0 else 0.1)


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'double', 0.88), 'out': look('paint', 2, 'panel', 0.88), 'edge': look('paint', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.75), 'rear': look('under', 2, 'soft', 0.75)}
    shell(m, f'thigh{name}', fold(((-0.36, 0.5, 0.52, 0.04, 0), (-1.0, 0.54, 0.56, 0.06, 0.02), (-1.48, 0.42, 0.46, e, 0.06)), s), dressed(s, ways), 0.9)
    # The shin widens to the foot like a bell.
    f = Turned([(0.82, -1.62), (0.7, -1.42), (0.56, -1.0), (0.5, -0.6), (0.5, -0.46)], deep=1.06)
    m.on(f'shin{name}')
    cage(m, f, 0.09, 3, 8, at(0, 0, -0.04))
    xs = [q(a) * f.r for a in (-38, 38, 90, 142, 218, 270, 322)]
    for i, _, o in tiles(xs, [0.03, f.long - 0.02], 0.035, 0.08):
        cover(m, f, [o], look(kind='double' if i == 0 else 'line', k=0.85)['layers'], 'paint' if i != 3 else 'under', 1 if i == 0 else 2, at(0, 0, -0.04), 'rivet')
    m.add('gilt', placed(ring(0.84, 0.05, 48, 10), at(0, -1.62, -0.04)), plate=2)
    # A round knee, with a dial on it.
    m.add('paint' if s < 0 else 'mark', lathe([(0.4, -0.12), (0.42, 0.04), (0.36, 0.1), (0.28, 0.1), (0.26, 0.05), (0.02, 0.05)], 36, 0.012), m=at(0, 0.03, 0.5) @ X90, plate=1)
    m.add('gilt', lathe([(0.13, 0.02), (0.13, 0.1), (0.09, 0.14), (0.02, 0.14)], 20, 0.008), blade([(-0.03, 0), (0.03, 0), (0, 0.24)], 0.03, 0.02) and placed(box(0.04, 0.24, 0.03, 0.008, 1), at(rx=-90) @ at(0, 0.12, 0.09)), m=at(0, 0.03, 0.5) @ X90, plate=1)
    m.add('steel', heads(ngon(12, 0.33), 'socket', r=0.018, h=0.014), m=at(0, 0.03, 0.6), plate=1, small=True)
    # A round foot, like the base of a pair of scales.
    ankle(m, name, 0.86)
    m.on(f'foot{name}')
    c = at(0, 0, 0.16)
    base = Turned([(0.98, -0.62), (0.98, -0.44), (0.8, -0.26), (0.46, -0.08)], smooth=4)
    m.add('gun', base.core(0.05, 40), m=c)
    cover(m, base, [o for _, _, o in tiles([q(a) * base.r for a in (-36, 36, 108, 180, 252, 324)], [0.04, base.long - 0.02], 0.03, 0.06)], look(kind='panel', k=0.75)['layers'], 'paint', 1, c, 'rivet')
    m.add('gilt', placed(ring(1.0, 0.05, 56, 10), at(0, -0.55, 0)), m=c, plate=1)
    m.add('rubber', lathe([(0.94, -0.7), (0.97, -0.69), (0.97, -0.6), (0.9, -0.6)], 44), m=c)
