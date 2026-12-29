"""The shapes the realistic robots are built from, for Blender (bpy): armor plates in layers, hulls clad in them, turned
and swept shapes, bolts, vents, pistons and hoses. See tools/mech/README.md.

Everything is in the game's axes: y is up, a robot faces +z, and its right side is -x. A shape is a bmesh in its limb's
own space (the limb's joint is the origin); `Mech.add` files it under a limb, a material and, if it can be shot off, a plate.
"""

import math
import random

import bpy  # noqa: I001 (bmesh and mathutils are only there once bpy is)
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
V = Vector


# ---- Placing ----

def at(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    """Turned by degrees about z, then x, then y, then moved."""
    r = math.radians
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(r(ry), 4, 'Y') @ Matrix.Rotation(r(rx), 4, 'X')
            @ Matrix.Rotation(r(rz), 4, 'Z') @ Matrix.Diagonal((s, s, s, 1)))


def facing(p, n, up=(0, 1, 0)):
    """A frame at `p` whose +z is `n` and whose +y is as near `up` as can be."""
    z = V(n).normalized()
    u = V(up)
    if abs(z.dot(u)) > 0.99:
        u = V((0, 0, 1)) if abs(z.z) < 0.9 else V((1, 0, 0))
    x = u.cross(z).normalized()
    y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, p[0]), (x.y, y.y, z.y, p[1]), (x.z, y.z, z.z, p[2]), (0, 0, 0, 1)))


def along(a, b):
    """A frame at `a` whose +y goes to `b`."""
    a, b = V(a), V(b)
    y = (b - a).normalized()
    side = V((0, 0, 1)) if abs(y.z) < 0.9 else V((1, 0, 0))
    x = y.cross(side).normalized()
    z = x.cross(y)
    return Matrix(((x.x, y.x, z.x, a.x), (x.y, y.y, z.y, a.y), (x.z, y.z, z.z, a.z), (0, 0, 0, 1)))


# ---- Outlines: points of a flat shape, counterclockwise ----

def area(pts):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) / 2


def ccw(pts):
    pts = [tuple(p[:2]) for p in pts]
    return pts if area(pts) > 0 else pts[::-1]


def rect(w, h, x=0, y=0):
    return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]


def octa(w, h, c):
    """A rectangle with its corners cut by `c`."""
    a, b = w / 2, h / 2
    return [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]


def ngon(n, r, turn=0):
    return [(r * math.cos(TAU * i / n + turn), r * math.sin(TAU * i / n + turn)) for i in range(n)]


def shrink(pts, d):
    """The outline drawn in by `d` on every edge."""
    pts = ccw(pts)
    if d == 0:
        return pts
    out = []
    n = len(pts)
    for i in range(n):
        p, a, b = V(pts[i]), V(pts[i - 1]), V(pts[(i + 1) % n])
        e1, e2 = (p - a).normalized(), (b - p).normalized()
        n1, n2 = V((-e1.y, e1.x)), V((-e2.y, e2.x))
        k = 1 + n1.dot(n2)
        out.append(tuple(p + (n1 + n2) * (d / max(k, 0.25))))
    return out


