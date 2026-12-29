"""Taurus, the bull, as a real machine ten metres high: oxide paint over thick plate, a hump with the engine in it, two
exhausts, horns, hooves and a rocket maul. Built by build.py out of the shapes in kit.py; lengths are metres."""

import math

from mathutils import Matrix, Vector

from kit import (V, FRAME, TAU, Mech, along, at, bolt, bevel, both, box, clad, facing, grille, grooved, heads, hose, hub, hull, lathe, merge, mirrored, ngon,
                 octa, panel, placed, plate, plate_ring, raised, rect, ring, rivet, rod, shackle, shrink, skin, slab, socket, spline, split, spots, sweep, vent, wedge)

LIMBS = {
    'pelvis': (None, (0, 4.75, 0)),
    'torso': ('pelvis', (0, 0.55, 0)),
    'head': ('torso', (0, 2.72, 1.12)),
    **{f'{name}{s}': (parent and (parent if parent in ('torso', 'pelvis') else parent + s), (x * k, y, z)) for s, k in (('R', -1), ('L', 1)) for name, parent, (x, y, z) in (
        ('pad', 'torso', (2.5, 2.2, -0.15)),
        ('up', 'torso', (2.5, 2.2, -0.15)),
        ('fore', 'up', (0.28, -1.8, 0)),
        ('hand', 'fore', (0, -2.05, 0.05)),
        ('thigh', 'pelvis', (1.12, -0.15, 0)),
        ('shin', 'thigh', (0.12, -1.95, 0.1)),
        ('foot', 'shin', (0, -1.95, -0.1)),
    )},
    'maul': ('handR', (0, -0.72, 0)),
}
SIDES = (('R', -1), ('L', 1))

X90 = Matrix.Rotation(math.pi / 2, 4, 'X')
Z90 = Matrix.Rotation(math.pi / 2, 4, 'Z')


def handed(s, *bms):
    """Shapes made for the left side, for the side `s`."""
    bm = merge(*bms)
    return mirrored(bm) if s < 0 else bm


def lying(r, a, b, n=20, c=0.02):
    """A cylinder from `a` to `b`."""
    return placed(rod(r, (V(b) - V(a)).length, n, c), along(a, b))


def clamp(p, n, r=0.09, up=(0, 1, 0)):
    """A bracket that holds a hose of radius `r` to a surface."""
    return placed(merge(box(r * 3.4, r * 1.3, 0.03, 0.006, 1), placed(ring(r * 1.12, 0.018, 16, 6), at(0, 0, r * 0.6)), placed(bolt(0.022, 0.02), at(r * 1.4, 0, 0.012)), placed(bolt(0.022, 0.02), at(-r * 1.4, 0, 0.012))), facing(p, n, up))


def rung(w=0.34, out=0.1, r=0.018):
    """A grab handle, w wide, on z = 0."""
    way = spline([(-w / 2, 0, 0), (-w / 2, 0, out * 0.75), (-w / 2 + out * 0.4, 0, out), (w / 2 - out * 0.4, 0, out), (w / 2, 0, out * 0.75), (w / 2, 0, 0)], 4)
    return merge(sweep(way, r, 8), *[placed(box(0.07, 0.07, 0.014, 0.004, 1), at(s * w / 2, 0, 0.006)) for s in (1, -1)])


def lampset(r=0.12):
    """A round lamp facing +z: { body, glass }."""
    body = placed(lathe([(r * 0.5, -0.2), (r * 0.85, -0.14), (r * 1.18, -0.05), (r * 1.18, 0.05), (r * 1.02, 0.05), (r * 0.98, -0.01), (r * 0.02, -0.02)], 24, 0.006), X90)
    glass = placed(lathe([(r * 0.95, -0.012), (r * 0.7, 0.022), (r * 0.35, 0.036), (r * 0.02, 0.04)], 20), X90)
    return body, glass


def build():
    m = Mech(LIMBS)
    pelvis(m)
    torso(m)
    engine(m)
    head(m)
    enlarge(m, 'head', 1.3)
    for name, s in SIDES:
        shoulder(m, name, s)
        arm(m, name, s)
        hand(m, name, s)
        leg(m, name, s)
    maul(m)
    decals(m)
    return m


def enlarge(m, limb, by):
    for of, _, _, bm, _ in m.shapes:
        if of == limb:
            placed(bm, Matrix.Diagonal((by, by, by, 1)))


# ---- The middle ----

def pelvis(m):
    m.on('pelvis')
    m.add('cast', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.62, 0.34, 0.5), (0.62, 0.34, -0.5), (0.86, 0.1, 0.56), (0.86, 0.1, -0.56), (0.72, -0.5, 0.42), (0.72, -0.5, -0.42), (0.4, -0.72, 0.25), (0.4, -0.72, -0.25))], 0.04))
    # The turntable the trunk sits on.
    m.add('steel', placed(lathe([(0.72, 0.3), (0.86, 0.32), (0.86, 0.44), (0.8, 0.47), (0.6, 0.47)], 48, 0.008), at()))
    m.add('steel', heads([p for p in ngon(20, 0.79)], 'socket', r=0.032, h=0.03), m=at(0, 0.46, 0, rx=-90), small=True)
    for _, s in SIDES:
        h = hub(0.5, 0.2, 10)
        m.add('steel', placed(merge(h['disc'], h['bolts']), at(0.8 * s, -0.15, 0, ry=0 if s > 0 else 180)))
        m.add('cast', h['cap'], m=at(0.8 * s, -0.15, 0, ry=0 if s > 0 else 180))
    # The yoke: a bar across the front, clamped on, with a tow shackle.
    m.add('steel', placed(lathe([(0.1, -1.42), (0.2, -1.4), (0.23, -1.34), (0.23, -1.14), (0.16, -1.1), (0.145, -1.08), (0.145, 1.08), (0.16, 1.1), (0.23, 1.14), (0.23, 1.34), (0.2, 1.4), (0.1, 1.42)], 24, 0.01), at(0, 0.3, 0.86, rz=90)))
    for x in (-0.86, 0.86):
        m.add('cast', placed(box(0.22, 0.46, 0.42, 0.03), at(x, 0.3, 0.76)))
        m.add('steel', *[placed(bolt(0.036, 0.03), at(x + dx, 0.3 + dy, 0.975)) for dx in (-0.06, 0.06) for dy in (-0.17, 0.17)], small=True)
    m.add('steel', placed(shackle(0.17, 0.05), at(0, 0.18, 0.93)))
    m.add('cast', placed(box(0.42, 0.3, 0.2, 0.03), at(0, 0.24, 0.84)))
    # The apron, before and behind.
    front = [(-0.5, 0.3), (0.5, 0.3), (0.56, -0.05), (0.26, -0.98), (-0.26, -0.98), (-0.56, -0.05)]
    for z, turn in ((0.68, 0), (-0.66, 180)):
        place = at(0, -0.14, z, rx=6 if turn == 0 else -6, ry=turn)
        m.on('pelvis', 1)
        m.add('paint', plate(front, panel(0.16, 0.04, 0.09, 0.05)), m=place)
        m.add('paint', heads(spots(front, 0.075, 0.42), 'rivet', r=0.026), m=place, small=True)
        inner = [(-0.27, 0.14), (0.27, 0.14), (0.3, -0.04), (0.13, -0.74), (-0.13, -0.74), (-0.3, -0.04)]
        m.add('mark' if turn == 0 else 'under', plate(inner, raised(0.12, 0.015, 0.05, 0.03)), m=place @ at(0, 0, -0.03))
    # Skirts over the hips.
    for _, s in SIDES:
        skirt = [(-0.34, 0.36), (0.32, 0.36), (0.4, 0.1), (0.3, -0.62), (-0.2, -0.72), (-0.38, -0.4)]
        for z, turn in ((0.66, 24), (-0.62, 156)):
            place = at(0.86 * s, -0.12, z, ry=turn * s, rx=5 if z > 0 else -5)
            pts = skirt if (s > 0) == (z > 0) else [(-x, y) for x, y in skirt]
            m.on('pelvis', 2)
            top, bottom = split(shrink(pts, 0), [((-1, 0.02), (1, 0.02))], 0.03)
            m.add('paint', plate(bottom if area_y(bottom) > area_y(top) else top, grooved(0.12, 0.03, 0.07)), m=place)
            m.add('under', plate(top if area_y(bottom) > area_y(top) else bottom, panel(0.12, 0.03, 0.08, 0.035)), m=place)
            m.add('steel', heads(spots(pts, 0.07, 0.5), 'bolt', r=0.024, h=0.02), m=place, small=True)
            m.on('pelvis')
            m.add('steel', placed(lying(0.035, (-0.3, 0, 0), (0.3, 0, 0), 12, 0.006), at(0.86 * s, 0.28, z * 0.98, ry=turn * s)))
    m.on('pelvis')
    m.add('rubber', *[hose([(0.5 * s, -0.5, -0.45), (0.7 * s, -0.62, -0.62), (0.95 * s, -0.4, -0.52), (1.02 * s, -0.12, -0.35)], 0.045, 14) for _, s in SIDES])


