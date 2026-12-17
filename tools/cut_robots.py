"""Cuts the five robots out of web/assets/sources/robots.png into the units' sprites.

Each robot is lifted off the grey background (a flood fill from the edge of its band), its blue
glow turned grey and written as a paint mask, so the game paints the glow its faction's colour
(ascii/render.js multiplies it in, as it does for a ship's hull). Each tier fills its own share of the
frame's width (WIDTH), so the bigger tiers are bigger. Each is written facing left (-l, as drawn) and right (-r, and the plain
name for the legend), in 3D frames twice the ships' size: 512 x 640, the foot at 486 (render.js FRAME_3D).

    python3 tools/cut_robots.py
"""

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'web/assets/sources/robots.png'
OUT = ROOT / 'web/assets/sprites/3d/robots'
ICONS = ROOT / 'web/assets/sprites/3d/icons/robots'

# The bands the robots stand in, top to bottom (rows of the source), and the tier each one is.
BANDS = [(0, 396, 'villager'), (396, 766, 'pikeman'), (766, 1220, 'knight'), (1220, 1711, 'hero'), (1711, 2336, 'unique-hero')]
# The generator's marks, blanked before cutting: (left, top, right, bottom).
MARKS = [(20, 20, 95, 95), (1365, 2205, 1750, 2320)]
FRAME = (512, 640)
FOOT = 486
# How close to the background a pixel is to count as background (each channel).
TOLERANCE = 16
# How much of the frame's width each tier fills: bigger tiers are bigger, the smallest still seen.
WIDTH = {'villager': 0.62, 'pikeman': 0.7, 'knight': 0.82, 'hero': 0.96, 'unique-hero': 1.0}
# The steel is lightened by this much, to stand out on the dark map.
LIGHTEN = 1.35


def lift(band):
    """The band with its background clear: a flood fill from its edge over the grey."""
    w, h = band.size
    px = band.load()
    bg = px[2, 2][:3]
    seen = bytearray(w * h)
    queue = deque((x, y) for x in range(w) for y in (0, h - 1))
    queue.extend((x, y) for y in range(h) for x in (0, w - 1))
    while queue:
        x, y = queue.popleft()
        if seen[y * w + x]:
            continue
        r, g, b, _ = px[x, y]
        if max(abs(r - bg[0]), abs(g - bg[1]), abs(b - bg[2])) > TOLERANCE:
            continue
        seen[y * w + x] = 1
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                queue.append((nx, ny))
    return band


def keep_biggest(img):
    """Only the robot: the pieces of it big enough, not specks left of the background."""
    w, h = img.size
    a = img.getchannel('A').load()
    label = [0] * (w * h)
    sizes = {}
    n = 0
    for y in range(h):
        for x in range(w):
            if a[x, y] == 0 or label[y * w + x]:
                continue
            n += 1
            stack = [(x, y)]
            label[y * w + x] = n
            size = 0
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and a[nx, ny] and not label[ny * w + nx]:
                        label[ny * w + nx] = n
                        stack.append((nx, ny))
            sizes[n] = size
    big = max(sizes.values())
    px = img.load()
    for y in range(h):
        for x in range(w):
            k = label[y * w + x]
            if k and sizes[k] < big * 0.01:
                px[x, y] = (0, 0, 0, 0)
    return img


def split_glow(img):
    """The robot with its blue glow made grey, and the paint mask: white where the glow was."""
    base = img.copy()
    paint = Image.new('RGBA', img.size, (255, 255, 255, 0))
    bp, pp = base.load(), paint.load()
    for y in range(img.size[1]):
        for x in range(img.size[0]):
            r, g, b, a = bp[x, y]
            if not a:
                continue
            # Blue and its cyan-white core: blue well above red.
            blue = min(1.0, max(0.0, (b - r - 28) / 60))
            if blue <= 0:
                bp[x, y] = tuple(min(255, round(c * LIGHTEN)) for c in (r, g, b)) + (a,)
                continue
            grey = max(b, 200)
            bp[x, y] = tuple(round(c * (1 - blue) + grey * blue) for c in (r, g, b)) + (a,)
            pp[x, y] = (255, 255, 255, round(a * blue))
    return base, paint


def framed(img, scale):
    """`img` at `scale`, its foot centred on the frame's foot."""
    small = img.convert('RGBa').resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS).convert('RGBA')
    frame = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    frame.alpha_composite(small, ((FRAME[0] - small.width) // 2, FOOT - small.height))
    return frame


def main():
    src = Image.open(SOURCE).convert('RGBA')
    for box in MARKS:
        src.paste(src.getpixel((2, 2)), box)
    robots = []
    for top, bottom, tier in BANDS:
        band = keep_biggest(lift(src.crop((0, top + 4, src.width, bottom - 4))))
        robots.append((tier, band.crop(band.getbbox())))
    OUT.mkdir(parents=True, exist_ok=True)
    for tier, robot in robots:
        base, paint = split_glow(robot)
        scale = min(FRAME[0] * WIDTH[tier] / robot.width, (FOOT - 8) / robot.height)
        for side, flip in (('l', False), ('r', True)):
            b, p = (framed(base, scale), framed(paint, scale))
            if flip:
                b, p = b.transpose(Image.FLIP_LEFT_RIGHT), p.transpose(Image.FLIP_LEFT_RIGHT)
            b.save(OUT / f'{tier}-{side}.png', optimize=True)
            p.save(OUT / f'{tier}-{side}-paint.png', optimize=True)
            if side == 'r':
                b.save(OUT / f'{tier}.png', optimize=True)
                p.save(OUT / f'{tier}-paint.png', optimize=True)
                # The legend's icon (ascii/render.js renderEmojiLegend): cropped to the robot.
                ICONS.mkdir(parents=True, exist_ok=True)
                b.crop(b.getbbox()).save(ICONS / f'{tier}.png', optimize=True)
        print(tier, robot.size)


if __name__ == '__main__':
    main()
