// The robots of the combat lab as StarCraft-like wireframes: an outline of every part, each its own
// group (data-part), which the page colours by the part's condition (stat-lab.html). Drawn facing us,
// so the robot's right hand, with its main weapon, is on our left.

import { PARTS, PART_IDS, CONDITIONS } from './robots.js';

/** The build of each set's parts (sets.js), and of a bare frame: half-widths and widths of its blocks, its head, and what is on its back. */
const BUILDS = Object.freeze({
  Frame: { sh: 17, ch: 9, pw: 9, ph: 13, aw: 6, lw: 8, sw: 7, fw: 15, st: 14, head: 'bare', back: 'none' },
  Aries: { sh: 27, ch: 20, pw: 22, ph: 24, aw: 15, lw: 20, sw: 19, fw: 26, st: 20, head: 'horns', back: 'pack' },
  Taurus: { sh: 35, ch: 29, pw: 29, ph: 31, aw: 22, lw: 27, sw: 28, fw: 35, st: 25, head: 'bull', back: 'stacks' },
  Gemini: { sh: 21, ch: 14, pw: 17, ph: 18, aw: 11, lw: 14, sw: 13, fw: 20, st: 17, head: 'twin', back: 'mast' },
  Cancer: { sh: 34, ch: 31, pw: 27, ph: 28, aw: 24, lw: 25, sw: 24, fw: 33, st: 26, head: 'block', back: 'drums' },
  Leo: { sh: 28, ch: 19, pw: 24, ph: 22, aw: 15, lw: 20, sw: 18, fw: 26, st: 20, head: 'crest', back: 'pack' },
  Virgo: { sh: 22, ch: 14, pw: 18, ph: 17, aw: 11, lw: 15, sw: 16, fw: 20, st: 18, head: 'fin', back: 'wings' },
  Libra: { sh: 27, ch: 18, pw: 24, ph: 18, aw: 14, lw: 18, sw: 17, fw: 25, st: 20, head: 'fin', back: 'mast' },
  Scorpio: { sh: 24, ch: 15, pw: 21, ph: 19, aw: 12, lw: 16, sw: 15, fw: 22, st: 22, head: 'eye', back: 'blades' },
  Sagittarius: { sh: 22, ch: 16, pw: 15, ph: 16, aw: 11, lw: 14, sw: 16, fw: 21, st: 18, head: 'eye', back: 'wings' },
  Capricorn: { sh: 33, ch: 27, pw: 27, ph: 26, aw: 20, lw: 26, sw: 22, fw: 30, st: 24, head: 'horns', back: 'stacks' },
  Aquarius: { sh: 33, ch: 31, pw: 25, ph: 28, aw: 23, lw: 29, sw: 25, fw: 36, st: 26, head: 'dome', back: 'drums' },
  Pisces: { sh: 26, ch: 17, pw: 20, ph: 21, aw: 13, lw: 17, sw: 18, fw: 28, st: 19, head: 'dome', back: 'blades' },
});

const poly = (points) => `<polygon points="${points.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;
const line = (points) => `<polyline class="thin" points="${points.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;
const flip = (points) => points.map(([x, y]) => [-x, y]);
const both = (points, draw = poly) => draw(points) + draw(flip(points));

