// A duel by the game's own rules (combat/percentile.js, fought as in the combat lab, lab/battle.js): Taurus against Taurus, and what
// of each turn there is to see.

import { createBattle } from '../lab/battle.js';
import { ROBOTS, man, TEST_PILOT } from '../combat/suits.js';
import { weaponOf } from '../combat/robots.js';

/** The two robots' names: Blue's and Red's. */
export const NAMES = Object.freeze(['Taurus 07', 'Taurus 13']);

/** A new duel from `seed`. */
export function newBout(seed) {
  const bull = ROBOTS.findIndex((r) => r.name === 'Taurus');
  return createBattle(seed, NAMES.map((name, side) => ({ ...man(bull, TEST_PILOT, side), name })));
}

/** What the player can order: how much of its attack goes into parrying, or all of it. */
export const ORDERS = Object.freeze([
  { name: 'Strike', parry: 0, does: 'All of its attack in the blow' },
  { name: 'Careful strike', parry: 20, does: '20 of its attack goes into parrying' },
  { name: 'Wary strike', parry: 40, does: '40 of its attack goes into parrying' },
  { name: 'Full parry', guard: true, does: '+50 defence until its next turn, and no blow' },
]);
/** The order `o` as the rules take it, for the robot `r` against the robot `foe`. */
export const orderOf = (o, foe) => (o.guard ? { guard: true } : { target: foe.id, parry: o.parry });

/** Does the robot `r` still have its maul? */
export const armed = (r) => weaponOf(r).name === 'hammer';

/** The entries of the fight's log as what is seen, in order: { kind, robot, ... }. A strike has { foe, came, part, severity }: `came`, what came of it. */
export function scenes(entries) {
  return entries.map((e) => {
    const scene = { robot: e.actor, text: e.text, detail: e.detail };
    if (e.target !== undefined) {
      const came = e.tone === 'critical' ? 'critical' : e.hit ? 'hit' : e.parried ? 'parried' : 'missed';
      return { ...scene, kind: 'strike', foe: e.target, came, part: e.part ?? null, severity: e.severity ?? null, broke: Boolean(e.broke) };
    }
    if (e.out) return { ...scene, kind: 'out', why: e.out };
    if (e.tone === 'lost') return { ...scene, kind: 'stunned' };
    if (e.tone === 'leak') return { ...scene, kind: 'leak' };
    return { ...scene, kind: / parries with /.test(e.text) ? 'guard' : 'word' };
  });
}

/**
 * How a blow goes for each part: the move (moves.js MOVES), the limb and the place on it where it lands, and which way it strikes, for one
 * who faces the robot struck.
 */
export const BLOWS = Object.freeze({
  sensor: { move: 'high', limb: 'head', at: [0, 0.9, 0.9], way: [0, -1, 0.35] },
  head: { move: 'high', limb: 'head', at: [0, 1.0, 0.7], way: [0, -1, 0.3] },
  chest: { move: 'high', limb: 'torso', at: [0, 2.1, 1.85], way: [0, -0.7, 0.75] },
  waist: { move: 'side', limb: 'pelvis', at: [0.2, 0.15, 1.0], way: [0.75, -0.1, 0.65] },
  armR: { move: 'high', limb: 'padR', at: [-0.6, 0.95, 0.5], way: [0.05, -1, 0.35] },
  handR: { move: 'side', limb: 'foreR', at: [0, -1.1, 0.85], way: [0.7, -0.5, 0.6] },
  armL: { move: 'side', limb: 'padL', at: [1.1, 0.1, 0.7], way: [0.95, -0.15, 0.3] },
  handL: { move: 'side', limb: 'foreL', at: [0.5, -1.2, 0.8], way: [0.9, -0.2, 0.4] },
  legR: { move: 'low', limb: 'shinR', at: [0, 0.05, 0.75], way: [0.25, -0.7, 0.65] },
  footR: { move: 'low', limb: 'footR', at: [0, -0.2, 1.0], way: [0.15, -1, 0.3] },
  legL: { move: 'low', limb: 'shinL', at: [0, 0.05, 0.75], way: [0.35, -0.65, 0.65] },
  footL: { move: 'low', limb: 'footL', at: [0, -0.2, 1.0], way: [0.15, -1, 0.3] },
});
/** Where a blow that does little lands: on armor that takes it. */
const PLAIN = ['chest', 'armR', 'armL', 'waist'];
export const blowFor = (scene, n = 0) => BLOWS[scene.part ?? PLAIN[n % PLAIN.length]];
/** And one that meets the anvil. */
export const PARRIED = Object.freeze({ move: 'high', limb: 'foreL', at: [1.25, -1.05, 0], way: [0, -0.6, 0.8] });

/** What the robot struck does, by what came of the blow. */
export function answer({ came, part, severity }) {
  if (came === 'parried') return 'block';
  if (came === 'missed') return 'dodge';
  if (came === 'hit' || severity === 'A') return 'flinch';
  return ['legR', 'legL', 'footR', 'footL'].includes(part) ? 'buckle' : 'stagger';
}
/** How hard it looks, 0 to 1. */
export const force = ({ came, severity }) => ({ hit: 0.35, parried: 0.45, missed: 0 }[came] ?? 0.45 + 0.13 * 'ABCDE'.indexOf(severity));
