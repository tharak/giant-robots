"""What the realistic robots share: their joints, the machine under their armor, and ways to dress it. Each robot (aries.py and so
on) has its own shapes and its own armor on top. Taurus was built first and has its own body. See README.md."""

import math

import bpy  # noqa: F401, I001 (bmesh and mathutils are only there once bpy is)
import bmesh
from mathutils import Matrix

from kit import V, FRAME, TAU, along, at, bevel, bolt, box, ccw, clad, facing, grooved, heads, hose, hub, hull, inradius, lathe, merge, mirrored, ngon, octa, panel, placed, plate, plate_ring, raised, rect, ring, rod, shrink, slab, socket, spline, spots, sweep, vent

SIDES = (('R', -1), ('L', 1))
X90 = Matrix.Rotation(math.pi / 2, 4, 'X')
Z90 = Matrix.Rotation(math.pi / 2, 4, 'Z')


# ---- Small things ----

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


def horn(way, r, ridges=0.45, turns=95, high=0.035, n=20, steps=12, tip=0.012, power=0.72):
    """A horn along `way`, ridged near its root, thinning to a point."""
    def size(t):
        w = r * (1 - t) ** power + tip
        if t < ridges:
            w *= 1 + high * math.sin(t * turns) * (1 - t / ridges)
        return w

    return sweep(spline(way, steps), size, n)


def spike(r, h, n=16):
    """A cone from the origin up, a little hollow in its sides."""
    return lathe([(r, 0), (r * 0.62, h * 0.3), (r * 0.3, h * 0.65), (r * 0.04, h)], n)


def bellows(r, y0, y1, n=8, k=0.86):
    """A rubber sleeve about the y axis."""
    out, d = [], (y1 - y0) / n
    for i in range(n):
        y = y0 + i * d
        out += [(r * k, y), (r, y + d * 0.25), (r, y + d * 0.62), (r * k, y + d * 0.88)]
    return lathe(out, 32)


def blade(pts, t=0.08, edge=0.1, bev=0.004):
    """A blade of the outline `pts`, flat about z = 0 and `t` thick, ground down over `edge` to its rim, the same on both sides."""
    pts = ccw(pts)
    fit = min(edge, inradius(pts) * 0.9)
    from kit import skin
    ring_ = lambda d, z: [(x, y, z) for x, y in shrink(pts, d)]
    return bevel(skin([ring_(fit, -t / 2), ring_(0, -0.004), ring_(0, 0.004), ring_(fit, t / 2)]), bev, 1)


def sheet(way, wide, t=0.05, bow=0.0, steps=5):
    """A strip along the points `way`, `wide` (a number, or a function of 0 to 1) across x, `t` thick: a ribbon, or a tail's fin."""
    way = spline(way, steps)
    w = wide if callable(wide) else (lambda _: wide)
    rings = []
    for i, p in enumerate(way):
        d = (way[min(i + 1, len(way) - 1)] - way[max(i - 1, 0)]).normalized()
        n = d.cross(V((1, 0, 0))).normalized()
        x = V((1, 0, 0))
        k = w(i / (len(way) - 1)) / 2
        rings.append([p + x * k * a + n * (t * b + bow * k * (1 - a * a)) for a, b in ((-1, -0.12), (-0.5, -0.5), (0.5, -0.5), (1, -0.12), (1, 0.12), (0.5, 0.5), (-0.5, 0.5), (-1, 0.12))])
    from kit import skin
    return skin(rings)


# ---- Round armor: plates laid on a surface ----

class Turned:
    """The surface of the profile [(radius, y), ...] turned about the y axis. A place on it is (x, y): x metres round from the front at the radius `r`, y metres up along it."""

    def __init__(self, profile, r=None, wide=1.0, deep=1.0, smooth=6):
        way = spline([(a, b, 0) for a, b in profile], smooth) if smooth else [V((a, b, 0)) for a, b in profile]
        self.way = way
        self.size = [0.0]
        for a, b in zip(way, way[1:]):
            self.size.append(self.size[-1] + (b - a).length)
        self.long = self.size[-1]
        self.r = r or max(p.x for p in way)
        self.wide, self.deep = wide, deep

    def on(self, s):
        s = min(max(s, 0), self.long)
        k = next((i for i in range(1, len(self.size)) if self.size[i] >= s), len(self.size) - 1)
        t = (s - self.size[k - 1]) / max(1e-9, self.size[k] - self.size[k - 1])
        return self.way[k - 1].lerp(self.way[k], t)

    def at(self, x, y):
        p, a = self.on(y), x / self.r
        return V((max(p.x, 1e-4) * math.sin(a) * self.wide, p.y, max(p.x, 1e-4) * math.cos(a) * self.deep))

    def out(self, x, y):
        h = 0.01
        u = self.at(x + h, y) - self.at(x - h, y)
        v = self.at(x, min(self.long, y + h)) - self.at(x, max(0, y - h))
        n = u.cross(v)
        return n.normalized() if n.length > 1e-12 else V((0, 1 if y > self.long / 2 else -1, 0))

    def __call__(self, p):
        return self.at(p[0], p[1]) + self.out(p[0], p[1]) * p[2]

    def frame(self, x, y, lift=0.0):
        """A frame on it at (x, y), +z outwards."""
        return facing(self((x, y, lift)), self.out(x, y))

    def core(self, by, n=40):
        """A solid `by` smaller."""
        bm = lathe([(max(0.01, p.x - by), p.y) for p in self.way], n)
        return placed(bm, Matrix.Diagonal((self.wide, 1, self.deep, 1)))


def wrap(bm, f, step=(0.16, 0.16)):
    """A flat shape laid on the surface `f`, cut fine enough to bend."""
    for axis in (0, 1):
        if not step[axis]:
            continue
        lo, hi = min(v.co[axis] for v in bm.verts), max(v.co[axis] for v in bm.verts)
        n = max(1, round((hi - lo) / step[axis]))
        for i in range(1, n):
            co, no = V((0, 0, 0)), V((0, 0, 0))
            co[axis], no[axis] = lo + (hi - lo) * i / n, 1
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-4)
    for v in bm.verts:
        v.co = f(v.co)
    bm.normal_update()
    return bm


def tiles(xs, ys, gap=0.03, cut=0.0, shift=0.0):
    """The outlines between the lines `xs` and `ys`, `gap` apart, their corners cut by `cut`; every second row moved by `shift`: [(column, row, outline), ...]."""
    out = []
    for j, (y0, y1) in enumerate(zip(ys, ys[1:])):
        for i, (x0, x1) in enumerate(zip(xs, xs[1:])):
            dx = shift if j % 2 else 0
            w, h = x1 - x0 - gap, y1 - y0 - gap
            c = min(cut, w * 0.45, h * 0.45)
            pts = octa(w, h, c) if c > 0.004 else rect(w, h)
            out.append((i, j, [(x + (x0 + x1) / 2 + dx, y + (y0 + y1) / 2) for x, y in pts]))
    return out


