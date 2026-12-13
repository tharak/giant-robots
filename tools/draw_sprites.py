#!/usr/bin/env python3
"""Draws our own space-themed image for every sprite, at the size the atlas gives it.

    python3 tools/draw_sprites.py [web/assets/atlas.json] [web/assets/sprites] [--only NAME ...]

Every picture is drawn here from shapes (none is taken from the atlas): the units are ships and
stations, the coins energy cells, the tiles space, the UI panels and buttons sci-fi plates, and
the icons small glyphs. A sprite redrawn by hand can be kept by listing it in KEEP below.
"""
import hashlib
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

# Sprites drawn by hand: this script leaves their files alone.
KEEP = set()

# The palette (the project's colours, from web/js/game/colours.js and the pages' CSS).
INK = (46, 34, 47, 255)
NIGHT = (50, 51, 83, 255)
SLATE = (72, 74, 119, 255)
STEEL = (125, 138, 160, 255)
SILVER = (155, 171, 178, 255)
PALE = (199, 220, 208, 255)
WHITE = (255, 255, 255, 255)
CYAN = (143, 248, 226, 255)
TEAL = (14, 175, 155, 255)
BLUE = (77, 155, 230, 255)
DEEP_BLUE = (72, 74, 119, 255)
GOLD = (249, 194, 43, 255)
YELLOW = (251, 255, 134, 255)
ORANGE = (247, 150, 23, 255)
RED = (232, 59, 59, 255)
DARK_RED = (174, 35, 52, 255)
PURPLE = (144, 94, 169, 255)
VIOLET = (107, 62, 117, 255)
GREEN = (145, 219, 105, 255)
DARK_GREEN = (30, 111, 80, 255)
ROCK = (127, 112, 138, 255)
DARK_ROCK = (98, 85, 101, 255)
SAND = (253, 203, 176, 255)
CLEAR = (0, 0, 0, 0)


def fade(c, a):
    return (c[0], c[1], c[2], int(a))


def darker(c, k=0.7):
    return (int(c[0] * k), int(c[1] * k), int(c[2] * k), c[3])


def lighter(c, k=0.35):
    return tuple(int(v + (255 - v) * k) for v in c[:3]) + (c[3],)


def rng_for(name):
    return random.Random(int(hashlib.md5(name.encode()).hexdigest()[:8], 16))


# --- Drawing helpers -------------------------------------------------------------------------

def canvas(w, h):
    img = Image.new('RGBA', (w, h), CLEAR)
    return img, ImageDraw.Draw(img)


def outline(img, colour=INK):
    """Rings every opaque shape with a one-pixel outline in the clear pixels around it."""
    w, h = img.size
    px = img.load()
    solid = [[px[x, y][3] > 96 for x in range(w)] for y in range(h)]
    for y in range(h):
        for x in range(w):
            if solid[y][x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and solid[ny][nx]:
                    px[x, y] = colour
                    break
    return img


def shade_right(img, cx, colours):
    """Darkens the given colours right of `cx`: the light comes from the left."""
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            if x > cx and px[x, y] in colours:
                px[x, y] = darker(px[x, y], 0.75)
    return img


def mirror_poly(cx, pts):
    """A polygon symmetric about x = cx, from its left half given top to bottom."""
    return pts + [(2 * cx - x, y) for x, y in reversed(pts)]


def flame(d, cx, y, width, length, hot=YELLOW, warm=ORANGE):
    if length <= 0:
        return
    d.polygon([(cx - width / 2, y), (cx + width / 2, y), (cx, y + length)], fill=warm)
    if width >= 2:
        d.line([(cx, y), (cx, y + max(0, length - 2))], fill=hot)


def ellipse(d, cx, cy, rx, ry, fill, outline_col=None):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=outline_col)


def stars(img, rng, count, colours=(WHITE, PALE, CYAN, YELLOW)):
    w, h = img.size
    px = img.load()
    for _ in range(count):
        x, y = rng.randrange(w), rng.randrange(h)
        px[x, y] = rng.choice(colours)


# --- Ships -----------------------------------------------------------------------------------