def area_y(pts):
    return sum(p[1] for p in pts) / len(pts)


def torso(m):
    m.on('torso')
    # The bellows of the waist, and what runs through it.
    ribs = []
    for i in range(9):
        y = -0.1 + i * 0.075
        ribs += [(0.6, y), (0.7, y + 0.02), (0.7, y + 0.045), (0.6, y + 0.065)]
    m.add('rubber', lathe(ribs, 40))
    core = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.8, 0.42, 0.62), (0.8, 0.42, -0.62), (1.45, 1.2, 0.85), (1.45, 1.2, -0.95), (1.7, 2.0, 0.8), (1.7, 2.0, -0.95), (1.45, 2.7, 0.55), (1.45, 2.7, -0.8))]
    m.add('cast', hull(core, 0.05))
    m.add('cast', placed(lathe([(0.75, 0.36), (0.84, 0.4), (0.84, 0.56), (0.74, 0.6)], 48, 0.01), at()))
    # Hydraulics from the hips to the ribs.
    for _, s in SIDES:
        m.pistons.append(('pelvis', (0.62 * s, 0.38, 0.56), 'torso', (1.02 * s, 0.98, 0.98), 0.075))
        m.pistons.append(('pelvis', (0.62 * s, 0.38, -0.56), 'torso', (1.02 * s, 1.05, -0.98), 0.085))
        m.add('steel', *[placed(box(0.16, 0.2, 0.2, 0.02), at(1.02 * s, 1.05, z)) for z in (0.95, -0.95)])
        m.add('rubber', hose([(0.45 * s, 0.45, 0.62), (0.52 * s, 0.2, 0.78), (0.4 * s, -0.05, 0.66)], 0.05, 16), hose([(0.3 * s, 0.5, -0.6), (0.36 * s, 0.2, -0.78), (0.28 * s, -0.08, -0.6)], 0.06, 14))
    # The belly: three plates, each over the one below.
    for i, (y, w, h, z, lean) in enumerate(((0.5, 0.52, 0.34, 0.86, 16), (0.78, 0.6, 0.36, 0.99, 14), (1.08, 0.68, 0.38, 1.1, 12))):
        pts = [(-w * 0.86, -h / 2), (w * 0.86, -h / 2), (w, h * 0.15), (w * 0.92, h / 2), (-w * 0.92, h / 2), (-w, h * 0.15)]
        m.add('under', plate(pts, grooved(0.1, 0.025, 0.05, 0.02, 0.02), bend=1.5), m=at(0, y, z, rx=lean), plate=3)
        m.add('steel', heads([(x * w * 0.78, 0.0) for x in (-1, 1)], 'socket', bend=1.5, r=0.035, h=0.03), m=at(0, y, z, rx=lean), plate=3, small=True)
    # Ribs down each side.
    for _, s in SIDES:
        for i, (y, x, z, h) in enumerate(((0.62, 0.98, 0.62, 0.36), (0.95, 1.2, 0.72, 0.38), (1.3, 1.42, 0.78, 0.4))):
            pts = [(-0.42, -h / 2), (0.3, -h / 2), (0.44, 0), (0.36, h / 2), (-0.46, h / 2)]
            place = at(x * s, y, z, ry=48 * s, rx=14)
            m.add('paint' if i else 'under', plate(pts if s > 0 else [(-a, b) for a, b in pts], grooved(0.12, 0.03, 0.05, 0.022, 0.022)), m=place, plate=3)
            m.add('steel', heads([(0.28 * s, 0.02), (-0.34 * s, 0.02)], 'rivet', r=0.026), m=place, plate=3, small=True)
        # Under the arm: a louvre.
        v = vent(0.95, 0.8, 7, 0.1)
        place = at(1.66 * s, 1.35, -0.12, ry=90 * s, rx=17)
        m.add('paint', v['frame'], m=place)
        m.add('gun', v['slats'], m=place)
        m.add('dark', v['back'], m=place)
        m.add('steel', heads(spots(rect(0.95, 0.8), 0.026, 0.4), 'rivet', r=0.014), m=place, small=True)
        # The socket of the shoulder.
        m.add('cast', placed(lathe([(0.78, 1.45), (0.78, 1.85), (0.7, 1.95), (0.52, 1.98), (0.5, 2.2)], 40, 0.015), at(0, 2.2, -0.15, rz=-90 * s)))
        m.add('steel', *[placed(bolt(0.042, 0.035), facing((1.85 * s, 2.2 + 0.69 * math.cos(a), -0.15 + 0.69 * math.sin(a)), (s, 0, 0))) for a in (TAU * i / 14 for i in range(14))], small=True)
    chest(m)
    collar(m)


def chest(m):
    """Two slabs like an ox's chest, with the reactor's window between them."""
    for _, s in SIDES:
        x = lambda v: v * s
        pts = [(x(0.3), 1.42, 1.22), (x(1.2), 1.32, 1.1), (x(1.62), 1.62, 0.72), (x(0.27), 1.78, 1.66), (x(1.22), 1.72, 1.52), (x(1.8), 1.88, 0.98), (x(0.27), 2.42, 1.6), (x(1.2), 2.44, 1.42), (x(1.78), 2.42, 0.92),
               (x(0.3), 2.82, 1.02), (x(1.05), 2.86, 0.92), (x(1.55), 2.78, 0.6), (x(0.3), 1.42, 0.5), (x(1.62), 1.6, 0.4), (x(1.78), 2.42, 0.4), (x(0.3), 2.86, 0.4), (x(1.5), 2.82, 0.4)]
        core, faces = clad(pts, 0.03, 0.09)
        m.on('torso')
        m.add('gun', core)
        m.frame(core)

        def pick(f):
            n = f['n']
            if n.z < -0.5 or n.x * s < -0.6 or (n.y < -0.8):
                return None
            if n.z > 0.8 and f['area'] > 0.45 and abs(n.x) < 0.3:
                return {'plate': 1, 't': 0.17, 'cuts': (lambda p: [((-9, 0.13), (9, 0.05))]), 'layers': [panel(0.17, 0.04, 0.1, 0.05), grooved(0.17, 0.04, 0.08)], 'size': {'r': 0.032}}
            if n.y > 0.5:
                return {'plate': 2, 'material': 'paint', 'layers': grooved(0.14, 0.035, 0.09), 'size': {'r': 0.028}}
            return {'plate': 1 if n.x * s > 0.2 else 2, 'material': 'paint' if n.y > -0.3 else 'under', 'layers': panel(0.15, 0.04, 0.085, 0.045), 'size': {'r': 0.028}}

        m.armor(faces, pick, t=0.1)
        m.on('torso')
        # A lamp cluster in the slab's outer corner, and a grab handle.
        body, glass = lampset(0.1)
        place = facing((x(1.62), 2.1, 1.36), (x(0.62), -0.02, 0.8))
        m.add('gun', placed(box(0.34, 0.5, 0.16, 0.03), place @ at(0, 0, -0.04)), plate=1)
        for y in (0.12, -0.12):
            m.add('steel', body.copy(), m=place @ at(0, y, 0.09), plate=1)
            m.add('lamp', glass.copy(), m=place @ at(0, y, 0.09), plate=1)
        m.add('steel', rung(0.3, 0.09), m=facing((x(0.72), 2.72, 1.42), (0, 0.7, 0.72)), plate=2)
    m.on('torso')
    # The keel between them.
    m.add('cast', hull([(sx * a, y, z) for sx in (1, -1) for a, y, z in ((0.24, 1.35, 1.2), (0.24, 1.55, 1.66), (0.24, 2.2, 1.7), (0.24, 2.5, 1.5), (0.22, 2.9, 1.0), (0.24, 1.35, 0.6), (0.22, 2.9, 0.6))], 0.03))
    # The window: a ring bolted on, a cage of bars, and the light of the core behind them.
    w = at(0, 1.84, 1.84, rx=2)
    turn = Matrix.Rotation(math.pi / 2, 4, 'X')
    m.add('steel', placed(lathe([(0.46, -0.12), (0.46, 0.06), (0.43, 0.1), (0.34, 0.1), (0.31, 0.06), (0.3, -0.06), (0.02, -0.07)], 48, 0.008), turn), m=w)
    m.add('steel', heads(ngon(12, 0.385), 'bolt', 0.1, r=0.03, h=0.028), m=w, small=True)
    m.add('cast', placed(lathe([(0.5, -0.42), (0.52, -0.2), (0.48, -0.12), (0.3, -0.12)], 40, 0.012), turn), m=w)
    m.add('core', placed(lathe([(0.29, -0.05), (0.26, 0.0), (0.16, 0.03), (0.02, 0.04)], 32), turn), m=w)
    m.add('gun', *[placed(box(0.62, 0.035, 0.05, 0.01, 1), at(0, 0, 0.07, rz=a)) for a in (0, 60, 120)], placed(ring(0.15, 0.022, 24, 8), at(0, 0, 0.07, rx=90)), m=w)
    m.add('under', plate([(-0.2, -0.22), (0.2, -0.22), (0.2, 0.2), (0.14, 0.26), (-0.14, 0.26), (-0.2, 0.2)], raised(0.05, 0.02, 0.04, 0.025)), m=at(0, 2.68, 1.36, rx=-42))
    m.add('under', plate([(-0.12, -0.2), (0.12, -0.2), (0.2, 0.05), (0.2, 0.16), (-0.2, 0.16), (-0.2, 0.05)], raised(0.05, 0.02, 0.04, 0.025)), m=at(0, 1.42, 1.44, rx=38))


