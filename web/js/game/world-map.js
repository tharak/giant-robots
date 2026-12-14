// The island picker drawn as a world map: each menu section is a continent on the sea, a hex map
// whose hexes are its islands, each showing its map's picture. The islands touch, so a continent
// is one connected land, with a coast of plain land hexes around it. Its shape is grown from the
// section's id, so the world looks the same at every visit. This builds the DOM only: the caller
// draws the pictures and handles the picks.

/** How wide a hex of a continent is, in px (pointy top); its height follows. */
const HEX_W = 92;
const HEX_H = Math.round((HEX_W * 2) / Math.sqrt(3));
/** The seam between two hexes. */
const SEAM = 3;
/** Room at the top of a continent for its name. */
const TITLE = 30;
/** The narrowest a continent gets, so its name fits. */
const MIN_WIDTH = 300;

/** Each continent's neon, in turn: the line round its hexes. */
const LANDS = ['#7b4dff', '#2fd0ff', '#ff4fd8', '#1fe08a', '#ffd93d', '#ff7a3d', '#2f7bff', '#c86bff'];

/** The six neighbours of an axial hex (q, r). */
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const cellKey = (q, r) => `${q},${r}`;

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

const hexDistance = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

/**
 * The hexes of a continent of `n` islands: grown from a middle hex, each next island on the free
 * hex beside the land that is nearest the middle, give or take a random nudge, so the land is
 * connected and roundish but uneven. Wider than tall, as a screen is. Returns the island cells in
 * order and the coast: the free hexes beside them.
 */
function grow(n, random) {
  const islands = [[0, 0]];
  const taken = new Set([cellKey(0, 0)]);
  const score = new Map();
  const frontier = new Map();
  const addFrontier = (q, r) => {
    for (const [dq, dr] of DIRS) {
      const k = cellKey(q + dq, r + dr);
      if (taken.has(k) || frontier.has(k)) continue;
      frontier.set(k, [q + dq, r + dr]);
      // Rows count more than columns, for a wide continent.
      const rows = Math.abs(r + dr);
      score.set(k, hexDistance(q + dq, r + dr) + rows * 0.35 + random() * 0.8);
    }
  };
  addFrontier(0, 0);
  while (islands.length < n) {
    let best = null;
    for (const [k, cell] of frontier) if (!best || score.get(k) < score.get(best[0])) best = [k, cell];
    const [k, [q, r]] = best;
    frontier.delete(k);
    taken.add(k);
    islands.push([q, r]);
    addFrontier(q, r);
  }
  const coast = [];
  for (const [q, r] of islands) {
    for (const [dq, dr] of DIRS) {
      const k = cellKey(q + dq, r + dr);
      if (taken.has(k)) continue;
      taken.add(k);
      coast.push([q + dq, r + dr]);
    }
  }
  // Read the islands top to bottom, left to right, as the arrow keys go.
  islands.sort((a, b) => a[1] - b[1] || a[0] + a[1] / 2 - (b[0] + b[1] / 2));
  return { islands, coast };
}

/** The pixel centre of axial hex (q, r), pointy top, with seams. */
function centre(q, r) {
  const w = HEX_W + SEAM;
  return { x: w * (q + r / 2), y: (HEX_H * 0.75 + SEAM * 0.866) * r };
}

/** Places `node`, a hex `HEX_W` by `HEX_H`, at axial hex (q, r) of a continent shifted by `dx`, `dy`. */
function place(node, q, r, dx, dy) {
  const { x, y } = centre(q, r);
  node.style.left = `${Math.round(x + dx - HEX_W / 2)}px`;
  node.style.top = `${Math.round(y + dy - HEX_H / 2)}px`;
}

/**
 * The continent for `section` ({ id, title, from }), a hex map of the island buttons `islands`,
 * placed in order, with `extras` (such as a button) beside its name. Returns the element.
 */
export function continent(section, islands, index, extras = []) {
  const random = rng(section.id);
  const { islands: cells, coast } = grow(islands.length, random);
  const all = [...cells, ...coast].map(([q, r]) => centre(q, r));
  const minX = Math.min(...all.map((p) => p.x)) - HEX_W / 2;
  const maxX = Math.max(...all.map((p) => p.x)) + HEX_W / 2;
  const minY = Math.min(...all.map((p) => p.y)) - HEX_H / 2;
  const maxY = Math.max(...all.map((p) => p.y)) + HEX_H / 2;
  const width = Math.max(maxX - minX, MIN_WIDTH);
  const dx = -minX + (width - (maxX - minX)) / 2;
  const dy = -minY + TITLE;

  const box = document.createElement('section');
  box.className = 'continent';
  box.style.width = `${Math.ceil(width)}px`;
  box.style.height = `${Math.ceil(maxY - minY + TITLE)}px`;
  box.style.setProperty('--land', LANDS[index % LANDS.length]);
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', section.title);
  box.title = section.from;

  const shore = coast.map(([q, r]) => {
    const hex = document.createElement('div');
    hex.className = 'coast';
    hex.setAttribute('aria-hidden', 'true');
    place(hex, q, r, dx, dy);
    return hex;
  });
  islands.forEach((island, i) => place(island, cells[i][0], cells[i][1], dx, dy));

  const name = document.createElement('h2');
  name.className = 'continent-name';
  name.textContent = section.title;
  const head = document.createElement('div');
  head.className = 'continent-head';
  head.append(name, ...extras);
  box.append(...shore, ...islands, head);
  return box;
}

/** An island button: a hex with its picture (a canvas, drawn later) and its name over the bottom. */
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