const HEADS = {
  bare: () => poly([[-7, 28], [-5, 20], [5, 20], [7, 28], [5, 44], [-5, 44]]),
  bull: () => poly([[-15, 26], [-11, 20], [11, 20], [15, 26], [12, 45], [6, 50], [-6, 50], [-12, 45]]) + both([[-12, 24], [-30, 20], [-34, 4], [-24, 13], [-10, 18]]) + line([[-6, 44], [6, 44]]),
  twin: () => poly([[-9, 27], [-5, 20], [5, 20], [9, 27], [8, 43], [0, 48], [-8, 43]]) + both([[-7, 22], [-12, 2], [-3, 20]]),
  horns: () => poly([[-11, 28], [-7, 20], [7, 20], [11, 28], [10, 43], [5, 49], [-5, 49], [-10, 43]]) + both([[-7, 20], [-24, 3], [-11, 25]]) + line([[-4, 44], [4, 44]]),
  fin: () => poly([[-8, 28], [0, 18], [8, 28], [7, 42], [0, 50], [-7, 42]]) + poly([[-2, 20], [0, 0], [2, 20]]) + line([[-7, 40], [0, 44], [7, 40]]),
  block: () => poly([[-15, 26], [-11, 21], [11, 21], [15, 26], [15, 48], [-15, 48]]) + line([[-15, 41], [15, 41]]) + line([[-6, 41], [-6, 48]]) + line([[6, 41], [6, 48]]),
  crest: () => poly([[-10, 27], [-5, 20], [5, 20], [10, 27], [7, 45], [0, 50], [-7, 45]]) + both([[-3, 20], [-16, 8], [-9, 25]]) + poly([[-3, 20], [0, 6], [3, 20]]),
  dome: () => poly([[-18, 44], [-19, 32], [-13, 22], [-5, 17], [5, 17], [13, 22], [19, 32], [18, 44], [11, 49], [-11, 49]]) + both([[-19, 30], [-24, 30], [-24, 41], [-18, 41]]) + line([[-15, 26], [15, 26]]),
  eye: () => poly([[-11, 24], [11, 24], [13, 34], [9, 46], [-9, 46], [-13, 34]]) + poly([[11, 24], [15, 6], [16, 27]]) + line([[-9, 42], [9, 42]]),
};
const EYES = {
  bare: () => poly([[-3, 30], [3, 30], [3, 35], [-3, 35]]),
  bull: () => both([[-11, 30], [-3, 33], [-3, 37], [-11, 35]]),
  twin: () => both([[-7, 30], [-1, 30], [-1, 36], [-6, 36]]),
  horns: () => both([[-8, 32], [-2, 34], [-2, 37], [-8, 36]]) + poly([[-2, 25], [2, 25], [2, 29], [-2, 29]]),
  fin: () => poly([[-6, 31], [0, 35], [6, 31], [6, 34], [0, 39], [-6, 34]]),
  block: () => poly([[-11, 31], [11, 31], [11, 36], [-11, 36]]),
  crest: () => both([[-7, 31], [-1, 35], [-1, 38], [-7, 35]]),
  dome: () => poly([[-9, 31], [-4, 30], [4, 30], [9, 31], [9, 40], [-9, 40]]) + line([[0, 31], [0, 40]]),
  eye: () => poly([[-5, 29], [5, 29], [7, 34], [5, 39], [-5, 39], [-7, 34]]) + '<circle class="thin" cx="0" cy="34" r="2.5"/>',
};
/** What is on the back belongs to the chest. */
const BACKS = {
  none: () => '',
  pack: (b) => both([[-b.sh + 4, 54], [-b.sh + 2, 40], [-b.sh + 12, 40], [-b.sh + 14, 54]]),
  wings: (b) => both([[-b.sh, 62], [-78, 22], [-86, 34], [-b.sh - 4, 74]]) + both([[-b.sh - 4, 74], [-82, 58], [-84, 68], [-b.sh - 2, 82]]),
  stacks: (b) => both([[-b.sh + 2, 54], [-b.sh + 2, 26], [-b.sh + 13, 26], [-b.sh + 13, 54]]) + both([[-b.sh + 2, 33], [-b.sh + 13, 33]], line),
  blades: (b) => both([[-b.sh + 4, 56], [-58, 14], [-44, 22], [-b.sh + 12, 54]]),
  drums: (b) => both([[-b.sh + 1, 55], [-b.sh - 7, 46], [-b.sh - 3, 34], [-b.sh + 9, 34], [-b.sh + 13, 46], [-b.sh + 11, 55]]),
  mast: (b) => poly([[b.sh - 9, 55], [b.sh - 7, 12], [b.sh - 3, 12], [b.sh - 1, 55]]) + poly([[b.sh - 11, 12], [b.sh + 1, 12], [b.sh - 2, 4], [b.sh - 8, 4]]),
};

