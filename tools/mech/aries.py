"""Aries, the ram: cream paint, a mantle of cast wool, coiled horns, hooves, and a battering ram that it runs at things with."""

import math

import kit  # noqa: I001 (mathutils is only there once bpy is)


from body import SIDES, X90, Turned, arm_bones, backpack, belly, cover, cage, dressed, flanks, flip, fold, haft, hand, hips, hoof, horn, leg_bones, lens, limbs, look, louvre, lying, marks, nape, outer, pipe, reactor, shell, sockets, spine, tiles, wool, grown
from kit import V, TAU, Mech, along, at, bevel, bolt, box, facing, heads, hose, hull, lathe, ngon, octa, panel, placed, plate, raised, rect, ring, shrink, skin, slab, spots, sweep

K = 0.88


def build():
    m = Mech(limbs(shoulder=(2.12, 2.2, -0.1), hip=1.0, neck=(0, 2.78, 0.62), grip=0.64))
    trunk(m)
    head(m)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        leg(m, name, s)
    ram(m)
    marks(m, ('weapon', 0, (3, 0, 3.0), (-1, 0, 0), (0, 0, 1), 'name', 0.7), ('weapon', 0, (-3, 0, 3.0), (1, 0, 0), (0, 0, 1), 'name', 0.7),
          ('torso', 0, (0, 2.6, -4), (0, 0, 1), (0, 1, 0), 'name', 0.7), ('foreL', 1, (0.0, -1.0, 3), (0, 0, -1), (0, 1, 0), 'warning', 0.36), chest=(0.72, 1.95, 0.42))
    return m


def trunk(m):
    hips(m, K, 0.92)
    # An apron with a keel, and slabs on the hips.
    m.on('pelvis')
    front = [(-0.42, 0.34), (0.42, 0.34), (0.5, 0.0), (0.24, -0.86), (0, -1.02), (-0.24, -0.86), (-0.5, 0.0)]
    for z, turn, mat in ((0.62, 0, 'mark'), (-0.58, 180, 'paint')):
        place = at(0, -0.1, z, rx=6 if z > 0 else -6, ry=turn)
        m.add(mat, plate(front, raised(0.14, 0.035, 0.08, 0.05), ridge=0.12), m=place, plate=1)
        m.add('steel', heads(spots(front, 0.06, 0.4), 'rivet', ridge=0.12, r=0.022), m=place, plate=1, small=True)
    for _, s in SIDES:
        skirt = flip([(-0.36, 0.38), (0.34, 0.38), (0.42, 0.05), (0.22, -0.66), (-0.24, -0.6), (-0.42, -0.1)], s)
        for z, turn in ((0.5, 40), (-0.5, 140)):
            place = at(0.92 * s, -0.1, z, ry=turn * s, rx=6)
            m.add('paint', plate(skirt, panel(0.13, 0.032, 0.08, 0.04)), m=place, plate=2)
            m.add('steel', heads(spots(skirt, 0.06, 0.5), 'bolt', r=0.02, h=0.018), m=place, plate=2, small=True)
    spine(m, K, wide=(0.68, 1.15, 1.42, 1.2), deep=(0.52, 0.74, 0.78, 0.6))
    belly(m, ((0.5, 0.46, 0.34, 0.76, 16), (0.8, 0.54, 0.36, 0.88, 14), (1.1, 0.6, 0.36, 0.98, 12)))
    flanks(m, ((0.66, 0.84, 0.54, 0.34, 0.36), (1.0, 1.04, 0.62, 0.36, 0.38), (1.36, 1.24, 0.66, 0.38, 0.42)))
    sockets(m, K)
    # A chest like a ram's: two plates that meet in a keel.
    for _, s in SIDES:
        x = lambda v: v * s
        pts = [(x(0.05), 1.3, 1.16), (x(1.0), 1.28, 0.98), (x(1.38), 1.5, 0.6), (x(0.05), 1.62, 1.62), (x(0.98), 1.66, 1.34), (x(1.52), 1.8, 0.8), (x(0.05), 2.3, 1.56), (x(0.98), 2.38, 1.26), (x(1.5), 2.36, 0.76), (x(0.05), 2.62, 1.14), (x(0.9), 2.62, 0.9), (x(1.3), 2.6, 0.5), (x(0.05), 1.5, 0.5), (x(1.4), 1.6, 0.3), (x(1.3), 2.5, 0.3)]
        shell(m, 'torso', pts, lambda f, s=s: None if f['n'].z < -0.3 or f['n'].x * s < -0.6 else look('paint' if f['n'].y > -0.35 else 'under', 1 if f['n'].z > 0.7 else 2, 'panel' if f['area'] > 0.3 else 'soft', 0.95, 0.16), 0.95)
        m.on('torso')
        louvre(m, at(1.52 * s, 1.3, -0.15, ry=90 * s, rx=17), 0.85, 0.66, 6)
    reactor(m, at(0, 1.98, 1.62, rx=-2), 0.36)
    # The mantle: rows of cast curls from one shoulder to the other, thick round the neck.
    f = Turned([(1.5, 2.28), (1.42, 2.62), (1.12, 2.95), (0.72, 3.16), (0.42, 3.22)], wide=1.18, deep=0.98)
    m.on('torso')
    m.add('gun', f.core(0.06, 36))
    wool(m, f, ((0.16, 32, 328, 22), (0.42, 26, 334, 21), (0.7, 0, 360, 20), (0.98, 0, 360, 16), (1.24, 0, 360, 12)), 0.262, spare=lambda deg, y: y < 0.3 and (75 < deg < 105 or 255 < deg < 285))
    engine(m)
    nape(m, 0.36, 34, 0.42)


