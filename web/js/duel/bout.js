// A duel by the game's own rules (combat/percentile.js, fought as in the combat lab, lab/battle.js): any two of the robots of the zodiac,
// and what of each turn there is to see.

import { createBattle } from '../lab/battle.js';
import { ROBOTS, man, TEST_PILOT } from '../combat/suits.js';
import { SETS } from '../combat/sets.js';
import { hasWorking } from '../combat/robots.js';

/** The robots there are to fight with: { name, weapon (its kind), title (what that is called) }. */
export const CHOICE = Object.freeze(ROBOTS.map((r) => ({ name: r.name, weapon: r.main, title: SETS[r.name].weapon.name })));
/** The two that fight if nobody says otherwise. */
export const FIRST = Object.freeze(['Leo', 'Taurus']);
const NUMBERS = ['07', '13'];
/** The two robots' names, for the robots `signs` ('Leo', 'Taurus'): Blue's and Red's. */
export const namesOf = (signs) => signs.map((sign, side) => `${sign} ${NUMBERS[side]}`);
/** The robot asked for by `name`, in any letters, or null. */
export const signOf = (name) => CHOICE.find((r) => r.name.toLowerCase() === name?.toLowerCase())?.name ?? null;

/** A new duel from `seed` between the robots `signs`. */
export function newBout(seed, signs = FIRST) {
  const names = namesOf(signs);
  return createBattle(seed, signs.map((sign, side) => ({ ...man(ROBOTS.findIndex((r) => r.name === sign), TEST_PILOT, side), name: names[side] })));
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

/** Does the weapon of the robot `r` still work? */
export const armed = (r) => hasWorking(r, r.spec.main);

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

/** From where a blow comes at each part (moves.js MOVES), if it is one with a hammer or a blade. Where on the robot it lands is in the robot's file (info.hits). */
export const BLOWS = Object.freeze({
  sensor: 'high', head: 'high', chest: 'high', waist: 'side', armR: 'high', handR: 'side', armL: 'side', handL: 'side', legR: 'low', footR: 'low', legL: 'low', footL: 'low',
});
/** Where a blow that does little lands: on armor that takes it. */
const PLAIN = ['chest', 'armR', 'armL', 'waist'];
/** The blow of `scene`, the `n`th of the duel: { part, blow }. One that is parried meets the arm or the shield before the robot. */
export function blowFor(scene, n = 0) {
  if (scene.came === 'parried') return { part: 'parry', blow: 'high' };
  const part = scene.part ?? PLAIN[n % PLAIN.length];
  return { part, blow: BLOWS[part] };
}

/** What the robot struck does, by what came of the blow. */
export function answer({ came, part, severity }) {
  if (came === 'parried') return 'block';
  if (came === 'missed') return 'dodge';
  if (came === 'hit' || severity === 'A') return 'flinch';
  return ['legR', 'legL', 'footR', 'footL'].includes(part) ? 'buckle' : 'stagger';
}
/** How hard it looks, 0 to 1. */
export const force = ({ came, severity }) => ({ hit: 0.35, parried: 0.45, missed: 0 }[came] ?? 0.45 + 0.13 * 'ABCDE'.indexOf(severity));
