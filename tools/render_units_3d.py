#!/usr/bin/env python3
"""Renders the units as 3D images for the isometric map: web/assets/sprites/3d/<name>.png.

Each unit is a small 3D model made of signed distance shapes (cylinders, cones, spheres, boxes,
tori), ray marched with numpy and lit (sun, sky, rim light, soft shadows, ambient occlusion). The
camera looks at the ground at the map's tilt: the board is drawn at TILT of its height
(web/js/ascii/render.js), which is the view from asin(TILT) above the horizon.

Every image has the same frame and scale: FRAME hex widths wide, the unit's foot (the world's
origin) on the middle of the row FOOT_PX above the bottom, so the game places them all alike and
units keep their sizes against each other. One hex is 1 world unit wide.

The rocket units (SHIPS) fly level instead, one image per heading: ships/<name>-g<n>-<k>.png
carries n guns (one for each point of attack, GUNS) and faces k * 30 degrees from east towards
north, k from 0 to 11. The rebels' ship has alien eyes instead: ships/bandit-<k>.png.

Each unit's icon for the legend, cropped to the unit, goes in web/assets/sprites/3d/icons/.

The terrain's pieces (asteroids and broken ships on mountains, dark holes on water) go in
web/assets/sprites/3d/terrain/, named like terrain/asteroid-1.

The same terrain seen from straight above, flat for the board to lay on its hexes, goes in
web/assets/sprites/3d/terrain2d/ (names like terrain2d/quasar). The comets of open space are
drawn only from above: terrain2d/comet-1, comet-2, comet-big and comet-giant.

Run: python3 tools/render_units_3d.py [name ...]   (no names: every unit and terrain piece)
"""

import math
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'web' / 'assets' / 'sprites' / '3d'

TILT = 0.6
ELEV = math.asin(TILT)
W_PX, H_PX = 256, 320
FRAME = 1.4  # hex widths across the image
FOOT_PX = 64  # the foot's row, from the bottom: room for what comes toward the camera
SS = 2  # supersampling per axis

# ---------------------------------------------------------------- Shapes
# Each takes points p (N, 3) and returns distances (N,).


def length(v):
    return np.sqrt(np.sum(v * v, axis=-1))


def sphere(c, r):
    c = np.array(c, float)
    return lambda p: length(p - c) - r


def ellipsoid(c, radii):
    c = np.array(c, float)
    r = np.array(radii, float)

    def f(p):
        q = (p - c) / r
        k0 = length(q)
        k1 = length(q / r)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)

    return f


def cylinder(c, r, h):
    """Upright, centred on c, radius r, half height h."""
    c = np.array(c, float)

    def f(p):
        q = p - c
        dx = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - r
        dy = np.abs(q[:, 1]) - h
        out = np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2)
        return out + np.minimum(np.maximum(dx, dy), 0)

    return f


def cone(c, h, r1, r2):
    """Upright frustum centred on c, half height h, radius r1 at the bottom and r2 at the top."""
    c = np.array(c, float)
    k1 = np.array([r2, h])
    k2 = np.array([r2 - r1, 2 * h])

    def f(p):
        q = p - c
        qx = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2)
        qy = q[:, 1]
        cax = qx - np.minimum(qx, np.where(qy < 0, r1, r2))
        cay = np.abs(qy) - h
        t = np.clip(((k1[0] - qx) * k2[0] + (k1[1] - qy) * k2[1]) / (k2 @ k2), 0, 1)
        cbx = qx - k1[0] + k2[0] * t
        cby = qy - k1[1] + k2[1] * t
        s = np.where((cbx < 0) & (cay < 0), -1.0, 1.0)
        return s * np.sqrt(np.minimum(cax * cax + cay * cay, cbx * cbx + cby * cby))

    return f


def box(c, half, round_=0.0, turn=0.0):
    """A box centred on c, half sizes `half`, rounded, turned `turn` radians about the upright."""
    c = np.array(c, float)
    b = np.array(half, float) - round_
    cs, sn = math.cos(turn), math.sin(turn)

    def f(p):
        q = p - c
        x = cs * q[:, 0] + sn * q[:, 2]
        z = -sn * q[:, 0] + cs * q[:, 2]
        q = np.stack([x, q[:, 1], z], axis=1)
        d = np.abs(q) - b
        out = length(np.maximum(d, 0))
        return out + np.minimum(np.max(d, axis=1), 0) - round_

    return f


def torus(c, R, r, upright=False):
    """A ring round the upright (lying flat), or standing facing the camera when `upright`."""
    c = np.array(c, float)

    def f(p):
        q = p - c
        if upright:
            a, b, h = q[:, 0], q[:, 1], q[:, 2]
        else:
            a, b, h = q[:, 0], q[:, 2], q[:, 1]
        return np.sqrt((np.sqrt(a * a + b * b) - R) ** 2 + h * h) - r

    return f


def capsule(a, b, r):
    a = np.array(a, float)
    b = np.array(b, float)
    ba = b - a

    def f(p):
        pa = p - a
        t = np.clip(pa @ ba / (ba @ ba), 0, 1)
        return length(pa - t[:, None] * ba) - r

    return f


def fin(angle, inner, outer, y0, y1, top_out, thick=0.012):
    """A rocket fin at `angle` round the body: from radius `inner` to `outer`, from y0 up to y1 at
    the body, its outer edge rising only to `top_out`."""
    mid_r = (inner + outer) / 2
    plate = box((0, (y0 + y1) / 2, 0), (thick, (y1 - y0) / 2, (outer - inner) / 2))
    # The slanted top edge: a plane through (inner, y1) and (outer, top_out).
    nx, ny = (y1 - top_out), (outer - inner)
    nl = math.hypot(nx, ny)
    nx, ny = nx / nl, ny / nl
    ca, sa = math.cos(angle), math.sin(angle)

    def f(p):
        # Into the fin's frame: its length along local z from the axis.
        x = ca * p[:, 0] - sa * p[:, 2]
        z = sa * p[:, 0] + ca * p[:, 2]
        local = np.stack([x, p[:, 1], z - mid_r], axis=1)
        d = plate(local)
        cut = (z - inner) * nx + (p[:, 1] - y1) * ny
        return np.maximum(d, cut)

    return f


def turned(f, c, tilt_x=0.0, tilt_z=0.0, turn=0.0):
    """The shape `f` (made round the origin) rotated about the upright by `turn`, then tilted
    `tilt_z` about z and `tilt_x` about x, and moved to c."""
    c = np.array(c, float)

    def rot(axis, a):
        ca, sa = math.cos(a), math.sin(a)
        if axis == 'x':
            return np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]])
        if axis == 'y':
            return np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
        return np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])

    m = rot('x', tilt_x) @ rot('z', tilt_z) @ rot('y', turn)
    inv = m.T

    def g(p):
        return f((p - c) @ inv.T)

    return g


def bumpy(f, amount, freq):
    """A shape with a rocky surface."""

    def g(p):
        n = np.sin(p[:, 0] * freq) * np.sin(p[:, 1] * freq * 1.3) * np.sin(p[:, 2] * freq * 0.9)
        return f(p) + n * amount

    return g


# ---------------------------------------------------------------- Materials
# (colour, shininess, emission): emission 0 is lit, 1 glows its colour.


def mat(hex_, shine=0.3, glow=0.0):
    v = int(hex_.lstrip('#'), 16)
    return (np.array([(v >> 16) & 255, (v >> 8) & 255, v & 255], float) / 255.0, shine, glow)


def painted(m):
    """The material `m`, marked as paint: on a faction's ship it is drawn light grey and its
    coverage saved as a mask, so the game can lay the faction's colour over it."""
    return (*m[:3], True)


# The light grey paint is drawn in, for the faction's colour to multiply.
PAINT_BASE = np.array([0.93, 0.93, 0.95])

HULL = mat('#c9d3d6', 0.6)
HULL_DARK = mat('#8d99a3', 0.5)
STEEL = mat('#5d6773', 0.5)
GUN_MOUNT = mat('#eef3f6', 0.7)
GLASS = mat('#7ff3e6', 0.9, 0.55)
GLASS_Y = mat('#ffe45c', 0.9, 0.55)
GLASS_R = mat('#ff4a4a', 0.9, 0.55)
GLOW_O = mat('#ffb347', 0.2, 1.0)
GLOW_C = mat('#8ff8e2', 0.2, 1.0)
GLOW_G = mat('#9bff6a', 0.2, 1.0)
GLOW_Y = mat('#ffe45c', 0.2, 1.0)


# ---------------------------------------------------------------- Models
# Each returns a list of (shape, material).