def cover(m, f, outlines, layers, material='paint', plate_=1, place=None, bolts='rivet', rim=0.07, every=0.45, size=None, bev=0.012, step=(0.16, 0.16), lift=0.0):
    """Plates of the flat `outlines` laid on the surface `f`, with their bolts; `place`: where the surface is on the limb."""
    for k, pts in enumerate(outlines):
        pts = ccw(pts)
        room = inradius(pts)
        fit = [(min(d, room * 0.6), z + lift) for d, z in layers]
        # Its back is in the dark: thick enough there that its middle is not taken for an edge.
        fit[0] = (fit[0][0], min(fit[0][1], lift - 0.16))
        m.add(material, wrap(plate(pts, fit, bev), f, step), m=place, plate=plate_)
        if bolts and room > rim * 1.25:
            made = [placed(HEAD[bolts](**(size or {'r': 0.02})), facing(f((x, y, lift)), f.out(x, y))) for x, y in spots(pts, rim, every)]
            m.add('steel' if bolts == 'bolt' else material, merge(*made), m=place, plate=plate_, small=True)


def rivet_(r=0.02):
    from kit import rivet
    return rivet(r)


HEAD = {'bolt': lambda r=0.026, h=0.022: bolt(r, h), 'rivet': rivet_, 'socket': lambda r=0.024, h=0.022: socket(r, h)}


def cage(m, f, by, rows=4, ribs=10, place=None):
    """What a round body has under its plates: a dark core, ribs and rings."""
    m.add('gun', f.core(by), m=place)
    lift = -by * 0.72
    rows_ = [f.long * (i + 0.5) / rows for i in range(rows)]
    round_ = math.tau * f.r
    m.add('cast', *[sweep([f((round_ * i / 36, y, lift)) for i in range(37)], by * 0.24, 6) for y in rows_], m=place, plate=FRAME)
    m.add('gun', *[sweep([f((round_ * (k + 0.5) / ribs, f.long * i / 12, lift)) for i in range(13)], by * 0.3, 6) for k in range(ribs)], m=place, plate=FRAME)
    m.add('steel', *[placed(bolt(0.026, 0.022), f.frame(round_ * (k + 0.5) / ribs, y, lift + by * 0.26)) for k in range(ribs) for y in rows_], m=place, plate=FRAME, small=True)


# ---- Flat armor, by which way it looks ----

def fold(sections, s=1, both_=False):
    """The points of a body of eight-sided slices [(y, half width, half depth, x, z, corner), ...]; x is towards the outside of the side `s`."""
    out = []
    for y, w, d, *more in sections:
        x, z, c = (*more, 0, 0, 0.34)[:3] if len(more) < 3 else more
        c = more[2] if len(more) > 2 else 0.34
        for a in (1, -1):
            for b in (1, -1):
                out += [((x + a * w) * s, y, z + b * d * (1 - c)), ((x + a * w * (1 - c)) * s, y, z + b * d)]
    return out


def look(material='paint', plate_=1, kind='panel', k=1.0, t=0.14, **more):
    """How a plate is made: `kind` one of panel, line, slab, soft, raised, wedge; `k` its scale."""
    a = t * k
    layers = {
        'panel': lambda: panel(a, 0.036 * k, 0.08 * k, 0.04 * k),
        'line': lambda: grooved(a, 0.034 * k, 0.075 * k, 0.024 * k, 0.026 * k),
        'slab': lambda: slab(a, 0.04 * k),
        'soft': lambda: [(0, -a), (0, -0.06 * k), (0.018 * k, -0.026 * k), (0.06 * k, 0)],
        'raised': lambda: raised(a, 0.03 * k, 0.07 * k, 0.045 * k),
        'double': lambda: [(0, -a), (0, -0.05 * k), (0.02 * k, -0.035 * k), (0.07 * k, -0.035 * k), (0.07 * k, -0.01 * k), (0.085 * k, 0.005 * k)],
        'wedge': lambda: [(0, -a), (0, -0.02 * k), (0.16 * k, 0.075 * k)],
    }[kind]()
    return {'material': material, 'plate': plate_, 'layers': layers, 'size': {'r': 0.026 * k}, 'rim': 0.074 * k, 'every': 0.5, **more}


def dressed(s, ways, big=0.74):
    """A pick() for Mech.armor: `ways` has the look (look()) of the faces to the front, back, out(side), in(side), top, foot, edge (between front and side) and rear (between back and side)."""
    def pick(f):
        n = f['n']
        x = n.x * s
        way = ('top' if n.y > big else 'foot' if n.y < -big else 'front' if n.z > big else 'back' if n.z < -big else 'out' if x > big else 'in' if x < -big
               else 'edge' if n.z > 0 else 'rear')
        o = ways.get(way)
        return o(f) if callable(o) else o

    return pick


def across(*ys, lean=0.0, gap=None):
    """Cuts at the heights `ys` of a plate."""
    return lambda pts: [((-9, y - 9 * lean), (9, y + 9 * lean)) for y in ys]


def shell(m, limb, pts, pick, k=1.0, gap=None, inner=None, flat=15, own=None):
    """A hull of the points `pts` clad in plates as `pick` says, with the frame that shows once they are off. Returns its faces."""
    core, faces = clad(pts, gap or 0.03 * k, inner or 0.075 * k, flat)
    m.on(limb)
    m.add('gun', core)
    m.frame(core)
    m.armor(faces, pick, t=0.075 * k)
    m.on(limb)
    return faces


def outer(faces, way):
    """The largest of the faces that look `way`."""
    way = V(way).normalized()
    return max((f for f in faces if f['n'].dot(way) > 0.6), key=lambda f: f['area'])


# ---- The machine ----

def limbs(shoulder=(2.2, 2.2, -0.1), hip=1.0, neck=(0, 2.75, 0.4), elbow=0.24, knee=0.1, grip=0.72, weapon=None, more=None):
    """The joints of a robot; `weapon`: (its limb, where), or it is held in the right hand, `grip` below the wrist."""
    x, y, z = shoulder
    out = {'pelvis': (None, (0, 4.75, 0)), 'torso': ('pelvis', (0, 0.55, 0)), 'head': ('torso', neck)}
    for s, k in SIDES:
        out |= {f'pad{s}': ('torso', (x * k, y, z)), f'up{s}': ('torso', (x * k, y, z)), f'fore{s}': (f'up{s}', (elbow * k, -1.8, 0)), f'hand{s}': (f'fore{s}', (0, -2.05, 0.05)),
                f'thigh{s}': ('pelvis', (hip * k, -0.15, 0)), f'shin{s}': (f'thigh{s}', (knee * k, -1.95, 0.1)), f'foot{s}': (f'shin{s}', (0, -1.95, -0.1))}
    out['weapon'] = weapon or ('handR', (0, -grip, 0))
    return out | (more or {})