def engine(m):
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.75, 0.95, -0.8), (0.95, 1.2, -1.15), (1.05, 2.1, -1.35), (0.85, 2.7, -1.15), (0.6, 1.2, -1.3), (0.7, 2.2, -1.6), (0.55, 2.62, -1.42), (1.1, 1.3, -0.6), (1.1, 2.4, -0.6))]
    backpack(m, pts, 0.85)
    m.info['vents'] = [pipe(m, (0.86 * s, 1.9, -1.32), (0.5 * s, 0.75, -0.62), 1.15, 0.15, ((0.4 * s, 1.5, -1.3), (0.62 * s, 1.55, -1.55), (0.78 * s, 1.72, -1.5))) for _, s in SIDES]
    for _, s in SIDES:
        m.add('rubber', hose([(1.0 * s, 1.3, -0.9), (1.26 * s, 1.45, -1.0), (1.36 * s, 1.85, -0.92), (1.24 * s, 2.15, -0.75)], 0.07, 12))
    m.add('gun', lathe([(0.045, 0), (0.045, 0.08), (0.022, 0.12), (0.01, 0.2), (0.005, 1.3), (0.001, 1.32)], 10), m=at(0.4, 2.6, -1.2, rx=-24, rz=-4))


def head(m):
    m.on('head')
    # A long face: the brow flat, to butt with, the nose arched.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.5, 0.88, 0.05), (0.46, 1.0, 0.42), (0.52, 0.62, 0.5), (0.4, 0.12, 0.1), (0.42, 0.14, 0.62), (0.26, 0.72, 0.98), (0.27, 0.42, 1.36), (0.25, 0.1, 1.52), (0.24, -0.1, 1.44), (0.3, -0.12, 0.8), (0.46, 0.4, -0.12))]
    shell(m, 'head', pts, lambda f: None if f['n'].z < -0.6 or f['n'].y < -0.6 else look('under' if f['n'].z > 0.9 and f['c'].z > 1.3 else 'paint', 1, 'line' if f['area'] > 0.25 else 'soft', 0.62), 0.7)
    # The plate it strikes with: thick, scarred, between the horns.
    front = [(-0.36, 0.36), (0.36, 0.36), (0.42, 0.1), (0.2, -0.42), (0.13, -0.62), (-0.13, -0.62), (-0.2, -0.42), (-0.42, 0.1)]
    m.add('gilt', plate(front, raised(0.14, 0.03, 0.055, 0.045), ridge=0.05), m=at(0, 0.88, 0.76, rx=-30), plate=1)
    m.add('steel', heads(spots(front, 0.055, 0.34), 'bolt', ridge=0.05, r=0.02, h=0.018), m=at(0, 0.88, 0.76, rx=-30), plate=1, small=True)
    for _, s in SIDES:
        eye = facing((0.475 * s, 0.46, 0.79), (0.78 * s, 0.1, 0.55), (0.1 * s, 1, 0))
        lens(m, eye, flip([(-0.17, -0.05), (0.13, -0.075), (0.2, 0.045), (-0.15, 0.06)], s), (flip([(-0.22, -0.03), (0.22, -0.04), (0.25, 0.03), (0.17, 0.09), (-0.18, 0.08)], s), 0.14, 'paint'))
        m.add('dark', lathe([(0.05, 0), (0.05, 0.03)], 14), m=facing((0.13 * s, 0.1, 1.5), (0.5 * s, 0.1, 0.8)) @ X90)
        m.add('rubber', hose([(0.42 * s, 0.12, 0.05), (0.55 * s, -0.04, 0.25), (0.46 * s, -0.16, 0.55), (0.3 * s, -0.2, 0.78)], 0.034, 20))
        # The horn: a coil and a quarter, out and forwards, ribbed all along.
        way = [(0.22 * s, 0.72, 0.16)]
        for i in range(12):
            t = i / 11
            a, r = math.radians(-2 + 373 * t), 0.64 - 0.34 * t
            way.append(((0.4 + 0.3 * t + 0.42 * t * t) * s, 0.44 + r * math.cos(a), -0.04 - r * math.sin(a)))
        m.add('horn', horn(way, 0.29, 1.0, 190, 0.075, 18, 12, 0.02, 0.6))
        m.add('steel', lathe([(0.36, -0.16), (0.38, 0.0), (0.33, 0.07), (0.28, 0.09)], 30, 0.012), m=along(V(way[0]).lerp(V(way[1]), 0.8), way[1]))
        m.add('steel', *[placed(bolt(0.024, 0.02), at(0.35 * math.sin(a), 0.03, 0.35 * math.cos(a)) @ at(rx=-90)) for a in (TAU * i / 9 for i in range(9))], m=along(V(way[0]).lerp(V(way[1]), 0.8), way[1]), small=True)
        # The ear, under it.
        m.add('under', plate(flip([(0, -0.1), (0.34, -0.06), (0.52, 0.04), (0.32, 0.12), (0, 0.1)], s), slab(0.05, 0.015), bend=0.8 * s), m=at(0.5 * s, 0.5, 0.18, ry=30 * s, rz=-18 * s), plate=2)
    m.add('under', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.38, 0.02, 0.2), (0.34, -0.18, 0.28), (0.24, -0.14, 1.34), (0.2, -0.3, 1.18), (0.26, -0.3, 0.5))], 0.022), plate=1)
    # Wool on its crown and down its nape.
    f = Turned([(0.62, 0.35), (0.58, 0.72), (0.42, 1.0), (0.16, 1.14)], wide=0.92, deep=0.85)
    m.add('gun', f.core(0.05, 28), m=at(0, 0.02, -0.02))
    wool(m, f, ((0.12, 128, 232, 5), (0.36, 122, 238, 6), (0.6, 60, 300, 8), (0.84, 0, 360, 6)), 0.17, at(0, 0.02, -0.02), seed=4)
    grown(m, 'head', 1.12)