def rocket(r, h, body=HULL, nose=None, window=GLASS, fins=None, fin_n=3, fin_size=1.0, engines=1,
           antenna=False, stripe=None, side_boosters=None):
    """An upright rocket standing on its fins: body radius r, body height h. Its hull and side
    boosters are paint (painted()): a faction's ship shows its colour there."""
    nose = nose or body
    body = painted(body)
    y0 = 0.07 * fin_size + 0.02
    parts = [
        (cylinder((0, y0 + h / 2, 0), r, h / 2), body),
        (cone((0, y0 + h + r * 1.1, 0), r * 1.1, r, 0.004), nose),
        (cone((0, y0 - 0.03, 0), 0.03, r * 0.55, r * 0.8), STEEL),
        (sphere((0, y0 + h * 0.72, r * 0.78), r * 0.36), window),
    ]
    if stripe:
        parts.append((cylinder((0, y0 + h * 0.35, 0), r * 1.02, h * 0.05), stripe))
    if fins:
        for i in range(fin_n):
            # Turned so no fin points straight at the camera, where it would show edge on.
            # (A fin at angle a points along (sin a, cos a) in x, z: a = 0 is at the camera.)
            a = (math.pi / 3 if fin_n % 2 else math.pi / 4) + i * 2 * math.pi / fin_n
            parts.append((fin(a, r * 0.7, r + 0.12 * fin_size, 0.0, y0 + h * 0.4 * fin_size, 0.0 + 0.02), fins))
    for i in range(engines):
        x = (i - (engines - 1) / 2) * r * 0.7
        parts.append((sphere((x, y0 - 0.05, 0.02), r * 0.22), GLOW_O))
    if antenna:
        top = y0 + h + r * 2.2
        parts.append((capsule((0, top - 0.05, 0), (0, top + 0.12, 0), 0.006), STEEL))
        parts.append((sphere((0, top + 0.12, 0), 0.016), GLASS_R))
    if side_boosters:
        for s in (-1, 1):
            bx = s * (r + side_boosters[0])
            parts.append((cylinder((bx, y0 + side_boosters[1] / 2, 0), side_boosters[0], side_boosters[1] / 2), body))
            parts.append((cone((bx, y0 + side_boosters[1] + side_boosters[0], 0), side_boosters[0], side_boosters[0], 0.003), fins or nose))
    return parts


# Ships: space warships, every one built by warship() in one design language: a long armoured
# hull with a wedge prow, a stepped bridge tower, twin-barrelled deck turrets, an engine block with
# glowing nozzles at the stern, fin plates, and on the bigger ones hangar sponsons along the sides,
# their catapult mouths lit. Each tier is larger and better armed than the one before.


def cut(f, point, normal):
    """The shape `f` cut by a plane through `point`: what lies beyond it along `normal` is gone."""
    point = np.array(point, float)
    n = np.array(normal, float)
    n /= np.linalg.norm(n)
    return lambda p: np.maximum(f(p), (p - point) @ n)


def along(c, r, half):
    """A cylinder of radius r lying along the forward axis (x), centred on c, `half` long each way."""
    return turned(cylinder((0, 0, 0), r, half), c, tilt_z=math.pi / 2)


def turret_slots(n, L, W):
    """Where `n` turrets stand on a hull L long and W wide each way: (x, z) each, in a file down
    the fore deck for up to three, two abreast in rows for more (the last alone when n is odd)."""
    if n <= 0:
        return []
    if n <= 3:
        return [(x, 0.0) for x in np.linspace(L * 0.44, L * 0.78, n + 2)[1:-1]] if n > 1 else [(L * 0.56, 0.0)]
    rows = (n + 1) // 2
    xs = np.linspace(L * 0.4, L * 0.72, rows) if rows > 1 else [L * 0.56]
    off = min(W * 0.5, 0.03)
    slots = []
    for i, x in enumerate(xs):
        left = n - 2 * i
        slots += [(x, -off), (x, off)] if left >= 2 else [(x, 0.0)]
    return slots


def eye_slots(n, L, W):
    """Where `n` alien eyes stand on a hull's fore deck: (x, z, radius) each, in a cluster."""
    if n <= 0:
        return []
    r = 0.03 if n == 1 else 0.022
    if n == 1:
        return [(L * 0.58, 0.0, r)]
    return [(L * 0.58 + math.cos(2 * math.pi * i / n) * 0.03, math.sin(2 * math.pi * i / n) * min(0.03, W * 0.5), r)
            for i in range(n)]


def deck_eye(c, r):
    """An alien eye at c, `r` across, looking up and ahead (+y, +x)."""
    look = np.array([0.45, 1.0, 0.0])
    look /= np.linalg.norm(look)
    c = np.array(c)
    return [
        (sphere(tuple(c), r), mat('#7fd65a', 0.5)),
        (sphere(tuple(c + look * r * 0.72), r * 0.45), mat('#f4ffe8', 0.6)),
        (sphere(tuple(c + look * r * 1.08), r * 0.17), mat('#7a1010', 0.6)),
    ]


def scaled(parts, k):
    """`parts` made `k` times bigger about the foot."""
    return [((lambda f: lambda p: f(p / k) * k)(f), m) for f, m in parts]


def warship(L, W, Hh, hull=HULL, trim=HULL_DARK, eye=GLASS, glow=GLOW_O, turrets=1, nozzles=2,
            sponsons=False, fins=1, accent=None, carrier=False, paint=True, eyes=0):
    """A warship, its stern at x = 0 and its bow at x = L, up y, its side z: its hull W wide and
    Hh tall each way from its middle line. With `carrier` it has a flight deck down its spine. It
    carries `turrets` guns, one for each point of its attack, or `eyes` alien eyes instead."""
    skin = painted(hull) if paint else hull
    prow = L * 0.66
    body = box((L * 0.5, 0, 0), (L * 0.5, Hh, W), 0.004)
    for side in (1, -1):
        body = cut(body, (prow, 0, side * W), (W, 0, side * (L - prow)))
    body = cut(body, (L * 0.55, -Hh, 0), (1.3 * Hh, -0.45 * L, 0))
    body = cut(body, (L * 0.78, Hh, 0), (0.8 * Hh, 0.22 * L, 0))
    armour = hull
    parts = [
        (body, armour),
        # The painted plate along the top of the hull, the side's colour on a light grey ship.
        (cut(box((L * 0.42, Hh + 0.003, 0), (L * 0.28, 0.004, W * 0.75), 0.002), (L * 0.68, Hh, 0), (1, 0, 0)), skin),
        # The keel under the hull, and the armour belt along its sides.
        (cut(box((L * 0.4, -Hh - 0.012, 0), (L * 0.36, 0.014, W * 0.6), 0.004), (L * 0.7, -Hh, 0), (0.5, -1, 0)), trim),
        (box((L * 0.38, -Hh * 0.2, 0), (L * 0.3, Hh * 0.35, W + 0.006), 0.003), trim),
    ]
    if accent:
        parts.append((box((L * 0.4, Hh * 0.45, 0), (L * 0.28, 0.005, W + 0.008)), accent))
    # The bridge: two steps of tower over the after deck, its windows lit along the front.
    bx = L * 0.3
    parts += [
        (box((bx, Hh + 0.025, 0), (L * 0.08, 0.025, W * 0.55), 0.005), skin),
        (box((bx + L * 0.015, Hh + 0.06, 0), (L * 0.045, 0.016, W * 0.4), 0.004), skin),
        (box((bx + L * 0.06, Hh + 0.062, 0), (0.004, 0.006, W * 0.36), 0.002), eye),
        (capsule((bx - L * 0.01, Hh + 0.07, 0), (bx - L * 0.01, Hh + 0.12, 0), 0.004), STEEL),
        (sphere((bx - L * 0.01, Hh + 0.12, 0), 0.008), GLASS_R),
    ]
    # Turrets on the deck, one for each point of attack: a round mount and two barrels pointing at
    # the bow, in a file down the middle, or two abreast when there are more than three.
    ty = Hh - (0.004 if not carrier else 0)
    for tx, tz in turret_slots(turrets, L, W):
        # A light steel mount on the painted deck and glowing muzzles, so each gun stands out to
        # be counted.
        parts.append((cylinder((tx, ty + 0.013, tz), 0.023, 0.011), GUN_MOUNT))
        parts.append((box((tx + 0.006, ty + 0.028, tz), (0.017, 0.009, 0.015), 0.004), GUN_MOUNT))
        for z in (-0.0062, 0.0062):
            parts.append((capsule((tx + 0.02, ty + 0.028, tz + z), (tx + 0.066, ty + 0.028, tz + z), 0.0036), STEEL))
            parts.append((sphere((tx + 0.068, ty + 0.028, tz + z), 0.0055), GLOW_O))
    for ex, ez, er in eye_slots(eyes, L, W):
        # An alien eye on the deck, looking up and ahead.
        parts += deck_eye((ex, Hh + er * 0.35, ez), er)
    if carrier:
        # The flight deck down the spine, from the bridge to the bow, with its runway lit.
        parts.append((cut(box((L * 0.66, Hh + 0.006, 0), (L * 0.3, 0.006, W * 0.5), 0.002), (L * 0.9, Hh, 0), (1, 0.6, 0)), mat('#3a4150', 0.35)))
        parts.append((box((L * 0.64, Hh + 0.0125, 0), (L * 0.26, 0.002, 0.003)), GLOW_C))
    # The engine block at the stern, and its nozzles.
    parts.append((box((0.01, 0, 0), (0.03, Hh * 1.15, W * 1.05), 0.006), trim))
    rows = [(0, 0)] if nozzles == 1 else [(0, z) for z in np.linspace(-W * 0.55, W * 0.55, nozzles)] if nozzles <= 3 else \
        [(y, z) for y in (-Hh * 0.45, Hh * 0.45) for z in (-W * 0.45, W * 0.45)]
    nr = min(0.024, W * 0.42, Hh * 0.55) * (1 if nozzles < 4 else 0.85)
    for y, z in rows:
        parts.append((along((-0.03, y, z), nr, 0.014), STEEL))
        parts.append((sphere((-0.045, y, z), nr * 0.9), glow))
    # Fin plates at the stern: one up, and with 2 or more one down too; with 3, two out to the sides.
    fin_m = skin
    parts.append((cut(box((L * 0.1, Hh + 0.045, 0), (L * 0.08, 0.045, 0.004)), (L * 0.18, Hh, 0), (1, 0.8, 0)), fin_m))
    if fins >= 2:
        parts.append((cut(box((L * 0.1, -Hh - 0.04, 0), (L * 0.07, 0.035, 0.004)), (L * 0.17, -Hh, 0), (1, -0.8, 0)), fin_m))
    if fins >= 3:
        for side in (1, -1):
            parts.append((cut(box((L * 0.12, 0, side * (W + 0.05)), (L * 0.08, 0.004, 0.05)), (L * 0.2, 0, side * W), (1, 0, side * 0.8)), fin_m))
    if sponsons:
        # Hangar sponsons along both sides, each with its catapult rail and a lit hangar mouth.
        sw = 0.03 if not carrier else 0.042
        x0, x1 = L * 0.12, L * (0.62 if carrier else 0.66)
        sh = Hh * 0.62
        for side in (1, -1):
            z = side * (W + sw - 0.004)
            sp = box(((x0 + x1) / 2, -Hh * 0.2, z), ((x1 - x0) / 2, sh, sw), 0.004)
            sp = cut(sp, (x1 - 0.02, -Hh * 0.2 + sh, z), (1, 1.4, 0))
            parts.append((sp, armour))
            # Its painted deck, its catapult rail, and the lit hangar mouth at its front.
            parts.append((cut(box(((x0 + x1) / 2 - 0.01, -Hh * 0.2 + sh + 0.003, z), ((x1 - x0) / 2 - 0.01, 0.004, sw * 0.9), 0.002), (x1 - 0.03, -Hh * 0.2 + sh, z), (1, 1.4, 0)), skin))
            parts.append((box(((x0 + x1) / 2, -Hh * 0.2 + sh + 0.008, z), ((x1 - x0) / 2 - 0.03, 0.0018, 0.0028)), GLOW_C))
            parts.append((box((x1 - 0.002, -Hh * 0.45, z), (0.004, sh * 0.45, sw * 0.6)), GLOW_C))
    return parts