def ship(w, h, hull=SILVER, accent=CYAN, trim=BLUE, nose=0.0, body=0.32, span=0.95, wing_at=0.5,
         wing_len=0.35, engines=1, cockpit=0.3, lance=False, fins=False, pod=False, glow=None):
    """A ship seen from above, nose up, engines firing at the bottom."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    fl = max(3, h // 7)  # rows kept for the flames
    top, bottom = 1 + int(nose * h), h - 1 - fl
    length = bottom - top
    half = max(2, (w - 2) / 2)
    bw = max(2, half * body)
    # Wings, swept back.
    wy0 = top + length * wing_at
    wy1 = min(bottom, wy0 + length * wing_len)
    tip = cx - half * span
    d.polygon(mirror_poly(cx, [(cx - bw * 0.6, wy0), (tip, wy1 - length * 0.08), (tip, wy1), (cx - bw * 0.6, wy1)]), fill=trim)
    if fins:
        d.polygon(mirror_poly(cx, [(cx - bw, bottom - length * 0.25), (cx - bw - half * 0.25, bottom + 1), (cx - bw, bottom)]), fill=accent)
    # Hull: a pointed nose, a body and a tail.
    d.polygon(mirror_poly(cx, [(cx, top), (cx - bw * 0.7, top + length * 0.22), (cx - bw, top + length * 0.45),
                               (cx - bw, bottom - 1), (cx - bw * 0.8, bottom)]), fill=hull)
    if pod:
        ellipse(d, cx, top + length * 0.55, bw * 1.1, length * 0.28, hull)
    # A stripe down the middle and the cockpit.
    d.line([(cx, top + length * 0.5), (cx, bottom - 2)], fill=trim)
    ellipse(d, cx, top + length * cockpit, max(1, bw * 0.45), max(1.5, length * 0.08), accent)
    if lance:
        d.line([(cx, 0), (cx, top + 2)], fill=PALE)
        d.point((cx, 0), fill=WHITE)
    # Engines.
    spots = [cx] if engines == 1 else [cx - bw * 0.55, cx + bw * 0.55] if engines == 2 else [cx - bw * 0.7, cx, cx + bw * 0.7]
    for ex in spots:
        d.rectangle([ex - 1, bottom - 1, ex + 1, bottom], fill=SLATE)
        flame(d, ex, bottom + 1, 3 if engines < 3 else 2, fl - 1)
    shade_right(img, cx, {hull, trim})
    if glow:
        halo = Image.new('RGBA', img.size, CLEAR)
        hd = ImageDraw.Draw(halo)
        ellipse(hd, cx, h * 0.5, w * 0.48, h * 0.45, fade(glow, 70))
        halo.alpha_composite(img)
        img = halo
    return outline(img)


# --- Stations and things that stand on a hex ----------------------------------------------------

def station(w, h, level=1, hull=SILVER, accent=CYAN, lights=YELLOW, broken=False, eerie=False):
    """A colony station on a landing pad: a dome with towers, more of them at higher levels."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    base_y = h - 2
    pad_r = (w - 2) / 2
    ellipse(d, cx, base_y - pad_r * 0.25, pad_r, pad_r * 0.25, SLATE)
    dome_r = pad_r * (0.55 if level < 3 else 0.45)
    dome_y = base_y - pad_r * 0.3
    # Towers, behind the dome.
    rng = random.Random(level * 7 + w)
    towers = [(-0.6, 0.55), (0.6, 0.7), (-0.25, 0.95), (0.3, 0.85), (0.8, 0.45), (-0.85, 0.4)][: level + 1]
    for i, (dx, tall) in enumerate(towers):
        tx = cx + dx * pad_r * 0.75
        th = (h - pad_r * 0.6) * tall
        tw = max(2, w * 0.07)
        if broken and i % 2 == 0:
            th *= 0.45
        th = max(th, base_y - dome_y + 2)
        d.rectangle([tx - tw, base_y - th, tx + tw, dome_y], fill=hull)
        d.line([(tx, base_y - th - 3), (tx, base_y - th)], fill=STEEL)
        if not broken:
            d.point((tx, base_y - th - 3), fill=RED if i % 2 else lights)
        for wy in range(int(base_y - th + 3), int(dome_y - 2), 4):
            d.point((tx, wy), fill=accent if not broken else INK)
    # The dome.
    d.pieslice([cx - dome_r, dome_y - dome_r, cx + dome_r, dome_y + dome_r], 180, 360, fill=accent if not broken else STEEL)
    d.rectangle([cx - dome_r, dome_y - 1, cx + dome_r, dome_y + 1], fill=hull)
    d.arc([cx - dome_r * 0.6, dome_y - dome_r * 0.8, cx + dome_r * 0.2, dome_y], 200, 260, fill=WHITE)
    if broken:
        for _ in range(4):
            x = rng.uniform(cx - pad_r * 0.8, cx + pad_r * 0.8)
            y = rng.uniform(base_y - pad_r * 0.4, base_y)
            d.rectangle([x, y, x + 2, y + 1], fill=STEEL)
    shade_right(img, cx, {hull, SLATE})
    img = outline(img)
    if eerie:
        tint(img, GREEN, 0.35)
    return img


def tint(img, colour, k):
    px = img.load()
    for y in range(img.size[1]):
        for x in range(img.size[0]):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (int(r + (colour[0] - r) * k), int(g + (colour[1] - g) * k), int(b + (colour[2] - b) * k), a)