def clip(pts, a, b, gap=0.0):
    """What of a convex outline is on the left of the line from `a` to `b`, `gap` away from it."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    nrm = V((-d.y, d.x))
    dist = lambda p: (V(p) - a).dot(nrm) - gap
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        dp, dq = dist(p), dist(q)
        if dp >= 0:
            out.append(tuple(p))
        if dp * dq < 0:
            t = dp / (dp - dq)
            out.append(tuple(V(p).lerp(V(q), t)))
    clean = [p for i, p in enumerate(out) if (V(p) - V(out[i - 1])).length > 1e-4]
    return clean if len(clean) > 2 else []


def split(pts, lines, gap=0.03):
    """The outline cut along each line [(a, b), ...], with a seam `gap` wide between the pieces."""
    pieces = [pts]
    for a, b in lines:
        pieces = [c for p in pieces for c in (clip(p, a, b, gap / 2), clip(p, b, a, gap / 2)) if c and abs(area(c)) > 0.004]
    return pieces


# ---- Shapes ----

def skin(rings, close=(True, True), loop=False):
    """Rings of as many points each, joined in order into a solid."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    pairs = list(zip(vs, vs[1:])) + ([(vs[-1], vs[0])] if loop else [])
    for lo, hi in pairs:
        for i in range(n):
            k = (i + 1) % n
            quad = [lo[i], lo[k], hi[k], hi[i]]
            quad = [v for j, v in enumerate(quad) if all((v.co - w.co).length > 1e-6 for w in quad[:j])]
            if len(quad) > 2:
                try:
                    bm.faces.new(quad)
                except ValueError:
                    pass
    if not loop:
        if close[0]:
            bm.faces.new(vs[0][::-1])
        if close[1]:
            bm.faces.new(vs[-1])
    return tidy(bm)


def tidy(bm):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # An open shape may come out inside out.
    if any(e.is_boundary for e in bm.edges):
        mid = sum((v.co for v in bm.verts), V((0, 0, 0))) / len(bm.verts)
        if sum((f.calc_center_median() - mid).dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def bevel(bm, width=0.03, segments=2, angle=28):
    """Rounds every edge sharper than `angle` degrees: nothing real has a perfect edge, and the rounding is what catches the light."""
    if width <= 0:
        return bm
    limit = math.radians(angle)
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > limit]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, offset_type='OFFSET', segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True, miter_outer='ARC' if segments > 1 else 'SHARP')
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
    return bm


def merge(*bms):
    """Shapes as one."""
    out = bmesh.new()
    for bm in bms:
        if bm is None:
            continue
        if isinstance(bm, (list, tuple)):
            bm = merge(*bm)
        me = bpy.data.meshes.new('tmp')
        bm.to_mesh(me)
        out.from_mesh(me)
        bpy.data.meshes.remove(me)
        bm.free()
    out.normal_update()
    return out


def placed(bm, *ms):
    for m in ms:
        bm.transform(m)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    return bm


FLIP = Matrix.Diagonal((-1, 1, 1, 1))


def mirrored(bm):
    return placed(bm.copy(), FLIP)


def both(bm):
    """A shape and its mirror image."""
    return merge(bm.copy(), placed(bm, FLIP))


# The profiles of plates: (how far in from the outline, how high), from the back to the front.
def slab(t=0.12, c=0.03):
    return [(0, -t), (0, -c), (c, 0)]


def panel(t=0.14, c=0.035, rim=0.12, deep=0.045):
    """A plate with its middle sunk."""
    return [(0, -t), (0, -c), (c, 0), (c + rim, 0), (c + rim + deep * 0.7, -deep)]


def raised(t=0.12, c=0.03, rim=0.11, high=0.05):
    """A plate with a second one on it."""
    return [(0, -t), (0, -c), (c, 0), (c + rim, 0), (c + rim, high * 0.4), (c + rim + high * 0.7, high)]


def grooved(t=0.14, c=0.035, rim=0.1, w=0.03, deep=0.035):
    """A plate with a groove round it."""
    return [(0, -t), (0, -c), (c, 0), (c + rim, 0), (c + rim, -deep), (c + rim + w, -deep), (c + rim + w, 0)]


def wedge(t=0.12, slope=0.3, high=0.16):
    """A plate that rises to a smaller, flat top."""
    return [(0, -t), (0, 0), (slope, high)]


def plate(pts, layers=None, bev=0.014, seg=2, bend=None, ridge=0.0):
    """
    A plate of the outline `pts`, its front towards +z, by the profile `layers`. `bend`: the radius it is curved to about the
    y axis (over its middle); less than 0 about the x axis. `ridge`: how much its middle line (x = 0) stands out.
    """
    pts = ccw(pts)
    layers = layers or slab()
    rings = [[(x, y, z) for x, y in shrink(pts, d)] for d, z in layers]
    bm = bevel(skin(rings), bev, seg)
    if bend or ridge:
        cuts(bm, bend, ridge)
        warp(bm, lambda p: bent(p, bend, ridge))
    return bm