def as_ship(parts):
    """`parts` built along x (bow), y (up), z (side), as the upright rocket flying() lays down:
    bow up +y, top towards +z, side along x."""
    return [((lambda f: lambda p: f(p[:, [1, 2, 0]]))(f), m) for f, m in parts]


# Each ship carries one gun for each point of its attack (a unit may buy more, up to six): the
# guns default to its tier's attack.


def m_villager(guns=1):
    return as_ship(warship(0.42, 0.058, 0.036, turrets=guns, nozzles=2, fins=1))


def m_pikeman(guns=2):
    return as_ship(warship(0.5, 0.064, 0.04, turrets=guns, nozzles=2, fins=2, accent=mat('#f28c28', 0.4)))


def m_knight(guns=3):
    return as_ship(warship(0.58, 0.07, 0.044, turrets=guns, nozzles=3, fins=2, sponsons=True, accent=mat('#4d8fe6', 0.5)))


def m_hero(guns=4):
    return as_ship(warship(0.66, 0.075, 0.048, turrets=guns, nozzles=4, fins=3, sponsons=True, eye=GLASS_Y,
                           accent=mat('#ffd54a', 0.6)))


def m_unique_hero(guns=4):
    return as_ship(warship(0.66, 0.075, 0.048, hull=mat('#f2b72b', 0.8), trim=mat('#7a2a22', 0.5), turrets=guns,
                           nozzles=4, fins=3, sponsons=True, accent=mat('#c0392b', 0.5)))


def m_dread_knight(guns=3):
    return as_ship(warship(0.66, 0.078, 0.05, hull=mat('#5b3a78', 0.6), trim=mat('#2e1d40', 0.4), eye=GLASS_R,
                           glow=GLOW_G, turrets=guns, nozzles=2, fins=3, sponsons=True, accent=mat('#d64545')))


def m_bandit(attack=1, defense=0):
    """The rebels' ship: an alien eye on its deck for each point of attack, no guns, and bigger by
    a sixth for each point of defence."""
    k = 1 + defense / 6
    return as_ship(warship(0.44 * k, 0.058 * k, 0.038 * k, hull=mat('#4a4550', 0.4), trim=mat('#6b3a2a', 0.3), eye=GLASS_R,
                           turrets=0, eyes=attack, nozzles=1, fins=2, accent=mat('#b3302b', 0.4), paint=False))


def m_town():
    """The base: a landing pad with a glass dome and two lit towers."""
    return [
        (cylinder((0, 0.025, 0), 0.36, 0.025), mat('#3d4466', 0.4)),
        (torus((0, 0.05, 0), 0.33, 0.012), GLOW_C),
        (sphere((0, 0.03, 0), 0.2), GLASS),
        (cylinder((-0.24, 0.17, -0.12), 0.04, 0.14), HULL_DARK),
        (cylinder((0.23, 0.12, -0.15), 0.035, 0.09), HULL_DARK),
        (sphere((-0.24, 0.33, -0.12), 0.022), GLASS_R),
        (sphere((0.23, 0.23, -0.15), 0.02), GLOW_C),
    ]


def m_mothership_unit():
    """The mothership: a faction's carrier hovering over its hex, a warship like the others
    (warship()) but bigger, with a flight deck down its spine, hangar sponsons along its sides and
    four engines."""
    L = 0.82
    parts = warship(L, 0.09, 0.055, turrets=2, nozzles=4, fins=2, sponsons=True, carrier=True)
    # Its middle over the foot, hovering; turned three quarters on, its bow towards the bottom right.
    turn = rot_y(-0.55)
    c = np.array([L / 2 - 0.02, -0.2, 0])
    k = 1.2  # bigger than any other ship

    def pose(f):
        return lambda p: f((p @ turn) / k + c) * k

    return [(pose(f), m) for f, m in parts]


def m_haunted_town():
    return [
        (cylinder((0, 0.025, 0), 0.36, 0.025), mat('#4b5e4b', 0.3)),
        (sphere((0, 0.03, 0), 0.19), mat('#8be36b', 0.6, 0.6)),
        (cylinder((-0.2, 0.25, -0.12), 0.05, 0.22), mat('#4f8a4f', 0.4)),
        (cone((-0.2, 0.5, -0.12), 0.03, 0.05, 0.005), mat('#4f8a4f', 0.4)),
        (cylinder((0.18, 0.18, -0.16), 0.045, 0.15), mat('#4f8a4f', 0.4)),
        (sphere((-0.2, 0.36, -0.07), 0.015), GLOW_G),
        (sphere((0.18, 0.24, -0.115), 0.015), GLOW_G),
    ]


def m_castle():
    """The tower: a tall station with a saucer top and lit windows."""
    parts = [
        (cylinder((0, 0.03, 0), 0.24, 0.03), mat('#3d4466', 0.4)),
        (cone((0, 0.42, 0), 0.38, 0.15, 0.1), HULL_DARK),
        (cone((0, 0.86, 0), 0.04, 0.1, 0.24), HULL),
        (cone((0, 0.93, 0), 0.03, 0.24, 0.08), HULL),
        (capsule((0, 0.95, 0), (0, 1.12, 0), 0.01), STEEL),
        (sphere((0, 1.12, 0), 0.02), GLASS_R),
    ]
    for i, y in enumerate((0.2, 0.32, 0.44, 0.56, 0.68)):
        rr = 0.15 - (y - 0.04) / 0.76 * 0.05
        parts.append((sphere((0, y, rr), 0.018), GLOW_C))
    return parts


def m_camp():
    """The rebel base: a rock with a red hut and a flag."""
    return [
        (bumpy(ellipsoid((0, 0.08, 0), (0.3, 0.13, 0.24)), 0.015, 22), mat('#6e6175', 0.2)),
        (box((-0.04, 0.24, 0), (0.1, 0.07, 0.08), 0.01), mat('#b3302b', 0.3)),
        (cone((-0.04, 0.35, 0), 0.05, 0.14, 0.02), mat('#7a1f1c', 0.3)),
        (box((-0.04, 0.21, 0.08), (0.025, 0.04, 0.005)), GLASS_R),
        (capsule((0.14, 0.18, 0), (0.14, 0.44, 0), 0.007), STEEL),
        (box((0.19, 0.41, 0), (0.05, 0.03, 0.004)), mat('#e83b3b', 0.2)),
    ]