def collar(m):
    """What rises from the shoulders to the neck."""
    for _, s in SIDES:
        x = lambda v: v * s
        pts = [(x(0.55), 2.75, 0.85), (x(1.62), 2.72, 0.55), (x(1.8), 2.72, -0.1), (x(1.6), 2.75, -0.85), (x(0.5), 2.8, -0.9), (x(0.5), 3.42, 0.35), (x(0.95), 3.36, 0.2), (x(1.05), 3.42, -0.6), (x(0.5), 3.55, -0.75)]
        core, faces = clad(pts, 0.03, 0.08)
        m.on('torso')
        m.add('gun', core)
        m.frame(core)
        m.armor(faces, lambda f: None if f['n'].y < -0.3 or f['n'].x * s < -0.6 or f['n'].z < -0.8 else {'plate': 2, 'layers': panel(0.13, 0.035, 0.09, 0.04), 'material': 'mark' if f['n'].z > 0.55 else 'paint'}, t=0.08)
    m.on('torso')
    m.add('cast', placed(lathe([(0.62, -0.35), (0.62, 0.05), (0.52, 0.12), (0.42, 0.12)], 32, 0.015), at(0, 2.72, 0.72, rx=38)))
    ribs = []
    for i in range(6):
        y = i * 0.08
        ribs += [(0.33, y), (0.4, y + 0.02), (0.4, y + 0.05), (0.33, y + 0.07)]
    m.add('rubber', placed(lathe(ribs, 32), at(0, 2.76, 0.78, rx=38)))
    for _, s in SIDES:
        m.add('rubber', hose([(0.55 * s, 2.95, 0.55), (0.62 * s, 3.18, 0.72), (0.5 * s, 3.2, 1.0), (0.34 * s, 3.05, 1.15)], 0.05, 16))


def engine(m):
    """The hump, with the engine in it: louvres, a radiator, a hatch, ladder rungs and the exhausts."""
    m.on('torso')
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.95, 0.95, -0.85), (1.2, 1.35, -1.35), (1.25, 2.5, -1.75), (1.05, 3.3, -1.5), (0.9, 3.72, -0.85), (0.8, 3.72, -0.35), (0.75, 1.15, -1.45), (0.8, 2.45, -2.05), (0.62, 3.3, -1.75), (1.3, 1.3, -0.7), (1.3, 2.6, -0.7))]
    core, faces = clad(pts, 0.03, 0.1)
    m.add('gun', core)
    m.frame(core)

    back = max((f for f in faces if f['n'].z < -0.6), key=lambda f: f['area'])

    def pick(f):
        n = f['n']
        if n.z > 0.75 or n.y < -0.9 or f is back:
            return None
        if n.z < -0.6 and f['area'] > 0.6:
            return {'layers': [panel(0.14, 0.035, 0.09, 0.04), grooved(0.14, 0.035, 0.07)], 'cuts': lambda p: [((-9, 0.1), (9, 0.1)), ((0, 9), (0.0001, -9))]}
        return {'plate': 2 if n.y > 0.4 else 0, 'layers': panel(0.14, 0.035, 0.09, 0.04), 'material': 'under' if n.y < -0.15 else 'paint'}

    m.armor(faces, pick, t=0.09)
    m.on('torso')
    # The radiator.
    place = back['m'] @ at(0, 0, 0.02)
    # Two tanks strapped over it.
    for y in (0.52, 0.86):
        m.add('under' if y > 0.6 else 'paint', placed(lathe([(0.05, -0.74), (0.12, -0.72), (0.165, -0.66), (0.165, 0.66), (0.12, 0.72), (0.05, 0.74)], 28, 0.01), place @ at(0, y, 0.2, rz=90)))
        m.add('steel', *[placed(ring(0.17, 0.014, 28, 6), place @ at(x, y, 0.2, rz=90)) for x in (-0.42, 0.42)], *[placed(lathe([(0.05, 0), (0.05, 0.05), (0.03, 0.06), (0.03, 0.1)], 12), place @ at(0.73 * k, y, 0.2, rz=-90 * k)) for k in (1, -1)])
        m.add('gun', *[placed(box(0.09, 0.3, 0.16, 0.012), place @ at(x, y, 0.06)) for x in (-0.42, 0.42)])
    m.add('brass', hose([place @ V((0.8, 0.52, 0.2)), place @ V((0.88, 0.6, 0.16)), place @ V((0.88, 0.78, 0.16)), place @ V((0.8, 0.86, 0.2))], 0.022, 0))
    place = place @ at(0, -0.28, 0)
    for x in (-0.38, 0.38):
        v = vent(0.7, 1.0, 9, 0.12, 40)
        m.add('paint', v['frame'], m=place @ at(x, 0, 0.1))
        m.add('gun', v['slats'], m=place @ at(x, 0, 0.1))
        m.add('dark', v['back'], m=place @ at(x, 0, 0.1))
        m.add('steel', heads(spots(rect(0.7, 1.0), 0.026, 0.3), 'rivet', r=0.013), m=place @ at(x, 0, 0.1), small=True)
    # The exhausts: a stack in a pierced shield, its mouth burnt.
    for _, s in SIDES:
        foot, lean = V((1.0 * s, 2.75, -1.5)), at(0, 0, 0, rx=-9, rz=-5 * s)
        place = Matrix.Translation(foot) @ lean
        m.add('burnt', placed(lathe([(0.17, 0), (0.17, 1.92), (0.185, 1.94), (0.185, 2.0), (0.15, 2.0), (0.14, 1.4), (0.02, 1.38)], 28, 0.004), place))
        m.add('steel', *[placed(ring(0.185, 0.02, 28, 8), place @ at(0, y, 0)) for y in (0.42, 1.55)])
        shield = []
        for k in range(8):
            a = -1.15 + 2.3 * k / 7 + (math.pi if s > 0 else math.pi)
            shield.append(placed(box(0.055, 0.95, 0.012, 0.004, 1), at(0.255 * math.sin(a), 0.98, 0.255 * math.cos(a), ry=math.degrees(a))))
        shield += [placed(ring(0.255, 0.016, 28, 6), at(0, y, 0)) for y in (0.5, 0.98, 1.46)]
        m.add('steel', merge(*shield), m=place)
        m.add('cast', placed(lathe([(0.34, -0.25), (0.34, 0.1), (0.27, 0.22), (0.2, 0.24)], 28, 0.012), place))
        m.add('steel', heads(ngon(8, 0.29), 'bolt', r=0.022, h=0.02), m=place @ at(0, 0.12, 0, rx=-90) @ at(0, 0, 0.03), small=True)
        # Its rain cap, held open.
        m.add('steel', placed(lathe([(0.21, 0), (0.21, 0.018), (0.02, 0.05)], 24), place @ at(0, 2.02, -0.17, rx=62) @ at(0, 0, 0.19)))
        m.add('steel', placed(box(0.05, 0.12, 0.08, 0.008), place @ at(0, 1.98, -0.2)))
        # The pipe from the engine.
        m.add('burnt', hose([(0.7 * s, 2.2, -1.5), (0.95 * s, 2.35, -1.72), (1.03 * s, 2.62, -1.56), foot], 0.13, 0, 16))
        # Thick hoses round the hump.
        m.add('rubber', hose([(1.25 * s, 1.5, -1.1), (1.55 * s, 1.75, -1.2), (1.62 * s, 2.15, -1.05), (1.45 * s, 2.45, -0.85)], 0.085, 12))
        m.add('rubber', hose([(1.2 * s, 1.35, -1.2), (1.52 * s, 1.5, -1.35), (1.68 * s, 2.0, -1.2), (1.55 * s, 2.5, -0.95)], 0.05, 0))
        m.add('steel', clamp((1.42 * s, 1.52, -1.02), (s, 0, -0.6), 0.09))
    # The way up: rungs on the side of the hump, and the hatch on top.
    top = max((f for f in faces if f['n'].y > 0.5), key=lambda f: f['n'].y * f['area'])
    place = top['m'] @ at(0, 0, 0.1)
    m.add('under', plate(octa(0.62, 0.56, 0.12), raised(0.06, 0.02, 0.07, 0.03)), m=place, plate=2)
    m.add('steel', rung(0.26, 0.08), m=place @ at(0, -0.05, 0.03), plate=2)
    m.add('steel', *[placed(lying(0.03, (x - 0.07, 0, 0), (x + 0.07, 0, 0), 10, 0.004), place @ at(0, 0.29, 0.02)) for x in (-0.18, 0.18)], plate=2)
    for _, s in SIDES:
        side = max((f for f in faces if f['n'].x * s > 0.7), key=lambda f: f['area'])
        m.add('steel', *[placed(rung(0.34, 0.11), side['m'] @ at(0.0, y, 0.1)) for y in (-0.42, -0.08, 0.26)])
    # A whip aerial, and a beacon.
    m.add('gun', placed(lathe([(0.05, 0), (0.05, 0.08), (0.025, 0.12), (0.012, 0.2), (0.006, 1.7), (0.001, 1.72)], 10), at(0.62, 3.6, -0.9, rx=-14, rz=-4)))


