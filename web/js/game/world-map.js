// The island picker drawn as a world map: each menu section is a continent on the sea, and each of
// its maps an island on it, a hexagon showing the map's picture. The continents' coasts are
// grown from their section's id, so the world looks the same at every visit. This builds the DOM
// only: the caller draws the pictures and handles the picks.

/** How wide an island is on its continent, in px; its height follows from the hexagon. */
export const ISLAND_W = 92;
const ISLAND_H = Math.round(ISLAND_W * 1.1547);
/** The room between islands, and between the islands and the coast. */
const GAP = 10;
const SHORE = 46;
/** The narrowest a continent gets. */
const MIN_WIDTH = 320;
/** Room at the top of a continent for its name. */
const TITLE = 34;

/** Land colours for the continents, in turn. */
const LANDS = ['#5a7a3a', '#7a6a3a', '#4f6f4f', '#6f5a45', '#5f7a55', '#7a5f50', '#4a6a5a', '#6a7040'];

/** A repeatable random number source from `text`. */
function rng(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Where `n` islands sit on a continent: a honeycomb, as near square as it goes, with a little jitter. */
function layout(n, random) {
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * 1.6))));
  const rows = Math.ceil(n / cols);
  const stepX = ISLAND_W + GAP;
  // Rows interlock like a honeycomb, with room for the names under the islands.
  const stepY = Math.round(ISLAND_H * 0.78) + GAP + 20;
  const spots = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const shift = rows > 1 && row % 2 ? stepX / 2 : 0;
    spots.push({
      x: SHORE + col * stepX + shift + (random() - 0.5) * 8,
      y: SHORE + TITLE + row * stepY + (random() - 0.5) * 8,
    });
  }
  const needed = SHORE * 2 + (cols - 1) * stepX + (rows > 1 ? stepX / 2 : 0) + ISLAND_W;
  // A small continent still has room for its name (and a button), its islands in the middle.
  const width = Math.max(needed, MIN_WIDTH);
  for (const spot of spots) spot.x += (width - needed) / 2;
  const height = SHORE * 2 + TITLE + (rows - 1) * stepY + ISLAND_H;
  return { spots, width: Math.round(width), height: Math.round(height) };
}

/** An SVG path for a coast around a `w` by `h` box: a wobbly rounded shape. */
function coast(w, h, random) {
  const points = [];
  const n = 28;
  const phase = random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // A superellipse, so the shape fills its box's corners, with two kinds of wobble.
    const c = Math.cos(a);
    const s = Math.sin(a);
    const r = 1 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 1 / 4);
    const wobble = 1 + 0.035 * Math.sin(3 * a + phase) + (random() - 0.5) * 0.05;
    points.push([w / 2 + c * r * wobble * (w / 2 - 8), h / 2 + s * r * wobble * (h / 2 - 8)]);
  }
  // A smooth closed curve through the points (Catmull-Rom as cubic Béziers).
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

/**
 * The continent for `section` ({ id, title, from }), holding the island buttons `islands` in
 * order, plus any `extras` (such as a button) under its name. Returns the element.
 */
export function continent(section, islands, index, extras = []) {
  const random = rng(section.id);
  const { spots, width, height } = layout(islands.length, random);
  const box = document.createElement('section');
  box.className = 'continent';
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', section.title);
  box.title = section.from;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'continent-land');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  const d = coast(width, height, random);
  const land = LANDS[index % LANDS.length];
  // The shallows around the coast, then the land and its shore line.
  for (const [cls, fill] of [['shallows', 'none'], ['land', land]]) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', cls);
    path.setAttribute('fill', fill);
    svg.append(path);
  }

  const name = document.createElement('h2');
  name.className = 'continent-name';
  name.textContent = section.title;
  const head = document.createElement('div');
  head.className = 'continent-head';
  head.append(name, ...extras);

  islands.forEach((island, i) => {
    island.style.left = `${Math.round(spots[i].x)}px`;
    island.style.top = `${Math.round(spots[i].y)}px`;
  });
  box.append(svg, head, ...islands);
  return box;
}

/** An island button: its picture (a canvas, drawn later) in a hexagon, and its name under it. */
export function islandButton(name, blurb) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'island';
  button.setAttribute('role', 'option');
  button.title = `${name}\n${blurb}`;
  const canvas = document.createElement('canvas');
  const label = document.createElement('span');
  label.className = 'island-name';
  label.textContent = name;
  button.append(canvas, label);
  return button;
}