def alien_eye(c, r, body):
    return [
        (sphere(c, r), body),
        (sphere((c[0], c[1], c[2] + r * 0.72), r * 0.45), mat('#f4ffe8', 0.6)),
        (sphere((c[0], c[1], c[2] + r * 1.08), r * 0.17), mat('#7a1010', 0.6)),
    ]


def alien_head(c, R, n, body):
    """An alien's head: a ball `R` across at c with `n` eyes on its front (towards +z, the camera),
    one for each point of its attack; a lone eye is the whole head, as before."""
    if n <= 1:
        return alien_eye(c, R, body)
    c = np.array(c, float)
    parts = [(sphere(tuple(c), R), body)]
    r = R * (0.42 if n == 2 else 0.36 if n <= 4 else 0.3)
    front = np.array([0.0, 0.25, 1.0])
    front /= np.linalg.norm(front)
    side = np.array([1.0, 0.0, 0.0])
    up = np.cross(front, side)
    tilt = 0.62 if n <= 4 else 0.75
    for i in range(n):
        a = 2 * math.pi * i / n + (math.pi / 2 if n % 2 else math.pi / n)
        d = front * math.cos(tilt) + (side * math.cos(a) + up * math.sin(a)) * math.sin(tilt)
        e = c + d * R * 0.82
        parts += [
            (sphere(tuple(e), r), body),
            (sphere(tuple(e + d * r * 0.72), r * 0.45), mat('#f4ffe8', 0.6)),
            (sphere(tuple(e + d * r * 1.08), r * 0.17), mat('#7a1010', 0.6)),
        ]
    return parts


# The aliens (the zombies) have an eye for each point of attack, and are bigger by a sixth for each
# point of defence.


def m_zombie(attack=4, defense=0):
    body = mat('#7fd65a', 0.5)
    parts = alien_head((0, 0.42, 0), 0.13, attack, body)
    for a in (math.pi / 2, math.pi / 2 + 2.1, math.pi / 2 - 2.1):
        x, z = math.cos(a) * 0.18, math.sin(a) * 0.18
        parts.append((capsule((0, 0.36, 0), (x, 0.0, z), 0.012), mat('#b9c4c0', 0.4)))
    return scaled(parts, 1 + defense / 6)


def m_ladder_zombie(attack=4, defense=0):
    body = mat('#7fd65a', 0.5)
    parts = alien_head((0, 0.55, 0.0), 0.15, attack, body)
    rail = mat('#a9b4bc', 0.5)
    for x in (-0.17, 0.17):
        parts.append((box((x, 0.38, -0.05), (0.012, 0.38, 0.012)), rail))
    for y in np.arange(0.06, 0.76, 0.12):
        parts.append((box((0, y, -0.05), (0.17, 0.008, 0.008)), rail))
    return scaled(parts, 1 + defense / 6)


def m_ghost():
    teal = mat('#5fb3a6', 0.6)
    parts = [
        (cone((0, 0.35, 0), 0.3, 0.13, 0.01), teal),
        (cone((0, 0.12, 0), 0.08, 0.2, 0.1), mat('#3f8a80', 0.5)),
        (sphere((0, 0.5, 0.05), 0.04), GLASS),
    ]
    for y in (0.2, 0.3, 0.4):
        parts.append((torus((0, y, 0), 0.13 - (y - 0.05) * 0.3, 0.012), mat('#8fded2', 0.6)))
    return parts


def m_grave():
    return [
        (cylinder((0, 0.02, 0), 0.22, 0.02), mat('#4a4458', 0.3)),
        (cone((0, 0.2, 0), 0.18, 0.12, 0.02), mat('#7e8694', 0.4)),
        (sphere((0, 0.3, 0.06), 0.03), GLOW_C),
    ]


def m_spawner():
    """A standing ring portal."""
    green = mat('#2f8f5f', 0.5)
    return [
        (cylinder((0, 0.02, 0), 0.28, 0.02), mat('#2c3a33', 0.3)),
        (torus((0, 0.48, 0), 0.4, 0.06, upright=True), green),
        (torus((0, 0.48, 0), 0.29, 0.045, upright=True), mat('#62c98f', 0.5)),
        (torus((0, 0.48, 0), 0.19, 0.035, upright=True), green),
        (ellipsoid((0, 0.48, -0.01), (0.15, 0.15, 0.02)), mat('#1a0f24', 0.1, 0.2)),
    ]


def m_rabbit():
    body = mat('#8e5bb5', 0.5)
    return [
        (sphere((0, 0.2, 0), 0.19), body),
        (sphere((-0.065, 0.25, 0.16), 0.045), mat('#ffffff', 0.6)),
        (sphere((0.065, 0.25, 0.16), 0.045), mat('#ffffff', 0.6)),
        (sphere((-0.065, 0.25, 0.2), 0.02), mat('#1a1a1a', 0.6)),
        (sphere((0.065, 0.25, 0.2), 0.02), mat('#1a1a1a', 0.6)),
        (capsule((-0.08, 0.36, 0), (-0.14, 0.52, 0), 0.008), STEEL),
        (capsule((0.08, 0.36, 0), (0.14, 0.52, 0), 0.008), STEEL),
        (sphere((-0.14, 0.52, 0), 0.02), GLASS_R),
        (sphere((0.14, 0.52, 0), 0.02), GLASS_R),
    ]


def crystal(r, h, tip):
    """A mineral crystal made round the origin: a six-sided shaft of radius r from the ground up
    to h, ending in a point `tip` above it."""
    dirs = [(math.cos(a), math.sin(a)) for a in (k * math.pi / 3 for k in range(6))]
    norm = math.hypot(tip, r)

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        side = np.max(np.stack([x * cx + z * cz for cx, cz in dirs]), axis=0)
        d = np.maximum(side - r, -y)
        point = (side * tip + (y - h) * r - r * tip) / norm
        return np.maximum(d, point)

    return f


MINERAL = mat('#5fd3ff', 0.95, 0.35)
MINERAL_DEEP = mat('#2f8fe0', 0.95, 0.3)
MINERAL_LIGHT = mat('#b8f1ff', 0.95, 0.45)


def mineral_cluster(seed, n, size, base=True):
    """A cluster of `n` mineral crystals leaning out from the middle, the tallest `size` high, on a
    low rock when `base`."""
    rnd = np.random.default_rng(seed)
    parts = []
    if base:
        parts.append((bumpy(ellipsoid((0, 0.02, 0), (0.2 * size / 0.4, 0.05, 0.16 * size / 0.4)), 0.012, 20), ROCK_DARK))
    shades = [MINERAL, MINERAL_DEEP, MINERAL_LIGHT]
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        d = 0 if i == 0 else rnd.uniform(0.25, 1.0) * size * 0.35
        x, z = math.cos(a) * d, math.sin(a) * d * 0.8
        h = size * (0.75 if i == 0 else rnd.uniform(0.3, 0.6))
        r = size * (0.11 if i == 0 else rnd.uniform(0.06, 0.09))
        # Leaning away from the middle, the farther out the more.
        lean = 0 if i == 0 else rnd.uniform(0.25, 0.6)
        parts.append((turned(crystal(r, h, r * 1.6), (x, 0.0, z), tilt_x=math.sin(a) * lean, tilt_z=-math.cos(a) * lean,
                             turn=rnd.uniform(0, 1)), shades[i % 3]))
    return parts


def m_chest():
    """A big mineral cluster set in an asteroid: a round, lumpy, cratered rock split open on top,
    tall crystals bursting out of the split, a few smaller ones out of its sides."""
    rock = bumpy(ellipsoid((0, 0.17, 0), (0.25, 0.18, 0.21)), 0.022, 13)
    lumps = [bumpy(sphere((-0.13, 0.13, 0.1), 0.11), 0.015, 20), bumpy(sphere((0.15, 0.1, -0.06), 0.1), 0.015, 20)]
    split = ellipsoid((0, 0.36, 0.01), (0.14, 0.1, 0.11))
    craters = [sphere(c, r) for c, r in [((-0.12, 0.26, 0.2), 0.05), ((0.2, 0.16, 0.14), 0.04), ((0.02, 0.1, 0.23), 0.035)]]

    def asteroid(p):
        d = rock(p)
        for f in lumps:
            d = np.minimum(d, f(p))
        for f in [split, *craters]:
            d = np.maximum(d, -f(p))
        return d

    parts = [(asteroid, ROCK)]
    # The crystals, standing in the split.
    for f, m in mineral_cluster(5, 9, 0.34, base=False):
        parts.append((turned(f, (0, 0.24, 0.01)), m))
    rnd = np.random.default_rng(31)
    shades = [MINERAL, MINERAL_DEEP, MINERAL_LIGHT]
    for i in range(4):
        # Breaking out of the rock's sides, facing the camera, leaning outwards.
        a = rnd.uniform(0.2, math.pi - 0.2)
        x, z = math.cos(a) * 0.2, math.sin(a) * 0.17
        r = rnd.uniform(0.02, 0.028)
        parts.append((turned(crystal(r, rnd.uniform(0.05, 0.08), r * 1.6), (x, 0.2, z), tilt_x=math.sin(a) * 0.9,
                             tilt_z=-math.cos(a) * 0.9, turn=rnd.uniform(0, 1)), shades[i % 3]))
    return parts