# ---- The head ----

def horn(way, r, ridges=0.45):
    """A horn along `way`, ridged near its root, thinning to a point."""
    pts = spline(way, 12)

    def size(t):
        w = r * (1 - t) ** 0.72 + 0.012
        if t < ridges:
            w *= 1 + 0.035 * math.sin(t * 95) * (1 - t / ridges)
        return w

    return sweep(pts, size, 20)


def head(m):
    m.on('head')
    m.add('cast', placed(lathe([(0.36, -0.3), (0.42, -0.1), (0.42, 0.1), (0.3, 0.3)], 28, 0.02), at(0, 0.02, 0.0, rx=30)))
    # The skull.
    pts = [(x * a, y, z) for x in (1, -1) for a, y, z in ((0.6, 0.72, 0.02), (0.68, 0.52, 0.35), (0.46, 0.92, 0.1), (0.4, 0.84, 0.5), (0.52, 0.08, 0.12), (0.5, 0.1, 0.62), (0.55, 0.5, 0.74), (0.28, 0.52, 1.0), (0.27, 0.12, 1.42), (0.3, -0.08, 1.42), (0.33, -0.1, 0.8), (0.23, 0.2, 1.4), (0.5, 0.3, -0.1))]
    core, faces = clad(pts, 0.024, 0.06)
    m.add('gun', core)
    m.frame(core)

    def pick(f):
        n, c = f['n'], f['c']
        if n.z < -0.6 or n.y < -0.55:
            return None
        side = abs(n.x)
        if n.z > 0.92 and c.z > 1.3:
            return {'layers': slab(0.06, 0.02), 'material': 'steel', 'bolts': None}
        return {'plate': 1, 'layers': panel(0.09, 0.022, 0.055, 0.025) if side > 0.5 else grooved(0.09, 0.022, 0.05, 0.018, 0.018), 'material': 'paint' if side > 0.45 else 'under', 'rim': 0.05, 'every': 0.34, 'size': {'r': 0.017}}

    m.armor(faces, pick, t=0.06)
    m.on('head')
    # The frontlet, down the brow to the nose.
    m.add('steel', plate([(-0.2, 0.5), (0.2, 0.5), (0.24, 0.24), (0.12, -0.3), (0.1, -0.5), (-0.1, -0.5), (-0.12, -0.3), (-0.24, 0.24)], raised(0.1, 0.025, 0.045, 0.03)), m=at(0, 0.62, 0.98, rx=-46), plate=1)
    m.add('gun', heads([(0, 0.34), (0.12, 0.2), (-0.12, 0.2), (0, -0.36)], 'socket', 0.03, r=0.028, h=0.025), m=at(0, 0.62, 0.98, rx=-46), plate=1, small=True)
    for _, s in SIDES:
        # The eye: a slit, deep under the brow, with its lens behind armored glass.
        eye = facing((0.45 * s, 0.4, 0.985), (0.5 * s, 0.08, 0.86), (0.24 * s, 1, 0))
        slit = [(-0.2, -0.06), (0.14, -0.085), (0.22, 0.05), (-0.18, 0.07)]
        slit = slit if s > 0 else [(-x, y) for x, y in slit]
        m.add('gun', plate_ring(shrink(slit, -0.05), slit, 0.1, 0.012), m=eye @ at(0, 0, 0.05))
        m.add('eye', plate(slit, [(0, -0.03), (0, 0), (0.03, 0.012)], 0, 1), m=eye @ at(0, 0, -0.01))
        brow = [(-0.24, -0.03), (0.24, -0.04), (0.28, 0.03), (0.2, 0.09), (-0.2, 0.08)]
        brow = brow if s > 0 else [(-x, y) for x, y in brow]
        m.add('paint', plate(brow, slab(0.2, 0.03)), m=eye @ at(0, 0.16, 0.05, rx=10), plate=1)
        # The cheek: a round cover, and a hose to the jaw.
        m.add('steel', placed(lathe([(0.16, -0.06), (0.16, 0.03), (0.13, 0.05), (0.09, 0.05), (0.08, 0.02), (0.02, 0.02)], 24, 0.005), at(0.6 * s, 0.32, 0.3, rz=-90 * s)))
        m.add('steel', *[placed(socket(0.014, 0.012), facing((0.65 * s, 0.32 + 0.11 * math.cos(a), 0.3 + 0.11 * math.sin(a)), (s, 0, 0))) for a in (TAU * i / 6 for i in range(6))], small=True)
        m.add('rubber', hose([(0.5 * s, 0.1, 0.05), (0.62 * s, -0.08, 0.25), (0.52 * s, -0.2, 0.55), (0.34 * s, -0.24, 0.75)], 0.035, 20))
        # Nostrils.
        m.add('dark', placed(lathe([(0.055, 0), (0.055, 0.03)], 14), at(0.13 * s, 0.03, 1.455, rx=90)))
        m.add('steel', placed(ring(0.066, 0.014, 18, 6), at(0.13 * s, 0.03, 1.485, rx=90)))
        # The horn, in its socket.
        root = [(0.5 * s, 0.72, 0.08), (0.92 * s, 0.86, 0.06), (1.32 * s, 1.05, 0.16), (1.58 * s, 1.42, 0.34), (1.58 * s, 1.88, 0.58), (1.42 * s, 2.2, 0.8)]
        m.add('horn', horn(root, 0.235))
        m.add('steel', sweep(spline([(0.52 * s, 0.725, 0.08), (0.66 * s, 0.77, 0.07), (0.8 * s, 0.815, 0.064)], 4), lambda t: 0.29 - 0.03 * t, 28))
        m.add('gun', *[placed(ring(0.285 - 0.02 * i, 0.022, 28, 8), along((0.6 * s + 0.16 * s * i, 0.75 + 0.05 * i, 0.075), (0.8 * s + 0.16 * s * i, 0.815 + 0.05 * i, 0.065))) for i in range(2)])
        m.add('steel', *[placed(bolt(0.022, 0.02), facing((0.735 * s, 0.795 + 0.262 * math.cos(a), 0.066 + 0.262 * math.sin(a)), (0, math.cos(a), math.sin(a)))) for a in (TAU * i / 8 for i in range(8))], small=True)
    # The jaw, and the ring.
    m.add('under', hull([(x * a, y, z) for x in (1, -1) for a, y, z in ((0.44, 0.02, 0.2), (0.4, -0.2, 0.28), (0.31, -0.12, 1.3), (0.24, -0.34, 1.12), (0.3, -0.34, 0.5), (0.31, -0.02, 1.34))], 0.025), plate=1)
    m.add('gun', *[placed(box(0.05, 0.16, 0.05, 0.01), at(x, -0.1, 1.37)) for x in (-0.2, -0.1, 0, 0.1, 0.2)])
    m.add('steel', placed(ring(0.155, 0.032, 32, 10), at(0, -0.12, 1.5, rx=78)))
    # A camera beside the left horn.
    m.add('gun', placed(box(0.16, 0.16, 0.3, 0.02), at(0.34, 1.0, 0.36, rx=-4)))
    body, glass = lampset(0.055)
    m.add('steel', body, m=at(0.34, 1.0, 0.53))
    m.add('glass', glass, m=at(0.34, 1.0, 0.53))