/** What a hand at `x`, `y` on our left holds, pointing down and out; the left hand's is this, mirrored. */
const HELD = {
  saber: (x, y) => poly([[x - 3, y + 2], [x - 26, y + 62], [x - 31, y + 72], [x - 32, y + 60], [x - 9, y - 1]]) + poly([[x - 14, y - 2], [x + 3, y + 5], [x + 2, y + 9], [x - 15, y + 2]]),
  axe: (x, y) => poly([[x + 2, y - 28], [x - 2, y - 29], [x - 14, y + 58], [x - 10, y + 59]]) + poly([[x - 11, y + 32], [x - 32, y + 28], [x - 36, y + 48], [x - 30, y + 64], [x - 13, y + 52]]) + line([[x - 30, y + 32], [x - 32, y + 47], [x - 27, y + 60]]),
  lance: (x, y) => poly([[x + 3, y + 62], [x - 1, y + 62], [x - 13, y - 70], [x - 9, y - 70]]) + poly([[x - 17, y - 68], [x - 14, y - 108], [x - 6, y - 70], [x - 11, y - 62]]),
  hammer: (x, y) => poly([[x + 3, y + 46], [x - 2, y + 46], [x - 11, y - 52], [x - 6, y - 52]]) + poly([[x - 29, y - 50], [x - 31, y - 76], [x + 11, y - 80], [x + 13, y - 54]]) + line([[x - 21, y - 51], [x - 23, y - 77]]) + line([[x + 4, y - 53], [x + 2, y - 79]]),
  rifle: (x, y) => poly([[x + 6, y - 20], [x - 2, y - 24], [x - 8, y + 18], [x, y + 20]]) + poly([[x - 7, y + 18], [x - 14, y + 74], [x - 10, y + 75], [x - 2, y + 19]]) + poly([[x - 10, y - 8], [x - 17, y - 9], [x - 19, y + 9], [x - 13, y + 10]]),
  cannon: (x, y) => poly([[x + 11, y - 14], [x - 13, y - 14], [x - 17, y + 26], [x + 9, y + 26]]) + poly([[x + 5, y + 26], [x - 14, y + 26], [x - 17, y + 66], [x + 2, y + 66]]) + line([[x - 15, y + 40], [x + 4, y + 40]]) + line([[x - 16, y + 56], [x + 3, y + 56]]),
  gun: (x, y) => poly([[x + 4, y - 6], [x - 6, y - 8], [x - 9, y + 12], [x + 1, y + 14]]) + poly([[x - 7, y + 12], [x - 11, y + 30], [x - 7, y + 31], [x - 2, y + 13]]),
  // They fly beside it.
  drones: (x, y) => [[x - 14, y - 118], [x - 22, y - 78]].map(([a, b]) => poly([[a, b - 9], [a + 13, b], [a + 5, b + 3], [a, b + 8], [a - 5, b + 3], [a - 13, b]])).join(''),
  knife: (x, y) => poly([[x - 2, y + 3], [x - 12, y + 34], [x - 14, y + 24], [x - 8, y + 1]]),
  shield: (x, y) => poly([[x - 4, y - 48], [x - 21, y - 38], [x - 23, y + 2], [x - 9, y + 26], [x + 8, y + 2], [x + 9, y - 38]]) + line([[x - 5, y - 40], [x - 15, y - 33], [x - 16, y], [x - 8, y + 15], [x + 1, y], [x + 2, y - 33], [x - 5, y - 40]]),
};