def hips(m, k=1.0, w=1.0, d=1.0):
    """The cast middle of the pelvis, the turntable on it and the axles of the hips."""
    hip = m.limbs['thighL'][1][0]
    m.on('pelvis')
    in_ = hip - 0.42 * k
    m.add('cast', hull([(x * a, y, z * d) for x in (1, -1) for a, y, z in ((in_ + 0.02, 0.34, 0.46), (in_ + 0.02, 0.34, -0.46), (in_ + 0.2 * k, 0.1, 0.5), (in_ + 0.2 * k, 0.1, -0.5), (in_ + 0.1 * k, -0.48, 0.38), (in_ + 0.1 * k, -0.48, -0.38), (in_ * 0.6, -0.7, 0.22), (in_ * 0.6, -0.7, -0.22))], 0.035))
    m.add('steel', lathe([(0.7 * w, 0.3), (0.84 * w, 0.32), (0.84 * w, 0.44), (0.78 * w, 0.47), (0.58 * w, 0.47)], 44, 0.008))
    m.add('steel', heads(ngon(18, 0.77 * w), 'socket', r=0.028, h=0.026), m=at(0, 0.46, 0, rx=-90), small=True)
    for _, s in SIDES:
        h = hub(0.46 * k, 0.18 * k, 10)
        place = at((hip - 0.34 * k) * s, -0.15, 0, ry=0 if s > 0 else 180)
        m.add('steel', merge(h['disc'], h['bolts']), m=place)
        m.add('cast', h['cap'], m=place)
    m.add('rubber', *[hose([(in_ * s, -0.46, -0.4 * d), ((in_ + 0.22 * k) * s, -0.6, -0.56 * d), ((in_ + 0.42 * k) * s, -0.4, -0.46 * d), ((in_ + 0.5 * k) * s, -0.12, -0.3 * d)], 0.04, 14) for _, s in SIDES])


def spine(m, k=1.0, wide=(0.8, 1.45, 1.6, 1.3), deep=(0.6, 0.85, 0.85, 0.65), high=(0.42, 1.2, 2.0, 2.7), pistons=True):
    """The waist's sleeve, the cast trunk behind the armor and the hydraulics that hold it up. `wide` and `deep`: half of its size at the heights `high`."""
    m.on('torso')
    m.add('rubber', bellows(0.68 * k, -0.1, 0.62, 9))
    m.add('cast', hull([(x * w, y, z * d) for x in (1, -1) for w, d, y in zip(wide, deep, high) for z in (1, -1)], 0.045))
    m.add('cast', lathe([(0.72 * k, 0.36), (0.8 * k, 0.4), (0.8 * k, 0.54), (0.7 * k, 0.58)], 44, 0.01))
    if not pistons:
        return
    for _, s in SIDES:
        for z, r in ((1, 0.068), (-1, 0.075)):
            m.pistons.append(('pelvis', (0.58 * k * s, 0.36, 0.52 * k * z), 'torso', (wide[1] * 0.72 * s, 0.98, deep[1] * 1.08 * z), r * k))
        m.add('steel', *[placed(box(0.14 * k, 0.18, 0.18 * k, 0.02), at(wide[1] * 0.72 * s, 1.04, deep[1] * 1.05 * z)) for z in (1, -1)])
        m.add('rubber', hose([(0.4 * k * s, 0.45, 0.58 * k), (0.48 * k * s, 0.2, 0.74 * k), (0.36 * k * s, -0.05, 0.62 * k)], 0.045, 16), hose([(0.28 * k * s, 0.5, -0.56 * k), (0.34 * k * s, 0.2, -0.74 * k), (0.26 * k * s, -0.08, -0.56 * k)], 0.052, 14))


def belly(m, rows, material='under', bend=1.5, kind='line', k=0.8, plate_=3):
    """Plates over the waist, each over the one below: (y, half width, height, z, lean)."""
    for y, w, h, z, lean in rows:
        pts = [(-w * 0.86, -h / 2), (w * 0.86, -h / 2), (w, h * 0.15), (w * 0.92, h / 2), (-w * 0.92, h / 2), (-w, h * 0.15)]
        o = look(material, plate_, kind, k)
        m.add(material, plate(pts, o['layers'], bend=bend), m=at(0, y, z, rx=lean), plate=plate_)
        m.add('steel', heads([(x * w * 0.78, 0.0) for x in (-1, 1)], 'socket', bend=bend, r=0.03, h=0.026), m=at(0, y, z, rx=lean), plate=plate_, small=True)


def flanks(m, rows, material='paint', kind='line', k=0.85, plate_=3, turn=48):
    """Ribs down each side of the trunk: (y, x, z, height, half width)."""
    for _, s in SIDES:
        for y, x, z, h, w in rows:
            pts = [(-w, -h / 2), (w * 0.72, -h / 2), (w * 1.05, 0), (w * 0.86, h / 2), (-w * 1.1, h / 2)]
            place = at(x * s, y, z, ry=turn * s, rx=12)
            o = look(material, plate_, kind, k)
            m.add(material, plate(pts if s > 0 else [(-a, b) for a, b in pts], o['layers']), m=place, plate=plate_)
            m.add('steel', heads([(w * 0.66 * s, 0.02), (-w * 0.8 * s, 0.02)], 'rivet', r=0.024 * k), m=place, plate=plate_, small=True)


def sockets(m, k=1.0):
    """Where the arms go into the trunk."""
    x, y, z = m.limbs['padL'][1]
    m.on('torso')
    for _, s in SIDES:
        m.add('cast', lathe([(0.74 * k, x - 1.02 * k), (0.74 * k, x - 0.64 * k), (0.66 * k, x - 0.55 * k), (0.5 * k, x - 0.52 * k), (0.47 * k, x - 0.3 * k)], 40, 0.015), m=at(0, y, z, rz=-90 * s))
        m.add('steel', *[placed(bolt(0.036 * k, 0.03 * k), facing(((x - 0.64 * k) * s, y + 0.66 * k * math.cos(a), z + 0.66 * k * math.sin(a)), (s, 0, 0))) for a in (TAU * i / 14 for i in range(14))], small=True)