def turret(w, h):
    """A defence tower: a tall pylon with a gun dish on top and a shield ring."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    base_y = h - 3
    ellipse(d, cx, base_y - 2, w * 0.45, 3, SLATE)
    d.polygon(mirror_poly(cx, [(cx - w * 0.18, h * 0.3), (cx - w * 0.3, base_y - 2)]), fill=SILVER)
    for y in range(int(h * 0.38), base_y - 4, 6):
        d.line([(cx - w * 0.2, y), (cx + w * 0.2, y)], fill=STEEL)
        d.point((cx - 1, y + 3), fill=CYAN)
    ellipse(d, cx, h * 0.28, w * 0.4, h * 0.07, STEEL)
    d.pieslice([cx - w * 0.25, h * 0.12, cx + w * 0.25, h * 0.36], 180, 360, fill=SILVER)
    d.line([(cx, h * 0.04), (cx, h * 0.2)], fill=PALE, width=2)
    d.point((cx, h * 0.02), fill=RED)
    shade_right(img, cx, {SILVER, STEEL})
    return outline(img)


def pirate_outpost(w, h):
    """A rock with a hab bolted on, a red light and a skull-ish flag."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    rng = random.Random(3)
    pts = [(cx + math.cos(a) * w * 0.45 * rng.uniform(0.85, 1.05), h * 0.7 + math.sin(a) * h * 0.25 * rng.uniform(0.85, 1.05))
           for a in [i * math.pi / 5 for i in range(10)]]
    d.polygon(pts, fill=ROCK)
    for _ in range(4):
        ellipse(d, rng.uniform(cx - w * 0.3, cx + w * 0.3), rng.uniform(h * 0.6, h * 0.85), 2, 1, DARK_ROCK)
    d.rectangle([cx - w * 0.2, h * 0.32, cx + w * 0.2, h * 0.55], fill=INK)
    d.polygon([(cx - w * 0.28, h * 0.34), (cx, h * 0.14), (cx + w * 0.28, h * 0.34)], fill=DARK_RED)
    d.rectangle([cx - 2, h * 0.42, cx + 1, h * 0.55], fill=RED)
    d.line([(cx + w * 0.3, h * 0.05), (cx + w * 0.3, h * 0.5)], fill=STEEL)
    d.polygon([(cx + w * 0.3, h * 0.05), (cx + w * 0.3 - 6, h * 0.1), (cx + w * 0.3, h * 0.16)], fill=RED)
    shade_right(img, cx, {ROCK})
    return outline(img)


def crate(w, h, colour=STEEL, band=GOLD, light=CYAN):
    img, d = canvas(w, h)
    m = 2
    d.rectangle([m, h * 0.3, w - 1 - m, h - 1 - m], fill=colour)
    d.polygon([(m, h * 0.3), (m + w * 0.15, m), (w - 1 - m - w * 0.15, m), (w - 1 - m, h * 0.3)], fill=lighter(colour))
    d.rectangle([w * 0.42, h * 0.3, w * 0.58, h - 1 - m], fill=band)
    d.rectangle([m, h * 0.55, w - 1 - m, h * 0.62], fill=band)
    d.rectangle([w * 0.7, h * 0.4, w * 0.8, h * 0.47], fill=light)
    shade_right(img, w / 2, {colour})
    return outline(img)


def drone(w, h, body=GREEN, eye=RED, arms=True, ladder=False):
    """A rogue drone: a round body, one eye, thin legs."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    r = (w - 4) / 2
    cy = h * 0.35 if ladder else h * 0.4
    if ladder:
        for x in (cx - r * 0.9, cx + r * 0.9):
            d.line([(x, 1), (x, h - 2)], fill=STEEL)
        for y in range(3, h - 2, 5):
            d.line([(cx - r * 0.9, y), (cx + r * 0.9, y)], fill=STEEL)
    for k in (-1, 1):
        d.line([(cx + k * r * 0.4, cy + r * 0.6), (cx + k * r * 0.8, h - 2)], fill=SILVER)
        if arms:
            d.line([(cx + k * r * 0.9, cy), (cx + k * (r + 1), cy + r * 1.3)], fill=SILVER)
    ellipse(d, cx, cy, r * 0.8, r * 0.8, body)
    ellipse(d, cx, cy - r * 0.1, r * 0.35, r * 0.3, INK)
    d.point((cx, cy - r * 0.1), fill=eye)
    shade_right(img, cx, {body})
    return outline(img)


def hologram(w, h):
    """A derelict's hologram: a faint ship outline in flickering cyan."""
    base = ship(w, h, hull=CYAN, accent=WHITE, trim=TEAL, body=0.3)
    px = base.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (r, g, b, 90 if y % 3 == 0 else 170)
    return base