def m_present():
    """A small mineral cluster: a few crystals, no rock."""
    return mineral_cluster(13, 5, 0.34, base=False)


# ---------------------------------------------------------------- Ships in flight
# The rockets fly level, hovering over their tile, nose forward. Each is rendered facing
# HEADINGS directions round the upright, 30 degrees apart, counted from east (screen right)
# towards north (into the screen): ships/<name>-<k>.png faces k * 30 degrees. The game shows the
# one nearest the way the unit last moved.

HEADINGS = 12
HOVER = 0.06  # how high a ship flies over its tile: just off the ground


def rot_y(a):
    ca, sa = math.cos(a), math.sin(a)
    return np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])


def rot_z(a):
    ca, sa = math.cos(a), math.sin(a)
    return np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])


def flying(parts, heading):
    """The upright rocket `parts` laid level, its window on top, nose towards `heading` (radians
    from east towards north), its middle hovering HOVER over the foot."""
    # Its length: from the engines to the tip of the nose, as the model is built.
    pts = np.array([[0, y, 0] for y in np.linspace(-0.2, 1.4, 400)])
    inside = np.min(np.stack([f(pts) for f, _ in parts]), axis=0) < 0.004
    ys = pts[inside, 1]
    mid = (ys.min() + ys.max()) / 2 if ys.size else 0.3
    # The window (at +z) turned to -x, which laying the rocket down (+y to +x) sends to the top;
    # then the nose turned to the heading. North is -z.
    m = rot_y(heading) @ rot_z(-math.pi / 2) @ rot_y(-math.pi / 2)
    inv = m.T
    c = np.array([0, HOVER + 0.12, 0])

    def pose(f):
        return lambda p: f((p - c) @ inv.T + [0, mid, 0])

    return [(pose(f), material) for f, material in parts]


SHIPS = ['villager', 'pikeman', 'knight', 'hero', 'bandit', 'unique-hero', 'dread-knight']
# The ships a faction flies, painted its colour; the rebels' (bandit) keep their own.
PAINTED = [n for n in SHIPS if n != 'bandit']
# The pieces that stand still, painted their side's colour like the ships.
PAINTED_STILL = ['mothership']


# ---------------------------------------------------------------- Terrain pieces
# What stands on the map's impassable hexes: asteroids and broken ships on mountains, dark holes
# in the open dark (water). Saved under terrain/.

ROCK = mat('#7d6e62', 0.15)
ROCK_DARK = mat('#5a4f48', 0.1)


def asteroid_field(seed, n):
    rnd = np.random.default_rng(seed)
    parts = []
    for i in range(n):
        r = 0.16 if i == 0 else rnd.uniform(0.05, 0.1)
        ang = rnd.uniform(0, 2 * math.pi)
        dist = 0 if i == 0 else rnd.uniform(0.2, 0.32)
        x, z = math.cos(ang) * dist, math.sin(ang) * dist * 0.8
        radii = (r * rnd.uniform(0.9, 1.3), r * rnd.uniform(0.7, 1.0), r * rnd.uniform(0.85, 1.2))
        shape = bumpy(ellipsoid((0, 0, 0), radii), r * 0.12, 9 / r ** 0.5)
        y = radii[1] * 0.75
        parts.append((turned(shape, (x, y, z), rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), rnd.uniform(0, 3)),
                      ROCK if i % 2 == 0 else ROCK_DARK))
        # A crater on the big one.
        if i == 0:
            parts.append((sphere((x - r * 0.3, y + r * 0.35, z + r * 0.75), r * 0.22), mat('#4a413b', 0.05)))
    return parts


def asteroid_cluster(seed, n=9):
    """A cluster of small asteroids floating over a hex of ground above land: `n` lumpy rocks
    of a few sizes, spread over the hex and at different heights, a few of them pebbles."""
    rnd = np.random.default_rng(seed)
    parts = []
    placed = []
    tries = 0
    while len(parts) < n and tries < 400:
        tries += 1
        r = rnd.uniform(0.035, 0.075) if len(parts) < n - 3 else rnd.uniform(0.018, 0.03)
        ang = rnd.uniform(0, 2 * math.pi)
        dist = math.sqrt(rnd.uniform(0, 1)) * 0.3
        x, z = math.cos(ang) * dist, math.sin(ang) * dist * 0.85
        y = r + rnd.uniform(0.04, 0.3)
        # Apart from the others, so each rock shows.
        if any(math.dist((x, y, z), p) < (r + q) * 1.15 for p, q in placed):
            continue
        placed.append(((x, y, z), r))
        radii = (r * rnd.uniform(0.9, 1.35), r * rnd.uniform(0.65, 0.95), r * rnd.uniform(0.85, 1.2))
        shape = bumpy(ellipsoid((0, 0, 0), radii), r * 0.14, 9 / r ** 0.5)
        parts.append((turned(shape, (x, y, z), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(0, 3)),
                      ROCK if len(parts) % 3 else ROCK_DARK))
    return parts


def m_asteroid_1():
    return asteroid_field(7, 4)


def m_asteroid_2():
    return asteroid_field(21, 3)


def m_asteroid_3():
    return asteroid_field(42, 5)


def m_wreck():
    """A broken rocket lying on its side, snapped in two, its nose and a fin apart."""
    hull = mat('#8a8f96', 0.4)
    burnt = mat('#3b3434', 0.2)
    r = 0.09
    body = cylinder((0, 0, 0), r, 0.16)
    nose = cone((0, 0, 0), r * 1.1, r, 0.004)
    tail = cylinder((0, 0, 0), r, 0.09)
    return [
        (turned(body, (0.02, r * 0.9, 0), tilt_z=math.pi / 2 - 0.15, turn=0.5), hull),
        (turned(cylinder((0, 0, 0), r * 1.01, 0.03), (0.02, r * 0.9, 0), tilt_z=math.pi / 2 - 0.15, turn=0.5), burnt),
        (turned(nose, (-0.27, r * 0.8, 0.14), tilt_z=math.pi / 2 + 0.3, turn=-0.4), hull),
        (turned(tail, (0.26, r * 0.95, -0.14), tilt_z=math.pi / 2 + 0.4, turn=0.9), burnt),
        (turned(box((0, 0, 0), (0.01, 0.07, 0.05)), (0.12, 0.04, 0.2), tilt_x=0.9, turn=0.6), mat('#b3302b', 0.3)),
        (sphere((0.16, 0.06, 0.02), 0.025), GLOW_O),
        (sphere((-0.05, 0.02, 0.2), 0.035), ROCK_DARK),
    ]


def m_wreck_2():
    """A broken station dish, half sunk, with its mast bent."""
    plate = mat('#6f7780', 0.4)
    return [
        (turned(cone((0, 0, 0), 0.03, 0.22, 0.08), (0, 0.1, 0), tilt_x=-0.5, tilt_z=0.9), plate),
        (turned(capsule((0, 0, 0), (0, 0.22, 0), 0.012), (0.03, 0.08, 0.04), tilt_z=-0.7), mat('#5d6773', 0.5)),
        (sphere((0.18, 0.2, 0.04), 0.02), GLASS_R),
        (bumpy(ellipsoid((-0.16, 0.03, 0.12), (0.09, 0.05, 0.07)), 0.01, 30), ROCK_DARK),
        (box((0.12, 0.02, 0.18), (0.06, 0.012, 0.03), 0.004, turn=0.5), plate),
    ]


def m_dark_hole():
    """A dark hole: a black sphere in a tilted glowing disc, with a faint outer ring."""
    disc_hot = mat('#ffb347', 0.2, 1.0)
    disc_cool = mat('#b04ad6', 0.2, 1.0)
    tilt = -0.2  # tipped a little away from the camera: the disc lies nearly flat
    return [
        (sphere((0, 0.24, 0), 0.11), mat('#05030a', 0.0)),
        (turned(torus((0, 0, 0), 0.17, 0.022), (0, 0.24, 0), tilt_x=tilt), disc_hot),
        (turned(torus((0, 0, 0), 0.24, 0.016), (0, 0.24, 0), tilt_x=tilt), disc_cool),
        (turned(torus((0, 0, 0), 0.3, 0.007), (0, 0.24, 0), tilt_x=tilt), mat('#5d3a8a', 0.2, 1.0)),
    ]


# The big pieces: one stands for a whole patch of a region, 3 or 5 hexes across (render.js
# sceneryPieces). Built at their true size, in hex widths, and rendered in a frame BIG[name]
# times as wide, so the map shows them at BIG[name] times a unit's frame.

