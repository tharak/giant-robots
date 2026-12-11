// A small picture of a map: the island picker's cards and the map editor draw it. It reads a
// map as islandMap returns it ({ tiles, extras }), so it needs no game.

import { toPixel, fromPixel, key } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import * as c from './colours.js';

/** The colour of each kind of extra: rebels grey, zombies green, haunted bases darker. */
const EXTRA = { rebel: c.REBEL, rebelBase: c.REBEL_ACTED, zombie: 0x5a8a3c, ladderZombie: 0x5a8a3c, hauntedBase: 0x2f4f2a };

/** The fill of a tile: its home faction, or its terrain. */
function tileColour(t) {
  if (t.region >= 1 && t.region <= 3) return c.FACTION_COLOURS[t.region - 1];
  return t.terrain === TERRAIN.WATER ? c.WATER : t.terrain === TERRAIN.MOUNTAIN ? c.MOUNTAIN : c.LAND;
}

/** Corners of a pointy-top hex. */
function hexPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    const px = x + r * Math.cos(a);
    const py = y + r * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Draws `map` to fill `canvas`, sized to its CSS box. `mark`, if given, is a hex key to outline (the
 * editor's cursor).
 */
export function drawPreview(canvas, map, mark = null) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = c.css(c.WATER);
  ctx.fillRect(0, 0, W, H);
  const view = previewView(map, W, H);
  const extras = new Map((map.extras ?? []).map((e) => [key(e.hex), e.kind]));
  for (const t of map.tiles) {
    const p = view.at(t.hex);
    hexPath(ctx, p.x, p.y, view.size * 0.98);
    ctx.fillStyle = c.css(tileColour(t));
    ctx.fill();
    const kind = extras.get(key(t.hex));
    if (kind) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, view.size * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = c.css(EXTRA[kind]);
      ctx.fill();
    }
  }
  if (mark) {
    const t = map.tiles.find((x) => key(x.hex) === mark);
    if (t) {
      const p = view.at(t.hex);
      hexPath(ctx, p.x, p.y, view.size * 0.95);
      ctx.strokeStyle = c.css(c.HIGHLIGHT);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

/**
 * Where each hex of `map` goes in a W by H box: { size, at(hex) -> {x, y}, hexAt(x, y) }. Row 0 is
 * at the bottom, as the game draws it.
 */
export function previewView(map, W, H) {
  const flip = (p) => ({ x: p.x, y: -p.y });
  const pts = map.tiles.map((t) => flip(toPixel(t.hex, 1)));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + Math.sqrt(3);
  const h = Math.max(...ys) - minY + 2;
  const size = Math.min(W / w, H / h);
  const ox = (W - w * size) / 2 + (Math.sqrt(3) / 2) * size - minX * size;
  const oy = (H - h * size) / 2 + size - minY * size;
  return {
    size,
    at(hex) {
      const p = flip(toPixel(hex, size));
      return { x: p.x + ox, y: p.y + oy };
    },
    /** The hex under the point (x, y) of the box. */
    hexAt(x, y) {
      return fromPixel({ x: x - ox, y: -(y - oy) }, size);
    },
  };
}