# ---- The arms ----

def shoulder(m, name, s):
    """The pad over the shoulder, which goes half of the way with the arm."""
    x = lambda v: v * s
    m.on(f'pad{name}')
    pts = [(x(-0.3), 0.98, 0.72), (x(-0.3), 0.98, -0.72), (x(0.62), 1.02, 0.78), (x(0.62), 1.02, -0.78), (x(1.12), 0.62, 0.86), (x(1.12), 0.62, -0.86), (x(1.3), -0.25, 0.82), (x(1.3), -0.25, -0.82), (x(1.18), -0.62, 0.66), (x(1.18), -0.62, -0.66),
           (x(-0.3), 0.5, 1.06), (x(-0.3), 0.5, -1.06), (x(0.7), 0.55, 1.1), (x(0.7), 0.55, -1.1), (x(0.85), -0.4, 1.0), (x(0.85), -0.4, -1.0), (x(-0.2), -0.1, 1.0), (x(-0.2), -0.1, -1.0)]
    faces = clad(pts, 0.034, 0.1)
    core, faces = faces
    # The shell is open below and inside: only its ribs show there, until its plates are off.
    m.add('gun', core, plate=FRAME)
    m.frame(core)
    m.add('gun', *[placed(box(1.2, 0.12, 0.1, 0.02), at(x(0.35), 0.76, z)) for z in (-0.5, 0.5)], placed(box(0.1, 1.0, 0.12, 0.02), at(x(0.98), 0.02, 0.45)), placed(box(0.1, 1.0, 0.12, 0.02), at(x(0.98), 0.02, -0.45)),
          placed(box(0.3, 0.2, 1.4, 0.03), at(x(0.82), 0.5, 0)), lying(0.09, (x(0.1), 0.35, 0), (x(1.0), 0.45, 0), 16))

    def pick(f):
        n = f['n']
        if n.x * s < -0.5 or n.y < -0.75 or (n.y < -0.5 and n.x * s < 0.3):
            return None
        if n.y > 0.9:
            return {'plate': 2, 't': 0.18, 'layers': [panel(0.18, 0.045, 0.1, 0.05), grooved(0.18, 0.045, 0.09)], 'cuts': lambda p: [((-0.02 * s, -9), (0.05 * s, 9))], 'size': {'r': 0.032}}
        if n.x * s > 0.9:
            return {'plate': 1, 't': 0.2, 'layers': panel(0.2, 0.05, 0.12, 0.05), 'bolts': 'bolt', 'size': {'r': 0.036, 'h': 0.03}, 'rim': 0.105, 'every': 0.42}
        if abs(n.z) > 0.85:
            return {'plate': 1, 't': 0.18, 'layers': panel(0.18, 0.045, 0.1, 0.05), 'size': {'r': 0.03}}
        return {'plate': 2, 't': 0.18, 'layers': grooved(0.18, 0.045, 0.08), 'size': {'r': 0.028}}

    m.armor(faces, pick, t=0.08)
    m.on(f'pad{name}')
    side = max((f for f in faces if f['n'].x * s > 0.6), key=lambda f: f['area'])
    # The owner's colour, on the sunk middle of the outer plate.
    inner = shrink(side['pts'], 0.24)
    m.add('mark', plate(inner, raised(0.12, 0.015, 0.05, 0.02)), m=side['m'] @ at(0, 0, 0.045), plate=1)
    m.add('mark', heads(spots(inner, 0.045, 0.45), 'rivet', 0.0, r=0.018), m=side['m'] @ at(0, 0, 0.045), plate=1, small=True)
    # Two more plates hang under it, each from behind the last.
    for i, (y, w, d, out) in enumerate(((-0.72, 1.42, 0.46, 1.16), (-1.06, 1.2, 0.44, 1.05))):
        pts = [(-w / 2, d / 2), (-w / 2 + 0.05, -d / 4), (-w / 2 + 0.24, -d / 2), (w / 2 - 0.24, -d / 2), (w / 2 - 0.05, -d / 4), (w / 2, d / 2)]
        place = at(x(out), y, 0, ry=90 * s, rx=12 + 4 * i)
        m.add('under' if i == 0 else 'paint', plate(pts, grooved(0.1, 0.03, 0.06, 0.022, 0.022), bend=1.9), m=place, plate=1)
        m.add('steel', heads([(k * (w / 2 - 0.13), d * 0.22) for k in (-1, 1)], 'bolt', bend=1.9, r=0.028, h=0.022), m=place, plate=1, small=True)
    if s < 0:
        # The right one gores.
        for z in (0.42, -0.42):
            m.add('steel', placed(lathe([(0.2, -0.06), (0.2, 0.05), (0.16, 0.09)], 24, 0.01), at(x(0.92), 0.98, z, rz=-38 * s)), plate=2)
            m.add('horn', horn([(x(0.9), 0.95, z), (x(1.16), 1.24, z), (x(1.34), 1.55, z * 1.08), (x(1.36), 1.95, z * 1.2)], 0.15, 0.3), plate=2)
    else:
        # The left one carries a lifting eye and a stowed cable.
        m.add('steel', placed(ring(0.12, 0.035, 24, 10), at(x(0.35), 1.24, 0, rz=90)), plate=2)
        m.add('steel', *[placed(ring(0.21, 0.022, 28, 6), at(x(0.72), 0.15 + 0.03 * k, 1.17 + 0.014 * k, rx=84)) for k in range(4)], plate=1)


