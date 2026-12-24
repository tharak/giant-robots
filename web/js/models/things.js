// Everything on the board that is no robot, as 3D models: motherships, towers, the parasites and their nest, the scavengers,
// and what grows and stands on the ground. They are in the robots' scale (a robot is about ten high) and stand on y = 0.
//
// A unit's model is given part by part, by the robot's part that each stands for (combat/robots.js PARTS), as a unit that is no
// robot has the same parts: it shows their condition too.

import { join, move, pair, turnX, turnY, turnZ, scale, block, chunk, drum, rod, ball, hoop, lathe, loft, rect, tube, bar, plate } from './mesh.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
/** Turned to lie along x, its top to our right. */
const lying = (m) => turnZ(m, -90);
const cone = (r, h, n, paint) => lathe([[r, 0], [0.02, h]], n, paint);

/** A mothership: a carrier, its prow to our right, two catapults before it, a bridge on top and the engines behind. It hovers. */
function mothership() {
  const hull = (rings, paint) => loft(rings.map(([x, w, h, y]) => rect(h, w, Math.min(h, w) * 0.24, 0).map(([a, , c]) => [x, y + a, c])), paint);
  const catapult = join(
    hull([[1.2, 1.7, 1.3, 2.7], [5.6, 1.6, 1.1, 2.7], [6.6, 1.3, 0.7, 2.75]], 'armor'), move(chunk(5.0, 0.1, 0.7, 'dark'), 3.9, 3.3, 0), move(chunk(0.2, 0.5, 0.9, 'black'), 6.55, 2.75, 0),
    range(5).map((i) => move(chunk(0.3, 0.12, 0.16, 'glow'), 2.0 + i * 0.95, 3.34, 0)),
  );
  const engine = (z) => join(move(lying(drum(1.0, 3.4, 10, 'armor2')), -4.6, 3.4, z), move(lying(hoop(1.02, 0.24, 10, 'side')), -3.6, 3.4, z), move(chunk(1.6, 0.4, 1.4, 'armor'), -3.8, 3.4, z * 0.62));
  const thruster = (z) => join(move(lying(lathe([[1.1, 0], [0.8, 0.7], [0.7, 0.7]], 10, 'steel')), -7.0, 3.4, z), move(lying(rod(0.62, 0.1, 10, 'glow')), -6.42, 3.4, z), move(turnZ(lathe([[0.55, 0], [0.4, 0.6], [0.02, 1.7]], 8, 'fire'), 90), -6.9, 3.4, z));
  const launcher = (x) => join(move(drum(0.5, 0.36, 8, 'dark'), x, 4.75, 0), move(chunk(1.0, 0.6, 0.95, 'armor2'), x, 5.15, 0), [0.24, -0.24].map((z) => move(lying(rod(0.12, 1.6, 6, 'steel')), x + 1.1, 5.2, z)));
  return {
    chest: join(hull([[-4.6, 2.2, 1.9, 3.3], [-3.0, 3.6, 2.5, 3.3], [1.6, 3.4, 2.5, 3.3], [4.0, 2.0, 1.8, 3.5], [5.6, 0.7, 0.9, 3.7]], 'armor'), move(chunk(6.0, 0.5, 2.2, 'armor2'), -0.8, 2.05, 0), move(chunk(1.4, 0.3, 1.0, 'side'), 3.8, 4.35, 0), pair3(move(chunk(4.6, 0.26, 0.12, 'glow'), -0.8, 3.3, 1.78))),
    waist: join(move(chunk(5.8, 0.34, 2.9, 'dark'), -1.0, 4.55, 0), range(4).map((i) => move(chunk(0.7, 0.06, 0.16, 'accent'), -3.0 + i * 1.2, 4.75, 0.95)), pair3(move(turnX(plate([[-3.6, 0], [0.6, 0], [-1.4, 2.6], [-3.4, 2.6]], 0.24, 'armor', 0.06), 72), 0, 3.6, 1.6)), pair3(move(chunk(1.6, 0.3, 0.3, 'side'), -2.5, 4.35, 4.0))),
    legR: engine(1.35), legL: engine(-1.35), footR: thruster(1.35), footL: thruster(-1.35),
    armR: move(catapult, 0, 0, 1.75), armL: move(catapult, 0, 0, -1.75),
    head: join(move(block(2.0, 1.5, 1.7, 'armor', { top: { w: 1.5, d: 1.3, x: -0.2 } }), -1.0, 4.7, 0), move(block(1.7, 0.75, 1.9, 'armor2', { top: { w: 1.3, d: 1.5, x: -0.1 } }), -0.9, 6.1, 0), move(chunk(0.14, 0.3, 1.5, 'eye'), -0.04, 6.45, 0)),
    sensor: join(move(rod(0.14, 1.0, 6, 'joint'), -1.2, 7.3, 0), move(turnX(chunk(0.24, 0.5, 2.2, 'steel'), 0), -1.2, 7.9, 0), move(rod(0.05, 1.6, 4, 'steel'), -1.7, 7.5, 0.5)),
    handR: launcher(1.5), handL: launcher(-3.3),
  };
}
/** `m` and its image across the middle from front to back. */
const pair3 = (m) => join(m, scale(m, 1, 1, -1));