def shoulder(m, name, s):
    x = lambda v: v * s
    limb = f'pad{name}'
    if s < 0:
        # The one it butts with: a ram's coil on a block of armor.
        pts = [(x(a), y, z) for z in (1, -1) for a, y, z in ((-0.25, 0.86, 0.55 * z), (0.55, 0.92, 0.62 * z), (1.0, 0.5, 0.74 * z), (1.12, -0.25, 0.7 * z), (0.98, -0.66, 0.52 * z), (-0.25, 0.42, 0.88 * z), (0.62, 0.48, 0.94 * z), (0.72, -0.4, 0.84 * z), (-0.15, -0.1, 0.84 * z))]
        faces = shell(m, limb, pts, lambda f: None if f['n'].x * s < -0.5 or f['n'].y < -0.6 else look('paint', 2 if f['n'].y > 0.6 else 1, 'panel', 0.95, 0.17), 0.95)
        side = outer(faces, (s, 0, 0))
        way = [((0.42 - 0.34 * t) * math.cos(a), (0.42 - 0.34 * t) * math.sin(a), 0.16 + 0.16 * t) for t, a in ((i / 26, i / 26 * 1.7 * TAU + 0.5) for i in range(27))]
        m.add('gilt', sweep([V(p) for p in way], lambda t: 0.115 * (1 - 0.62 * t) * (1 + 0.06 * math.sin(t * 120)), 12), m=side['m'] @ at(0, -0.02, 0), plate=2)
        m.add('steel', heads(ngon(10, 0.6), 'bolt', r=0.026, h=0.022), m=side['m'] @ at(0, 0, 0.07), plate=1, small=True)
    else:
        f = Turned([(1.0, -0.62), (1.04, -0.2), (0.94, 0.3), (0.62, 0.72), (0.12, 0.92)], wide=0.98, deep=1.0)
        place = at(x(0.12), 0, 0)
        m.on(limb)
        cage(m, f, 0.11, 3, 10, place)
        q = math.radians
        cover(m, f, [o for _, _, o in tiles([q(a) * f.r for a in (-22, 34, 90, 146, 202)], [0.04, 0.62, 1.12], 0.035, 0.09)], look(k=0.95)['layers'], 'paint', 1, place)
        cover(m, f, [o for _, _, o in tiles([q(a) * f.r for a in (-40, 47, 133, 220)], [1.12, 1.68], 0.035, 0.09)], look(kind='line', k=0.9)['layers'], 'paint', 2, place)
        m.add('gilt', sweep([f((q(a) * f.r, 1.1, 0.09)) for a in range(-36, 218, 8)], 0.034, 8), m=place, plate=2)
        m.add('mark', lathe([(0.24, 0), (0.24, 0.05), (0.18, 0.09), (0.02, 0.09)], 24, 0.01), m=place @ at(0, 0.88, 0), plate=2)
    # What hangs under it.
    pts = [(-0.62, 0.22), (-0.56, -0.14), (-0.34, -0.26), (0.34, -0.26), (0.56, -0.14), (0.62, 0.22)]
    for i, (y, out) in enumerate(((-0.72, 1.0), (-1.02, 0.92))):
        m.add('under' if i else 'paint', plate(pts, look(kind='line', k=0.8)['layers'], bend=1.7), m=at(x(out), y, 0, ry=90 * s, rx=10 + 4 * i), plate=1)


