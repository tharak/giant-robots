#!/usr/bin/env python3
"""Draws what the realistic robots are painted with: python tools/mech/textures.py [grunge surface decals studio]. It writes, in web/assets/duel/:

  grunge.jpg   tiles over GRUNGE metres: red, where paint chips; green, scratches; blue, grime
  surface.jpg  tiles over SURFACE metres: red and green, the slope of the metal under the paint; blue, its grain
  decals.webp  the markings (body.py PICTURES says which there are)
  studio.jpg   the light all round, for what is reflected: a photographed studio (Poly Haven, CC0, as it comes with Blender)
               with our own soft boxes in it, brightness squeezed as in `squeeze`

It needs numpy, pillow and, for the studio, Blender as a module (bpy).
"""

import math
import sys
from pathlib import Path

import bpy  # noqa: I001 (mathutils is only there once bpy is)
import numpy as np
from PIL import Image, ImageDraw, ImageFile, ImageFilter, ImageFont

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from body import PICTURES  # noqa: E402

OUT = here.parent.parent / 'web' / 'assets' / 'duel'
N = 1024
ImageFile.MAXBLOCK = 1 << 24  # noise does not pack: a jpg of it needs more room than pillow allows for
rng = np.random.default_rng(7)


def noise(lo, hi, slope=1.0, n=N, stretch=(1, 1)):
    """Noise that tiles, with waves from `lo` to `hi` across the picture, the finer the weaker by `slope`; from 0 to 1, each value as common as any other."""
    f = np.fft.fft2(rng.normal(size=(n, n)))
    k = np.fft.fftfreq(n) * n
    r = np.hypot(k[:, None] * stretch[1], k[None, :] * stretch[0])
    r[0, 0] = 1
    a = np.real(np.fft.ifft2(f * r ** -slope * (1 / (1 + (lo / r) ** 6)) * (1 / (1 + (r / hi) ** 6))))
    return even(a)


def even(a):
    out = np.empty(a.size)
    out[np.argsort(a, axis=None, kind='stable')] = np.linspace(0, 1, a.size)
    return out.reshape(a.shape)


def lines(count, long, wide, weak, turn=None, curve=0.3):
    """Scratches that go over the picture's edge and come in on the other side."""
    big = N * 2
    im = Image.new('L', (big, big))
    d = ImageDraw.Draw(im)
    for _ in range(count):
        a = rng.uniform(0, math.tau) if turn is None else rng.normal(turn, 0.16)
        x, y = rng.uniform(0, big, 2)
        size = rng.uniform(*long) * big
        bend = rng.normal(0, curve) / max(size, 1)
        shade = int(255 * rng.uniform(*weak))
        w = max(1, int(round(rng.uniform(*wide))))
        pts = [(x, y)]
        for _ in range(12):
            a += bend * size / 12
            x += math.cos(a) * size / 12
            y += math.sin(a) * size / 12
            pts.append((x, y))
        for ox in (-big, 0, big):
            for oy in (-big, 0, big):
                if any(-20 <= px + ox <= big + 20 and -20 <= py + oy <= big + 20 for px, py in pts):
                    d.line([(px + ox, py + oy) for px, py in pts], fill=shade, width=w)
    return np.asarray(im.resize((N, N), Image.LANCZOS), dtype=np.float32) / 255