/** The shapes of an arm, a hand, a leg and a foot on our left; `held` is what the hand holds. */
function limbs(b) {
  const x = -b.sh - b.pw / 2 + 1; // the middle of the arm
  const h = b.aw / 2;
  const top = 56;
  const elbow = top + b.ph + 22;
  const wrist = elbow + 30;
  const l = -b.st; // the middle of the leg
  const t = b.lw / 2;
  const s = b.sw / 2;
  const out = l - 5;
  return {
    arm: [
      [[-b.sh + 1, top], [x - b.pw / 2 + 5, top - 4], [x - b.pw / 2 - 2, top + 7], [x - b.pw / 2, top + b.ph], [x + b.pw / 2 - 2, top + b.ph - 3], [-b.sh + 1, top + b.ph - 8]],
      [[x - h + 3, top + b.ph + 1], [x + h - 2, top + b.ph], [x + h - 3, elbow], [x - h + 1, elbow]],
      [[x - h - 2, elbow + 2], [x + h - 1, elbow + 2], [x + h - 3, wrist], [x - h - 1, wrist]],
    ],
    armLines: [[[x - b.pw / 2 + 3, top + b.ph - 6], [x + b.pw / 2 - 4, top + b.ph - 9]], [[x - h + 1, wrist - 7], [x + h - 4, wrist - 7]]],
    hand: [[[x - h, wrist + 2], [x + h - 3, wrist + 2], [x + h - 2, wrist + 11], [x + h - 6, wrist + 17], [x - h + 2, wrist + 17], [x - h - 2, wrist + 10]]],
    grip: [x - 1, wrist + 9],
    leg: [
      [[-3, 146], [l - t + 1, 141], [l - t - 3, 158], [out - t + 2, 182], [out + t - 3, 182], [l + t, 162]],
      [[out - s + 2, 184], [out + s - 2, 184], [out + s, 195], [out, 199], [out - s, 195]],
      [[out - s, 198], [out, 202], [out + s, 198], [out + s + 1, 212], [out + s - 3, 230], [out - s + 1, 230], [out - s - 3, 212]],
    ],
    legLines: [[[l - t + 1, 165], [l + t - 2, 168]], [[out, 202], [out, 230]]],
    foot: [[[out - s + 2, 232], [out + s - 3, 232], [out + b.fw / 2 - 1, 246], [out - b.fw / 2 - 4, 246], [out - b.fw / 2, 239]]],
  };
}

/** Everything each part is drawn with, as SVG markup. */
function shapes(spec) {
  // Each part as its own set has it, where the chest puts it.
  const of = (slot) => BUILDS[spec.makes?.[slot]] ?? BUILDS.Frame;
  const b = of('chest');
  const { ch } = of('waist');
  const limb = (slot) => limbs({ ...of(slot), sh: b.sh, st: b.st });
  const [R, L, RL, LL] = ['armR', 'armL', 'legR', 'legL'].map(limb);
  const group = (polys, lines = [], turn = (p) => p) => polys.map((p) => poly(turn(p))).join('') + lines.map((p) => line(turn(p))).join('');
  const mirrored = (markup) => `<g transform="scale(-1 1)">${markup}</g>`;
  return {
    chest: BACKS[b.back](b)
      + poly([[-b.sh + 3, 54], [-7, 54], [7, 54], [b.sh - 3, 54], [b.sh, 74], [b.ch + 3, 94], [b.ch, 113], [-b.ch, 113], [-b.ch - 3, 94], [-b.sh, 74]])
      + poly([[-9, 72], [9, 72], [12, 80], [6, 92], [-6, 92], [-12, 80]])
      + both([[-b.sh + 5, 70], [-12, 64], [-7, 54]], line) + both([[-b.ch - 2, 96], [-6, 92]], line),
    waist: poly([[-ch + 4, 115], [ch - 4, 115], [ch - 5, 127], [-ch + 5, 127]])
      + poly([[-ch - 1, 129], [ch + 1, 129], [ch + 4, 141], [8, 144], [5, 158], [-5, 158], [-8, 144], [-ch - 4, 141]]) + line([[-6, 129], [-6, 144]]) + line([[6, 129], [6, 144]]),
    head: HEADS[of('head').head](),
    sensor: EYES[of('head').head](),
    armR: group(R.arm, R.armLines),
    armL: group(L.arm, L.armLines, flip),
    legR: group(RL.leg, RL.legLines),
    legL: group(LL.leg, LL.legLines, flip),
    footR: group(RL.foot),
    footL: group(LL.foot, [], flip),
    handR: (HELD[spec.main]?.(...R.grip) ?? '') + group(R.hand),
    handL: (spec.off ? mirrored(HELD[spec.off](...L.grip)) : '') + group(L.hand, [], flip),
  };
}

/** The order the parts are drawn in: what is in front, last. */
const DRAWN = ['chest', 'waist', 'legR', 'legL', 'footR', 'footL', 'armR', 'armL', 'head', 'sensor', 'handR', 'handL'];