def arm(m, name, s):
    x = lambda v: v * s
    m.on(f'up{name}')
    m.add('gun', lathe([(0.56 * math.sin(a), -0.56 * math.cos(a)) for a in (math.pi * i / 14 for i in range(1, 14))], 32))
    h = hub(0.44, 0.16, 8)
    m.add('steel', placed(merge(h['disc'], h['bolts']), at(x(0.5), 0, 0, ry=0 if s > 0 else 180)))
    m.add('cast', h['cap'], m=at(x(0.5), 0, 0, ry=0 if s > 0 else 180))
    # The bone of the arm, and its armor before, behind and outside.
    m.add('cast', hull([(x(a), y, z) for a, y, z in ((-0.32, -0.3, 0.36), (0.36, -0.3, 0.36), (-0.32, -0.3, -0.36), (0.36, -0.3, -0.36), (-0.1, -1.5, 0.3), (0.5, -1.5, 0.3), (-0.1, -1.5, -0.3), (0.5, -1.5, -0.3))], 0.04))
    pts = [(x(a), y, z) for a, y, z in ((-0.34, -0.62, 0.44), (0.5, -0.62, 0.48), (-0.34, -0.62, -0.44), (0.5, -0.62, -0.48), (0.62, -0.75, 0.3), (0.62, -0.75, -0.3), (-0.2, -1.38, 0.4), (0.58, -1.38, 0.42), (-0.2, -1.38, -0.4), (0.58, -1.38, -0.42), (0.7, -1.3, 0.26), (0.7, -1.3, -0.26))]
    core, faces = clad(pts, 0.026, 0.06)
    m.add('gun', core)
    m.frame(core)
    m.armor(faces, lambda f: None if abs(f['n'].y) > 0.7 or f['n'].x * s < -0.6 else {'plate': 1, 'layers': panel(0.11, 0.03, 0.07, 0.035), 'material': 'under' if abs(f['n'].z) > 0.8 else 'paint', 'rim': 0.06, 'size': {'r': 0.022}}, t=0.06)
    m.on(f'up{name}')
    m.add('rubber', hose([(x(-0.2), -0.35, -0.45), (x(-0.12), -0.8, -0.62), (x(0.05), -1.3, -0.6), (x(0.16), -1.75, -0.45)], 0.055, 14), hose([(x(0.05), -0.35, -0.5), (x(0.12), -0.8, -0.66), (x(0.25), -1.3, -0.62), (x(0.34), -1.75, -0.45)], 0.04, 0))
    m.add('steel', clamp((x(0.08), -0.98, -0.52), (0, 0, -1), 0.1))
    # The elbow.
    m.add('cast', *[placed(box(0.2, 0.62, 0.52, 0.04), at(x(0.28 + d), -1.62, 0)) for d in (-0.36, 0.36)])
    m.pistons.append((f'up{name}', (x(0.02), -0.55, 0.52), f'fore{name}', (x(-0.12), -0.42, 0.62), 0.07))
    m.pistons.append((f'up{name}', (x(0.36), -0.55, 0.52), f'fore{name}', (x(0.16), -0.42, 0.62), 0.07))

    m.on(f'fore{name}')
    m.add('steel', placed(lathe([(0.3, -0.24), (0.36, -0.22), (0.36, 0.22), (0.3, 0.24)], 32, 0.01), at(0, 0, 0, rz=90)))
    for k in (1, -1):
        h = hub(0.33, 0.11, 8)
        m.add('steel', placed(merge(h['disc'], h['bolts']), at(0.47 * k, 0, 0, ry=0 if k > 0 else 180)))
        m.add('cast', h['cap'], m=at(0.47 * k, 0, 0, ry=0 if k > 0 else 180))
    m.add('cast', hull([(a, y, z) for a in (-0.34, 0.34) for y, z in ((-0.12, 0.3), (-0.12, -0.3), (-1.75, 0.3), (-1.75, -0.3))], 0.04))
    pts = [(a, y, z) for k in (1, -1) for a, y, z in ((0.4 * k, -0.38, 0.56), (0.4 * k, -0.38, -0.56), (0.62 * k, -0.42, 0.3), (0.62 * k, -0.42, -0.3), (0.48 * k, -0.95, 0.74), (0.48 * k, -0.95, -0.72), (0.76 * k, -0.95, 0.36), (0.76 * k, -0.95, -0.34),
                                                   (0.36 * k, -1.72, 0.52), (0.36 * k, -1.72, -0.5), (0.56 * k, -1.72, 0.26), (0.56 * k, -1.72, -0.26))]
    core, faces = clad(pts, 0.03, 0.08)
    m.add('gun', core)
    m.frame(core)

    def pick(f):
        n = f['n']
        if abs(n.y) > 0.8:
            return None
        if abs(n.z) > 0.8:
            return {'plate': 1, 'layers': panel(0.14, 0.035, 0.09, 0.045), 'material': 'paint', 'size': {'r': 0.026}}
        if abs(n.x) > 0.85:
            return {'plate': 2, 'layers': grooved(0.14, 0.035, 0.08), 'material': 'under' if n.x * s < 0 else 'paint', 'size': {'r': 0.026}}
        return {'plate': 2, 'layers': slab(0.13, 0.04), 'material': 'paint', 'size': {'r': 0.022}, 'rim': 0.07}

    m.armor(faces, pick, t=0.08)
    m.on(f'fore{name}')
    # The wrist.
    m.add('steel', lathe([(0.4, -1.98), (0.46, -1.95), (0.46, -1.8), (0.4, -1.76)], 32, 0.01), m=at(0, 0, 0))
    m.add('steel', heads(ngon(12, 0.42), 'socket', r=0.022, h=0.02), m=at(0, -1.97, 0, rx=90), small=True)
    m.add('rubber', hose([(x(-0.3), -0.2, -0.36), (x(-0.52), -0.6, -0.62), (x(-0.5), -1.3, -0.68), (x(-0.3), -1.85, -0.42)], 0.045, 16))
    if s < 0:
        # The goring arm: a horn along it, past the fist.
        m.add('steel', placed(box(0.3, 0.44, 0.42, 0.04), at(x(0.86), -0.8, 0.02)), placed(box(0.26, 0.3, 0.36, 0.04), at(x(0.78), -1.5, 0.02)))
        m.add('steel', *[placed(bolt(0.034, 0.03), facing((x(1.01), -0.8 + dy, 0.02 + dz), (s, 0, 0))) for dy in (-0.15, 0.15) for dz in (-0.14, 0.14)], small=True)
        m.add('horn', horn([(x(0.92), -0.72, 0.02), (x(1.04), -1.3, 0.04), (x(1.02), -1.95, 0.12), (x(0.84), -2.55, 0.32), (x(0.6), -2.95, 0.6)], 0.19, 0.35))
    else:
        # The anvil arm: a forged block to strike and to parry with.
        side = [(-0.92, 0.5), (-0.92, 0.18), (-0.4, 0.06), (-0.4, -0.12), (-0.72, -0.34), (-0.72, -0.5), (0.72, -0.5), (0.72, -0.34), (0.42, -0.12), (0.42, 0.06), (0.86, 0.2), (1.2, 0.42), (1.2, 0.5)]
        place = at(x(0.76), -1.04, 0, ry=90 * s) @ at(0, 0, 0, rz=90)
        block = skin([[(a, b, z) for a, b in side] for z in (0.0, 0.46)])
        m.add('forged', bevel(block, 0.045, 3), m=place)
        m.add('steel', *[placed(bolt(0.05, 0.045), place @ at(a, b, 0.46)) for a, b in ((-0.55, -0.42), (0.55, -0.42), (0, -0.42), (-0.12, 0.28), (0.3, 0.28))], small=True)


def hand(m, name, s):
    x = lambda v: v * s
    m.on(f'hand{name}')
    grip = 0.17 if s < 0 else 0.09
    m.add('gun', lathe([(0.02, -0.12), (0.3, -0.1), (0.34, 0.02), (0.28, 0.14), (0.02, 0.16)], 28))
    m.add('cast', hull([(a, y, z) for z in (0.4, -0.4) for a, y in ((-0.28, -0.08), (0.28, -0.08), (-0.36, -0.3), (0.34, -0.3), (-0.3, -0.5), (0.26, -0.5))], 0.05))
    # The back of the hand.
    m.add('paint', plate(octa(0.86, 0.42, 0.1), panel(0.1, 0.03, 0.06, 0.03)), m=at(x(0.4), -0.28, 0, ry=90 * s, rx=8), plate=1)
    m.add('paint', heads(spots(octa(0.86, 0.42, 0.1), 0.05, 0.4), 'rivet', r=0.018), m=at(x(0.4), -0.28, 0, ry=90 * s, rx=8), plate=1, small=True)
    # Four fingers round the grip from outside, and a thumb from inside.
    c = V((0, -0.72, 0))

    def finger(z, angles, r, w):
        joints = [c + V((x(math.cos(a)) * r, math.sin(a) * r, z)) for a in map(math.radians, angles)]
        for i, (a, b) in enumerate(zip(joints, joints[1:])):
            d = (b - a).length
            m.add('gun' if i else 'cast', placed(box(w, d * 0.92, 0.17 - 0.015 * i, 0.028), along(a, b) @ at(0, d / 2, 0, ry=90)))
            m.add('steel', placed(lathe([(0.075, -w * 0.56), (0.075, w * 0.56)], 14, 0.01), Matrix.Translation(a) @ X90))
            if i < 2:
                out = ((a + b) / 2 - c)
                out.z = 0
                m.add('steel', placed(box(w * 0.86, d * 0.62, 0.05, 0.014), facing((a + b) / 2 + out.normalized() * 0.1, out, (0, 0, 1)) @ at(rz=90)))

    r = grip + 0.17
    for z in (-0.3, -0.1, 0.1, 0.3):
        finger(z, (48, -12, -78, -150), r, 0.165)
    finger(0.24, (140, 196, 250), r + 0.03, 0.18)


# ---- The legs ----