def critter(w, h):
    """A small space critter: a round fuzzy alien with antennae."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, h * 0.62
    r = w * 0.32
    for k in (-1, 1):
        d.line([(cx + k * r * 0.4, cy - r), (cx + k * r * 0.8, cy - r * 1.7)], fill=PURPLE)
        d.point((cx + k * r * 0.8, cy - r * 1.7), fill=YELLOW)
    ellipse(d, cx, cy, r, r * 0.9, PURPLE)
    ellipse(d, cx - r * 0.35, cy - r * 0.15, 2, 2, WHITE)
    ellipse(d, cx + r * 0.35, cy - r * 0.15, 2, 2, WHITE)
    d.point((cx - r * 0.35, cy - r * 0.15), fill=INK)
    d.point((cx + r * 0.35, cy - r * 0.15), fill=INK)
    d.arc([cx - 3, cy, cx + 3, cy + 4], 20, 160, fill=INK)
    shade_right(img, cx, {PURPLE})
    return outline(img)


def wreck(w, h):
    """A wreck: a broken hull half sunk in debris."""
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    ellipse(d, cx, h - 5, w * 0.45, 3, DARK_ROCK)
    d.polygon([(cx - w * 0.3, h - 5), (cx - w * 0.05, h * 0.15), (cx + w * 0.15, h * 0.3), (cx + w * 0.3, h - 5)], fill=STEEL)
    d.line([(cx - w * 0.05, h * 0.15), (cx + w * 0.05, h * 0.55)], fill=INK)
    d.rectangle([cx - 2, h * 0.4, cx + 1, h * 0.45], fill=CYAN)
    d.point((cx + w * 0.2, h * 0.5), fill=ORANGE)
    shade_right(img, cx, {STEEL})
    return outline(img)


def portal(w, h, colour=PURPLE, core=INK, rings=4):
    """A wormhole: rings narrowing to a dark core."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    rx, ry = w / 2 - 2, h / 2 - 2
    for i in range(rings):
        k = 1 - i / (rings + 0.5)
        c = lighter(colour, 0.3 * (i % 2))
        ellipse(d, cx, cy, rx * k, ry * k, c)
    ellipse(d, cx, cy, rx * 0.25, ry * 0.25, core)
    rng = rng_for(f'portal{w}{h}')
    for _ in range(w // 4):
        a = rng.uniform(0, math.tau)
        k = rng.uniform(0.4, 0.95)
        d.point((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k), fill=WHITE)
    return outline(img)


def beacon(w, h, light):
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    d.rectangle([cx - 1, h * 0.35, cx + 1, h - 2], fill=STEEL)
    d.rectangle([cx - 2, h - 4, cx + 2, h - 2], fill=SLATE)
    if light:
        ellipse(d, cx, h * 0.2, w * 0.35, h * 0.15, light)
        d.point((cx - 1, h * 0.17), fill=WHITE)
    else:
        ellipse(d, cx, h * 0.3, w * 0.25, h * 0.1, SLATE)
    return outline(img)


def orb(w, h, colour=CYAN):
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    ellipse(d, cx, h * 0.4, w * 0.42, w * 0.42, colour)
    ellipse(d, cx - w * 0.12, h * 0.4 - w * 0.15, w * 0.12, w * 0.12, WHITE)
    d.line([(cx, h * 0.4 + w * 0.5), (cx, h - 2)], fill=fade(colour, 160))
    return outline(img)


def mining_rig(w, h):
    img, d = canvas(w, h)
    cx = (w - 1) / 2
    rng = random.Random(9)
    pts = [(cx + math.cos(a) * w * 0.46 * rng.uniform(0.8, 1), h * 0.62 + math.sin(a) * h * 0.33 * rng.uniform(0.8, 1))
           for a in [i * math.tau / 12 for i in range(12)]]
    d.polygon(pts, fill=ROCK)
    for _ in range(10):
        x, y = rng.uniform(cx - w * 0.35, cx + w * 0.35), rng.uniform(h * 0.45, h * 0.85)
        ellipse(d, x, y, 2, 1.5, GOLD if rng.random() < 0.4 else DARK_ROCK)
    d.rectangle([cx - 4, h * 0.12, cx + 4, h * 0.4], fill=SILVER)
    d.polygon([(cx - 10, h * 0.12), (cx, h * 0.02), (cx + 10, h * 0.12)], fill=STEEL)
    d.line([(cx, h * 0.4), (cx, h * 0.6)], fill=YELLOW, width=2)
    d.rectangle([cx - 2, h * 0.2, cx + 2, h * 0.24], fill=CYAN)
    shade_right(img, cx, {ROCK, SILVER})
    return outline(img)


def shadow(w, h, colour=(0, 0, 0, 90)):
    img, d = canvas(w, h)
    ellipse(d, (w - 1) / 2, (h - 1) / 2, w / 2 - 1, h / 2 - 1, colour)
    return img


def pad(w, h):
    """A landing pad: a flat ring with lights."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    ellipse(d, cx, cy + 1, w / 2 - 1, h / 2 - 2, SLATE)
    ellipse(d, cx, cy, w / 2 - 1, h / 2 - 2, STEEL)
    ellipse(d, cx, cy, w * 0.3, h * 0.25, NIGHT)
    for a in range(0, 360, 45):
        d.point((cx + math.cos(math.radians(a)) * (w / 2 - 3), cy + math.sin(math.radians(a)) * (h / 2 - 3)), fill=CYAN)
    return outline(img)


PAWNS = {
    'villager': lambda w, h: ship(w, h, hull=PALE, trim=STEEL, accent=CYAN, body=0.42, span=0.55, wing_len=0.25, pod=True),
    'pikeman': lambda w, h: ship(w, h, hull=SILVER, trim=ORANGE, accent=CYAN, nose=0.15, body=0.3, span=0.6, lance=True),
    'knight': lambda w, h: ship(w, h, hull=SILVER, trim=BLUE, accent=CYAN, body=0.36, span=0.9, engines=2, fins=True),
    'hero': lambda w, h: ship(w, h, hull=PALE, trim=BLUE, accent=YELLOW, body=0.4, span=1.0, engines=3, fins=True),
    'unique-hero': lambda w, h: ship(w, h, hull=GOLD, trim=DARK_RED, accent=CYAN, body=0.4, span=1.0, engines=3, fins=True),
    'unique-hero-rosaline': lambda w, h: ship(w, h, hull=WHITE, trim=GOLD, accent=CYAN, body=0.38, span=1.0, engines=3, fins=True, glow=YELLOW),
    'dread-knight': lambda w, h: ship(w, h, hull=VIOLET, trim=INK, accent=RED, body=0.42, span=1.0, engines=2, fins=True, glow=PURPLE),
    'bandit': lambda w, h: ship(w, h, hull=DARK_ROCK, trim=DARK_RED, accent=RED, body=0.35, span=0.85, wing_at=0.4, wing_len=0.45),
    'ghost': lambda w, h: hologram(w, h),
    'zombie': lambda w, h: drone(w, h),
    'ladder-zombie': lambda w, h: drone(w, h, ladder=True, arms=False),
    'rabbit': critter,
    'chest': lambda w, h: crate(w, h),
    'present': lambda w, h: crate(w, h, colour=TEAL, band=YELLOW, light=WHITE),
    'grave': wreck,
    'castle': turret,
    'camp': pirate_outpost,
    'spawner': lambda w, h: portal(w, h, colour=DARK_GREEN, core=INK, rings=5),
    'mana-vortex': lambda w, h: portal(w, h, colour=VIOLET, core=INK, rings=4),
    'secret-path': lambda w, h: portal(w, h, colour=BLUE, core=NIGHT, rings=3),
    'mana': orb,
    'gold-mine': mining_rig,
    'torch-blue': lambda w, h: beacon(w, h, BLUE),
    'torch-red': lambda w, h: beacon(w, h, RED),
    'torch-empty': lambda w, h: beacon(w, h, None),
    'town-1': lambda w, h: station(w, h, 1),
    'town-2': lambda w, h: station(w, h, 2),
    'town-3': lambda w, h: station(w, h, 3),
    'town-4': lambda w, h: station(w, h, 4),
    'town-undead': lambda w, h: station(w, h, 2, hull=STEEL, accent=GREEN, eerie=True),
    'haunted-town': lambda w, h: station(w, h, 2, hull=STEEL, accent=GREEN, eerie=True),
    'town-ruins': lambda w, h: station(w, h, 3, broken=True),
    'town-ruins-rebuilding': lambda w, h: station(w, h, 3, broken=True, accent=YELLOW),
}


# --- Everything else -------------------------------------------------------------------------

def energy_cell(w, h):
    """An energy cell, the game's coin: a cyan crystal on its side."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    d.polygon([(1, cy), (w * 0.3, 1), (w * 0.7, 1), (w - 2, cy), (w * 0.7, h - 2), (w * 0.3, h - 2)], fill=CYAN)
    d.polygon([(w * 0.3, 1), (w * 0.7, 1), (cx, cy)], fill=WHITE)
    d.polygon([(w * 0.3, h - 2), (w * 0.7, h - 2), (cx, cy)], fill=TEAL)
    return outline(img)


def cell_stack(w, h):
    img, d = canvas(w, h)
    for y in range(h - 8, 0, -5):
        d.rectangle([2, y, w - 3, y + 4], fill=TEAL)
        d.line([(2, y), (w - 3, y)], fill=CYAN)
        d.point((w // 2, y + 2), fill=WHITE)
    return outline(img)


def space_tile(w, h, name):
    """Space: deep night with stars, or a nebula for the 'forest' and 'swamp' kinds."""
    rng = rng_for(name)
    img, d = canvas(w, h)
    base = NIGHT
    if 'forest' in name:
        base = VIOLET if 'gloomy' in name else DEEP_BLUE
    elif 'swamp' in name:
        base = DARK_GREEN
    elif 'highlight' in name:
        d.rectangle([0, 0, w - 1, h - 1], outline=CYAN, width=max(1, w // 40))
        return img
    elif 'palisade' in name:
        # A force-field fence: a glowing bar across the tile.
        d.line([(0, h * 0.5), (w - 1, h * 0.5)], fill=fade(CYAN, 200), width=3)
        for x in range(0, w, 12):
            d.rectangle([x, h * 0.5 - 4, x + 2, h * 0.5 + 4], fill=STEEL)
        return img
    d.rectangle([0, 0, w - 1, h - 1], fill=base)
    for _ in range(w * h // 120 + 1):
        ellipse(d, rng.uniform(0, w), rng.uniform(0, h), rng.uniform(1, w / 6 + 1), rng.uniform(1, h / 6 + 1), lighter(base, 0.12))
    stars(img, rng, max(1, w * h // 60))
    return img


def panel(w, h, name):
    """A sci-fi panel or button: a dark plate with notched corners and a coloured rim."""
    img, d = canvas(w, h)
    rim = CYAN
    fill = NIGHT
    if 'disabled' in name:
        rim, fill = STEEL, SLATE
    elif 'glow' in name or 'hover' in name or '-on' in name:
        rim = YELLOW
    if 'down' in name:
        fill = darker(fill, 0.8)
    if 'gold' in name or 'pergamen' in name or 'banner' in name or 'title' in name:
        rim = GOLD
    n = max(1, min(w, h) // 6)
    pts = [(n, 0), (w - 1 - n, 0), (w - 1, n), (w - 1, h - 1 - n), (w - 1 - n, h - 1), (n, h - 1), (0, h - 1 - n), (0, n)]
    d.polygon(pts, fill=fill, outline=rim)
    if h > 8 and w > 8:
        d.line([(n + 1, 1), (w - 2 - n, 1)], fill=lighter(fill, 0.2))
        if 'down' not in name:
            d.line([(n + 1, h - 3), (w - 2 - n, h - 3)], fill=darker(fill, 0.7))
    return img


def strip(w, h, colour=CYAN):
    """A thin line or glow: fades out towards its ends."""
    img = Image.new('RGBA', (w, h), CLEAR)
    px = img.load()
    long_side = max(w, h)
    for y in range(h):
        for x in range(w):
            t = (x if w >= h else y) / max(1, long_side - 1)
            px[x, y] = fade(colour, 255 * math.sin(math.pi * t) ** 0.6)
    return img


GLYPHS = ['ring', 'plus', 'star', 'chevron', 'bolt', 'planet', 'diamond', 'cross', 'bars', 'dot']


def glyph(w, h, name):
    """A small icon: a symbol picked from the name, so icons that mean alike look alike."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    r = max(1.5, min(w, h) / 2 - 1.5)
    low = name.lower()
    rules = [
        (('heart',), 'heart'), (('star',), 'star'), (('plus', 'income', 'surplus'), 'plus'),
        (('deficit', 'upkeep', 'broken', 'minus'), 'minus'), (('x', 'close', 'exit', 'logout', 'trash', 'dead', 'rip'), 'cross'),
        (('arrow', 'chevron', 'download', 'up-down', 'tutorial', 'guideline'), 'chevron'), (('check', 'ok'), 'check'),
        (('help', 'question', 'confused', 'please'), 'question'), (('alert', 'warning'), 'alert'),
        (('coin', 'treasury', 'neutral'), 'cell'), (('shield', 'defense', 'might'), 'shield'),
        (('search', 'spyglass'), 'ring'), (('sound', 'mail', 'discord', 'link', 'copy', 'code'), 'bars'),
        (('battle', 'casino', 'dice'), 'diamond'), (('gem', 'medal', 'trophy', 'gold', 'silver', 'sticker'), 'medal'),
    ]
    kind = next((k for keys, k in rules if any(key in low.split('/')[-1] for key in keys)), None)
    if kind is None:
        kind = GLYPHS[int(hashlib.md5(name.encode()).hexdigest(), 16) % len(GLYPHS)]
    colour = {'heart': RED, 'minus': RED, 'cross': RED, 'alert': GOLD, 'cell': CYAN, 'medal': GOLD, 'check': GREEN,
              'plus': GREEN, 'shield': BLUE}.get(kind, PALE)
    if 'silver' in low:
        colour = SILVER
    if 'disabled' in low or 'empty' in low or 'off' in low:
        colour = STEEL
    if kind == 'ring':
        ellipse(d, cx, cy, r, r, None, colour)
        ellipse(d, cx, cy, r * 0.4, r * 0.4, colour)
    elif kind == 'plus':
        d.rectangle([cx - r * 0.25, cy - r, cx + r * 0.25, cy + r], fill=colour)
        d.rectangle([cx - r, cy - r * 0.25, cx + r, cy + r * 0.25], fill=colour)
    elif kind == 'minus':
        d.rectangle([cx - r, cy - r * 0.25, cx + r, cy + r * 0.25], fill=colour)
    elif kind == 'star':
        pts = [(cx + math.cos(a) * (r if i % 2 == 0 else r * 0.45), cy + math.sin(a) * (r if i % 2 == 0 else r * 0.45))
               for i, a in enumerate([-math.pi / 2 + i * math.pi / 5 for i in range(10)])]
        d.polygon(pts, fill=YELLOW if 'empty' not in low else None, outline=YELLOW if 'empty' in low else None)
    elif kind == 'chevron':
        d.polygon([(cx - r, cy + r * 0.3), (cx, cy - r * 0.7), (cx + r, cy + r * 0.3), (cx + r * 0.5, cy + r * 0.3), (cx, cy - r * 0.1), (cx - r * 0.5, cy + r * 0.3)], fill=colour)
    elif kind == 'bolt':
        d.polygon([(cx + r * 0.2, cy - r), (cx - r * 0.6, cy + r * 0.1), (cx, cy + r * 0.1), (cx - r * 0.2, cy + r), (cx + r * 0.6, cy - r * 0.1), (cx, cy - r * 0.1)], fill=YELLOW)
    elif kind == 'planet':
        ellipse(d, cx, cy, r * 0.7, r * 0.7, PURPLE)
        d.arc([cx - r, cy - r * 0.35, cx + r, cy + r * 0.35], 0, 180, fill=GOLD)
    elif kind in ('diamond', 'cell'):
        d.polygon([(cx, cy - r), (cx + r * 0.8, cy), (cx, cy + r), (cx - r * 0.8, cy)], fill=CYAN if kind == 'cell' else colour)
        d.polygon([(cx, cy - r), (cx + r * 0.8, cy), (cx, cy)], fill=WHITE)
    elif kind == 'cross':
        d.line([(cx - r * 0.8, cy - r * 0.8), (cx + r * 0.8, cy + r * 0.8)], fill=colour, width=max(1, int(r / 2.5)))
        d.line([(cx - r * 0.8, cy + r * 0.8), (cx + r * 0.8, cy - r * 0.8)], fill=colour, width=max(1, int(r / 2.5)))
    elif kind == 'bars':
        for i in range(3):
            y = cy - r * 0.7 + i * r * 0.7
            d.line([(cx - r, y), (cx + r * (0.9 - i * 0.3), y)], fill=colour, width=max(1, int(r / 4)))
    elif kind == 'dot':
        ellipse(d, cx, cy, r * 0.6, r * 0.6, CYAN)
    elif kind == 'heart':
        ellipse(d, cx - r * 0.45, cy - r * 0.3, r * 0.5, r * 0.5, colour)
        ellipse(d, cx + r * 0.45, cy - r * 0.3, r * 0.5, r * 0.5, colour)
        d.polygon([(cx - r * 0.95, cy - r * 0.15), (cx + r * 0.95, cy - r * 0.15), (cx, cy + r * 0.9)], fill=colour)
        if 'broken' in low:
            d.line([(cx, cy - r * 0.6), (cx - 1, cy), (cx + 1, cy + r * 0.4)], fill=INK)
    elif kind == 'check':
        d.line([(cx - r, cy), (cx - r * 0.3, cy + r * 0.7), (cx + r, cy - r * 0.7)], fill=colour, width=max(1, int(r / 2.5)))
    elif kind == 'question':
        d.arc([cx - r * 0.6, cy - r, cx + r * 0.6, cy], 180, 90, fill=colour, width=max(1, int(r / 3)))
        d.line([(cx, cy), (cx, cy + r * 0.4)], fill=colour, width=max(1, int(r / 3)))
        d.point((cx, cy + r * 0.85), fill=colour)
    elif kind == 'alert':
        d.rectangle([cx - max(1, r * 0.2), cy - r, cx + max(1, r * 0.2), cy + r * 0.4], fill=colour)
        d.rectangle([cx - max(1, r * 0.2), cy + r * 0.7, cx + max(1, r * 0.2), cy + r], fill=colour)
    elif kind == 'shield':
        d.polygon([(cx - r * 0.8, cy - r), (cx + r * 0.8, cy - r), (cx + r * 0.8, cy), (cx, cy + r), (cx - r * 0.8, cy)], fill=colour)
        d.line([(cx, cy - r + 1), (cx, cy + r - 2)], fill=CYAN)
    elif kind == 'medal':
        ellipse(d, cx, cy + r * 0.2, r * 0.75, r * 0.75, colour)
        ellipse(d, cx, cy + r * 0.2, r * 0.35, r * 0.35, lighter(colour, 0.4))
        if h > w * 1.2:
            d.polygon([(cx - r * 0.6, 0), (cx - r * 0.1, cy - r * 0.4), (cx + r * 0.1, cy - r * 0.4), (cx + r * 0.6, 0)], fill=BLUE)
    if min(w, h) >= 7:
        outline(img)
    return img


def alien_face(w, h, i):
    """One of 25 moods of an alien's face, for the attitude icons."""
    img, d = canvas(w, h)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    skin = [GREEN, CYAN, PURPLE, ORANGE, RED][i % 5]
    ellipse(d, cx, cy + 1, w / 2 - 1.5, h / 2 - 2, skin)
    mood = i // 5
    eye_y = cy - 1
    for k in (-1, 1):
        ellipse(d, cx + k * 3.5, eye_y, 2, 2.5 - (mood == 4), INK)
        d.point((cx + k * 3.5 - 0.5, eye_y - 1), fill=WHITE)
    mouth = [[(cx - 4, cy + 4), (cx, cy + 6), (cx + 4, cy + 4)], [(cx - 4, cy + 5), (cx + 4, cy + 5)],
             [(cx - 4, cy + 6), (cx, cy + 4), (cx + 4, cy + 6)], [(cx - 3, cy + 4), (cx + 3, cy + 6)], [(cx - 2, cy + 5), (cx + 2, cy + 5)]][mood]
    d.line(mouth, fill=INK)
    d.line([(cx, 1), (cx, 3)], fill=skin)
    return outline(img)


def title(w, h, text):
    img, d = canvas(w, h)
    try:
        font = ImageFont.load_default(size=max(8, h // 3))
    except TypeError:
        font = ImageFont.load_default()
    box = d.textbbox((0, 0), text, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    x, y = (w - tw) / 2 - box[0], (h - th) / 2 - box[1]
    d.text((x, y + 2), text, font=font, fill=TEAL)
    d.text((x, y), text, font=font, fill=CYAN)
    # Hard edges: snap every half-covered pixel.
    px = img.load()
    for yy in range(h):
        for xx in range(w):
            r, g, b, a = px[xx, yy]
            px[xx, yy] = (r, g, b, 255 if a > 110 else 0)
    return outline(img)


def big_ship(w, h):
    """The game's emblem ship, side-on: a long hull, a bridge and engines."""
    img, d = canvas(w, h)
    cy = h * 0.55
    d.polygon([(w * 0.05, cy), (w * 0.25, cy - h * 0.18), (w * 0.85, cy - h * 0.15), (w * 0.95, cy), (w * 0.85, cy + h * 0.15), (w * 0.25, cy + h * 0.12)], fill=SILVER)
    d.polygon([(w * 0.45, cy - h * 0.15), (w * 0.55, cy - h * 0.38), (w * 0.72, cy - h * 0.38), (w * 0.75, cy - h * 0.15)], fill=STEEL)
    for x in range(int(w * 0.57), int(w * 0.7), 4):
        d.rectangle([x, cy - h * 0.32, x + 2, cy - h * 0.28], fill=CYAN)
    d.polygon([(w * 0.6, cy + h * 0.12), (w * 0.75, cy + h * 0.4), (w * 0.85, cy + h * 0.4), (w * 0.82, cy + h * 0.12)], fill=BLUE)
    d.line([(w * 0.25, cy), (w * 0.85, cy)], fill=BLUE, width=2)
    for k in (-0.08, 0.06):
        d.polygon([(w * 0.95, cy + h * k - 4), (w * 0.99, cy + h * k), (w * 0.95, cy + h * k + 4)], fill=ORANGE)
    stars(img, rng_for('ship'), 20)
    return outline(img)


def draw(name, w, h):
    """Our picture for the sprite `name`, `w` by `h` pixels."""
    leaf = name.split('/')[-1]
    if name.startswith('pawns/'):
        if leaf.endswith('-shadow'):
            return shadow(w, h)
        if leaf.endswith('-pedestal'):
            return pad(w, h)
        return PAWNS[leaf](w, h)
    if name in ('chest',):
        return crate(w, h)
    if name.startswith('coinstack'):
        return cell_stack(w, h)
    if name.startswith('coin'):
        return energy_cell(w, h)
    if name == 'pawn-shadow':
        return shadow(w, h)
    if name == 'pawn-move-pedestal':
        return pad(w, h)
    if name == 'pawn-backlight':
        return strip(w, h, fade(CYAN, 255))
    if name.startswith('attitude-emoji/'):
        return alien_face(w, h, int(leaf) if leaf.isdigit() else int(hashlib.md5(leaf.encode()).hexdigest(), 16) % 25)
    if name == 'logos/game-title':
        return title(w, h, 'DOMINION')
    if name == 'logos/ship':
        return big_ship(w, h)
    if name in ('logos/game-icon', 'ui/coat-of-arms/goose', 'expedition-icons/x-community-maps', 'ui/icons/my-realm'):
        return ship(w, h, hull=SILVER, trim=BLUE, accent=YELLOW, body=0.4, span=1.0, engines=3, fins=True)
    if name in ('rosetta', 'rosetta-light', 'hex-move-indicator', 'hex-move-indicator-hover', 'hex-markers/circle'):
        img, d = canvas(w, h)
        cx, cy = (w - 1) / 2, (h - 1) / 2
        col = YELLOW if 'hover' in name or 'light' in name else CYAN
        pts = [(cx + math.cos(math.radians(a)) * (w / 2 - 2), cy + math.sin(math.radians(a)) * (h / 2 - 2)) for a in range(30, 390, 60)]
        d.polygon(pts, outline=col, width=max(1, w // 24))
        if 'rosetta' in name:
            ellipse(d, cx, cy, w * 0.25, h * 0.25, None, col)
            d.line([(cx, 2), (cx, h - 3)], fill=col)
            d.line([(2, cy), (w - 3, cy)], fill=col)
        return img
    if name.startswith('hex-markers/defense'):
        return glyph(w, h, 'shield')
    if name.startswith(('iso-tiles/', 'ocean/', 'hex-decals/', 'island-preview/')) or name == 'wave':
        if min(w, h) <= 2 or name.startswith('ocean/'):
            return strip(w, h, PALE)
        if name.startswith('hex-decals/'):
            img, d = canvas(w, h)
            stars(img, rng_for(name), 4)
            return img
        return space_tile(w, h, name)
    if name == 'flag-pole':
        return beacon(w, h, CYAN)
    if name == 'lock':
        img, d = canvas(w, h)
        d.arc([w * 0.2, 1, w * 0.8, h * 0.6], 180, 360, fill=STEEL, width=2)
        d.rectangle([1, h * 0.4, w - 2, h - 2], fill=GOLD)
        d.rectangle([w / 2 - 1, h * 0.55, w / 2, h * 0.75], fill=INK)
        return outline(img)
    if name.startswith('ui/level-features/'):
        return PAWNS['bandit'](w, h)
    if min(w, h) <= 4 or max(w, h) / max(1, min(w, h)) >= 8:
        return strip(w, h, GOLD if 'ribbon' in name else CYAN)
    if name.startswith(('ui/box/', 'glass-ui/', 'ui/primary-buttons/', 'ui/compact/', 'ui/ribbon/', 'ui/card', 'ui/detail-window/ribbon',
                        'ui/background', 'ui/fast-forward', 'ui/close-button', 'ui/mini-close')) or w >= 40 and h >= 40 and 'icons' not in name:
        img = panel(w, h, name)
        if 'close' in name or 'fast-forward' in name or 'arrow' in name or 'btn-' in name:
            g = glyph(max(6, w // 2), max(6, h // 2), 'chevron' if 'close' not in name else 'cross')
            if 'left' in name:
                g = g.rotate(90, expand=True)
            elif 'right' in name or 'fast-forward' in name:
                g = g.rotate(-90, expand=True)
            img.alpha_composite(g, ((w - g.size[0]) // 2, (h - g.size[1]) // 2))
        return img
    return glyph(w, h, name)


def main(args):
    only = []
    if '--only' in args:
        i = args.index('--only')
        only, args = args[i + 1:], args[:i]
    atlas = Path(args[0] if args else 'web/assets/atlas.json')
    out = Path(args[1] if len(args) > 1 else atlas.parent / 'sprites')
    data = json.loads(atlas.read_text())
    count = 0
    for texture in data['textures'][:1]:
        for f in texture['frames']:
            name = f['filename']
            if name in KEEP or (only and name not in only):
                continue
            w, h = f['sourceSize']['w'], f['sourceSize']['h']
            img = draw(name, w, h)
            assert img.size == (w, h), (name, img.size, (w, h))
            target = out / f'{name}.png'
            target.parent.mkdir(parents=True, exist_ok=True)
            img.save(target)
            count += 1
    print(f'{count} sprites drawn in {out}')


if __name__ == '__main__':
    main(sys.argv[1:])