def arm(m, name, s):
    arm_bones(m, name, s, K)
    ways = {'front': look('paint', 1, 'panel', 0.8), 'out': look('paint', 1, 'line', 0.8), 'edge': look('paint', 2, 'soft', 0.7), 'back': look('under', 2, 'line', 0.7), 'rear': look('under', 2, 'soft', 0.7)}
    e = m.limbs[f'fore{name}'][1][0] * s
    shell(m, f'up{name}', fold(((-0.6, 0.4, 0.4, 0.06, 0), (-1.0, 0.43, 0.44, 0.14, 0), (-1.38, 0.38, 0.38, e, 0)), s), dressed(s, ways), 0.8)
    shell(m, f'fore{name}', fold(((-0.4, 0.48, 0.5), (-0.95, 0.6, 0.64), (-1.72, 0.44, 0.46)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.7)}), 0.85)
    hand(m, name, s, 0.88, 0.15 if s < 0 else 0.1)
    m.on(f'fore{name}')
    if s < 0:
        # Bronze bands.
        for y in (-0.62, -1.56):
            m.add('gilt', lathe([(0.66, y - 0.06), (0.7, y - 0.04), (0.7, y + 0.04), (0.66, y + 0.06)], 8, 0.012), m=at(0, 0, 0, ry=22.5) if y > -1 else at(0, -1.56 + 1.56 * 0.8, 0, ry=22.5, s=0.8), plate=2)
    else:
        # The arm it braces with: a plate from the elbow past the hand.
        out = [(-0.42, 0.5), (0.42, 0.5), (0.62, 0.1), (0.6, -0.9), (0.36, -1.55), (0, -1.75), (-0.36, -1.55), (-0.6, -0.9), (-0.62, 0.1)]
        place = at(x_(0.78, s), -0.72, 0.05, ry=90 * s)
        m.add('paint', plate(out, raised(0.16, 0.04, 0.12, 0.05), bend=1.6), m=place, plate=1)
        m.add('steel', heads(spots(out, 0.07, 0.4), 'bolt', bend=1.6, r=0.028, h=0.024), m=place, plate=1, small=True)
        m.add('mark', plate(shrink(out, 0.3), slab(0.1, 0.014), bend=1.6), m=place @ at(0, 0, 0.07), plate=1)
        m.add('steel', *[placed(box(0.3, 0.16, 0.3, 0.03), at(x_(0.62, s), y, 0)) for y in (-0.5, -1.3)])