def leg(m, name, s):
    x = lambda v: v * s
    m.on(f'thigh{name}')
    m.add('steel', placed(lathe([(0.4, -0.34), (0.47, -0.32), (0.47, 0.3), (0.4, 0.32)], 32, 0.012), at(0, 0, 0, rz=90)))
    h = hub(0.42, 0.14, 8)
    m.add('steel', placed(merge(h['disc'], h['bolts']), at(x(0.36), 0, 0, ry=0 if s > 0 else 180)))
    m.add('cast', h['cap'], m=at(x(0.36), 0, 0, ry=0 if s > 0 else 180))
    m.add('cast', hull([(x(a), y, z) for a, y, z in ((-0.3, -0.2, 0.4), (0.34, -0.2, 0.4), (-0.3, -0.2, -0.4), (0.34, -0.2, -0.4), (-0.18, -1.7, 0.4), (0.42, -1.7, 0.4), (-0.18, -1.7, -0.3), (0.42, -1.7, -0.3))], 0.04))
    pts = [(x(a), y, z) for a, y, z in ((-0.4, -0.36, 0.5), (0.36, -0.3, 0.56), (0.62, -0.36, 0.3), (0.62, -0.36, -0.34), (0.36, -0.36, -0.56), (-0.4, -0.4, -0.5), (-0.36, -0.95, 0.66), (0.46, -0.95, 0.68), (0.74, -0.95, 0.34), (0.74, -0.95, -0.34), (0.42, -0.95, -0.6), (-0.36, -0.95, -0.56),
                                              (-0.26, -1.5, 0.56), (0.42, -1.5, 0.58), (0.62, -1.42, 0.3), (0.62, -1.42, -0.26), (0.4, -1.5, -0.42), (-0.26, -1.5, -0.42))]
    core, faces = clad(pts, 0.03, 0.08)
    m.add('gun', core)
    m.frame(core)

    def pick(f):
        n = f['n']
        if abs(n.y) > 0.75 or n.x * s < -0.8:
            return None
        if n.x * s > 0.85:
            return {'plate': 2, 'layers': panel(0.15, 0.04, 0.09, 0.045), 'material': 'paint', 'size': {'r': 0.028}}
        if n.z > 0.75:
            return {'plate': 1, 'layers': panel(0.15, 0.04, 0.09, 0.045), 'material': 'paint', 'size': {'r': 0.028}}
        return {'plate': 2, 'layers': grooved(0.13, 0.035, 0.07), 'material': 'under', 'size': {'r': 0.024}}

    m.armor(faces, pick, t=0.08)
    m.on(f'thigh{name}')
    m.add('cast', *[placed(box(0.18, 0.6, 0.62, 0.04), at(x(0.12 + d), -1.78, 0.08)) for d in (-0.34, 0.34)])
    m.add('rubber', hose([(x(-0.25), -0.2, -0.48), (x(-0.36), -0.7, -0.72), (x(-0.2), -1.3, -0.62), (x(-0.05), -1.85, -0.36)], 0.055, 14))
    m.pistons.append((f'thigh{name}', (x(0.3), -0.75, -0.7), f'shin{name}', (x(0.2), -0.5, -0.78), 0.085))
    m.pistons.append((f'thigh{name}', (x(-0.05), -0.75, -0.66), f'shin{name}', (x(-0.2), -0.5, -0.78), 0.085))

    m.on(f'shin{name}')
    m.add('steel', placed(lathe([(0.32, -0.22), (0.38, -0.2), (0.38, 0.2), (0.32, 0.22)], 32, 0.01), at(0, 0, 0, rz=90)))
    for k in (1, -1):
        h = hub(0.36, 0.11, 8)
        m.add('steel', placed(merge(h['disc'], h['bolts']), at(0.44 * k, 0, 0, ry=0 if k > 0 else 180)))
        m.add('cast', h['cap'], m=at(0.44 * k, 0, 0, ry=0 if k > 0 else 180))
    # The knee's guard.
    knee = [(-0.3, 0.42), (0.3, 0.42), (0.44, 0.12), (0.4, -0.22), (0.2, -0.5), (-0.2, -0.5), (-0.4, -0.22), (-0.44, 0.12)]
    m.add('paint', plate(knee, raised(0.16, 0.045, 0.1, 0.06), ridge=0.14), m=at(0, 0.02, 0.56, rx=-4), plate=1)
    m.add('steel', heads(spots(knee, 0.075), 'bolt', ridge=0.14, r=0.028, h=0.024), m=at(0, 0.02, 0.56, rx=-4), plate=1, small=True)
    m.add('mark', plate(shrink(knee, 0.25), slab(0.12, 0.02), ridge=0.14), m=at(0, 0.02, 0.625, rx=-4), plate=1)
    m.add('gun', *[placed(box(0.12, 0.2, 0.36, 0.02), at(k * 0.26, -0.1, 0.42)) for k in (1, -1)])
    m.add('cast', hull([(a, y, z) for a in (-0.32, 0.32) for y, z in ((-0.12, 0.34), (-0.12, -0.34), (-1.7, 0.26), (-1.7, -0.36))], 0.04))
    pts = [(k * a, y, z) for k in (1, -1) for a, y, z in ((0.34, -0.48, 0.62), (0.56, -0.48, 0.34), (0.56, -0.5, -0.36), (0.36, -0.55, -0.66), (0.38, -0.95, 0.72), (0.7, -0.95, 0.36), (0.7, -0.95, -0.42), (0.42, -0.95, -0.82), (0.3, -1.6, 0.5), (0.5, -1.55, 0.26), (0.5, -1.55, -0.32), (0.32, -1.5, -0.6))]
    core, faces = clad(pts, 0.03, 0.08)
    m.add('gun', core)
    m.frame(core)

    def greave(f):
        n = f['n']
        if abs(n.y) > 0.8 or (n.z < -0.85):
            return None
        if n.z > 0.75:
            return {'plate': 1, 'layers': panel(0.15, 0.04, 0.09, 0.045), 'material': 'paint', 'size': {'r': 0.028}}
        if abs(n.x) > 0.85:
            return {'plate': 2, 'layers': [panel(0.14, 0.035, 0.08, 0.04), grooved(0.14, 0.035, 0.06)], 'material': 'paint' if n.x * s > 0 else 'under', 'size': {'r': 0.024}}
        return {'plate': 2, 'layers': grooved(0.13, 0.035, 0.07), 'material': 'under' if n.z < 0 else 'paint', 'size': {'r': 0.022}}

    m.armor(faces, greave, t=0.08)
    m.on(f'shin{name}')
    # A louvre in the calf.
    v = vent(0.6, 0.62, 6, 0.09, 35, 0.04)
    place = at(0, -0.98, -0.86, ry=180, rx=2)
    m.add('under', v['frame'], m=place)
    m.add('gun', v['slats'], m=place)
    m.add('dark', v['back'], m=place)
    m.add('rubber', *[hose([(k * 0.44, -0.2, -0.36), (k * 0.6, -0.4, -0.62), (k * 0.52, -1.1, -0.78), (k * 0.3, -1.72, -0.4)], 0.04, 16) for k in (1, -1)])
    for k in (1, -1):
        m.pistons.append((f'shin{name}', (k * 0.2, -1.2, -0.62), f'foot{name}', (k * 0.2, 0.02, -0.62), 0.07))
        m.pistons.append((f'shin{name}', (k * 0.3, -1.35, 0.5), f'foot{name}', (k * 0.3, -0.12, 0.55), 0.055))

    foot(m, name, s)


def foot(m, name, s):
    x = lambda v: v * s
    m.on(f'foot{name}')
    m.add('steel', placed(lathe([(0.26, -0.42), (0.32, -0.4), (0.32, 0.4), (0.26, 0.42)], 28, 0.012), at(0, 0, 0, rz=90)))
    m.add('steel', *[placed(lathe([(0.2, 0), (0.2, 0.06), (0.15, 0.09), (0.02, 0.09)], 6, 0.01), at(k * 0.42, 0, 0, rz=-90 * k)) for k in (1, -1)])
    m.add('cast', hull([(a * k, y, z) for k in (1, -1) for a, y, z in ((0.36, 0.05, 0.3), (0.36, 0.05, -0.3), (0.5, -0.38, 0.62), (0.46, -0.38, -0.55), (0.52, -0.56, 0.7), (0.48, -0.56, -0.6))], 0.04))
    # The instep, clad.
    pts = [(a * k, y, z) for k in (1, -1) for a, y, z in ((0.36, 0.1, 0.26), (0.56, -0.12, 0.2), (0.62, -0.46, 0.2), (0.62, -0.46, 0.82), (0.5, -0.2, 0.86), (0.34, -0.12, 0.92), (0.36, -0.46, 0.98))]
    core, faces = clad(pts, 0.026, 0.06)
    m.add('gun', core)
    m.frame(core)
    m.armor(faces, lambda f: None if f['n'].y < -0.6 or f['n'].z < -0.6 else {'plate': 1, 'layers': panel(0.12, 0.03, 0.075, 0.035), 'material': 'paint' if f['n'].y > 0.3 else 'under', 'rim': 0.055, 'size': {'r': 0.022}}, t=0.06)
    m.on(f'foot{name}')
    # The hoof: two toes of worn steel, on rubber.
    for k in (1, -1):
        toe = [(k * a, y, z) for a, y, z in ((0.05, -0.14, 0.82), (0.5, -0.2, 0.8), (0.07, -0.3, 1.3), (0.44, -0.34, 1.26), (0.05, -0.62, 0.78), (0.68, -0.62, 0.74), (0.07, -0.62, 1.56), (0.52, -0.62, 1.44), (0.68, -0.5, 0.9))]
        m.add('forged', hull(toe, 0.045, 3))
        m.add('rubber', hull([(k * a, y, z) for a, y, z in ((0.07, -0.7, 0.8), (0.64, -0.7, 0.78), (0.09, -0.7, 1.5), (0.5, -0.7, 1.4), (0.07, -0.6, 0.8), (0.64, -0.6, 0.78), (0.09, -0.6, 1.5), (0.5, -0.6, 1.4))], 0.015, 1))
        m.add('steel', placed(bolt(0.05, 0.04), facing((k * 0.3, -0.21, 1.0), (0, 0.9, 0.3))))
    # The heel.
    m.add('forged', hull([(a * k, y, z) for k in (1, -1) for a, y, z in ((0.3, -0.12, -0.42), (0.4, -0.62, -0.4), (0.24, -0.3, -0.86), (0.32, -0.62, -0.96), (0.42, -0.4, -0.42))], 0.045, 3))
    m.add('rubber', placed(box(0.56, 0.1, 0.5, 0.015, 1), at(0, -0.65, -0.66)), placed(box(1.02, 0.1, 1.05, 0.015, 1), at(0, -0.65, 0.18)))
    m.add('steel', *[placed(box(0.14, 0.2, 0.16, 0.02), at(k * 0.2, -0.02, -0.58)) for k in (1, -1)])
    # Guards at the ankle.
    for k in (1, -1):
        pts = [(-0.42, -0.36), (0.44, -0.36), (0.36, 0.02), (0.16, 0.26), (-0.16, 0.26), (-0.36, 0.02)]
        m.add('paint' if k * s > 0 else 'under', plate(pts, panel(0.1, 0.03, 0.07, 0.035)), m=at(k * 0.62, -0.12, -0.06, ry=90 * k, rx=-7), plate=1)
        m.add('steel', heads(spots(pts, 0.055, 0.45), 'rivet', r=0.02), m=at(k * 0.62, -0.12, -0.06, ry=90 * k, rx=-7), plate=1, small=True)


