// A small picture of a map: the island picker's cards draw it. It reads a
// map as islandMap returns it ({ tiles, extras }), so it needs no game.

import { toPixel, key } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import * as c from './colours.js';

/** The colour of each kind of extra: zombies green, haunted bases darker. */
const EXTRA = { zombie: 0x5a8a3c, ladderZombie: 0x5a8a3c, hauntedBase: 0x2f4f2a };

/**
 * The neon line of a tile, as on the board: its home faction's colour, silver above land, green for a forest,
 * violet for land no one holds, blue for water; null for open space.
 */
function lineColour(t) {
  if (t.region >= 1 && t.region <= c.FACTION_COLOURS.length) return c.FACTION_COLOURS[t.region - 1];
  if (t.terrain === TERRAIN.BELOW_LAND) return t.ground === 'water' ? c.WATER : null;
  if (t.ground === 'forest') return c.FOREST;
  return t.terrain === TERRAIN.ABOVE_LAND ? c.MOUNTAIN_LINE : c.GRID;
}

/** `colour` as CSS with alpha `a` (0 to 1). */
const withAlpha = (colour, a) => `${c.css(colour)}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/** A few faint stars on the dark, the same for the same canvas size. */
function stars(ctx, W, H) {
  let n = (W * 73856093) ^ (H * 19349663);
  const next = () => ((n = (Math.imul(n, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < (W * H) / 260; i++) {
    ctx.fillStyle = `rgba(220, 230, 255, ${0.25 + next() * 0.55})`;
    ctx.fillRect(next() * W, next() * H, next() < 0.15 ? 1.5 : 1, next() < 0.15 ? 1.5 : 1);
  }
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

/** Draws `map` to fill `canvas`, sized to its CSS box. */
export function drawPreview(canvas, map, sharpness = 1) {
  // At least `sharpness` canvas pixels to a CSS pixel, so it stays sharp zoomed in that far.
  const dpr = Math.max(window.devicePixelRatio || 1, sharpness);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Space, as behind the board: the dark, a few stars.
  ctx.fillStyle = c.css(c.SPACE);
  ctx.fillRect(0, 0, W, H);
  stars(ctx, W, H);
  const view = previewView(map, W, H);
  const extras = new Map((map.extras ?? []).map((e) => [key(e.hex), e.kind]));
  // Each hex an open neon outline, a held one with a faint tint of its owner; open space is left empty.
  ctx.lineWidth = Math.max(0.6, view.size * 0.16);
  for (const t of map.tiles) {
    const colour = lineColour(t);
    if (colour === null) continue;
    const p = view.at(t.hex);
    hexPath(ctx, p.x, p.y, view.size * 0.82);
    if (colour !== c.GRID) {
      ctx.fillStyle = withAlpha(colour, colour === c.MOUNTAIN_LINE ? 0.12 : 0.3);
      ctx.fill();
    }
    ctx.strokeStyle = c.css(colour);
    ctx.shadowColor = c.css(colour);
    ctx.shadowBlur = view.size * 0.8;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  for (const t of map.tiles) {
    const p = view.at(t.hex);
    const kind = extras.get(key(t.hex));
    if (kind) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, view.size * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = c.css(EXTRA[kind]);
      ctx.fill();
    }
  }
}

/**
 * Where each hex of `map` goes in a W by H box: { size, at(hex) -> {x, y} }. Row 0 is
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
  };
}
