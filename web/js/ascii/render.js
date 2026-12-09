// The emoji view as DOM, shared by every page that shows it: the battle, the sample screen and the
// views page. The module works out nothing: it takes the hex map from view.js and draws it at the
// hex width it is given. Hooks, if given, are called with the hex under the pointer.

import { STAT, EMOJI_LEGEND } from './view.js';
import { FACTION_COLOURS, REBEL, REACH, css } from '../game/colours.js';

/**
 * Fills `root` with the hex map `map` (from emojiHexes) at `hexWidth` px per hex. `hooks` may give
 * `onEnter(hex)` and `onLeave()` for the pointer, and `onPress(hex, button)` for a mouse button.
 */
export function drawEmojiMap(root, map, hexWidth, hooks = {}) {
  const W = hexWidth;
  const H = W * 2 / Math.sqrt(3); // px from peak to peak
  const rowStep = H * 0.75;
  root.replaceChildren();
  const inner = document.createElement('div');
  inner.className = 'hexmap';
  inner.style.width = `${map.cols * W + (map.odd ? W / 2 : 0)}px`;
  inner.style.height = `${(map.rows - 1) * rowStep + H}px`;
  // The stacks and labels go in one layer over every hex: inside a hex they would be clipped to
  // its outline, and the next row, which overlaps it, would be drawn over them.
  const marks = document.createElement('div');
  marks.className = 'hexmap-marks';
  for (const c of map.cells) {
    const x = c.col * W + (c.odd ? W / 2 : 0);
    const y = c.row * rowStep;
    const hex = hexElement(c, W);
    hex.style.left = `${x}px`;
    hex.style.top = `${y}px`;
    if (hooks.onEnter) hex.addEventListener('mouseenter', () => hooks.onEnter(c.h));
    if (hooks.onPress) hex.addEventListener('mousedown', (e) => hooks.onPress(c.h, e.button));
    inner.append(hex);
    for (const m of hexMarks(c, W)) {
      m.style.left = `${x + parseFloat(m.style.left)}px`;
      m.style.top = `${y + parseFloat(m.style.top)}px`;
      marks.append(m);
    }
  }
  inner.append(marks);
  if (hooks.onLeave) inner.addEventListener('mouseleave', () => hooks.onLeave());
  root.append(inner);
}

/**
 * One hex of the emoji view, `W` px across: its colour and its emoji in the middle. The hex is
 * positioned at the top left of its parent, which must be `position: relative`. Its stack and
 * label are drawn over it by hexMarks.
 */
export function hexElement(c, W) {
  const H = W * 2 / Math.sqrt(3);
  const hex = document.createElement('div');
  hex.className = `hex${c.mark ? ` ${c.mark}` : ''}`;
  hex.style.left = '0px';
  hex.style.top = '0px';
  hex.style.width = `${W}px`;
  hex.style.height = `${H}px`;
  const face = document.createElement('span');
  face.className = 'face';
  face.style.fontSize = `${W * 0.34}px`;
  face.textContent = c.emoji;
  // The tile's owner colours the hex; a rebel's hex is the rebels' grey, and a unit that has
  // acted is dimmed. The selection marks are the reach and the rings.
  if (c.owner !== null && c.owner !== undefined && FACTION_COLOURS[c.owner] !== undefined) face.style.background = css(FACTION_COLOURS[c.owner]);
  if (c.rebel) face.style.background = css(REBEL);
  if (c.mark === 'reach') face.style.background = css(REACH);
  if (c.acted) face.classList.add('acted');
  hex.append(face);
  return hex;
}

/**
 * What is drawn over a hex `W` px across: its stack, and a base's label. Each is placed from the
 * hex's top left corner.
 */
export function hexMarks(c, W) {
  const H = W * 2 / Math.sqrt(3);
  const marks = statIcons(c, W, H);
  if (c.label) {
    // A base's coins and the turn's change, at the bottom of the hex.
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = c.label;
    label.style.left = `${W / 2}px`;
    label.style.top = `${H / 2 + W * 0.4}px`;
    label.style.fontSize = `${Math.max(9, W * 0.15)}px`;
    marks.push(label);
  }
  return marks;
}

/**
 * The stack on a hex: the daggers for attack in a row above the
 * unit, the shields for defence in a row below it. A row with nothing in it is not drawn, and a
 * row wider than the hex overlaps its icons.
 */
function statIcons(c, W, H) {
  const size = W * 0.2; // px across each icon
  const width = W * 0.8; // widest a row may run
  const rows = [
    { emoji: STAT.attack, count: c.attack, y: -W * 0.225 },
    { emoji: STAT.defense, count: c.defense, y: W * 0.225 },
  ];
  const icons = [];
  for (const r of rows) {
    if (r.count <= 0) continue;
    const pitch = r.count === 1 ? 0 : Math.max(0, Math.min(size * 1.1, (width - size) / (r.count - 1)));
    const start = W / 2 - (pitch * (r.count - 1)) / 2;
    for (let i = 0; i < r.count; i++) {
      const icon = document.createElement('span');
      icon.className = 'stat';
      icon.textContent = r.emoji;
      icon.style.left = `${start + i * pitch}px`;
      icon.style.top = `${H / 2 + r.y}px`;
      icon.style.fontSize = `${size}px`;
      icons.push(icon);
    }
  }
  return icons;
}

/** Fills `root` with the legend of the emoji view: each emoji and what it stands for. */
export function renderEmojiLegend(root) {
  root.replaceChildren();
  for (const { emoji, swatch, label } of EMOJI_LEGEND) {
    const line = document.createElement('div');
    line.className = 'legend-row';
    const mark = document.createElement('span');
    mark.className = 'legend-emoji';
    if (swatch !== undefined) {
      mark.classList.add('legend-swatch');
      mark.style.background = css(swatch);
    } else {
      mark.textContent = emoji;
    }
    const text = document.createElement('span');
    text.textContent = label;
    line.append(mark, text);
    root.append(line);
  }
}