/** The robot's wireframe, as SVG markup. Colour it with `paint`. */
export function wireframe(spec, parts = {}) {
  const s = shapes(spec);
  return `<svg class="wire" viewBox="-104 -6 208 258" role="img" aria-label="${spec.name}">${DRAWN.map((p) => `<g class="part" data-part="${p}" data-level="${parts[p] ?? 0}"><title>${parts[p] === undefined ? '' : `${PARTS[p].name}: ${CONDITIONS[parts[p]]}`}</title>${s[p]}</g>`).join('')}</svg>`;
}

/** Shows the robot `r`'s condition on its wireframe `svg`. */
export function paint(svg, r) {
  for (const part of PART_IDS) {
    const g = svg.querySelector(`[data-part="${part}"]`);
    g.dataset.level = r.parts[part];
    g.querySelector('title').textContent = `${PARTS[part].name}: ${CONDITIONS[r.parts[part]]}`;
  }
  const hurt = PART_IDS.filter((p) => r.parts[p] > 0).map((p) => `${PARTS[p].name} ${CONDITIONS[r.parts[p]]}`);
  svg.setAttribute('aria-label', `${r.spec.name}: ${hurt.length ? hurt.join(', ') : 'every part intact'}`);
}

/**
 * The mothership as a wireframe: a carrier seen from its side, its prow on our right. A base is a
 * robot too (sim/robots.js), with the same twelve parts, so each part of the ship stands for one of
 * them and shows its condition: the hull is its chest, the flight deck its waist, the bridge its head.
 */
const BASE_PARTS = Object.freeze({
  chest: { name: 'hull', shape: poly([[-96, -2], [112, -2], [96, 14], [70, 26], [-84, 26], [-96, 16]]) + line([[-84, 10], [92, 10]]) + line([[-60, 18], [60, 18]]) },
  waist: { name: 'flight deck', shape: poly([[-92, -10], [88, -10], [112, -2], [-96, -2]]) + line([[-70, -6], [-50, -6]]) + line([[-36, -6], [-16, -6]]) + line([[52, -6], [74, -6]]) },
  legR: { name: 'upper engine', shape: poly([[-96, 0], [-114, 2], [-114, 12], [-96, 14]]) },
  legL: { name: 'lower engine', shape: poly([[-88, 16], [-110, 17], [-110, 26], [-84, 26]]) },
  footR: { name: 'upper thruster', shape: poly([[-114, 3], [-124, 0], [-124, 14], [-114, 11]]) },
  footL: { name: 'lower thruster', shape: poly([[-110, 18], [-120, 15], [-120, 28], [-110, 25]]) },
  armR: { name: 'fore hangar', shape: poly([[22, 26], [28, 38], [60, 38], [66, 26]]) + line([[38, 28], [38, 36]]) + line([[50, 28], [50, 36]]) },
  armL: { name: 'aft hangar', shape: poly([[-56, 26], [-50, 38], [-14, 38], [-8, 26]]) + line([[-38, 28], [-38, 36]]) + line([[-26, 28], [-26, 36]]) },
  head: { name: 'bridge', shape: poly([[6, -10], [10, -34], [40, -34], [46, -24], [44, -10]]) + line([[13, -27], [40, -27]]) },
  sensor: { name: 'radar', shape: poly([[20, -34], [21, -46], [25, -46], [26, -34]]) + poly([[12, -52], [34, -52], [30, -46], [16, -46]]) },
  handR: { name: 'fore launcher', shape: poly([[62, -10], [64, -16], [96, -16], [104, -10]]) + line([[70, -13], [96, -13]]) },
  handL: { name: 'aft launcher', shape: poly([[-80, -10], [-78, -16], [-48, -16], [-44, -10]]) + line([[-74, -13], [-50, -13]]) },
});

/** The mothership's wireframe, as SVG markup, its parts in the conditions `parts` (a robot's parts, sim/robots.js). */
export function baseWireframe(parts = {}) {
  return `<svg class="wire" viewBox="-128 -56 246 98" role="img" aria-label="Mothership">${Object.entries(BASE_PARTS).map(([p, { name, shape }]) => `<g class="part" data-part="${p}" data-level="${parts[p] ?? 0}"><title>${parts[p] === undefined ? '' : `${name}: ${CONDITIONS[parts[p]]}`}</title>${shape}</g>`).join('')}</svg>`;
}

