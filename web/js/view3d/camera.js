// The camera over a map, as plain arithmetic: where it stands, what of the board it shows where on the screen, and what is under
// a point of the screen. The board lies on y = 0, x to the right and z towards us, a hex 1 from its middle to a corner.
//
// A view is { x, z, hex, yaw, tilt }: the point of the board in the middle of the screen, how many px wide a hex is there, how far
// the camera has gone round (0: rows run across the screen) and how steeply it looks down, both in radians.
// `box`: { w, h }, the size of the screen in px.

/** How wide a hex is on the board, flat side to flat side. */
export const HEX_WIDTH = Math.sqrt(3);
/** How steeply the camera looks down at first, and at least and at most. */
export const TILT = (52 * Math.PI) / 180;
export const TILTS = [(28 * Math.PI) / 180, (84 * Math.PI) / 180];
/** How far the camera is, in longer sides of the screen: the further, the less what is behind shrinks. */
const LENS = 2.3;
/** How tall what stands on a hex is, for all of it to fit. */
const HEADROOM = 1.5;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Where the camera of `view` stands: { eye, right, up, ahead, lens, far }: `lens` in px, `far` how far the middle of the screen is. */
export function stand(view, box) {
  const lens = LENS * Math.max(box.w, box.h);
  const far = (lens * HEX_WIDTH) / view.hex;
  const [s, c, st, ct] = [Math.sin(view.yaw), Math.cos(view.yaw), Math.sin(view.tilt), Math.cos(view.tilt)];
  const ahead = [-s * ct, -st, -c * ct];
  return { eye: [view.x - ahead[0] * far, -ahead[1] * far, view.z - ahead[2] * far], right: [c, 0, -s], up: [-s * st, ct, -c * st], ahead, lens, far };
}

/** Where the point `p` of the world shows on the screen: { x, y, scale }, `scale` the px of a length of 1 there. Null behind the camera. */
export function project(view, box, p) {
  const { eye, right, up, ahead, lens } = stand(view, box);
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const depth = dot(v, ahead);
  if (depth <= 0) return null;
  return { x: box.w / 2 + (dot(v, right) * lens) / depth, y: box.h / 2 - (dot(v, up) * lens) / depth, scale: lens / depth };
}

/** The line of sight through the point (x, y) of the screen: { from, way }. */
export function sight(view, box, x, y) {
  const { eye, right, up, ahead, lens } = stand(view, box);
  const [a, b] = [x - box.w / 2, box.h / 2 - y];
  return { from: eye, way: [0, 1, 2].map((i) => ahead[i] * lens + right[i] * a + up[i] * b) };
}

/** The point of the board under the point (x, y) of the screen, { x, z }, or null above its horizon. */
export function ground(view, box, x, y) {
  const { from, way } = sight(view, box, x, y);
  if (way[1] >= -1e-9) return null;
  const t = -from[1] / way[1];
  return { x: from[0] + way[0] * t, z: from[2] + way[2] * t };
}

/** `view` moved so that the point `at` of the board shows at (x, y) of the screen. */
export function holding(view, box, at, x, y) {
  const now = ground(view, box, x, y);
  return at && now ? { ...view, x: view.x + at.x - now.x, z: view.z + at.z - now.z } : view;
}

/**
 * The view that shows the whole of a map, { left, right, top, bottom } on the board, as large as it can be: from `yaw` 0, at the
 * tilt of `view`.
 */
export function whole(map, box, tilt = TILT) {
  const corners = [[map.left, 0, map.bottom], [map.right, 0, map.bottom], [map.left, HEADROOM, map.top], [map.right, HEADROOM, map.top]];
  let view = { x: (map.left + map.right) / 2, z: (map.top + map.bottom) / 2, hex: 1, yaw: 0, tilt };
  /** `view` with a hex `hex` px wide, the map in the middle, and whether it all shows. */
  const shown = (hex) => {
    let v = { ...view, hex };
    let spots = [];
    for (let i = 0; i < 4; i++) {
      spots = corners.map((p) => project(v, box, p));
      if (spots.some((s) => !s)) return { v, fits: false };
      const ys = spots.map((s) => s.y);
      const at = ground(v, box, box.w / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      if (!at) return { v, fits: false };
      v = { ...v, z: at.z };
    }
    return { v, fits: spots.every((s) => s.x >= 0 && s.x <= box.w && s.y >= 0 && s.y <= box.h) };
  };
  let [low, high] = [0.5, Math.max(box.w, box.h)];
  for (let i = 0; i < 24; i++) {
    const mid = Math.sqrt(low * high);
    if (shown(mid).fits) low = mid;
    else high = mid;
  }
  view = shown(low).v;
  return view;
}

/** `view`, from `yaw` 0, moved so that no more of what is round the map (see whole) shows above and below it than must: a map less tall than the screen is in its middle. */
export function filled(map, view, box) {
  const [above, below] = [0, box.h].map((y) => ground(view, box, box.w / 2, y)?.z ?? -Infinity);
  const [top, bottom] = [map.top - HEADROOM, map.bottom];
  if (below - above >= bottom - top) return { ...view, z: view.z + (top + bottom) / 2 - (above + below) / 2 };
  return { ...view, z: view.z + Math.max(0, top - above) - Math.max(0, below - bottom) };
}

/** How near the line of sight `sight` passes to the upright line on (x, z) from the ground to `height`: { gap, far }, `far` along it. */
export function passes({ from, way }, x, z, height) {
  // The point of the sight nearest to the upright's own line, kept between its ends.
  const flat = way[0] * way[0] + way[2] * way[2];
  let t = flat < 1e-12 ? 0 : ((x - from[0]) * way[0] + (z - from[2]) * way[2]) / flat;
  const y = from[1] + way[1] * t;
  if (y < 0 || y > height) t = (Math.max(0, Math.min(height, y)) - from[1]) / way[1];
  return { gap: Math.hypot(from[0] + way[0] * t - x, from[2] + way[2] * t - z), far: t };
}