def m_quasar(s=1.0):
    """A quasar: a black hole in a wide glowing disc, with two jets of light up and down."""
    y = 0.62 * s
    tilt = -0.2
    jet = mat('#9fd8ff', 0.2, 1.0)
    return [
        (sphere((0, y, 0), 0.26 * s), mat('#05030a', 0.0)),
        (turned(torus((0, 0, 0), 0.4 * s, 0.05 * s), (0, y, 0), tilt_x=tilt), mat('#ffd27a', 0.2, 1.0)),
        (turned(torus((0, 0, 0), 0.56 * s, 0.04 * s), (0, y, 0), tilt_x=tilt), mat('#ff7a3d', 0.2, 1.0)),
        (turned(torus((0, 0, 0), 0.72 * s, 0.03 * s), (0, y, 0), tilt_x=tilt), mat('#c04ad6', 0.2, 1.0)),
        (turned(torus((0, 0, 0), 0.88 * s, 0.014 * s), (0, y, 0), tilt_x=tilt), mat('#5d3a8a', 0.2, 1.0)),
        (turned(cone((0, 0, 0), 0.75 * s, 0.07 * s, 0.004), (0, y + 0.2 * s, 0), tilt_x=tilt), jet),
        (turned(cone((0, 0, 0), 0.5 * s, 0.07 * s, 0.004), (0, y - 0.2 * s, 0), tilt_x=math.pi + tilt), jet),
    ]


def m_asteroid_big(s=1.0, seed=5):
    """One big cratered asteroid with a ring of small rocks round it."""
    rnd = np.random.default_rng(seed)
    r = 0.55 * s
    parts = [(bumpy(ellipsoid((0, r * 0.8, 0), (r * 1.15, r * 0.8, r)), r * 0.08, 4.0 / s), ROCK)]
    for cx, cy, cz, cr in [(-0.3, 1.15, 0.6, 0.16), (0.32, 0.9, 0.72, 0.12), (0.05, 1.45, 0.35, 0.1), (0.55, 1.3, 0.2, 0.09)]:
        parts.append((sphere((cx * r * 1.6, cy * r, cz * r * 1.4), cr * r * 1.6), mat('#4a413b', 0.05)))
    for i in range(7):
        a = i * 2 * math.pi / 7 + rnd.uniform(-0.3, 0.3)
        d = r * rnd.uniform(1.5, 1.9)
        rr = r * rnd.uniform(0.1, 0.2)
        parts.append((bumpy(sphere((math.cos(a) * d, rr * 0.8 + rnd.uniform(0, 0.15) * s, math.sin(a) * d * 0.8), rr), rr * 0.15, 12 / s),
                      ROCK_DARK if i % 2 else ROCK))
    return parts


def m_mothership(s=1.0):
    """A mothership broken in two on an asteroid field: two hull halves apart, a snapped ring,
    a fallen fin, glowing breaches, and rocks round it."""
    hull = mat('#8a8f96', 0.45)
    dark = mat('#3b3434', 0.2)
    lay = math.pi / 2 - 0.08
    R = 0.3 * s
    parts = [
        (turned(cylinder((0, 0, 0), R, 0.9 * s), (-0.55 * s, R * 0.95, -0.1 * s), tilt_z=lay, turn=0.35), hull),
        (turned(cone((0, 0, 0), 0.55 * s, R, 0.02), (-1.2 * s, R * 0.9, -0.35 * s), tilt_z=lay, turn=0.35), hull),
        (turned(cylinder((0, 0, 0), R * 1.01, 0.1 * s), (-0.25 * s, R * 0.95, 0.0), tilt_z=lay, turn=0.35), dark),
        (turned(cylinder((0, 0, 0), R * 0.95, 0.7 * s), (0.75 * s, R * 0.85, 0.25 * s), tilt_z=math.pi / 2 + 0.2, turn=-0.5), hull),
        (turned(cylinder((0, 0, 0), R * 1.0, 0.08 * s), (0.45 * s, R * 0.9, 0.1 * s), tilt_z=math.pi / 2 + 0.2, turn=-0.5), dark),
        (turned(torus((0, 0, 0), R * 1.6, 0.04 * s), (0.1 * s, R * 1.2, 0.05 * s), tilt_x=1.1, tilt_z=0.3), mat('#6f7780', 0.4)),
        (turned(box((0, 0, 0), (0.02 * s, 0.28 * s, 0.22 * s)), (0.2 * s, 0.1 * s, 0.75 * s), tilt_x=1.0, turn=0.8), mat('#b3302b', 0.3)),
        (sphere((-0.2 * s, R * 0.95, 0.12 * s), 0.07 * s), GLOW_O),
        (sphere((0.35 * s, R * 0.9, 0.22 * s), 0.06 * s), GLOW_O),
    ]
    rnd = np.random.default_rng(9)
    for i in range(8):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(0.9, 1.4) * s
        rr = rnd.uniform(0.05, 0.12) * s
        parts.append((bumpy(sphere((math.cos(a) * d, rr * 0.7, math.sin(a) * d * 0.7), rr), rr * 0.15, 12 / s), ROCK_DARK if i % 2 else ROCK))
    return parts


def m_mineral_mine():
    """A mineral mine: an asteroid with mineral crystals breaking out of it, and a small drill rig
    on top with a lit cab."""
    parts = [(bumpy(ellipsoid((0, 0.1, 0), (0.24, 0.12, 0.2)), 0.02, 18), ROCK_DARK)]
    rnd = np.random.default_rng(21)
    shades = [MINERAL, MINERAL_DEEP, MINERAL_LIGHT]
    for i in range(9):
        # On the rock's upper surface, mostly on the side facing the camera, leaning outwards.
        a = rnd.uniform(-0.2, math.pi + 0.2)
        d = rnd.uniform(0.35, 0.85)
        x, z = math.cos(a) * 0.24 * d, math.sin(a) * 0.2 * d
        y = 0.1 + 0.12 * math.sqrt(max(0.0, 1 - d * d)) - 0.02
        r = rnd.uniform(0.024, 0.036)
        lean = 0.3 + d * 0.5
        parts.append((turned(crystal(r, rnd.uniform(0.06, 0.13), r * 1.6), (x, y, z), tilt_x=math.sin(a) * lean,
                             tilt_z=-math.cos(a) * lean, turn=rnd.uniform(0, 1)), shades[i % 3]))
    parts += [
        (box((0.04, 0.24, -0.02), (0.05, 0.03, 0.04), 0.008), mat('#b3302b', 0.4)),
        (box((0.085, 0.245, -0.02), (0.004, 0.012, 0.03), 0.003), GLASS),
        (capsule((-0.06, 0.2, 0.0), (-0.06, 0.42, 0.0), 0.012), STEEL),
        (cone((-0.06, 0.2, 0.0), 0.08, 0.004, 0.03), STEEL),
        (sphere((-0.06, 0.43, 0.0), 0.014), GLOW_C),
    ]
    return parts


def m_derelict():
    """A derelict mothership: a carrier like the mothership, dark and cold, broken in two, its
    halves apart and askew, with a fire still glowing in the break."""
    cold = mat('#6f747c', 0.3)
    L = 0.7
    parts = warship(L, 0.08, 0.05, hull=cold, trim=mat('#3b3d44', 0.2), eye=mat('#2a2e36', 0.2), glow=mat('#3a3a3a', 0.1),
                    turrets=1, nozzles=2, fins=1, sponsons=True, carrier=True, paint=False)
    out = []
    for f, m in parts:
        # The stern half drifts back and down, the bow half tilts up: cut at x = 0.4 L.
        stern = lambda p, f=f: np.maximum(f(p), p[:, 0] - L * 0.4)
        bow = lambda p, f=f: np.maximum(f(p), L * 0.4 - p[:, 0])
        out.append((turned(stern, (-0.05, 0, 0.02), tilt_z=-0.08), m))
        out.append((turned(bow, (0.05, 0.02, -0.02), tilt_z=0.12, turn=0.15), m))
    out.append((sphere((L * 0.4, 0.0, 0.0), 0.03), GLOW_O))
    turn = rot_y(-0.55)
    c = np.array([L / 2, -0.12, 0])

    def pose(f):
        return lambda p: f(p @ turn + c)

    return [(pose(f), m) for f, m in out]


# Comets: what drifts through open space. Seen from straight above, each is an icy nucleus in a
# glowing coma, with two tails streaming away from it: a narrow straight blue one (ion) and a
# wider curved pale gold one (dust). The nucleus is ray marched like the rest; the glow is painted
# over the frame, as light, since a tail is no surface. Each is (frame, tail angle in degrees
# anticlockwise from east, tail length and nucleus radius in hex widths, curve of the dust tail).
COMETS = {
    'comet-1': (1.0, 205, 0.95, 0.06, 0.35),
    'comet-2': (1.0, 330, 0.9, 0.055, -0.35),
    'comet-big': (2.6, 160, 2.7, 0.14, 0.3),
    'comet-giant': (4.0, 20, 4.2, 0.21, -0.3),
}

ICE = mat('#d8f4ff', 0.8, 0.35)