def x_(v, s):
    return v * s


def leg(m, name, s):
    leg_bones(m, name, s, K)
    e = m.limbs[f'shin{name}'][1][0]
    ways = {'front': look('paint', 1, 'panel', 0.85), 'out': look('paint', 2, 'panel', 0.85), 'edge': look('paint', 2, 'soft', 0.8), 'back': look('under', 2, 'line', 0.75), 'rear': look('under', 2, 'soft', 0.75)}
    shell(m, f'thigh{name}', fold(((-0.36, 0.5, 0.52, 0.04, 0), (-0.95, 0.56, 0.6, 0.06, 0.03), (-1.46, 0.44, 0.48, e, 0.06)), s), dressed(s, ways), 0.9)
    shell(m, f'shin{name}', fold(((-0.5, 0.48, 0.52, 0, -0.02), (-0.95, 0.6, 0.68, 0, -0.04), (-1.5, 0.44, 0.5, 0, -0.04)), s), dressed(s, {**ways, 'in': look('under', 2, 'line', 0.75), 'back': None}), 0.9)
    m.on(f'shin{name}')
    louvre(m, at(0, -0.95, -0.74, ry=180), 0.5, 0.56, 5, 0.09, 'under')
    knee = [(-0.26, 0.4), (0.26, 0.4), (0.4, 0.1), (0.34, -0.24), (0, -0.52), (-0.34, -0.24), (-0.4, 0.1)]
    m.add('gilt', plate(knee, raised(0.15, 0.04, 0.09, 0.05), ridge=0.14), m=at(0, 0.02, 0.5, rx=-4), plate=1)
    m.add('steel', heads(spots(knee, 0.065), 'bolt', ridge=0.14, r=0.025, h=0.02), m=at(0, 0.02, 0.5, rx=-4), plate=1, small=True)
    # Wool over the thigh, and in a cuff over the hoof.
    m.on(f'thigh{name}')
    f = Turned([(0.6, -0.72), (0.68, -0.4), (0.62, -0.06), (0.44, 0.14)], wide=0.92, deep=1.0)
    a, b = (30, 150) if s > 0 else (210, 330)
    wool(m, f, ((0.1, a, b, 5), (0.36, a, b, 5), (0.64, a, b, 5)), 0.2, at(0.05 * s, 0, 0.02), seed=7)
    m.on(f'shin{name}')
    f = Turned([(0.56, -1.86), (0.6, -1.66), (0.5, -1.46)], deep=1.02)
    m.add('gun', f.core(0.06, 24), m=at(0, 0, -0.04))
    wool(m, f, ((0.1, 0, 360, 13), (0.3, 14, 374, 12)), 0.155, at(0, 0, -0.04), seed=9)
    hoof(m, name, s, K)