/** A tower: a keep of armor on four feet, two guns and a radar. */
function tower() {
  return {
    legR: join([[-1.9, 1.7], [-1.9, -1.7]].map(([x, z]) => move(block(1.3, 1.8, 1.3, 'armor2', { top: { w: 0.8, d: 0.8, x: 0.5, z: -Math.sign(z) * 0.5 } }), x, 0, z))),
    legL: join([[1.9, 1.7], [1.9, -1.7]].map(([x, z]) => move(block(1.3, 1.8, 1.3, 'armor2', { top: { w: 0.8, d: 0.8, x: -0.5, z: -Math.sign(z) * 0.5 } }), x, 0, z))),
    chest: join(move(lathe([[1.9, 0.6], [2.0, 1.2], [1.5, 2.2], [1.25, 5.6], [1.9, 6.4], [2.0, 7.2]], 8, 'armor'), 0, 0, 0), move(hoop(1.62, 0.3, 8, 'side', 0.4), 0, 2.6, 0), range(3).map((i) => move(hoop(1.32, 0.12, 8, 'glow'), 0, 3.5 + i * 0.7, 0))),
    waist: join(move(drum(2.2, 0.4, 8, 'dark'), 0, 7.3, 0), range(8).map((i) => turnY(move(block(0.85, 0.75, 0.4, 'armor'), 0, 7.4, 1.95), i * 45 + 22.5))),
    head: join(move(block(2.0, 1.3, 2.0, 'armor2', { top: { w: 1.4, d: 1.4 } }), 0, 7.6, 0), move(chunk(1.0, 0.24, 0.14, 'eye'), 0, 8.3, 0.88)),
    armR: turret(-1), armL: turret(1),
    sensor: join(move(rod(0.1, 1.1, 6, 'joint'), 0, 9.3, 0), move(turnX(lathe([[0.1, 0], [0.7, 0.24], [0.85, 0.5], [0.76, 0.5], [0.1, 0.14]], 10, 'steel'), 62), 0, 9.8, 0.1), move(ball(0.14, 6, 'glow'), 0, 10.1, 0.62)),
  };
}
const turret = (s) => join(move(turnZ(drum(0.5, 0.7, 8, 'joint'), 90), s * 1.25, 8.3, 0), move(chunk(0.6, 0.6, 1.3, 'armor'), s * 1.6, 8.3, 0.2), [0.14, -0.14].map((x) => move(turnX(rod(0.11, 2.2, 6, 'steel'), 90), s * 1.6 + x, 8.35, 1.7)));