def comet_glow(angle, length, head, curve):
    """The coma and tails of a comet as RGBA light, in the current (from_above) frame, its
    nucleus at the returned (u, v) in hex widths from the frame's middle."""
    px = FRAME / W_PX
    ys, xs = np.mgrid[0:H_PX, 0:W_PX]
    u = (xs - W_PX / 2 + 0.5) * px
    v = (H_PX - FOOT_PX - ys - 0.5) * px
    a = math.radians(angle)
    d = np.array([math.cos(a), math.sin(a)])
    n = np.array([-d[1], d[0]])
    # The comet as a whole sits in the middle of the frame: its nucleus back along the tail.
    hu, hv = -d * length * 0.42
    ru, rv = u - hu, v - hv
    t = ru * d[0] + rv * d[1]
    s = ru * n[0] + rv * n[1]
    tt = np.clip(t / length, 0, 1)
    ahead = np.clip((t + head) / (2 * head), 0, 1)  # the tails start behind the nucleus
    layers = []
    # The dust tail: wide, curving away, pale gold.
    s2 = s - curve * length * tt ** 2
    w = head * 1.2 + 0.2 * length * tt
    layers.append((np.exp(-(s2 / w) ** 2) * (1 - tt) ** 1.8 * ahead * 0.75, (1.0, 0.86, 0.6)))
    # The ion tail: narrow, straight, electric blue, with a bright core.
    w = head * 0.55 + 0.05 * length * tt
    layers.append((np.exp(-(s / w) ** 2) * (1 - tt) ** 1.2 * ahead * 0.85, (0.35, 0.75, 1.0)))
    layers.append((np.exp(-(s / (w * 0.35)) ** 2) * (1 - tt) ** 2.5 * ahead * 0.6, (0.85, 0.97, 1.0)))
    # The coma: a soft cyan haze round the nucleus, white at its heart.
    r = np.sqrt(ru ** 2 + rv ** 2)
    layers.append((np.exp(-(r / (head * 2.6)) ** 2) * 0.8, (0.55, 0.9, 1.0)))
    layers.append((np.exp(-(r / (head * 1.6)) ** 2), (1.0, 1.0, 1.0)))
    # Specks of dust left along the dust tail.
    rnd = np.random.default_rng(int(angle))
    for _ in range(14):
        k = rnd.uniform(0.15, 0.9)
        off = rnd.normal(0, 0.5) * (head * 1.2 + 0.2 * length * k) + curve * length * k ** 2
        cu, cv = hu + d[0] * k * length + n[0] * off, hv + d[1] * k * length + n[1] * off
        rr = px * rnd.uniform(0.9, 1.8)
        layers.append((np.exp(-(((u - cu) ** 2 + (v - cv) ** 2) / rr ** 2)) * (1 - k) * 0.9, (1.0, 0.95, 0.8)))
    rgb = np.zeros((H_PX, W_PX, 3))
    keep = np.ones((H_PX, W_PX))
    for alpha, colour in layers:
        alpha = np.clip(alpha, 0, 1)
        rgb = rgb * (1 - alpha[..., None]) + np.array(colour) * alpha[..., None]
        keep *= 1 - alpha
    out = np.zeros((H_PX, W_PX, 4))
    # Faded out before the frame's edge, so no glow is cut off square.
    half = FRAME / 2
    edge = np.clip((half - np.maximum(np.abs(u), np.abs(v))) / (half * 0.25), 0, 1)
    out[..., 3] = (1 - keep) * edge ** 2
    out[..., :3] = rgb / np.maximum(out[..., 3:4], 1e-6)
    return out, (hu, hv)


def comet(name):
    """The comet `name` seen from straight above, in its from_above frame."""
    k, angle, length, head, curve = COMETS[name]

    def draw():
        glow, (hu, hv) = comet_glow(angle, length, head, curve)
        # Seen from above, the image's up is the world's -z.
        rnd = np.random.default_rng(len(name))
        nucleus = [(bumpy(sphere((hu, head, -hv), head), head * 0.1, 6 / head), ICE)]
        for i in range(3):
            a = rnd.uniform(0, 2 * math.pi)
            rr = head * rnd.uniform(0.25, 0.4)
            nucleus.append((sphere((hu + math.cos(a) * head * 0.8, head * 1.2, -hv + math.sin(a) * head * 0.8), rr), ICE))
        return over(render(nucleus), glow)

    return from_above(k, draw)


# How many times a unit's frame each big piece is drawn: a 3-hex patch, or a 5-hex one.
BIG = {'quasar': 2.6, 'quasar-giant': 4.0, 'asteroid-big': 2.6, 'asteroid-huge': 4.0, 'mothership': 4.0}

TERRAIN_MODELS = {
    # Sized to fill their patch: about 2.5 hexes across for 3, 4.5 for 5.
    'quasar': lambda: m_quasar(1.35),
    'quasar-giant': lambda: m_quasar(2.3),
    'asteroid-big': lambda: m_asteroid_big(1.4),
    'asteroid-huge': lambda: m_asteroid_big(2.4, seed=11),
    'mothership': lambda: m_mothership(1.5),
    'asteroid-1': m_asteroid_1,
    'asteroid-2': m_asteroid_2,
    'asteroid-3': m_asteroid_3,
    'wreck-1': m_wreck,
    'wreck-2': m_wreck_2,
    'dark-hole': m_dark_hole,
    # On land: a mineral mine, and a derelict mothership.
    'mineral-mine': m_mineral_mine,
    'derelict': m_derelict,
    # Above land: one of these clusters floats over every hex.
    'cluster-1': lambda: asteroid_cluster(3),
    'cluster-2': lambda: asteroid_cluster(17, 10),
    'cluster-3': lambda: asteroid_cluster(29, 8),
    'cluster-4': lambda: asteroid_cluster(41, 11),
}

MODELS = {
    'town-1': m_town,
    'mothership': m_mothership_unit,
    'villager': m_villager,
    'pikeman': m_pikeman,
    'knight': m_knight,
    'hero': m_hero,
    'castle': m_castle,
    'bandit': m_bandit,
    'camp': m_camp,
    'unique-hero': m_unique_hero,
    'dread-knight': m_dread_knight,
    'haunted-town': m_haunted_town,
    'rabbit': m_rabbit,
    'chest': m_chest,
    'present': m_present,
    'zombie': m_zombie,
    'ladder-zombie': m_ladder_zombie,
    'ghost': m_ghost,
    'grave': m_grave,
    'spawner': m_spawner,
}

# ---------------------------------------------------------------- Rendering

FWD = np.array([0.0, -math.sin(ELEV), -math.cos(ELEV)])
RIGHT = np.array([1.0, 0.0, 0.0])
UP = np.array([0.0, math.cos(ELEV), -math.sin(ELEV)])
SUN = np.array([-0.55, 0.85, 0.6])
SUN /= np.linalg.norm(SUN)


def scene(parts):
    shapes = [s for s, _ in parts]

    def dist(p):
        return np.min(np.stack([s(p) for s in shapes]), axis=0)

    def which(p):
        return np.argmin(np.stack([s(p) for s in shapes]), axis=0)

    return dist, which


def render(parts, paint=False):
    """The image of `parts`, RGBA. With `paint`, the paint materials are drawn light grey, and it
    returns (image, mask): the mask is how much of each pixel is paint, 0 to 1."""
    if paint:
        parts = [(f, (PAINT_BASE, m[1], m[2], True) if len(m) > 3 and m[3] else m) for f, m in parts]
    dist, which = scene(parts)
    w, h = W_PX * SS, H_PX * SS
    px = FRAME / w  # world units per (supersampled) pixel
    xs = (np.arange(w) - w / 2 + 0.5) * px
    ys = (np.arange(h)[::-1] - FOOT_PX * SS + 0.5) * px
    u, v = np.meshgrid(xs, ys)
    u, v = u.ravel(), v.ravel()
    origin = u[:, None] * RIGHT + v[:, None] * UP - FWD * 3.0
    n = origin.shape[0]
    t = np.zeros(n)
    hit = np.zeros(n, bool)
    alive = np.ones(n, bool)
    for _ in range(160):
        idx = np.nonzero(alive)[0]
        if idx.size == 0:
            break
        p = origin[idx] + t[idx, None] * FWD
        d = dist(p)
        t[idx] += d * 0.9
        done = d < 4e-4
        hit[idx[done]] = True
        gone = t[idx] > 7.0
        alive[idx[done | gone]] = False

    rgb = np.zeros((n, 3))
    alpha = np.zeros(n)
    idx = np.nonzero(hit)[0]
    p = origin[idx] + t[idx, None] * FWD
    e = 1e-3
    nrm = np.stack([
        dist(p + [e, 0, 0]) - dist(p - [e, 0, 0]),
        dist(p + [0, e, 0]) - dist(p - [0, e, 0]),
        dist(p + [0, 0, e]) - dist(p - [0, 0, e]),
    ], axis=1)
    nrm /= np.maximum(length(nrm)[:, None], 1e-9)
    mats = which(p)
    base = np.array([parts[i][1][0] for i in range(len(parts))])[mats]
    shine = np.array([parts[i][1][1] for i in range(len(parts))])[mats]
    glow = np.array([parts[i][1][2] for i in range(len(parts))])[mats]

    # Soft shadows towards the sun.
    shadow = np.ones(idx.size)
    st = np.full(idx.size, 0.01)
    for _ in range(40):
        q = p + nrm * 2e-3 + st[:, None] * SUN
        d = dist(q)
        shadow = np.minimum(shadow, np.clip(10 * d / st, 0, 1))
        st += np.clip(d, 0.005, 0.08)
    shadow = np.clip(shadow, 0, 1)
    # Ambient occlusion along the normal.
    ao = np.ones(idx.size)
    for k in range(1, 6):
        hk = 0.012 * k
        ao -= (hk - dist(p + nrm * hk)) * (0.5 ** k) * 8
    ao = np.clip(ao, 0.35, 1)

    view = -FWD
    lam = np.clip(nrm @ SUN, 0, 1) * shadow
    sky = 0.5 + 0.5 * nrm[:, 1]
    half = SUN + view
    half /= np.linalg.norm(half)
    spec = np.clip(nrm @ half, 0, 1) ** (8 + 60 * shine) * shine * shadow
    rim = (1 - np.clip(nrm @ view, 0, 1)) ** 3 * 0.35
    lit = base * (0.9 * lam[:, None] + (0.45 * sky * ao)[:, None] + 0.08) + spec[:, None] * 0.9 + rim[:, None] * np.array([0.55, 0.75, 1.0])
    colour = lit * (1 - glow[:, None]) + (base * (0.75 + 0.35 * lam[:, None]) + 0.15) * glow[:, None]
    rgb[idx] = np.clip(colour, 0, 1)
    alpha[idx] = 1
    is_paint = np.array([len(parts[i][1]) > 3 and bool(parts[i][1][3]) for i in range(len(parts))])[mats]
    paint_px = np.zeros(n)
    paint_px[idx] = is_paint

    img = np.concatenate([rgb, alpha[:, None]], axis=1).reshape(h, w, 4)
    # Down to the output size: average the supersamples, colour weighted by coverage.
    img = img.reshape(H_PX, SS, W_PX, SS, 4).mean(axis=(1, 3))
    a = img[..., 3:4]
    img[..., :3] = np.where(a > 0, img[..., :3] / np.maximum(a, 1e-6), 0)
    if paint:
        mask = paint_px.reshape(h, w).reshape(H_PX, SS, W_PX, SS).mean(axis=(1, 3))
        return img, mask
    return img


