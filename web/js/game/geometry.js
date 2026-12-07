// Where things sit on screen. The map is laid out in world units: a hex's centre is
// its pixel position times ZOOM, and the camera turns world units into screen pixels.
// World y points up, as in the simulation's pixel space, so the map reads the same way
// it always has.

import { toPixel, fromPixel } from '../core/hex.js';
import { HEX_SIZE as SIM_HEX_SIZE } from '../map/mapgen.js';

/** Circumradius of one hex in the simulation's pixel space. */
export const HEX_SIZE = SIM_HEX_SIZE;
/** Sim pixels drawn per hex size unit; the view scale is applied on top. */
export const ZOOM = 1.3;
/** The zoom the map opens at, and the zoom shown as 1.00x in the readout. */
export const START_ZOOM = 1.5;
/** World units per screen pixel at zoom 1.00x. Above 1 draws the map smaller. */
export const BASE_VIEW_SCALE = 1.0;
/** Camera scale at the start: the base scale at the starting zoom. */
export const DEFAULT_VIEW_SCALE = BASE_VIEW_SCALE / START_ZOOM;
export const MIN_VIEW_SCALE = 0.6;
/** The furthest out the view goes: 0.75x. */
export const MAX_VIEW_SCALE = BASE_VIEW_SCALE / 0.75;

/** How far each hex corner is rounded off, as a share of the hex's circumradius. */
export const HEX_CORNER = 0.3;
/** Points on each corner arc of a rounded hex. */
export const ARC_POINTS = 7;

/** Where a hex's centre sits in world units. */
export function worldPos(h) {
  const p = toPixel(h, HEX_SIZE);
  return { x: p.x * ZOOM, y: p.y * ZOOM };
}

/**
 * The outline of a pointy-top hex with circumradius r and rounded corners, centred on the
 * origin. It is six corner arcs of ARC_POINTS points each, going around the hex. Corner i
 * is at 30° + 60°·i; the straight edge between corners i and i+1 joins the last point of
 * arc i to the first point of arc i+1.
 */
export function roundedHex(r) {
  const rc = r * HEX_CORNER;
  // The corner arcs are centred on a smaller hexagon, so each arc stays rc from the edges.
  const centreR = r - (rc * 2) / Math.sqrt(3);
  const pts = [];
  for (let i = 0; i < 6; i++) {
    // An arc runs between the normals of the two edges beside its corner.
    const corner = Math.PI / 6 + (2 * Math.PI * i) / 6;
    const cx = Math.cos(corner) * centreR;
    const cy = Math.sin(corner) * centreR;
    for (let s = 0; s < ARC_POINTS; s++) {
      const a = corner - Math.PI / 6 + ((Math.PI / 3) * s) / (ARC_POINTS - 1);
      pts.push({ x: cx + Math.cos(a) * rc, y: cy + Math.sin(a) * rc });
    }
  }
  return pts;
}

/**
 * The camera: `centre` is the world point at the middle of the map area, `scale` the
 * world units per CSS pixel, and W x H the map area's size in CSS pixels.
 */
export function camera(centre, scale, W, H) {
  return { centre, scale, W, H };
}

/** Screen pixel (CSS px, origin top-left) of a world point. */
export function toScreen(cam, p) {
  return {
    x: (p.x - cam.centre.x) / cam.scale + cam.W / 2,
    y: cam.H / 2 - (p.y - cam.centre.y) / cam.scale,
  };
}

/** World point under a screen pixel. */
export function toWorld(cam, s) {
  return {
    x: cam.centre.x + (s.x - cam.W / 2) * cam.scale,
    y: cam.centre.y - (s.y - cam.H / 2) * cam.scale,
  };
}

/** The hex under a screen pixel. */
export function hexAtScreen(cam, s) {
  const w = toWorld(cam, s);
  return fromPixel({ x: w.x / ZOOM, y: w.y / ZOOM }, HEX_SIZE);
}