/**
 * The alien parasite, seen from above: a body, an eye and four feelers, as SVG markup. Its parts take the conditions
 * of a body's (`parts`, as a robot's): the chest its body, the head its eye, the arms and legs its feelers.
 */
const PARASITE_PARTS = Object.freeze({
  chest: { name: 'body', shape: poly([[-22, -8], [-12, -20], [10, -22], [24, -10], [26, 8], [14, 22], [-8, 24], [-24, 12]]) + line([[-14, -4], [16, -6]]) + line([[-12, 8], [14, 6]]) },
  head: { name: 'eye', shape: poly([[-6, -4], [0, -9], [6, -4], [6, 2], [0, 6], [-6, 2]]) },
  armR: { name: 'right feeler', shape: line([[22, -14], [36, -28], [52, -30], [60, -44]]) + poly([[58, -48], [64, -44], [60, -40]]) },
  armL: { name: 'left feeler', shape: line([[-20, -14], [-34, -30], [-50, -30], [-58, -46]]) + poly([[-60, -48], [-54, -46], [-58, -42]]) },
  legR: { name: 'right hind feeler', shape: line([[18, 18], [32, 34], [48, 36], [54, 50]]) + poly([[52, 52], [58, 50], [56, 46]]) },
  legL: { name: 'left hind feeler', shape: line([[-18, 18], [-30, 34], [-46, 38], [-50, 52]]) + poly([[-52, 54], [-46, 52], [-50, 48]]) },
});

/** The parasite's wireframe, as SVG markup, its parts in the conditions `parts`. */
export const parasiteWireframe = (parts = {}) => seenFromAbove('Alien parasite', PARASITE_PARTS, parts);
const seenFromAbove = (label, shapes, parts) => `<svg class="wire" viewBox="-66 -56 132 114" role="img" aria-label="${label}">${Object.entries(shapes).map(([p, { name, shape }]) => `<g class="part" data-part="${p}" data-level="${parts[p] ?? 0}"><title>${parts[p] === undefined ? '' : `${name}: ${CONDITIONS[parts[p]]}`}</title>${shape}</g>`).join('')}</svg>`;

/** A scavenger, seen from above: a buggy with a crane, as SVG markup, its parts as a robot's (`parts`): the chest its hull, the head its cab, the arms its crane and the legs its wheels. */
const SCAVENGER_PARTS = Object.freeze({
  chest: { name: 'hull', shape: poly([[-20, -30], [20, -30], [26, -8], [22, 30], [-22, 30], [-26, -8]]) },
  head: { name: 'cab', shape: poly([[-12, -22], [12, -22], [14, -6], [-14, -6]]) },
  armR: { name: 'crane', shape: line([[0, 16], [30, -8], [48, -34]]) },
  armL: { name: 'hook', shape: line([[48, -34], [56, -30], [54, -20], [46, -22]]) },
  legR: { name: 'right wheels', shape: poly([[28, -26], [38, -26], [38, -10], [28, -10]]) + poly([[26, 12], [36, 12], [36, 30], [26, 30]]) },
  legL: { name: 'left wheels', shape: poly([[-38, -26], [-28, -26], [-28, -10], [-38, -10]]) + poly([[-36, 12], [-26, 12], [-26, 30], [-36, 30]]) },
});
/** The scavenger's wireframe, as SVG markup, its parts in the conditions `parts`. */
export const scavengerWireframe = (parts = {}) => seenFromAbove('Scavenger', SCAVENGER_PARTS, parts);

const OTHERS = { base: baseWireframe, parasite: parasiteWireframe, scavenger: scavengerWireframe };
/** The wireframe of a unit as view.js gives it: `wire`, a robot's spec, or 'base', 'parasite' or 'scavenger'. */
export const wireframeOf = (wire, parts = {}) => (OTHERS[wire]?.(parts) ?? wireframe(wire, parts));
/** What the part `part` of such a unit is called. */
export const nameOfPart = (wire, part) => (wire === 'base' ? BASE_PARTS : PARTS)[part]?.name ?? part;
/** A condition in words. */
export const conditionOf = (level) => CONDITIONS[level];