def reactor(m, place, r=0.4, bars=(0, 60, 120), plate_=None, ring_='steel', deep=0.4):
    """A window on the light of the core: a ring bolted on, a cage of bars, and the glow behind them."""
    k = r / 0.46
    m.add(ring_, lathe([(0.46 * k, -0.12), (0.46 * k, 0.06 * k), (0.43 * k, 0.1 * k), (0.34 * k, 0.1 * k), (0.31 * k, 0.06 * k), (0.3 * k, -0.06), (0.02, -0.07)], 44, 0.008), m=place @ X90, plate=plate_)
    m.add('steel', heads(ngon(12, 0.385 * k), 'bolt', 0.1 * k, r=0.028 * k, h=0.026 * k), m=place, small=True, plate=plate_)
    m.add('cast', lathe([(0.5 * k, -deep), (0.52 * k, -0.2 * k), (0.48 * k, -0.12 * k), (0.3 * k, -0.12 * k)], 40, 0.012), m=place @ X90, plate=plate_)
    m.add('core', lathe([(0.29 * k, -0.05), (0.26 * k, 0.0), (0.16 * k, 0.03 * k), (0.02, 0.04 * k)], 32), m=place @ X90, plate=plate_)
    if bars:
        m.add('gun', *[placed(box(0.62 * k, 0.032 * k, 0.045 * k, 0.008, 1), at(0, 0, 0.07 * k, rz=a)) for a in bars], placed(ring(0.15 * k, 0.02 * k, 24, 8), at(0, 0, 0.07 * k, rx=90)), m=place, plate=plate_)


def louvre(m, place, w, h, n=6, deep=0.1, material='paint', lean=35, frame=0.045, plate_=None):
    v = vent(w, h, n, deep, lean, frame)
    m.add(material, v['frame'], m=place, plate=plate_)
    m.add('gun', v['slats'], m=place, plate=plate_)
    m.add('dark', v['back'], m=place, plate=plate_)
    m.add('steel', heads(spots(rect(w, h), frame / 2, 0.36), 'rivet', r=0.012), m=place, small=True, plate=plate_)


def nape(m, r=0.4, lean=30, drop=0.4, ribs=6):
    """The neck, from the trunk up to the head's joint."""
    x, y, z = m.limbs['head'][1]
    m.on('torso')
    place = at(x, y, z, rx=lean) @ at(0, -drop, 0)
    m.add('cast', lathe([(r * 1.5, -0.32), (r * 1.5, 0.02), (r * 1.28, 0.09), (r, 0.1)], 32, 0.014), m=place)
    m.add('rubber', bellows(r * 0.95, 0.04, drop, ribs), m=place)
    m.on('head')
    m.add('cast', lathe([(r * 0.86, -0.24), (r, -0.08), (r, 0.08), (r * 0.7, 0.24)], 28, 0.018))


def arm_bones(m, name, s, k=1.0, hoses=True, pistons=True):
    """The machine of an arm from the shoulder to the wrist, `k` as thick as Taurus's."""
    x = lambda v: v * s
    e = m.limbs[f'fore{name}'][1][0] * s
    m.on(f'up{name}')
    m.add('gun', lathe([(0.54 * k * math.sin(a), -0.54 * k * math.cos(a)) for a in (math.pi * i / 14 for i in range(1, 14))], 32))
    h = hub(0.42 * k, 0.15 * k, 8)
    place = at(x(0.48 * k), 0, 0, ry=0 if s > 0 else 180)
    m.add('steel', merge(h['disc'], h['bolts']), m=place)
    m.add('cast', h['cap'], m=place)
    m.add('cast', hull([(x(a), y, z) for a, y, z in ((-0.3 * k, -0.3, 0.32 * k), (0.32 * k, -0.3, 0.32 * k), (-0.3 * k, -0.3, -0.32 * k), (0.32 * k, -0.3, -0.32 * k), (e - 0.32 * k, -1.5, 0.26 * k), (e + 0.24 * k, -1.5, 0.26 * k), (e - 0.32 * k, -1.5, -0.26 * k), (e + 0.24 * k, -1.5, -0.26 * k))], 0.035))
    if hoses:
        m.add('rubber', hose([(x(-0.18 * k), -0.35, -0.4 * k), (x(-0.1 * k), -0.8, -0.56 * k), (x(e - 0.22 * k), -1.3, -0.54 * k), (x(e - 0.1 * k), -1.75, -0.4 * k)], 0.05 * k, 14), hose([(x(0.05 * k), -0.35, -0.45 * k), (x(0.12 * k), -0.8, -0.6 * k), (x(e), -1.3, -0.56 * k), (x(e + 0.08 * k), -1.75, -0.4 * k)], 0.036 * k, 0))
        m.add('steel', clamp((x(e / 3), -0.98, -0.46 * k), (0, 0, -1), 0.09 * k))
    m.add('cast', *[placed(box(0.18 * k, 0.6, 0.48 * k, 0.035), at(x(e + d * k), -1.62, 0)) for d in (-0.35, 0.35)])
    if pistons:
        for a, b in ((-0.2, -0.13), (0.14, 0.13)):
            m.pistons.append((f'up{name}', (x(a * k + e * 0.4), -0.55, 0.46 * k), f'fore{name}', (x(b * k), -0.42, 0.54 * k), 0.062 * k))
    m.on(f'fore{name}')
    m.add('steel', lathe([(0.28 * k, -0.24 * k), (0.34 * k, -0.22 * k), (0.34 * k, 0.22 * k), (0.28 * k, 0.24 * k)], 32, 0.01), m=Z90)
    for j in (1, -1):
        h = hub(0.32 * k, 0.105 * k, 8)
        place = at(0.45 * k * j, 0, 0, ry=0 if j > 0 else 180)
        m.add('steel', merge(h['disc'], h['bolts']), m=place)
        m.add('cast', h['cap'], m=place)
    m.add('cast', hull([(a * k, y, z * k) for a in (-0.3, 0.3) for y, z in ((-0.12, 0.27), (-0.12, -0.27), (-1.75, 0.25), (-1.75, -0.25))], 0.035))
    q = max(k, 0.8)
    m.add('steel', lathe([(0.34 * q, -1.98), (0.4 * q, -1.95), (0.4 * q, -1.8), (0.34 * q, -1.76)], 32, 0.01))
    m.add('steel', heads(ngon(12, 0.37 * q), 'socket', r=0.02, h=0.018), m=at(0, -1.97, 0, rx=90), small=True)
    if hoses:
        m.add('rubber', hose([(x(-0.28 * k), -0.2, -0.32 * k), (x(-0.46 * k), -0.6, -0.54 * k), (x(-0.44 * k), -1.3, -0.58 * k), (x(-0.28 * k), -1.85, -0.36 * k)], 0.04 * k, 16))


