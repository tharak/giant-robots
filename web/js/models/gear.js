// What a robot carries, as 3D models: its weapons, and the attachments of combat/robots.js.
//
// A weapon is modelled in the hand: the grip at the origin, its blade up along y, its muzzle or its edge towards +z.
// Any other attachment is modelled on what it is fixed to: that is behind it, and it stands out along +z, y up.

import { NOTHING, join, move, pair, turnX, turnY, turnZ, scale, block, chunk, drum, rod, ball, hoop, lathe, tube, bar, plate } from './mesh.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
/** A round thing pointing at us, its middle at the origin. */
const facing = (m) => turnX(m, 90);
const haft = (from, to, r = 0.11) => move(rod(r, to - from, 8, 'dark'), 0, (from + to) / 2, 0);

/** The weapons (combat/robots.js WEAPONS); a robot with none rams, and holds nothing. */
export const WEAPON = Object.freeze({
  // A blade of light on a hilt
  saber: () => join(haft(-0.45, 0.42, 0.14), move(chunk(0.62, 0.14, 0.26, 'steel'), 0, 0.46, 0), move(lathe([[0.1, 0], [0.13, 0.3], [0.12, 3.6], [0.02, 4.1]], 6, 'glow'), 0, 0.52, 0)),
  axe: () => join(
    haft(-1.7, 2.7), move(drum(0.2, 0.3, 8, 'steel'), 0, -1.7, 0), move(drum(0.2, 0.9, 8, 'dark'), 0, 2.2, 0),
    move(turnY(plate([[0.1, -0.5], [0.95, -1.05], [1.35, -0.45], [1.45, 0.15], [1.25, 0.8], [0.8, 1.2], [0.1, 0.5]], 0.22, 'steel', 0.1), -90), 0, 2.2, 0),
    move(turnY(plate([[1.34, -0.55], [1.52, 0.15], [1.28, 0.9], [1.2, 0.85], [1.38, 0.15], [1.24, -0.45]], 0.1, 'glow'), -90), 0, 2.2, 0),
    move(turnX(lathe([[0.18, 0], [0.02, 0.75]], 6, 'steel'), -90), 0, 2.2, -0.1),
  ),
  // Longer than the robot is tall
  lance: () => join(
    haft(-2.4, 2.6, 0.13), move(lathe([[0.13, 0], [0.62, 0.12], [0.55, 0.4], [0.2, 0.75]], 10, 'side'), 0, 0.5, 0), move(lathe([[0.18, 0], [0.34, 0.35], [0.26, 1.2], [0.02, 3.1]], 8, 'steel'), 0, 2.5, 0),
    move(hoop(0.34, 0.1, 8, 'glow'), 0, 2.86, 0), move(drum(0.22, 0.35, 8, 'steel'), 0, -2.4, 0),
  ),
  hammer: () => join(
    haft(-1.5, 2.3, 0.13), move(chunk(1.0, 0.95, 1.5, 'steel', { edge: 0.12 }), 0, 2.4, 0), move(chunk(1.12, 1.08, 0.3, 'dark'), 0, 2.4, 0.72), move(chunk(1.12, 1.08, 0.3, 'dark'), 0, 2.4, -0.72),
    pair(move(chunk(0.08, 0.5, 0.7, 'glow'), 0.5, 2.4, 0)), move(drum(0.2, 0.25, 8, 'steel'), 0, -1.5, 0),
  ),
  // Long guns: the barrel, a stock behind, a scope over it
  rifle: () => join(
    haft(-0.35, 0.3, 0.13), move(chunk(0.42, 0.55, 2.1, 'armor2'), 0, 0.45, 0.3), move(chunk(0.34, 0.6, 1.1, 'dark'), 0, 0.3, -1.15), move(facing(rod(0.13, 2.9, 8, 'steel')), 0, 0.52, 2.7), move(facing(drum(0.2, 0.5, 8, 'dark')), 0, 0.52, 4.0), move(facing(rod(0.1, 0.1, 8, 'glow')), 0, 0.52, 4.27),
    move(facing(drum(0.17, 1.1, 8, 'dark')), 0, 0.95, 0.3), move(facing(rod(0.13, 0.06, 8, 'eye')), 0, 0.95, 0.88), move(chunk(0.24, 0.75, 0.4, 'dark'), 0, -0.05, 0.85),
  ),
  gun: () => join(haft(-0.35, 0.2, 0.14), move(chunk(0.36, 0.48, 1.25, 'armor2'), 0, 0.36, 0.35), move(facing(rod(0.14, 0.8, 8, 'steel')), 0, 0.4, 1.3), move(facing(rod(0.1, 0.05, 8, 'glow')), 0, 0.4, 1.71), move(chunk(0.16, 0.16, 0.4, 'dark'), 0, 0.68, 0.2)),
  knife: () => join(haft(-0.35, 0.3, 0.12), move(chunk(0.2, 0.12, 0.5, 'steel'), 0, 0.34, 0), move(turnY(plate([[-0.16, 0], [0.18, 0], [0.24, 0.9], [0, 1.65], [-0.12, 1.0]], 0.1, 'steel', 0.12), -90), 0, 0.38, 0), move(turnY(plate([[0.17, 0.1], [0.27, 0.95], [0.06, 1.55], [0.2, 0.9]], 0.05, 'glow'), -90), 0, 0.38, 0)),
  // On the back, its muzzle over the right shoulder
  cannon: () => join(
    move(block(1.5, 1.2, 0.8, 'dark'), 0, -0.4, 0.45), move(turnZ(drum(0.42, 1.5, 10, 'joint'), 90), -0.55, 1.2, 0.5), bar([-0.9, 0.5, 0.5], [-1.15, 2.0, 0.4], 0.3, 6, 'dark'),
    move(join(chunk(0.95, 0.95, 2.0, 'armor2'), move(facing(drum(0.36, 2.2, 10, 'steel')), 0, 0, -1.9), move(facing(drum(0.48, 0.55, 10, 'dark')), 0, 0, -3.1), move(facing(drum(0.3, 0.06, 10, 'glow')), 0, 0, -3.4), move(chunk(0.7, 0.12, 1.2, 'side'), 0, 0.52, 0)), -1.25, 2.55, 0.2),
  ),
  // A rack of four on the back; they fly by themselves (DRONE)
  drones: () => join(
    move(block(2.2, 0.35, 0.7, 'dark'), 0, 0, 0.35), pair(bar([0.6, 0.1, 0.5], [1.35, 1.7, 0.8], 0.14, 6, 'joint')),
    [[1.45, 1.9], [0.75, 2.7]].map(([x, y]) => pair(move(turnZ(DRONE(), x > 1 ? -18 : -8), x, y, 0.85))),
  ),
  shield: () => join(
    move(plate([[0, -2.0], [0.95, -0.95], [1.15, 0.9], [0.7, 1.55], [-0.7, 1.55], [-1.15, 0.9], [-0.95, -0.95]], 0.3, 'armor2', 0.08), 0, 0, 0.45), move(plate([[0, -1.35], [0.62, -0.62], [0.75, 0.75], [-0.75, 0.75], [-0.62, -0.62]], 0.16, 'side', 0.1), 0, 0, 0.64),
    move(plate([[0, -0.7], [0.28, 0], [0, 0.55], [-0.28, 0]], 0.1, 'glow', 0.1), 0, 0, 0.76), move(chunk(0.5, 0.5, 0.45, 'joint'), 0, 0, 0.14),
  ),
  ram: () => NOTHING,
});