def contact_shadow(width_world):
    """A soft dark ellipse on the ground under the foot, as RGBA."""
    ys, xs = np.mgrid[0:H_PX, 0:W_PX]
    px = FRAME / W_PX
    gx = (xs - W_PX / 2 + 0.5) * px
    gy = (H_PX - FOOT_PX - ys - 0.5) * px / TILT  # the ground is tilted: undo the squash
    rr = (gx / width_world) ** 2 + (gy / (width_world * 0.8)) ** 2
    a = np.clip(1 - rr, 0, 1) ** 1.5 * 0.45
    out = np.zeros((H_PX, W_PX, 4))
    out[..., :3] = [0.05, 0.04, 0.1]
    out[..., 3] = a
    return out


def over(top, bottom):
    a = top[..., 3:4] + bottom[..., 3:4] * (1 - top[..., 3:4])
    c = (top[..., :3] * top[..., 3:4] + bottom[..., :3] * bottom[..., 3:4] * (1 - top[..., 3:4])) / np.maximum(a, 1e-6)
    return np.concatenate([c, a], axis=-1)


def footprint(img):
    """How wide the model is at its lowest rows, in world units, for its shadow."""
    a = img[..., 3]
    rows = np.nonzero(a.max(axis=1) > 0.5)[0]
    if rows.size == 0:
        return 0.2
    low = a[max(rows[-1] - 30, 0): rows[-1] + 1]
    cols = np.nonzero(low.max(axis=0) > 0.5)[0]
    return max(0.12, (cols[-1] - cols[0]) * FRAME / W_PX / 2 * 1.15)


def framed(k, draw):
    """Runs draw() with the frame k times as wide (and the image up to 2.5 times as large), so
    a big piece renders at its true size: the foot stays the same share of the image."""
    global FRAME, W_PX, H_PX, FOOT_PX
    keep = FRAME, W_PX, H_PX, FOOT_PX
    px = min(2.5, max(1.0, k * 0.6))
    FRAME, W_PX, H_PX, FOOT_PX = FRAME * k, round(W_PX * px / 2) * 2, round(H_PX * px / 2) * 2, round(FOOT_PX * px)
    try:
        return draw()
    finally:
        FRAME, W_PX, H_PX, FOOT_PX = keep


def from_above(k, draw):
    """Runs draw() with the camera looking straight down (north up the image), in a square frame
    FRAME * k hex widths across, the foot in the middle: the flat terrain the board lays on its
    hexes (render.js squashes it to the board's tilt)."""
    global FRAME, W_PX, H_PX, FOOT_PX, FWD, UP
    keep = FRAME, W_PX, H_PX, FOOT_PX, FWD, UP
    px = min(2.5, max(1.0, k * 0.6))
    size = round(W_PX * px / 2) * 2
    FRAME, W_PX, H_PX, FOOT_PX = FRAME * k, size, size, size // 2
    FWD = np.array([0.0, -1.0, 0.0])
    UP = np.array([0.0, 0.0, -1.0])
    try:
        return draw()
    finally:
        FRAME, W_PX, H_PX, FOOT_PX, FWD, UP = keep


def save(img, name, icon=None):
    out = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA')
    (OUT / name).parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT / f'{name}.png', optimize=True)
    if icon:
        # The legend's icon: the same image cropped to the unit and its shadow.
        (OUT / 'icons' / icon).parent.mkdir(parents=True, exist_ok=True)
        out.crop(out.getbbox()).save(OUT / 'icons' / f'{icon}.png', optimize=True)
    print('wrote', OUT / f'{name}.png')


# The gun counts each faction's ship is drawn with: from its tier's attack up to the most a unit
# may buy (sim/cost.js STAT_MAX), or only its own for the ships that are not for sale.
STAT_MAX = 6
GUNS = {'villager': range(1, STAT_MAX + 1), 'pikeman': range(2, STAT_MAX + 1), 'knight': range(3, STAT_MAX + 1),
        'hero': range(4, STAT_MAX + 1), 'unique-hero': [4], 'dread-knight': [3]}


def ship_image(job):
    """One ship image: `name` with `guns` guns (None for the rebels' ship, which has eyes), facing
    heading k. A faction's ship is painted its colour (rebels are no faction): its hull is drawn
    light grey, and the -paint image is the mask the colour goes through. Units cast no shadow.
    Saved as ships/<name>-g<guns>-<k>, or ships/<name>-<k> without guns."""
    name, guns, k = job
    model = MODELS[name](guns) if guns is not None else MODELS[name]()
    parts = flying(model, k * 2 * math.pi / HEADINGS)
    out = f'ships/{name}-{k}' if guns is None else f'ships/{name}-g{guns}-{k}'
    if name in PAINTED:
        img, mask = render(parts, paint=True)
        m = np.zeros(mask.shape + (4,))
        m[..., :3] = 1
        m[..., 3] = mask
        save(m, f'{out}-paint')
    else:
        img = render(parts)
    # The legend shows it heading towards the bottom right, with its tier's guns.
    default = guns is None or guns == list(GUNS[name])[0]
    save(img, out, icon=name if k == HEADINGS - 1 and default else None)


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    every = {**MODELS, **{f'terrain/{k}': v for k, v in TERRAIN_MODELS.items()}, **{f'terrain2d/{k}': v for k, v in TERRAIN_MODELS.items()}}
    every.update({f'terrain2d/{k}': None for k in COMETS})
    for name in names or every:
        if name.removeprefix('terrain2d/') in COMETS:
            save(comet(name.removeprefix('terrain2d/')), name)
            continue
        if name.startswith('terrain2d/'):
            # Flat terrain: the terrain piece seen from straight above, no shadow.
            model = name.removeprefix('terrain2d/')
            save(from_above(BIG.get(model, 1.0), lambda: render(TERRAIN_MODELS[model]())), name)
            continue
        if name in SHIPS:
            # A ship: one image per heading (and per gun count), several at once.
            with Pool() as pool:
                pool.map(ship_image, [(name, guns, k) for guns in GUNS.get(name, [None]) for k in range(HEADINGS)])
            continue
        k = BIG.get(name.removeprefix('terrain/'), 1.0) if name.startswith('terrain/') else 1.0

        if name in PAINTED_STILL:
            # Painted like a ship: the hull light grey, <name>-paint the mask the colour goes through.
            img, mask = framed(k, lambda: render(every[name](), paint=True))
            m = np.zeros(mask.shape + (4,))
            m[..., :3] = 1
            m[..., 3] = mask
            save(m, f'{name}-paint')
            save(img, name, icon=name)
            continue

        def draw():
            img = render(every[name]())
            # Only the terrain's pieces sit on a shadow; units have none, and what floats has none.
            if name.startswith('terrain/') and 'hole' not in name and 'quasar' not in name and 'cluster' not in name:
                img = over(img, contact_shadow(footprint(img)))
            return img

        img = framed(k, draw)
        save(img, name, icon=name)


if __name__ == '__main__':
    main(sys.argv[1:])