def leg_bones(m, name, s, k=1.0):
    """The machine of a leg from the hip to the ankle."""
    x = lambda v: v * s
    e = m.limbs[f'shin{name}'][1][0] * s
    m.on(f'thigh{name}')
    m.add('steel', lathe([(0.38 * k, -0.32 * k), (0.45 * k, -0.3 * k), (0.45 * k, 0.28 * k), (0.38 * k, 0.3 * k)], 32, 0.012), m=Z90)
    h = hub(0.4 * k, 0.13 * k, 8)
    place = at(x(0.34 * k), 0, 0, ry=0 if s > 0 else 180)
    m.add('steel', merge(h['disc'], h['bolts']), m=place)
    m.add('cast', h['cap'], m=place)
    m.add('cast', hull([(x(a), y, z) for a, y, z in ((-0.27 * k, -0.2, 0.36 * k), (0.3 * k, -0.2, 0.36 * k), (-0.27 * k, -0.2, -0.36 * k), (0.3 * k, -0.2, -0.36 * k), (e - 0.28 * k, -1.7, 0.36 * k), (e + 0.28 * k, -1.7, 0.36 * k), (e - 0.28 * k, -1.7, -0.27 * k), (e + 0.28 * k, -1.7, -0.27 * k))], 0.035))
    m.add('cast', *[placed(box(0.16 * k, 0.6, 0.56 * k, 0.035), at(x(e + d * k), -1.78, 0.08)) for d in (-0.33, 0.33)])
    m.add('rubber', hose([(x(-0.22 * k), -0.2, -0.44 * k), (x(-0.32 * k), -0.7, -0.64 * k), (x(-0.18 * k), -1.3, -0.56 * k), (x(-0.05 * k), -1.85, -0.32 * k)], 0.05 * k, 14))
    for a, b in ((0.26, 0.18), (-0.06, -0.18)):
        m.pistons.append((f'thigh{name}', (x(a * k), -0.75, -0.6 * k), f'shin{name}', (x(b * k), -0.5, -0.68 * k), 0.075 * k))
    m.on(f'shin{name}')
    m.add('steel', lathe([(0.3 * k, -0.21 * k), (0.36 * k, -0.19 * k), (0.36 * k, 0.19 * k), (0.3 * k, 0.21 * k)], 32, 0.01), m=Z90)
    for j in (1, -1):
        h = hub(0.34 * k, 0.105 * k, 8)
        place = at(0.42 * k * j, 0, 0, ry=0 if j > 0 else 180)
        m.add('steel', merge(h['disc'], h['bolts']), m=place)
        m.add('cast', h['cap'], m=place)
    m.add('cast', hull([(a * k, y, z) for a in (-0.29, 0.29) for y, z in ((-0.12, 0.3 * k), (-0.12, -0.3 * k), (-1.7, 0.22 * k), (-1.7, -0.32 * k))], 0.035))
    m.add('rubber', *[hose([(j * 0.4 * k, -0.2, -0.32 * k), (j * 0.52 * k, -0.4, -0.54 * k), (j * 0.46 * k, -1.1, -0.68 * k), (j * 0.27 * k, -1.72, -0.36 * k)], 0.036 * k, 16) for j in (1, -1)])
    for j in (1, -1):
        m.pistons.append((f'shin{name}', (j * 0.18 * k, -1.2, -0.54 * k), f'foot{name}', (j * 0.18 * k, 0.02, -0.54 * k), 0.062 * k))
        m.pistons.append((f'shin{name}', (j * 0.26 * k, -1.35, 0.44 * k), f'foot{name}', (j * 0.26 * k, -0.12, 0.48 * k), 0.05 * k))


def ankle(m, name, k=1.0):
    """The joint of a foot, and the cast block under it."""
    m.on(f'foot{name}')
    m.add('steel', lathe([(0.24 * k, -0.4 * k), (0.3 * k, -0.38 * k), (0.3 * k, 0.38 * k), (0.24 * k, 0.4 * k)], 28, 0.012), m=Z90)
    m.add('steel', *[placed(lathe([(0.19 * k, 0), (0.19 * k, 0.055), (0.14 * k, 0.08), (0.02, 0.08)], 6, 0.01), at(j * 0.4 * k, 0, 0, rz=-90 * j)) for j in (1, -1)])
    m.add('cast', hull([(a * j * k, y, z * k) for j in (1, -1) for a, y, z in ((0.32, 0.05, 0.27), (0.32, 0.05, -0.27), (0.44, -0.38, 0.55), (0.42, -0.38, -0.5), (0.46, -0.54, 0.62), (0.43, -0.54, -0.55))], 0.035))
    m.add('steel', *[placed(box(0.12 * k, 0.18, 0.15 * k, 0.02), at(j * 0.18 * k, -0.02, -0.52 * k)) for j in (1, -1)])


def sole(m, name, pts, material='rubber'):
    """What the foot stands on: the outline `pts` (x, z) at the floor."""
    m.on(f'foot{name}')
    m.add(material, placed(plate(pts, [(0, -0.1), (0, -0.015), (0.015, 0)], 0.01, 1), at(0, -0.6, 0, rx=90)))


def guards(m, name, s, k=1.0, material=('paint', 'under'), kind='panel'):
    """Plates over the ankle, on both sides."""
    m.on(f'foot{name}')
    for j in (1, -1):
        pts = [(-0.4 * k, -0.34), (0.42 * k, -0.34), (0.34 * k, 0.02), (0.15 * k, 0.24), (-0.15 * k, 0.24), (-0.34 * k, 0.02)]
        o = look(material[0 if j * s > 0 else 1], 1, kind, 0.75)
        place = at(j * 0.56 * k, -0.12, -0.05, ry=90 * j, rx=-7)
        m.add(o['material'], plate(pts, o['layers']), m=place, plate=1)
        m.add(o['material'], heads(spots(pts, 0.05, 0.45), 'rivet', r=0.018), m=place, plate=1, small=True)