/** One drone, pointing at +z: the weapon has four, and they fly at an enemy when it shoots. */
export function DRONE() {
  return join(turnX(lathe([[0.05, -0.7], [0.26, -0.35], [0.24, 0.35], [0.08, 0.8]], 6, 'armor2'), 90), pair(move(plate([[0, -0.3], [0.62, -0.5], [0.5, 0], [0, 0.35]].map(([x, y]) => [x, y]), 0.08, 'side'), 0.14, 0, 0)), move(facing(rod(0.1, 0.1, 6, 'eye')), 0, 0, 0.8), move(facing(rod(0.15, 0.08, 6, 'glow')), 0, 0, -0.7));
}

/** Every attachment that is no weapon. */
export const GADGET = Object.freeze({
  // A dish on a stalk
  sensor: () => join(move(facing(rod(0.12, 0.5, 6, 'joint')), 0, 0, 0.25), move(facing(lathe([[0.12, 0], [0.5, 0.2], [0.62, 0.42], [0.54, 0.42], [0.12, 0.14]], 10, 'steel')), 0, 0, 0.45), move(ball(0.13, 6, 'eye'), 0, 0, 0.86)),
  horn: () => join(move(facing(drum(0.34, 0.24, 8, 'dark')), 0, 0, 0.1), tube([[0, 0, 0.1], [0, 0.05, 0.75], [0, -0.12, 1.4], [0, -0.45, 1.95]], [0.28, 0.24, 0.15, 0.02], 7, 'accent')),
  antenna: () => join(move(facing(drum(0.22, 0.22, 8, 'dark')), 0, 0, 0.1), bar([0, 0, 0.1], [0, 0, 2.1], 0.06, 5, 'steel', 0.03), [0.8, 1.2, 1.6].map((z, i) => move(turnZ(rod(0.035, 0.9 - i * 0.22, 4, 'steel'), 90), 0, 0, z)), move(ball(0.12, 6, 'glow'), 0, 0, 2.15)),
  // A dish that sends energy on, coils round its stem
  relay: () => join(move(chunk(0.8, 0.8, 0.3, 'dark'), 0, 0, 0.15), [0.4, 0.58, 0.76].map((z) => move(facing(hoop(0.28, 0.1, 10, 'glow')), 0, 0, z)), move(facing(rod(0.14, 0.7, 6, 'steel')), 0, 0, 0.6), move(turnX(facing(lathe([[0.14, 0], [0.62, 0.16], [0.78, 0.4], [0.68, 0.4], [0.14, 0.1]], 12, 'accent')), -20), 0, 0.05, 0.85), move(ball(0.14, 6, 'glow'), 0, 0.2, 1.25)),
  // An arm of its own, with a claw and a torch
  repair: () => join(move(facing(drum(0.4, 0.3, 8, 'dark')), 0, 0, 0.15), move(chunk(0.5, 0.5, 0.36, 'side'), 0, 0, 0.35), bar([0, 0, 0.4], [0, 0.85, 1.05], 0.14, 6, 'steel'), move(ball(0.2, 7, 'joint'), 0, 0.85, 1.05), bar([0, 0.85, 1.05], [0, 0.35, 1.9], 0.11, 6, 'steel'), move(ball(0.15, 6, 'joint'), 0, 0.35, 1.9), pair(bar([0.05, 0.35, 1.9], [0.24, 0.15, 2.3], 0.06, 5, 'steel')), move(ball(0.1, 6, 'fire'), 0, 0.12, 2.3)),
  // A cloak in scales that take the colour of what is behind
  camouflage: () => join(move(chunk(2.3, 0.3, 0.4, 'dark'), 0, 1.0, 0.2), range(5).flatMap((row) => range(4).map((i) => move(turnX(plate([[0, -0.75], [0.42, -0.3], [0.36, 0.42], [-0.36, 0.42], [-0.42, -0.3]], 0.08, (row + i) % 3 === 0 ? 'leaf' : (row + i) % 3 === 1 ? 'dark' : 'bark'), 12), (i - 1.5) * (0.62 + row * 0.09), 0.65 - row * 0.78, 0.35 + row * 0.17)))),
  // A nozzle with a flame
  propulsor: () => join(move(chunk(0.7, 1.0, 0.5, 'armor2'), 0, 0.1, 0.25), move(lathe([[0.24, 0.1], [0.42, -0.5], [0.34, -0.5]], 10, 'steel'), 0, -0.4, 0.35), move(lathe([[0.26, 0], [0.18, -0.4], [0.02, -0.9]], 8, 'fire'), 0, -0.85, 0.35)),
  // A hook on its reel
  grapple: () => join(move(turnZ(drum(0.36, 0.7, 10, 'armor2'), 90), 0, 0, 0.36), pair(move(turnZ(hoop(0.4, 0.08, 10, 'steel'), 90), 0.34, 0, 0.36)), bar([0, -0.2, 0.6], [0, -0.9, 0.75], 0.05, 5, 'dark'), [0, 120, 240].map((a) => move(turnY(tube([[0, -0.9, 0], [0, -1.2, 0.12], [0, -1.15, 0.42], [0, -0.9, 0.48]], [0.08, 0.09, 0.06, 0.01], 5, 'steel'), a), 0, 0, 0.75))),
  // A wheel spinning in its rings
  gyro: () => join(move(facing(rod(0.16, 0.4, 6, 'dark')), 0, 0, 0.2), move(facing(hoop(0.62, 0.1, 14, 'steel')), 0, 0, 0.7), move(turnZ(hoop(0.52, 0.08, 14, 'accent'), 90), 0, 0, 0.7), move(hoop(0.42, 0.08, 14, 'steel'), 0, 0, 0.7), move(ball(0.24, 8, 'glow'), 0, 0, 0.7)),
  // Two tanks, wings and flames
  jetpack: () => join(move(chunk(1.0, 1.5, 0.5, 'dark'), 0, 0.2, 0.25), pair(join(move(lathe([[0.2, -1.1], [0.46, -0.8], [0.48, 0.7], [0.16, 1.15]], 10, 'armor2'), 0.72, 0.3, 0.62), move(lathe([[0.3, 0.1], [0.44, -0.35], [0.36, -0.35]], 10, 'steel'), 0.72, -0.85, 0.62), move(lathe([[0.3, 0], [0.22, -0.6], [0.02, -1.5]], 8, 'fire'), 0.72, -1.15, 0.62), move(turnZ(plate([[0, -0.4], [1.9, 0.5], [2.1, 1.0], [0, 0.6]], 0.12, 'side', 0.08), 6), 1.1, 0.4, 0.6)))),
  // Slabs bolted over the back and round the ribs
  plating: () => join(move(chunk(2.4, 2.2, 0.36, 'steel', { edge: 0.12 }), 0, 0.1, 0.25), pair(move(turnY(chunk(0.95, 1.9, 0.3, 'steel', { edge: 0.1 }), 48), 1.45, 0.1, 0)), pair(join([0.8, -0.65].map((y) => move(facing(drum(0.12, 0.12, 6, 'dark')), 0.9, y, 0.46)))), move(chunk(1.4, 0.2, 0.1, 'side'), 0, 0.1, 0.46)),
  // Boxes strapped to a rack
  cargo: () => join(move(chunk(2.0, 2.6, 0.2, 'dark'), 0, 0.2, 0.1), move(chunk(1.7, 1.05, 1.0, 'bark', { edge: 0.06 }), 0, -0.4, 0.7), move(chunk(1.0, 0.8, 0.85, 'rust', { edge: 0.06 }), -0.35, 0.55, 0.62), move(turnZ(drum(0.32, 1.7, 8, 'leaf'), 90), 0, 1.3, 0.5), [0.45, -0.45].map((x) => move(chunk(0.12, 1.15, 1.06, 'side'), x, -0.4, 0.7))),
});

/** The model of the attachment `kind` (combat/robots.js ATTACHMENTS), as it is fixed on a robot: a weapon stowed, muzzle up or point down. */
export function fixed(kind) {
  if (kind in GADGET) return GADGET[kind]();
  if (kind === 'cannon' || kind === 'drones' || kind === 'shield') return WEAPON[kind]();
  // A gun is turned up, a blade goes point down, and both lean.
  const m = kind === 'rifle' || kind === 'gun' ? turnX(WEAPON[kind](), -90) : turnX(WEAPON[kind](), 180);
  return scale(move(turnZ(m, 24), 0, kind === 'rifle' ? -1.6 : 0.6, 0.45), 0.82);
}