def bent(p, bend=None, ridge=0.0):
    x, y, z = p
    if ridge:
        w = ridge * max(0.0, 1 - abs(x) / 0.9)
        z += w
    if bend and bend > 0:
        a = x / bend
        return V(((bend + z) * math.sin(a), y, (bend + z) * math.cos(a) - bend))
    if bend and bend < 0:
        a = y / -bend
        return V((x, (-bend + z) * math.sin(a), (-bend + z) * math.cos(a) + bend))
    return V((x, y, z))


def cuts(bm, bend, ridge, step=9):
    """Cuts a plate into strips, so that it can bend."""
    axis = 1 if bend and bend < 0 else 0
    lo, hi = min(v.co[axis] for v in bm.verts), max(v.co[axis] for v in bm.verts)
    n = max(1, int(abs((hi - lo) / bend) / math.radians(step))) if bend else 1
    where = [lo + (hi - lo) * i / n for i in range(1, n)] + ([0.0] if ridge else [])
    for w in where:
        co, no = V((0, 0, 0)), V((0, 0, 0))
        co[axis], no[axis] = w, 1
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-4)


def warp(bm, f):
    for v in bm.verts:
        v.co = f(v.co)
    bm.normal_update()
    return bm


def box(w, h, d, bev=0.03, seg=2, top=None):
    """A box about the origin; `top`: (width, depth) of its top, if it tapers."""
    tw, td = top or (w, d)
    ring = lambda a, b, y: [(-a / 2, y, b / 2), (a / 2, y, b / 2), (a / 2, y, -b / 2), (-a / 2, y, -b / 2)]
    return bevel(skin([ring(w, d, -h / 2), ring(tw, td, h / 2)]), bev, seg)