/** A feeler: from the body out and up over a knee, then down to its tip on the ground. */
const feeler = (x, z, reach) => {
  const n = Math.hypot(x, z);
  const [a, b] = [x / n, z / n];
  return join(tube([[a * 1.0, 2.0, b * 1.0], [a * reach * 0.45, 3.9, b * reach * 0.45], [a * reach * 0.8, 3.1, b * reach * 0.8], [a * reach * 0.95, 1.1, b * reach * 0.95], [a * reach * 1.12, 0.05, b * reach * 1.12]], [0.5, 0.42, 0.32, 0.22, 0.05], 6, 'flesh'), move(ball(0.42, 6, 'slime'), a * reach * 0.45, 3.95, b * reach * 0.45));
};
/** An alien parasite: a sac with one eye, on feelers. */
function parasite() {
  return {
    chest: join(move(scale(ball(1.5, 9, 'flesh'), 1.1, 0.86, 1.25), 0, 2.6, -0.2), [[0.7, 3.5, -0.7, 0.6], [-0.8, 3.4, -0.5, 0.52], [0.1, 3.6, -1.3, 0.66], [0, 2.7, -1.7, 0.7]].map(([x, y, z, r]) => move(ball(r, 7, 'slime'), x, y, z)), range(4).map((i) => tube([[-0.6 + i * 0.4, 1.7, 1.1], [-0.7 + i * 0.46, 1.0, 1.6], [-0.5 + i * 0.34, 0.5, 1.4]], [0.16, 0.1, 0.01], 5, 'flesh'))),
    head: join(move(ball(0.72, 9, 'snow'), 0, 2.95, 1.25), move(ball(0.42, 8, 'slime'), 0, 3.0, 1.66), move(ball(0.2, 6, 'black'), 0, 3.02, 1.94)),
    armR: feeler(-1, 0.62, 4.2), armL: feeler(1, 0.62, 4.2), legR: feeler(-0.85, -0.8, 3.9), legL: feeler(0.85, -0.8, 3.9),
  };
}
/** The parasites' nest in a mothership they took: spines of flesh round what is left of it, with eggs. */
function nest() {
  return {
    chest: join(
      move(lathe([[3.6, 0], [3.3, 0.8], [2.3, 1.9], [1.4, 3.6], [1.1, 4.6]], 9, 'flesh'), 0, 0, 0), range(7).map((i) => turnY(tube([[0, 0.4, 2.6], [0, 2.8, 3.3], [0, 5.0, 2.5], [0, 6.6 + (i % 3) * 0.8, 1.2]], [0.75, 0.6, 0.36, 0.03], 6, 'flesh'), i * 51.4)),
      range(6).map((i) => turnY(move(scale(ball(0.72, 7, 'slime'), 1, 1.3, 1), 0, 1.0, 3.1), i * 60 + 24)), move(turnZ(chunk(2.6, 1.0, 1.4, 'rust'), 24), 1.5, 3.4, 0.6), move(turnZ(turnX(chunk(0.8, 3.0, 0.8, 'rust'), 20), -18), -1.4, 4.0, 0.2),
    ),
    head: join(move(ball(1.1, 9, 'slime'), 0, 5.2, 0.4), move(ball(0.5, 7, 'black'), 0, 5.3, 1.25)),
  };
}
/** A scavenger: a buggy of scrap on six wheels, with a crane. It drives towards us. */
function scavenger() {
  const wheels = (s) => join([2.0, 0, -2.0].map((z) => move(turnZ(join(drum(1.05, 0.8, 10, 'black'), drum(0.5, 0.92, 8, 'rust')), 90), s * 2.0, 1.05, z)));
  return {
    chest: join(move(block(3.0, 0.9, 6.0, 'rust', { edge: 0.12 }), 0, 1.0, 0), move(block(2.8, 0.9, 3.0, 'armor2', { edge: 0.06 }), 0, 1.9, -1.3), range(5).map((i) => move(turnY(turnZ(chunk(0.7 + (i % 2) * 0.5, 0.5, 0.8, i % 2 ? 'steel' : 'rust'), i * 31), i * 40), -0.8 + (i % 3) * 0.8, 2.95 + (i % 2) * 0.2, -2.2 + i * 0.42)), move(chunk(3.4, 0.5, 0.4, 'steel'), 0, 1.2, 3.1), move(chunk(2.0, 0.2, 0.2, 'side'), 0, 1.75, 3.05)),
    head: join(move(block(2.2, 1.5, 1.7, 'armor', { top: { w: 1.7, d: 1.1, z: -0.2 } }), 0, 1.9, 1.5), move(turnX(chunk(1.6, 0.6, 0.12, 'eye'), -16), 0, 2.8, 2.24), pair(move(turnX(drum(0.2, 0.2, 6, 'fire'), 90), 0.9, 1.75, 3.1))),
    armR: join(move(drum(0.7, 0.5, 8, 'dark'), 0, 3.0, -0.4), bar([0, 3.0, -0.4], [0.8, 6.4, 0.4], 0.24, 6, 'side'), move(ball(0.32, 7, 'joint'), 0.8, 6.4, 0.4), bar([0.8, 6.4, 0.4], [1.8, 6.0, 3.0], 0.18, 6, 'side')),
    armL: join(bar([1.8, 6.0, 3.0], [1.8, 4.2, 3.0], 0.05, 4, 'steel'), move(turnZ(hoop(0.42, 0.18, 8, 'steel'), 90), 1.8, 3.8, 3.0)),
    legR: wheels(-1), legL: wheels(1),
  };
}

/** The units that are no robots, by the names view.js gives them (`wire`). */
export const UNITS = Object.freeze({ base: mothership, tower, parasite, nest, scavenger });