def ram(m):
    """The weapon: a shaft with a guard for the hand, and a pile with a ram's brow on it, driven by a charge behind."""
    m.on('weapon')
    haft(m, -2.5, 2.2, 0.12, (-0.6, 1.9))
    # The guard.
    m.add('paint', lathe([(0.16, 0.62), (0.62, 0.56), (0.66, 0.6), (0.5, 0.78), (0.3, 1.02), (0.18, 1.2)], 32, 0.014), m=X90)
    m.add('gilt', placed(ring(0.63, 0.034, 40, 8), X90 @ at(0, 0.585, 0)))
    m.add('steel', heads(ngon(10, 0.46), 'bolt', r=0.024, h=0.02), m=at(0, 0, 0.77), small=True)
    slice_ = lambda w, c, z: [(a, b, z) for a, b in octa(w, w, c)]
    m.add('cast', bevel(skin([slice_(0.34, 0.08, 1.95), slice_(0.62, 0.16, 2.2), slice_(0.62, 0.16, 2.32)]), 0.02, 2))
    m.add('gun', bevel(skin([slice_(0.56, 0.14, 2.3), slice_(0.56, 0.14, 3.75)]), 0.015, 1))
    # Plates round the pile, with coils between them.
    for z in (2.52, 3.0, 3.48):
        for k in range(4):
            m.add('paint', plate(rect(0.44, 0.4), panel(0.1, 0.025, 0.06, 0.03)), m=at(0, 0, z, rz=90 * k) @ at(0, 0.36, 0, rx=-90))
        m.add('core', bevel(skin([slice_(0.63, 0.16, z + 0.215), slice_(0.63, 0.16, z + 0.255)]), 0, 1)) if z < 3.4 else None
    m.add('steel', *[lying(0.03, (0.33 * math.cos(a), 0.33 * math.sin(a), 2.2), (0.33 * math.cos(a), 0.33 * math.sin(a), 3.75), 10, 0.004) for a in (TAU * (i + 0.5) / 4 for i in range(4))])
    # The ram's head: a blunt brow, and its horns laid back.
    m.add('forged', bevel(skin([slice_(0.72, 0.18, 3.7), slice_(0.9, 0.22, 3.84), slice_(0.92, 0.24, 4.2), slice_(0.7, 0.22, 4.46), slice_(0.46, 0.15, 4.56)]), 0.035, 3))
    m.add('steel', heads(ngon(8, 0.16), 'socket', r=0.03, h=0.02), m=at(0, 0, 4.555), small=True)
    for k in (1, -1):
        way = []
        for i in range(10):
            t = i / 9
            a = math.radians(80 + 420 * t)
            r = 0.36 - 0.2 * t
            way.append(((0.4 + 0.24 * t) * k, 0.02 + r * math.sin(a), 3.98 + r * math.cos(a) * 1.0))
        m.add('gilt', horn(way, 0.15, 1.0, 150, 0.07, 14, 10, 0.015, 0.6))
    m.info['weapon'] = {'kind': 'lance', 'face': (0, 0, 4.56), 'goes': (0, 0, 1), 'hold': (0, 0, 1.55)}