def blur(a, r):
    """Blurred, still tiling."""
    k = np.fft.fftfreq(N) * N
    g = np.exp(-2 * (math.pi * r / N) ** 2 * (k[:, None] ** 2 + k[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def save(name, *channels):
    rgb = np.stack([np.clip(c, 0, 1) for c in channels], -1)
    Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(OUT / name, quality=88, subsampling=0, optimize=True)


def grunge():
    # Chips: islands with ragged shores, some large, most small.
    chips = even(0.55 * noise(5, 60, 1.1) + 0.3 * noise(30, 220, 0.9) + 0.15 * noise(120, 480, 0.6))
    marks = np.maximum.reduce([lines(420, (0.02, 0.16), (1, 2), (0.25, 0.8)), lines(60, (0.1, 0.4), (1, 3), (0.4, 1.0)), lines(9, (0.2, 0.5), (4, 9), (0.3, 0.6))])
    grime = even(0.5 * noise(2, 14, 1.2) + 0.3 * noise(10, 90, 1.0) + 0.2 * noise(60, 400, 0.7))
    save('grunge.jpg', chips, marks, grime)


def surface():
    dents = -np.clip(noise(3, 14, 1.0) - 0.88, 0, 1) * 5
    high = 0.9 * (noise(24, 90, 0.8) - 0.5) + 0.35 * (noise(120, 420, 0.4) - 0.5) + 1.6 * blur(dents, 2) - 0.9 * lines(300, (0.02, 0.2), (1, 3), (0.2, 0.9)) - 0.5 * lines(900, (0.005, 0.03), (1, 2), (0.3, 1.0))
    high = blur(high, 0.7)
    dx, dy = np.roll(high, -1, 1) - np.roll(high, 1, 1), np.roll(high, -1, 0) - np.roll(high, 1, 0)
    grain = even(0.5 * noise(90, 500, 0.3) + 0.5 * noise(8, 60, 0.9))
    save('surface.jpg', 0.5 - dx * 1.6, 0.5 + dy * 1.6, grain)


# ---- The markings ----

FONT = '/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf'
MONO = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf'
WHITE, BLACK, YELLOW, RED = (224, 219, 204), (22, 22, 24), (226, 168, 28), (176, 40, 28)
SCALE = 2
SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces']


def font(path, size):
    try:
        return ImageFont.truetype(path, size * SCALE)
    except OSError:
        return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', size * SCALE)


def text(d, xy, said, size, fill, path=FONT, anchor='mm'):
    d.text((xy[0] * SCALE, xy[1] * SCALE), said, font=font(path, size), fill=(*fill, 255), anchor=anchor)


def area(d, x0, y0, x1, y1, fill, r=0):
    d.rounded_rectangle((x0 * SCALE, y0 * SCALE, x1 * SCALE, y1 * SCALE), r * SCALE, fill=(*fill, 255) if fill else (0, 0, 0, 0))


def hazard(d, x0, y0, x1, y1, a, b, wide=26):
    area(d, x0, y0, x1, y1, a)
    h = y1 - y0
    x = x0 - h
    while x < x1:
        # Clipped to the band, by hand: a slanted stripe that begins or ends outside of it.
        lo, hi = [], []
        for k in range(h + 1):
            left, right = max(x0, x + k), min(x1, x + k + wide / 2)
            if left < right:
                lo.append((left * SCALE, (y1 - k) * SCALE))
                hi.append((right * SCALE, (y1 - k) * SCALE))
        if len(lo) > 1:
            d.polygon(lo + hi[::-1], fill=(*b, 255))
        x += wide


def stencil(im, columns, wide=5):
    """The bridges of a stencil: what holds the middles of its letters."""
    d = ImageDraw.Draw(im)
    for x in columns:
        d.rectangle((x * SCALE, 0, (x + wide) * SCALE, im.height), fill=(0, 0, 0, 0))


def picture(name):
    w, h = PICTURES[name.split('-')[0]]
    im = Image.new('RGBA', (w * SCALE, h * SCALE), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if name in ('number', 'number2'):
        text(d, (w / 2, h / 2), '07' if name == 'number' else '13', 190, WHITE)
        stencil(im, (62, 190), 6)
    elif name == 'stripes':
        hazard(d, 0, 8, w, h - 8, YELLOW, BLACK, 52)
    elif name.startswith('sign-'):
        # The set's sign, in a ring.
        d.ellipse([7 * SCALE, 7 * SCALE, (w - 7) * SCALE, (h - 7) * SCALE], outline=(*WHITE, 255), width=8 * SCALE)
        glyph = chr(0x2648 + SIGNS.index(name[5:])) + '\ufe0e'
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 142 * SCALE)
        x0, y0, x1, y1 = d.textbbox((0, 0), glyph[0], font=f)
        d.text((w * SCALE / 2 - (x0 + x1) / 2, h * SCALE / 2 - (y0 + y1) / 2), glyph[0], font=f, fill=(*WHITE, 255))
    elif name == 'warning':
        area(d, 0, 0, w, h, YELLOW, 8)
        area(d, 7, 7, w - 7, h - 7, BLACK, 5)
        area(d, 10, 10, w - 10, 62, YELLOW, 3)
        text(d, (w / 2, 37), 'WARNING', 38, BLACK)
        for i, said in enumerate(('STAND CLEAR OF', 'ARM WHEN LIVE', 'RADIUS 9 M')):
            text(d, (w / 2, 82 + i * 26), said, 20, YELLOW, MONO)
    elif name == 'step':
        text(d, (w / 2, 34), 'NO STEP', 48, WHITE)
        area(d, 14, 66, w - 14, 74, WHITE)
        text(d, (w / 2, 86), 'LIFT AT MARKED POINTS', 13, WHITE, MONO)
    elif name == 'hydraulic':
        text(d, (w / 2, 26), 'HYDRAULIC', 36, WHITE)
        text(d, (w / 2, 62), '38 MPa', 30, RED)
        text(d, (w / 2, 92), 'VENT BEFORE OPENING', 16, WHITE, MONO)
        text(d, (w / 2, 114), 'FLUID H-540', 16, WHITE, MONO)
    elif name == 'crush':
        area(d, 0, 0, w, 54, RED, 4)
        text(d, (w / 2, 28), 'DANGER', 42, WHITE)
        text(d, (w / 2, 86), 'CRUSH ZONE', 32, WHITE)
        hazard(d, 0, 116, w, 154, WHITE, RED, 40)
    elif name == 'tow':
        text(d, (w / 2, 26), 'TOW', 40, WHITE)
        text(d, (w / 2, 68), '90 t', 34, WHITE)
    elif name.startswith('name-'):
        said = name[5:].upper()
        size = 104
        while font(FONT, size).getlength(said) > (w - 24) * SCALE:
            size -= 2
        f = font(FONT, size)
        text(d, (w / 2, 52), said, size, WHITE)
        at = w / 2 - f.getlength(said) / SCALE / 2
        # What holds the middles of its round letters.
        stencil(im, [at + (f.getlength(said[:k]) + f.getlength(said[:k + 1])) / 2 / SCALE - 2 for k, c in enumerate(said) if c in 'AOQRPBDGCSU'], 5)
        text(d, (w / 2, 114), 'DOMINION ISLES HEAVY WORKS', 20, WHITE, MONO)
    # Sprayed on: the edges are a little soft.
    return im.resize((w, h), Image.LANCZOS)


def decals():
    """All of them on one sheet; prints where each is, for js/duel/paint.js DECALS."""
    sheet = Image.new('RGBA', (2048, 1024), (0, 0, 0, 0))
    wanted = {**{k: v for k, v in PICTURES.items() if k not in ('sign', 'name')}, **{f'{k}-{sign}': PICTURES[k] for k in ('sign', 'name') for sign in SIGNS}}
    x = y = tall = 0
    where = {}
    for name, (w, h) in sorted(wanted.items(), key=lambda p: -p[1][1]):
        if x + w > 2048:
            x, y, tall = 0, y + tall + 4, 0
        sheet.paste(picture(name), (x, y))
        where[name] = [x, y, w, h]
        x, tall = x + w + 4, max(tall, h)
    assert y + tall <= 1024, (y, tall)
    # Colour goes on under what is clear, so that no dark line shows round the edges.
    a = np.asarray(sheet).astype(np.float32)
    clear = a[:, :, 3:] / 255
    ink = Image.fromarray(np.concatenate([a[:, :, :3] * clear, a[:, :, 3:]], -1).astype(np.uint8), 'RGBA')
    plain = a[:, :, :3].copy()
    empty = clear[:, :, 0] < 0.02
    for r in (6, 3, 1.5):
        soft = np.asarray(ink.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
        near = empty & (soft[:, :, 3] > 6)
        plain[near] = np.clip(soft[near][:, :3] / soft[near][:, 3:] * 255, 0, 255)
    out = np.concatenate([plain, a[:, :, 3:]], -1)
    # A clear pixel keeps its colour only if it is not quite clear.
    out[:, :, 3] = np.maximum(out[:, :, 3], 1)
    Image.fromarray(out.astype(np.uint8)).save(OUT / 'decals.webp', quality=90, method=6, exact=True)
    print('DECALS =', where)


# ---- The studio ----

TOP = 64.0


def squeeze(x):
    """Brightness from 0 to TOP into 0 to 1, evenly by the eye: the shader in js/duel/studio.js undoes it."""
    return np.log2(1 + np.clip(x, 0, TOP) * 16) / math.log2(1 + TOP * 16)


def studio(w=1024, h=512):
    found = list(Path(bpy.utils.system_resource('DATAFILES')).glob('studiolights/world/studio.exr'))
    im = bpy.data.images.load(str(found[0]))
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
    a = np.clip(a, 0, 40) * 0.8
    # Which way each pixel looks: y up, +z in the middle.
    v, u = np.mgrid[0:h, 0:w]
    lat, lon = (0.5 - (v + 0.5) / h) * math.pi, ((u + 0.5) / w - 0.5) * math.tau
    d = np.stack([np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)], -1)

    def soft_box(mid, across, up, size, colour):
        """A lit rectangle: its middle, the ways it lies, its half width and height; brighter in its middle."""
        mid, across, up = (np.array(x, float) for x in (mid, across, up))
        across /= np.linalg.norm(across)
        n = np.cross(across, up)
        n /= np.linalg.norm(n)
        up = np.cross(n, across)
        t = (mid @ n) / np.where(np.abs(d @ n) < 1e-6, 1e-6, d @ n)
        p = d * t[..., None] - mid
        x, y = np.abs(p @ across) / size[0], np.abs(p @ up) / size[1]
        lit = np.clip((1 - np.maximum(x, y)) * 9, 0, 1) * (t > 0) * (1 - 0.35 * np.hypot(x, y))
        a[:] = a * (1 - lit[..., None]) + lit[..., None] * np.array(colour)

    soft_box((-5, 7, 5), (1, 0, 1), (0, 1, -0.4), (2.6, 1.8), (17, 15.5, 13.2))
    soft_box((0, 9, 0), (1, 0, 0), (0, 0, 1), (1.0, 5.0), (9, 9.4, 10))
    soft_box((3.2, 9, 0), (1, 0, 0), (0, 0, 1), (0.35, 5.0), (9, 9.4, 10))
    soft_box((8, 3.4, -5), (0.5, 0, 0.8), (0, 1, 0), (0.7, 3.8), (13, 17, 23))
    soft_box((-8, 3.0, -6), (-0.6, 0, 0.8), (0, 1, 0), (0.6, 3.6), (14, 17, 21))
    soft_box((9, 2.4, 5), (-0.5, 0, 0.9), (0, 1, 0), (2.2, 1.4), (3.2, 3.6, 4.2))
    # The floor is dark, as the duel's is.
    a *= np.where(d[..., 1:2] < 0, 0.22 + 0.5 * np.exp(d[..., 1:2] * 9), 1)
    a *= np.array([0.96, 1.0, 1.06])
    Image.fromarray((squeeze(a) * 255 + 0.5).astype(np.uint8)).save(OUT / 'studio.jpg', quality=93, subsampling=0, optimize=True)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    made = {'grunge': grunge, 'surface': surface, 'decals': decals, 'studio': studio}
    for name in sys.argv[1:] or made:
        made[name]()
    print({p.name: f'{p.stat().st_size / 1e3:.0f} kB' for p in sorted(OUT.iterdir())})