// ---------------------------------------------------------------- The ground

const pine = (h, lean = 0) => turnZ(join(move(rod(0.09 * h, 0.3 * h, 5, 'bark'), 0, 0.15 * h, 0), [[0.36, 0.2, 0.42], [0.29, 0.44, 0.36], [0.2, 0.66, 0.34]].map(([r, y, t]) => move(cone(r * h, t * h, 7, 'leaf'), 0, y * h, 0))), lean);
const crag = (r, h, turn = 0) => turnY(join(
  loft([rect(2 * r, 1.8 * r, r * 0.5, 0), rect(1.35 * r, 1.2 * r, r * 0.42, h * 0.45, r * 0.08), rect(0.66 * r, 0.6 * r, r * 0.2, h * 0.8, -r * 0.06), rect(0.16 * r, 0.14 * r, r * 0.04, h, 0)], 'rock'),
  move(loft([rect(0.72 * r, 0.66 * r, r * 0.22, 0, -r * 0.05), rect(0.2 * r, 0.18 * r, r * 0.05, h * 0.27, 0)], 'snow'), 0, h * 0.76, 0),
), turn);
/** A lump of rock, its middle at the origin: `seed` bends its shape. */
const boulder = (r, seed) => {
  const rings = [[0.2, -0.85], [0.78, -0.5], [1, 0], [0.8, 0.52], [0.25, 0.88]];
  return loft(rings.map(([w, y], k) => range(7).map((i) => {
    const a = (i / 7) * 2 * Math.PI;
    const bump = 1 + 0.24 * Math.sin(seed * 7.3 + i * 2.1 + k * 1.7);
    return [r * w * bump * Math.cos(a), r * y * (1 + 0.12 * Math.sin(seed + k)), r * w * bump * Math.sin(a) * 0.86];
  })), 'rock');
};

/** What stands on each ground (map/ground.js), several ways of each so a wood is no row of the same hex. A hex is about 5.4 from its middle to an edge. */
export const SCENERY = Object.freeze({
  forest: [
    () => join([[-2.8, -1.8, 4.6, 3], [2.4, -2.4, 4.0, -4], [0.2, 0.4, 5.2, 0], [-2.6, 2.4, 3.8, 4], [2.9, 1.9, 4.8, -3], [0, -3.7, 3.6, 2]].map(([x, z, h, l]) => move(pine(h, l), x, 0, z))),
    () => join([[-0.6, -2.8, 4.8, 2], [-3.0, 0.3, 4.2, 5], [2.8, -0.4, 5.0, -4], [0.3, 2.4, 4.4, -2], [-1.8, 3.3, 3.4, 3], [2.5, 3.0, 3.6, 0]].map(([x, z, h, l]) => move(pine(h, l), x, 0, z))),
    () => join([[-2.2, -2.7, 4.2, 0], [1.6, -1.4, 5.3, 3], [-2.7, 1.4, 5.0, -3], [0.7, 2.7, 4.0, 2], [3.4, 1.2, 3.6, -5]].map(([x, z, h, l]) => move(pine(h, l), x, 0, z))),
  ],
  mountains: [
    () => join(move(crag(2.7, 5.2, 14), -1.5, 0, 0.7), move(crag(2.2, 7.2, 40), 1.6, 0, -0.9), move(crag(1.5, 2.8, 70), 1.9, 0, 2.4)),
    () => join(move(crag(3.1, 7.6, 25), -0.5, 0, -0.6), move(crag(1.9, 3.9, 60), 2.6, 0, 1.4), move(crag(1.4, 2.6, 8), -2.6, 0, 2.3)),
    () => join(move(crag(2.0, 4.4, 5), -2.5, 0, -0.8), move(crag(2.4, 6.2, 50), 0.5, 0, -1.4), move(crag(2.0, 4.6, 20), 1.7, 0, 1.9)),
  ],
  asteroids: range(4).map((k) => () => join([[-1.8, 1.8, 0.6, 1.9], [1.9, 2.8, -1.0, 1.5], [0.7, 1.2, 2.4, 1.1], [-0.6, 4.1, -2.2, 0.9], [2.9, 1.0, 1.4, 0.6], [-3.1, 3.7, -1.4, 0.55]].map(([x, y, z, r], i) => turnY(move(turnX(boulder(r * (1 + 0.1 * Math.sin(k * 3 + i)), k * 5 + i), k * 50 + i * 40), x, y, z), k * 90)))),
});