def hand(m, name, s, q=1.0, grip=0.09, back='paint', claws=0.0, fingers=4):
    """A hand `q` the size of Taurus's, its fingers round a grip of the radius `grip`; with `claws` that long."""
    x = lambda v: v * s
    limb = f'hand{name}'
    first = len(m.shapes)
    m.on(limb)
    m.add('gun', lathe([(0.02, -0.12), (0.3, -0.1), (0.34, 0.02), (0.28, 0.14), (0.02, 0.16)], 28))
    m.add('cast', hull([(a, y, z) for z in (0.4, -0.4) for a, y in ((-0.28, -0.08), (0.28, -0.08), (-0.36, -0.3), (0.34, -0.3), (-0.3, -0.5), (0.26, -0.5))], 0.05))
    pts = octa(0.86, 0.42, 0.1)
    place = at(x(0.4), -0.28, 0, ry=90 * s, rx=8)
    m.add(back, plate(pts, panel(0.1, 0.03, 0.06, 0.03)), m=place, plate=1)
    m.add(back, heads(spots(pts, 0.05, 0.4), 'rivet', r=0.018), m=place, plate=1, small=True)
    c = V((0, -0.72, 0))

    def finger(z, angles, r, w):
        joints = [c + V((x(math.cos(a)) * r, math.sin(a) * r, z)) for a in map(math.radians, angles)]
        for i, (a, b) in enumerate(zip(joints, joints[1:])):
            d = (b - a).length
            m.add('gun' if i else 'cast', placed(box(w, d * 0.92, 0.17 - 0.015 * i, 0.028), along(a, b) @ at(0, d / 2, 0, ry=90)))
            m.add('steel', placed(lathe([(0.075, -w * 0.56), (0.075, w * 0.56)], 14, 0.01), Matrix.Translation(a) @ X90))
            out = ((a + b) / 2 - c)
            out.z = 0
            if i < 2:
                m.add('steel', placed(box(w * 0.86, d * 0.62, 0.05, 0.014), facing((a + b) / 2 + out.normalized() * 0.1, out, (0, 0, 1)) @ at(rz=90)))
            elif claws:
                tip = b + (b - a).normalized() * claws + out.normalized() * claws * 0.25
                m.add('horn', horn([a + out.normalized() * 0.09, b + out.normalized() * 0.1, tip], w * 0.55, 0, n=12, steps=5))

    r = grip / q + 0.17
    where = {4: (-0.3, -0.1, 0.1, 0.3), 3: (-0.26, 0.0, 0.26)}[fingers]
    for z in where:
        finger(z, (48, -12, -78, -150), r, 0.165 if fingers == 4 else 0.2)
    finger(0.24, (140, 196, 250), r + 0.03, 0.18)
    for of, _, _, bm, _ in m.shapes[first:]:
        placed(bm, Matrix.Diagonal((q, q, q, 1)))


def grown(m, limb, by, first=0):
    """What is on the limb already, `by` as large."""
    for of, _, _, bm, _ in m.shapes[first:]:
        if of == limb:
            placed(bm, Matrix.Diagonal((by, by, by, 1)))


def lens(m, place, slit, brow=None, rim='gun', material='eye', k=1.0, plate_=None):
    """An eye: the outline `slit`, deep in a rim, and over it `brow`: (outline, how far up, material)."""
    m.add(rim, plate_ring(shrink(slit, -0.045 * k), slit, 0.1 * k, 0.012 * k), m=place @ at(0, 0, 0.05 * k), plate=plate_)
    m.add(material, plate(slit, [(0, -0.03 * k), (0, 0), (0.03 * k, 0.012 * k)], 0, 1), m=place @ at(0, 0, -0.01 * k), plate=plate_)
    if brow:
        pts, up, mat = brow
        m.add(mat, plate(pts, slab(0.18 * k, 0.028 * k)), m=place @ at(0, up, 0.05 * k, rx=10), plate=1)


def flip(pts, s):
    """An outline for the side `s`."""
    return pts if s > 0 else [(-x, y) for x, y in pts]


def haft(m, y0, y1, r=0.1, wound=None, material='steel', pommel=True):
    """A shaft along +z of the weapon, wound from `wound[0]` to `wound[1]`."""
    way = X90
    ends = [(r * 0.4, y0), (r * 1.35, y0 + 0.02), (r * 1.6, y0 + 0.12), (r * 1.6, y0 + 0.28), (r * 1.15, y0 + 0.34)] if pommel else [(r * 0.9, y0), (r, y0 + 0.02)]
    m.add(material, lathe([*ends, (r, y0 + 0.4 if pommel else y0 + 0.03), (r, y1), (0.02, y1)], 22, 0.005), m=way)
    if wound:
        a, b = wound
        n = max(4, round((b - a) / 0.085))
        out = []
        for i in range(n):
            y = a + (b - a) * i / n
            d = (b - a) / n
            out += [(r * 1.08, y), (r * 1.25, y + d * 0.24), (r * 1.25, y + d * 0.7), (r * 1.08, y + d * 0.94)]
        m.add('rubber', lathe(out, 18), m=way)


# ---- Larger parts more than one of them has ----

def pipe(m, foot, way, long=1.2, r=0.16, bends=None, shield=True):
    """An exhaust from `foot` the way `way`, its mouth burnt. Returns where its breath comes out: (place, way)."""
    way = V(way).normalized()
    place = along(V(foot), V(foot) + way)
    m.add('burnt', lathe([(r, 0), (r, long * 0.96), (r * 1.09, long * 0.97), (r * 1.09, long), (r * 0.88, long), (r * 0.82, long * 0.7), (0.02, long * 0.69)], 26, 0.004), m=place)
    m.add('steel', *[placed(ring(r * 1.09, r * 0.11, 26, 8), at(0, long * t, 0)) for t in (0.24, 0.8)], m=place)
    if shield:
        bars = [placed(box(r * 0.34, long * 0.46, 0.012, 0.004, 1), at(r * 1.5 * math.sin(a), long * 0.52, r * 1.5 * math.cos(a), ry=math.degrees(a))) for a in (TAU * k / 9 for k in range(9))]
        m.add('steel', merge(*bars, *[placed(ring(r * 1.5, r * 0.09, 26, 6), at(0, long * t, 0)) for t in (0.3, 0.52, 0.74)]), m=place)
    m.add('cast', lathe([(r * 2.0, -0.2), (r * 2.0, 0.06), (r * 1.6, 0.14), (r * 1.2, 0.16)], 26, 0.01), m=place)
    m.add('steel', heads(ngon(8, r * 1.72), 'bolt', r=0.02, h=0.018), m=place @ at(0, 0.075, 0, rx=-90), small=True)
    if bends:
        m.add('burnt', hose([*bends, foot], r * 0.78, 0, 14))
    end = V(foot) + way * long
    return tuple(end), tuple(way)


def backpack(m, pts, k=0.9, material='paint', vents=1, louvre_=None):
    """The engine on its back: a clad box of the points `pts` with louvres in its back. Returns its faces."""
    faces = None

    def pick(f):
        if f['n'].z < -0.8 and f['area'] > 0.3:
            return None
        return look(material if abs(f['n'].x) > 0.5 or f['n'].y > 0.3 else 'under', 2 if f['n'].y > 0.4 else 0, 'panel', k)

    faces = shell(m, 'torso', pts, pick, k)
    back = max((f for f in faces if f['n'].z < -0.6), key=lambda f: f['area'])
    wide, high = (max(abs(p[i]) for p in back['pts']) for i in (0, 1))
    w, h = louvre_ or (wide * 1.7 / vents - 0.06, high * 1.7)
    for i in range(vents):
        louvre(m, back['m'] @ at((i - (vents - 1) / 2) * (w + 0.07), 0, 0.08), w, h, max(4, round(h / 0.12)), 0.11, material)
    return faces


def curl(r=0.2, turns=1.6, n=7, steps=18):
    """A lock of wool cast in metal, on z = 0: a coil that rises to its middle."""
    way = []
    for i in range(steps + 1):
        t = i / steps
        a, q = t * turns * TAU, r * 0.74 * (1 - t * 0.94)
        way.append((q * math.cos(a), q * math.sin(a), r * (0.16 + 0.42 * t)))
    return sweep([V(p) for p in way], lambda t: r * (0.3 - 0.1 * t), n)