def hull(pts, bev=0.05, seg=2, flat=4):
    """The smallest convex solid round the points; faces within `flat` degrees of each other are one."""
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(p)
    res = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=list({v for v in res['geom_interior'] + res['geom_unused'] if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(flat), verts=bm.verts, edges=bm.edges)
    return bevel(tidy(bm), bev, seg)


def lathe(profile, n=24, bev=0.0, seg=1, arc=None):
    """A solid turned about the y axis from [(radius, y), ...], bottom to top."""
    rings = [[(max(r, 1e-4) * math.sin(TAU * i / n), y, max(r, 1e-4) * math.cos(TAU * i / n)) for i in range(n)] for r, y in profile]
    return bevel(skin(rings), bev, seg, 35)


def standing(profile, n):
    """As lathe, for what stands on something: it has no bottom, which no one would see."""
    return skin([[(r * math.sin(TAU * i / n), y, r * math.cos(TAU * i / n)) for i in range(n)] for r, y in profile], (False, True))


def rod(r, h, n=16, c=0.02):
    """A cylinder from the origin up, its ends rounded off."""
    return lathe([(r - c, 0), (r, c), (r, h - c), (r - c, h)], n)


def ring(r, tube, n=24, m=8):
    """A torus about the y axis."""
    return skin([[((r + tube * math.cos(TAU * k / m)) * math.sin(TAU * i / n), tube * math.sin(TAU * k / m), (r + tube * math.cos(TAU * k / m)) * math.cos(TAU * i / n)) for k in range(m)] for i in range(n)], loop=True)


def spline(pts, steps=8):
    """A smooth way through the points."""
    pts = [V(p) for p in pts]
    p = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(steps):
            t = k / steps
            a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [pts[-1]]


def sweep(way, radius, n=10, squash=1.0):
    """A tube along the points `way`; `radius` a number, or a function of how far along it is, 0 to 1."""
    way = [V(p) for p in way]
    r = radius if callable(radius) else (lambda t: radius)
    rings, x = [], None
    for i, p in enumerate(way):
        d = (way[min(i + 1, len(way) - 1)] - way[max(i - 1, 0)]).normalized()
        if x is None:
            x = d.cross(V((0, 0, 1)) if abs(d.z) < 0.8 else V((1, 0, 0))).normalized()
        x = (x - d * x.dot(d)).normalized()
        y = d.cross(x)
        w = r(i / (len(way) - 1))
        rings.append([p + x * w * math.cos(TAU * k / n) + y * w * squash * math.sin(TAU * k / n) for k in range(n)])
    return skin(rings)


def hose(pts, r=0.06, ribs=0, n=10, steps=8):
    """A hose through the points; with `ribs` to a unit of its length, a corrugated one."""
    way = spline(pts, steps)
    if not ribs:
        return sweep(way, r, n)
    # Resampled evenly, thick and thin by turns.
    size = [0.0]
    for a, b in zip(way, way[1:]):
        size.append(size[-1] + (b - a).length)
    count = max(4, int(size[-1] * ribs) * 4)
    even = []
    k = 0
    for i in range(count + 1):
        s = size[-1] * i / count
        while k < len(size) - 2 and size[k + 1] < s:
            k += 1
        even.append(way[k].lerp(way[k + 1], (s - size[k]) / max(1e-9, size[k + 1] - size[k])))
    return sweep(even, lambda t: r * (1.0 if round(t * count) % 4 in (0, 1) else 0.82), n)


# ---- Small parts ----

def bolt(r=0.05, h=0.035):
    """A hex bolt on its washer, standing on z = 0."""
    washer = placed(standing([(r * 1.45, 0), (r * 1.45, h * 0.3)], 10), Matrix.Rotation(math.pi / 2, 4, 'X'))
    head = skin([[(x, y, h * 0.3) for x, y in ngon(6, r)], [(x, y, h * 1.0) for x, y in ngon(6, r)], [(x, y, h * 1.2) for x, y in ngon(6, r * 0.84)]], (False, True))
    return merge(washer, head)


def rivet(r=0.035):
    return placed(standing([(r, 0), (r * 0.86, r * 0.42), (r * 0.4, r * 0.68)], 8), Matrix.Rotation(math.pi / 2, 4, 'X'))


def socket(r=0.05, h=0.05):
    """A socket-head screw: a round head with a hole in it."""
    return placed(standing([(r, 0), (r, h), (r * 0.55, h), (r * 0.5, h * 0.35)], 10), Matrix.Rotation(math.pi / 2, 4, 'X'))


HEADS = {'bolt': bolt, 'rivet': rivet, 'socket': socket}


def spots(pts, inset, every=None, corners=True):
    """Places for bolts along an outline, `inset` in from it: its corners, and between them so none are further apart than `every`."""
    line = shrink(ccw(pts), inset)
    out = []
    for a, b in zip(line, line[1:] + line[:1]):
        a, b = V(a), V(b)
        if corners:
            out.append(a)
        if every:
            n = int((b - a).length / every)
            out += [a.lerp(b, (i + 1) / (n + 1)) for i in range(n)]
    return [p for i, p in enumerate(out) if all((p - q).length > 0.06 for q in out[:i])]


def heads(places, kind='bolt', z=0.0, bend=None, ridge=0.0, seed=1, **size):
    """Bolts at flat places on a plate's front, bent as it is, each turned its own way."""
    rng = random.Random(seed)
    out = []
    for p in places:
        q = bent(V((p[0], p[1], z)), bend, ridge)
        n = (bent(V((p[0], p[1], z + 0.01)), bend, ridge) - q)
        out.append(placed(HEADS[kind](**size), Matrix.Rotation(rng.uniform(0, 1), 4, 'Z'), facing(q, n)))
    return merge(*out)


def vent(w, h, n=5, deep=0.12, lean=35, frame=0.05):
    """A louvre: { frame, slats, back }, its front at z = 0 and facing +z."""
    f = plate_ring(rect(w, h), rect(w - 2 * frame, h - 2 * frame), deep, 0.025)
    slats = []
    inner = h - 2 * frame
    for i in range(n):
        y = -inner / 2 + inner * (i + 0.5) / n
        slats.append(placed(box(w - 2 * frame, inner / n * 1.05, 0.022, 0.006, 1), at(0, y, -deep * 0.45, rx=-lean)))
    back = placed(box(w - frame, h - frame, 0.02, 0, 1), at(0, 0, -deep))
    return {'frame': f, 'slats': merge(*slats), 'back': back}


def plate_ring(outer, inner, t, c=0.02, bev=0.008):
    """A frame: the outline `outer` with the hole `inner` through it, as many points in both."""
    o, i = ccw(outer), ccw(inner)
    up = lambda pts, z: [(x, y, z) for x, y in pts]
    rings = [up(o, -t), up(o, -c), up(shrink(o, c), 0), up(shrink(i, -c * 0.6), 0), up(i, -c * 0.6), up(i, -t)]
    return bevel(skin(rings, loop=True), bev, 1)


def grille(w, h, nx, ny, t=0.05, bar=0.03):
    """A mesh of bars."""
    out = [placed(box(bar, h, t, 0.006, 1), at(-w / 2 + w * (i + 0.5) / nx, 0, -t / 2)) for i in range(nx)]
    out += [placed(box(w, bar, t * 0.7, 0.006, 1), at(0, -h / 2 + h * (i + 0.5) / ny, -t / 2 - 0.012)) for i in range(ny)]
    return merge(*out)


def hub(r, t, n=8, bolts=True):
    """The cap of a joint about the x axis, facing +x: { disc, cap, bolts }."""
    turn = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    disc = placed(lathe([(r, -t), (r, t * 0.35), (r * 0.94, t * 0.6), (r * 0.74, t * 0.6), (r * 0.7, t * 0.25), (r * 0.5, t * 0.25), (r * 0.46, t * 0.75), (r * 0.02, t * 0.75)], 36, 0.008), turn)
    cap = placed(lathe([(r * 0.3, 0), (r * 0.3, t * 1.05), (r * 0.24, t * 1.25), (r * 0.02, t * 1.25)], 6), turn)
    out = {'disc': disc, 'cap': cap}
    if bolts:
        out['bolts'] = merge(*[placed(bolt(r * 0.075, r * 0.07), facing((t * 0.6, r * 0.84 * math.cos(a), r * 0.84 * math.sin(a)), (1, 0, 0))) for a in (TAU * i / n for i in range(n))])
    return out


def shackle(r=0.22, t=0.06):
    """A tow shackle hanging from the origin: its pin along x."""
    way = [(-r * 0.75, 0, 0), (-r * 0.8, -r * 0.5, 0), (-r * 1.0, -r * 1.2, 0), (-r * 0.7, -r * 1.95, 0), (0, -r * 2.25, 0), (r * 0.7, -r * 1.95, 0), (r * 1.0, -r * 1.2, 0), (r * 0.8, -r * 0.5, 0), (r * 0.75, 0, 0)]
    pin = placed(lathe([(t * 1.5, -r * 1.25), (t * 1.5, -r * 1.05), (t * 0.9, -r * 1.04), (t * 0.9, r * 1.05), (t * 1.7, r * 1.06), (t * 1.7, r * 1.3)], 12, 0.006), Matrix.Rotation(-math.pi / 2, 4, 'Z'))
    eyes = [placed(lathe([(t * 1.7, -t * 1.1), (t * 1.7, t * 1.1)], 14, 0.012), at(s * r * 0.75, 0, 0, rz=90)) for s in (1, -1)]
    return merge(sweep(spline(way, 5), t, 10), pin, *eyes)


# ---- Hulls clad in plates ----

def clad(pts, gap=0.035, inner=0.1, flat=15):
    """
    A convex body covered in armor, a plate to each of its faces: returns (core, [face, ...]). The core is `inner` smaller.
    A face is { m: its frame, n: its normal, c: its middle, pts: its outline in the frame, area }: Mech.armor makes plates of them.
    """
    bm = hull(pts, 0, flat=flat)
    faces = []
    for f in bm.faces:
        n = f.normal.copy()
        c = f.calc_center_median()
        m = facing(c, n)
        inv = m.inverted()
        flat = ccw([tuple((inv @ v.co)[:2]) for v in f.verts])
        faces.append({'m': m, 'n': n, 'c': c, 'pts': shrink(flat, gap / 2), 'area': f.calc_area()})
    core = bm
    mid = sum((v.co for v in core.verts), V((0, 0, 0))) / len(core.verts)
    planes = [(f.calc_center_median().copy(), f.normal.copy()) for f in core.faces]
    for co, no in planes:
        bmesh.ops.bisect_plane(core, geom=core.verts[:] + core.edges[:] + core.faces[:], plane_co=co - no * inner, plane_no=no, clear_outer=True)
        holes = [e for e in core.edges if e.is_boundary]
        if holes:
            bmesh.ops.holes_fill(core, edges=holes)
    return bevel(tidy(core), 0.02, 1), faces


# ---- The robot ----

# The plate number of what is only drawn once a limb has lost some of its plates.
FRAME = 4


class Mech:
    """Limbs, each with its joint (where on its parent it is), and the shapes on them by material and plate."""

    def __init__(self, limbs):
        self.limbs = limbs  # name -> (parent, (x, y, z) from the parent's joint)
        self.shapes = []  # (limb, material, plate, bmesh, whether it is small: a bolt or a hose)
        self.limb = None
        self.plate = 0
        self.pistons = []
        self.decals = []

    def on(self, limb, plate=0):
        self.limb, self.plate = limb, plate
        return self

    def add(self, material, *bms, m=None, plate=None, small=False):
        bm = merge(*bms) if len(bms) != 1 or isinstance(bms[0], (list, tuple)) else bms[0]
        if m is not None:
            placed(bm, m)
        self.shapes.append((self.limb, material, self.plate if plate is None else plate, bm, small or material == 'rubber'))
        return bm

    def joint(self, limb):
        x = V((0, 0, 0))
        while limb:
            parent, p = self.limbs[limb]
            x += V(p)
            limb = parent
        return x

    def armor(self, faces, pick, material='paint', t=0.14, bolts='rivet', every=0.55, size=None):
        """Plates for clad()'s faces: `pick(face)` returns None to leave it bare, or a dict that changes any of these."""
        for i, f in enumerate(faces):
            o = pick(f)
            if o is None:
                continue
            layers = o.get('layers') or panel(o.get('t', t))
            pieces = split(f['pts'], o['cuts'](f['pts']), 0.035) if o.get('cuts') else [f['pts']]
            for k, pts in enumerate(pieces):
                if abs(area(pts)) < 0.02:
                    continue
                lay = layers[k % len(layers)] if isinstance(layers[0], list) else layers
                # A narrow piece has no room for a sunk middle.
                room = inradius(pts)
                lay = [(min(d, room * 0.6), z) for d, z in lay]
                m = f['m'] @ Matrix.Translation((0, 0, o.get('lift', t)))
                mat = o.get('material', material)
                mat = mat[k % len(mat)] if isinstance(mat, list) else mat
                self.add(mat, plate(pts, lay, o.get('bev', 0.014)), m=m, plate=o.get('plate'))
                kind = o.get('bolts', bolts)
                if kind and room > 0.14:
                    # On the rim, if it has one.
                    rim = o.get('rim', 0.085)
                    self.add(o.get('metal', 'steel' if kind == 'bolt' else mat), heads(spots(pts, rim, o.get('every', every)), kind, 0.0, seed=i * 7 + k, **(o.get('size', size) or {})), m=m, plate=o.get('plate'), small=True)


    def frame(self, core, cell=0.46, seed=1):
        """What there is to see on clad()'s core once its plates are off (FRAME): sunk pockets between ribs, covers, bolts and lines."""
        rng = random.Random(seed * 31 + len(self.shapes))
        for f in list(core.faces):
            if f.calc_area() < 0.09:
                continue
            m = facing(f.calc_center_median(), f.normal)
            inv = m.inverted()
            flat = shrink(ccw([tuple((inv @ v.co)[:2]) for v in f.verts]), 0.025)
            wide = [max(abs(p[k]) for p in flat) for k in (0, 1)]
            lines = []
            for k in (0, 1):
                n = max(1, round(2 * wide[k] / cell))
                for i in range(1, n):
                    w = -wide[k] + 2 * wide[k] * i / n
                    lines.append(((w, -9), (w + 0.001, 9)) if k == 0 else ((-9, w), (9, w + 0.001)))
            for pts in split(flat, lines, 0.012):
                room = inradius(pts)
                if room < 0.045 or area(ccw(pts)) < 0.012:
                    continue
                kind = rng.random()
                fit = lambda layers: [(min(d, room * 0.62), z) for d, z in layers]
                if kind < 0.62:
                    self.add('gun' if kind < 0.45 else 'cast', plate(pts, fit([(0, -0.02), (0, 0.036), (0.008, 0.044), (0.034, 0.044), (0.042, 0.006)]), 0), m=m, plate=FRAME)
                elif kind < 0.86:
                    self.add('steel' if kind < 0.7 else 'under', plate(pts, fit([(0.02, -0.02), (0.02, 0.02), (0.05, 0.05)]), 0), m=m, plate=FRAME)
                    self.add('steel', heads(spots(pts, min(0.075, room * 0.7), 0.3), 'bolt', 0.05 if room < 0.09 else 0.048, seed=seed, r=0.016, h=0.014), m=m, plate=FRAME, small=True)
                else:
                    bars = [clip(clip(pts, (-9, y), (9, y)), (9, y + 0.045), (-9, y + 0.045)) for y in (wide[1] * (i / 9 - 1) for i in range(19))]
                    for bar in bars:
                        if bar and abs(area(bar)) > 0.004:
                            self.add('burnt', plate(ccw(bar), [(0, -0.02), (0, 0.035), (0.006, 0.042)], 0), m=m, plate=FRAME, small=True)
            if f.calc_area() > 0.45:
                # Lines of oil and power, clipped to it.
                for _ in range(2):
                    k = rng.uniform(-0.5, 0.5) * wide[0]
                    way = clip(clip(flat, (k, -9), (k + 0.001, 9)), (k + 0.05, 9), (k + 0.049, -9))
                    ys = [p[1] for p in way] if way else [0]
                    if max(ys) - min(ys) > 0.4:
                        lo, hi = min(ys) + 0.07, max(ys) - 0.07
                        bend = rng.uniform(-0.1, 0.1)
                        self.add(rng.choice(('rubber', 'brass', 'steel')), hose([(k, lo, 0.0), (k, lo + 0.05, 0.075), (k + bend, (lo + hi) / 2, 0.085), (k, hi - 0.05, 0.075), (k, hi, 0.0)], 0.024, 0, 8, 5), m=m, plate=FRAME, small=True)


def inradius(pts):
    """How far in from a convex outline one can go."""
    pts = ccw(pts)
    c = V((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)))
    out = 1e9
    for a, b in zip(pts, pts[1:] + pts[:1]):
        a, b = V(a), V(b)
        d = (b - a)
        if d.length < 1e-6:
            continue
        d.normalize()
        out = min(out, abs((c - a).dot(V((-d.y, d.x)))))
    return out


def tree_of(bms):
    whole = merge(*[b.copy() for b in bms])
    t = BVHTree.FromBMesh(whole)
    whole.free()
    return t