# ---- The maul ----

def maul(m):
    """Held at the origin, its haft along +z. It strikes with the face at -y; three rockets behind drive it."""
    m.on('maul')
    turn = Matrix.Rotation(math.pi / 2, 4, 'X')
    way = lambda bm, z=0: placed(bm, Matrix.Translation((0, 0, z)) @ turn)
    haft = [(0.05, -1.62), (0.17, -1.6), (0.21, -1.5), (0.21, -1.32), (0.15, -1.26), (0.13, -1.22), (0.13, 2.3), (0.02, 2.3)]
    m.add('steel', way(lathe(haft, 24, 0.006)))
    # The grip, wound.
    wound = []
    for i in range(22):
        y = -0.95 + i * 0.085
        wound += [(0.145, y), (0.165, y + 0.02), (0.165, y + 0.06), (0.145, y + 0.08)]
    m.add('rubber', way(lathe(wound, 20)))
    m.add('cast', way(lathe([(0.15, 0.95), (0.2, 0.98), (0.2, 1.12), (0.16, 1.16)], 24, 0.01)), way(lathe([(0.15, 1.9), (0.24, 1.95), (0.28, 2.3), (0.34, 2.42), (0.34, 2.6)], 28, 0.01)))
    m.add('steel', *[lying(0.028, (0.17 * math.cos(a), 0.17 * math.sin(a), 1.1), (0.24 * math.cos(a), 0.24 * math.sin(a), 2.3), 10, 0.004) for a in (TAU * i / 4 + 0.4 for i in range(4))])
    # The head.
    h = Matrix.Translation((0, 0, 3.05))
    slice_ = lambda w, d, c, y: [(px, y, py) for px, py in octa(w, d, c)][::-1]
    m.add('forged', bevel(skin([slice_(1.02, 1.12, 0.2, -1.16), slice_(1.14, 1.24, 0.24, -1.08), slice_(1.14, 1.24, 0.24, -0.72), slice_(0.92, 1.02, 0.2, -0.56), slice_(0.92, 1.02, 0.2, -0.4)]), 0.03, 3), m=h)
    # Its face is cut into teeth.
    teeth = [placed(skin([[(px, 0, pz) for px, pz in rect(0.17, 0.19)][::-1], [(px, -0.07, pz) for px, pz in rect(0.11, 0.13)][::-1]]), at(ix * 0.2, -1.155, iz * 0.22)) for ix in (-2, -1, 0, 1, 2) for iz in (-2, -1, 0, 1, 2) if abs(ix) + abs(iz) < 4]
    m.add('forged', *teeth, m=h)
    m.add('cast', skin([slice_(0.8, 0.9, 0.16, -0.45), slice_(0.8, 0.9, 0.16, 0.62)]), m=h)
    # Coils show between the bands.
    for y in (-0.26, 0.0, 0.26):
        m.add('core', skin([slice_(0.84, 0.94, 0.17, y - 0.022), slice_(0.84, 0.94, 0.17, y + 0.022)]), m=h)
    for y in (-0.39, -0.13, 0.13, 0.39):
        m.add('gun', bevel(skin([slice_(0.94, 1.04, 0.2, y - 0.085), slice_(0.94, 1.04, 0.2, y + 0.085)]), 0.018, 2), m=h)
    # Plates on its cheeks.
    cheek = [(-0.3, -0.52), (0.3, -0.52), (0.36, -0.3), (0.36, 0.34), (0.24, 0.56), (-0.24, 0.56), (-0.36, 0.34), (-0.36, -0.3)]
    for k in (1, -1):
        m.add('paint', plate(cheek, panel(0.08, 0.03, 0.08, 0.035)), m=h @ at(k * 0.57, 0, 0, ry=90 * k))
        m.add('mark', plate(shrink(cheek, 0.16), slab(0.11, 0.012)), m=h @ at(k * 0.555, 0, 0, ry=90 * k))
        m.add('steel', heads(spots(cheek, 0.058, 0.4), 'bolt', r=0.026, h=0.022), m=h @ at(k * 0.57, 0, 0, ry=90 * k), small=True)
    m.add('under', plate([(-0.3, -0.5), (0.3, -0.5), (0.3, 0.5), (-0.3, 0.5)], grooved(0.08, 0.03, 0.06)), m=h @ at(0, 0, 0.6))
    # The rockets.
    m.add('cast', bevel(skin([slice_(0.92, 1.02, 0.2, 0.55), slice_(0.98, 1.08, 0.22, 0.66), slice_(0.9, 1.0, 0.2, 0.86)]), 0.025, 2), m=h)
    for z in (-0.32, 0.0, 0.32):
        m.add('burnt', placed(lathe([(0.1, 0), (0.09, 0.06), (0.15, 0.3), (0.16, 0.32), (0.145, 0.32), (0.08, 0.08), (0.02, 0.06)], 24, 0.003), at(0, 0.84, z)), m=h)
        m.add('steel', placed(ring(0.115, 0.018, 24, 6), at(0, 0.88, z)), m=h)


# ---- What is painted on ----

def decals(m):
    """(limb, plate, where, which way, up, picture, width): put on whatever is there by build.py."""
    d = m.decals.append
    for _, s in SIDES:
        d(('torso', 1, (1.0 * s, 2.24, 3), (0, 0, -1), (0, 1, 0), 'number' if s > 0 else 'stripes', 0.62 if s > 0 else 0.7))
    d(('padR', 1, (-3, 0.2, 0.0), (1, 0, 0), (0, 1, 0), 'bull', 0.7))
    d(('padL', 1, (3, 0.2, 0.0), (-1, 0, 0), (0, 1, 0), 'bull', 0.7))
    d(('padR', 1, (-0.25, 0.1, 3), (0, 0, -1), (0, 1, 0), 'number', 0.46))
    d(('padL', 1, (0.2, 0.32, 3), (0, 0, -1), (0, 1, 0), 'warning', 0.42))
    d(('thighR', 1, (-0.05, -1.1, 3), (0, 0, -1), (0, 1, 0), 'step', 0.4))
    d(('thighL', 2, (3, -0.7, 0.0), (-1, 0, 0), (0, 1, 0), 'hydraulic', 0.42))
    d(('thighR', 2, (-3, -0.7, 0.0), (1, 0, 0), (0, 1, 0), 'hydraulic', 0.42))
    d(('shinL', 1, (0.0, -1.15, 3), (0, 0, -1), (0, 1, 0), 'stripes', 0.5))
    d(('shinR', 1, (0.0, -1.15, 3), (0, 0, -1), (0, 1, 0), 'number', 0.44))
    d(('foreL', 1, (0.0, -1.3, 3), (0, 0, -1), (0, 1, 0), 'crush', 0.5))
    d(('foreR', 1, (0.0, -1.3, 3), (0, 0, -1), (0, 1, 0), 'hydraulic', 0.44))
    d(('pelvis', 1, (0.0, -0.3, 3), (0, 0, -1), (0, 1, 0), 'tow', 0.3))
    d(('torso', 0, (0.0, 3.05, -4), (0, 0, 1), (0, 1, 0), 'name', 0.9))
    d(('maul', 0, (3, 0.0, 3.05), (-1, 0, 0), (0, 0, 1), 'name', 0.62))
    d(('maul', 0, (-3, 0.0, 3.05), (1, 0, 0), (0, 0, 1), 'name', 0.62))


# The pictures on decals.jpg (textures.py draws them): how wide and how high each is, in pixels.
PICTURES = {'number': (256, 192), 'number2': (256, 192), 'stripes': (256, 96), 'bull': (256, 256), 'warning': (256, 160), 'step': (256, 96), 'hydraulic': (256, 128), 'crush': (256, 160), 'tow': (128, 96), 'name': (512, 128)}