def wool(m, f, rows, r=0.2, place=None, material='paint', plate_=2, seed=1, spare=None):
    """Curls in rows on the surface `f`: rows of (height, from, to, how many), angles in degrees from the front."""
    import random
    rng = random.Random(seed)
    for y, a, b, n in rows:
        for i in range(n):
            deg = a + (b - a) * (i + 0.5) / n
            if spare and spare(deg, y):
                continue
            x = math.radians(deg) * f.r
            size = r * rng.uniform(0.9, 1.12)
            bm = curl(size)
            if rng.random() < 0.5:
                bm = placed(bm, Matrix.Diagonal((-1, 1, 1, 1)))
            m.add(material, bm, m=(place or Matrix()) @ f.frame(x, y, 0.0) @ at(rz=rng.uniform(0, 360)), plate=plate_)


def hoof(m, name, s, k=1.0, material='forged', long=1.0, instep='paint'):
    """A cloven hoof of worn steel under a clad instep."""
    ankle(m, name, k)
    pts = [(a * j * k, y, z * k * long) for j in (1, -1) for a, y, z in ((0.34, 0.1, 0.25), (0.53, -0.12, 0.2), (0.59, -0.46, 0.2), (0.59, -0.46, 0.78), (0.47, -0.2, 0.82), (0.32, -0.12, 0.88), (0.34, -0.46, 0.93))]
    shell(m, f'foot{name}', pts, lambda f: None if f['n'].y < -0.6 or f['n'].z < -0.6 else look(instep if f['n'].y > 0.3 else 'under', 1, 'panel', 0.78), 0.8)
    for j in (1, -1):
        toe = [(j * a * k, y, z * k * long) for a, y, z in ((0.05, -0.14, 0.78), (0.48, -0.2, 0.76), (0.07, -0.3, 1.24), (0.42, -0.34, 1.2), (0.05, -0.62, 0.74), (0.65, -0.62, 0.7), (0.07, -0.62, 1.48), (0.5, -0.62, 1.37), (0.65, -0.5, 0.86))]
        m.add(material, hull(toe, 0.04, 3))
        m.add('steel', placed(bolt(0.045, 0.036), facing((j * 0.28 * k, -0.21, 0.95 * k * long), (0, 0.9, 0.3))))
        sole(m, name, [(j * a * k, z * k * long) for a, z in ((0.07, 0.76), (0.61, 0.74), (0.48, 1.33), (0.09, 1.43))])
    m.add(material, hull([(a * j * k, y, z * k) for j in (1, -1) for a, y, z in ((0.28, -0.12, -0.38), (0.38, -0.62, -0.36), (0.22, -0.3, -0.8), (0.3, -0.62, -0.9), (0.4, -0.4, -0.38))], 0.04, 3))
    sole(m, name, rect(0.95 * k, 1.5 * k, 0, -0.1 * k))
    guards(m, name, s, k)


def sword(m, long=3.4, wide=0.42, t=0.12, grip=0.6, tip=0.5, guard=None, glow=True, taper=0.75, material='forged'):
    """A blade along +z of the weapon, its edges up and down (-y strikes), and its hilt. `guard`: the outline (y, x) of what keeps the hand."""
    haft(m, -grip, 0.52, 0.1, (-grip + 0.42, 0.46))
    z0 = 0.62
    # On its outline x is across the blade and y along it.
    lay = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, z0), (0, 0, 0, 1)))
    w, e = wide / 2, wide / 2 * taper
    m.add(material, blade([(-w, 0), (w, 0), (e, long - tip), (e * 0.45, long - tip * 0.25), (0, long), (-e * 0.72, long - tip * 0.62), (-e, long - tip)], t, w * 0.62), m=lay)
    if glow:
        # The channel down its middle, lit.
        for k in (1, -1):
            m.add('gun', plate([(-w * 0.32, 0.05), (w * 0.32, 0.05), (e * 0.26, long - tip * 1.5), (0, long - tip * 1.2), (-e * 0.26, long - tip * 1.5)], [(0, -0.01), (0, 0.008), (0.008, 0.014)], 0), m=lay @ at(0, 0, k * t / 2, ry=0 if k > 0 else 180))
            m.add('core', plate([(-w * 0.14, 0.12), (w * 0.14, 0.12), (e * 0.1, long - tip * 1.75), (-e * 0.1, long - tip * 1.75)], [(0, 0), (0, 0.018), (0.006, 0.022)], 0), m=lay @ at(0, 0, k * t / 2, ry=0 if k > 0 else 180))
    if guard:
        m.add('gilt', plate(guard, raised(0.2, 0.03, 0.05, 0.03)), m=lay @ at(0, -0.02, 0.1))
        m.add('gilt', plate(guard, raised(0.1, 0.03, 0.05, 0.03)), m=lay @ at(0, -0.02, -0.1, ry=180))
    m.add('steel', box(t * 1.9, wide * 0.8, 0.3, 0.03), m=at(0, 0, z0 - 0.02))
    m.info['weapon'] = {'kind': 'saber', 'face': (0, -wide * 0.42, z0 + long * 0.72), 'goes': (0, -1, 0)}


def shield(m, name, s, pts, mark=None, materials=('paint', 'mark', 'gilt'), bend=2.2, x=0.86, y=-0.95, k=1.0, rim=0.16, boss=True, lean=0):
    """A shield on the outside of the forearm: the outline `pts`, y towards the elbow; `mark`: what is on it, or a smaller one of the same."""
    limb = f'fore{name}'
    m.on(limb)
    place = at(x * s, y, 0, ry=90 * s) @ at(rz=lean * s)
    pts = flip(pts, s)
    m.add('gun', *[placed(box(0.5, 0.14, 0.46, 0.03), at((x - 0.24) * s, y + d, 0, ry=90)) for d in (0.35, -0.35)])
    m.add('steel', *[lying(0.05, (0.42 * s, y + d, 0.24 * j), ((x - 0.06) * s, y + d * 1.4, 0.3 * j), 12, 0.006) for d in (0.35, -0.35) for j in (1, -1)])
    m.add('gun', plate(shrink(pts, 0.04), slab(0.1, 0.02), bend=bend), m=place)
    m.add(materials[0], plate(pts, [(0, -0.05), (0, 0.06 * k), (0.03, 0.09 * k), (rim, 0.09 * k), (rim + 0.02, 0.06 * k), (rim + 0.05, 0.06 * k)], bend=bend), m=place, plate=1)
    m.add(materials[2], heads(spots(pts, rim * 0.5, 0.36), 'bolt', 0.09 * k, bend=bend, r=0.026, h=0.022), m=place, plate=1, small=True)
    inner = flip(mark, s) if mark else shrink(pts, rim + 0.09)
    m.add(materials[1], plate(inner, raised(0.05, 0.02, 0.07, 0.035), bend=bend), m=place @ at(0, 0, 0.1 * k), plate=1)
    if boss:
        m.add(materials[2], lathe([(0.24, 0), (0.24, 0.05), (0.2, 0.08), (0.14, 0.1), (0.06, 0.2), (0.01, 0.22)], 24, 0.01), m=place @ at(0, 0, 0.16 * k) @ X90, plate=1)
    return place


