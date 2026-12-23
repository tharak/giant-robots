// What grows and stands on a hex of a planet, drawn as neon lines like the robots: trees, mountains, waves.

const tree = (x, y, h) => `<path d="M${x} ${y}V${y - h * 0.25}M${x - h * 0.28} ${y - h * 0.25}L${x} ${y - h * 0.72}L${x + h * 0.28} ${y - h * 0.25}ZM${x - h * 0.2} ${y - h * 0.58}L${x} ${y - h}L${x + h * 0.2} ${y - h * 0.58}"/>`;
const peak = (x, y, w, h) => `<path d="M${x - w / 2} ${y}L${x} ${y - h}L${x + w / 2} ${y}Z"/><path class="snow" d="M${x - w * 0.15} ${y - h * 0.7}L${x - w * 0.04} ${y - h * 0.6}L${x + w * 0.05} ${y - h * 0.72}L${x + w * 0.15} ${y - h * 0.7}"/>`;
const wave = (x, y) => `<path d="M${x} ${y}q5 -6 10 0t10 0t10 0"/>`;

/** Three ways to draw each, so a wood is no row of the same hex. */
const DRAWN = {
  forest: [
    [tree(28, 52, 30), tree(70, 48, 26), tree(50, 68, 32), tree(26, 84, 26), tree(75, 82, 30)],
    [tree(48, 44, 28), tree(24, 64, 28), tree(74, 62, 32), tree(50, 88, 30)],
    [tree(34, 46, 26), tree(66, 56, 30), tree(30, 76, 32), tree(58, 90, 26), tree(82, 78, 24)],
  ],
  mountains: [
    [peak(34, 70, 44, 42), peak(64, 78, 52, 56)],
    [peak(66, 66, 42, 38), peak(38, 78, 54, 58)],
    [peak(28, 72, 34, 32), peak(52, 66, 40, 50), peak(70, 80, 42, 38)],
  ],
  water: [
    [wave(20, 40), wave(50, 58), wave(24, 78)],
    [wave(46, 34), wave(18, 56), wave(48, 76)],
    [wave(30, 46), wave(36, 70)],
  ],
};

/** The picture of `ground` (map/ground.js), the `n`th of its ways, as an SVG 100 by 100; empty for ground with none. */
export const sceneryMarkup = (ground, n = 0) => (DRAWN[ground] ? `<svg class="scenery ${ground}" viewBox="0 0 100 100" aria-hidden="true">${DRAWN[ground][n % DRAWN[ground].length].join('')}</svg>` : '');