def tail(m, parent, joints):
    """Joints one after the other from `parent`: places, each from the one before. Their names, for the game to move."""
    names = []
    for i, p in enumerate(joints):
        name = f'tail{i + 1}'
        m.limbs[name] = (parent, p)
        names.append(name)
        parent = name
    m.info['tail'] = names
    return names


def fin(root, tip, wide, rays=5, t=0.05, sweep_=0.3):
    """A fin on the plane z = 0 from the origin along +y: `root` long at its foot, `tip` high, its rays standing out of the web between them. { web, rays }."""
    n = rays
    top = [(root * (i / (n - 1) - 0.5) + sweep_ * (0.35 + i / (n - 1) * 0.65) * tip, tip * (1 - 0.55 * (i / (n - 1)) ** 1.6)) for i in range(n)]
    foot = [(root * (i / (n - 1) - 0.5), 0) for i in range(n)]
    edge = []
    for a, b in zip(top, top[1:]):
        edge += [a, ((a[0] + b[0]) / 2 - 0.03, (a[1] + b[1]) / 2 - 0.08 * tip)]
    edge.append(top[-1])
    web = plate(foot + edge[::-1], [(0, -t / 2), (0, t / 2 - 0.006), (0.006, t / 2)], 0, 1)
    bars = [sweep([V((*a, 0)), V(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0)), V((*b, 0))], lambda u: wide * (1 - 0.65 * u), 8) for a, b in zip(foot, top)]
    return web, merge(*bars)


def finned(m, place, root, tip, wide=0.05, rays=5, sweep_=0.3, plate_=2, web='trim', bars='gilt', t=0.05):
    w, b = fin(root, tip, wide, rays, t, sweep_)
    m.add(web, w, m=place, plate=plate_, thin=True)
    m.add(bars, b, m=place, plate=plate_)


def scales(m, f, rows, w=0.42, h=0.46, place=None, mats=('paint', 'paint', 'under'), plate_=2, lift=0.02, tilt=0.07, limit=(-180, 180), skip=None):
    """Rows of scales on the surface `f`, from the bottom up: each row (height, how many in a turn), lying over the one below."""
    for j, (y, n) in enumerate(rows):
        for i in range(n):
            deg = (i + (j % 2) * 0.5) * 360 / n
            deg = deg - 360 if deg > 180 else deg
            if not limit[0] <= deg <= limit[1] or (skip and skip(deg, y)):
                continue
            x = math.radians(deg) * f.r
            wide = math.tau / n * f.r * 0.98
            pts = [(-wide * 0.5, h * 0.5), (-wide * 0.5, -h * 0.06), (-wide * 0.27, -h * 0.4), (0, -h * 0.56), (wide * 0.27, -h * 0.4), (wide * 0.5, -h * 0.06), (wide * 0.5, h * 0.5)]
            bm = plate(pts, [(0, -0.05), (0, 0.0), (0.03, 0.035), (0.07, 0.035), (0.085, 0.02)], 0.008, 1)
            for v in bm.verts:
                v.co.z += lift + tilt * (0.5 - v.co.y / h)
            wrap(bm, lambda p, x=x: f((p[0] + x, p[1] + y, p[2])), (0.2, 0.25))
            m.add(mats[(i + j) % len(mats)], bm, m=place, plate=plate_, thin=True)


def segment(m, a, b, r0, r1, bands=3, material='paint', other='under', plate_=2, ridge=0.0):
    """A stretch of tail or of a thin leg from `a` to `b`: a hose with `bands` rings of armor, each over the next."""
    a, b = V(a), V(b)
    way, d = along(a, b), (b - a).length
    m.add('rubber', lathe([(r0 * 0.7, 0), (r1 * 0.7, d)], 16), m=way)
    for j in range(bands):
        t0, t1 = 0.04 + 0.94 * j / bands, 0.04 + 0.94 * (j + 0.86) / bands
        q0, q1 = r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1
        m.add(material if j % 2 == 0 else other, lathe([(q0 * 0.86, d * t0), (q0 * 1.1, d * (t0 + 0.02)), (q0 * 1.14, d * (t0 * 0.6 + t1 * 0.4)), (q1 * 0.98, d * t1), (q1 * 0.82, d * t1)], 22, 0.008), m=way, plate=plate_)
        if ridge:
            m.add('horn', spike(r0 * 0.3, ridge), m=way @ at(0, d * (t0 * 0.6 + t1 * 0.4), 0, rx=0) @ at(0, 0, -q0 * 1.08, rx=-90), plate=plate_)


def talon(m, root, tip, r, up=0.2, material='horn', ridges=0.0):
    """A claw from `root` to `tip`, arched by `up`."""
    root, tip = V(root), V(tip)
    mid = (root + tip) / 2 + V((0, up, 0))
    m.add(material, horn([root, mid, tip], r, ridges, n=16, steps=8))


# ---- What is painted on ----

# The pictures on decals.webp (textures.py draws them): how wide and how high each is, in pixels. `sign` and `name` are each robot's own.
PICTURES = {'number': (256, 192), 'number2': (256, 192), 'stripes': (256, 96), 'sign': (192, 192), 'warning': (256, 160), 'step': (256, 96), 'hydraulic': (256, 128), 'crush': (256, 160), 'tow': (128, 96), 'name': (512, 128)}


def marks(m, *more, pads=0.6, pad_y=0.15, chest=None, shins='number'):
    """The markings most of them have; `chest`: (x, y, width) of the number on it. `more`: others, as build.py takes them."""
    d = m.decals.append
    for name, s in SIDES:
        if pads:
            d((f'pad{name}', 1, (3 * s, pad_y, 0.0), (-s, 0, 0), (0, 1, 0), 'sign', pads))
        d((f'thigh{name}', 2, (3 * s, -0.75, 0.0), (-s, 0, 0), (0, 1, 0), 'hydraulic', 0.36))
        d((f'shin{name}', 1, (0.0, -1.1, 3), (0, 0, -1), (0, 1, 0), 'stripes' if s > 0 else shins, 0.4 if s > 0 else 0.36))
    if chest:
        x, y, w = chest
        d(('torso', 1, (x, y, 3), (0, 0, -1), (0, 1, 0), 'number', w))
    for one in more:
        d(one)
