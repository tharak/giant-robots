// What a robot's place changes in an attack, how much of it the pilot keeps for parrying, and what both
// learn from it. The game (sim/combat.js) uses it, the hangar's battles too, which are games.

import { distance } from '../core/hex.js';
import { weaponOf, hasShield } from './robots.js';
import { SHAKES, parryOf } from './percentile.js';

/** What a shot at an enemy beside the shooter loses, and one at each hex past what is near for the gun. */
export const CLOSE_SHOT = 20;
export const FAR_SHOT = 10;

/** Whether a gun or a lost weapon leaves `r` something to parry with: a melee weapon, or against shots only a shield. */
export const parries = (r, shot) => (shot ? hasShield(r) : !weaponOf(r).ranged || hasShield(r));
/** Whether `r` may parry at all. */
export const canParry = (r) => parries(r, false);

/** Whether the parry of `t` counts against `r`: a pilot parries only the enemy it attacks, unless it does nothing else, and shots only with a shield (section 23.2.6). */
export const parriesIt = (r, t) => parries(t, weaponOf(r).ranged) && [null, r.id].includes(t.parrying ?? null);

/** What the place of `t` adds to or takes from the attack of `r`. A parry it cannot make (parriesIt) is given back. */
export function aim(r, t) {
  const w = weaponOf(r);
  const d = distance(r.hex, t.hex);
  const parried = parriesIt(r, t) ? 0 : parryOf(t);
  if (!w.ranged) return parried;
  return parried - (d <= 1 ? CLOSE_SHOT : FAR_SHOT * Math.max(0, d - w.near));
}

/** How much of the attack a robot may put into parrying: the steps bestParry weighs. */
const PARRIES = Object.freeze([0, 20, 40, 60, 80]);

/** How much the AI cares for what it takes, against what it does. */
const CARE = 0.4;

/** What an attack with these odds is worth against a robot with `left` hull. */
export const worth = (o, left) => Math.min(1, (o.damage + 5 * o.critical) / Math.max(1, left)) + 0.4 * o.critical;
export const left = (battle, r) => battle.system.health(r).left;


/** What `r` had best keep of its attack on `t` for parrying: what it still does, against what then gets through. Both stand where they fight. */
export function bestParry(battle, r, t) {
  if (!canParry(r) || !parries(r, weaponOf(t).ranged)) return 0;
  const value = (parry) => {
    const was = r.parry;
    const done = worth(battle.system.odds(battle, r, { target: t.id, parry }), left(battle, t));
    r.parry = parry;
    const got = worth(battle.system.odds(battle, t, { target: r.id }), left(battle, r));
    r.parry = was;
    return done - CARE * got;
  };
  const ob = battle.system.figures(battle, r)[0][1];
  return PARRIES.filter((p) => p === 0 || p <= ob).reduce((a, b) => (value(b) > value(a) + 1e-9 ? b : a));
}

/** What putting out an enemy of level 0 is worth: one that cannot fight, as a parasite. Ours. */
const HARMLESS = 20;
/** Experience for a kill, by the levels of the enemy and of the pilot (the book's Kill Points). */
export function killXp(foe, own) {
  if (foe < 1) return HARMLESS;
  const d = foe - own;
  return d >= 0 ? 200 + 50 * d : [150, 130, 110][-d - 1] ?? Math.max(40, 140 + 10 * d);
}
/** The book's experience counts this many times for what a robot takes, hits and criticals. Ours. */
export const TAKEN_TIMES = 5;
/** And so many for what it does, hits, criticals and the kill: whoever puts out one of its own level, alone, has the 10,000 for the next one (hangar.js xpFor). Ours. */
export const DONE_TIMES = 50;

/**
 * What each pilot learns from the entries of `log` (section 31.2.3), as id -> experience: 1 for each hit given and taken;
 * for a critical taken 100 a grade, A to E; for one given 5 a grade and level of the enemy, twice in melee; and the kill,
 * less the criticals given before it. `levelOf(id)` is the level of a robot's pilot, 0 for what cannot fight. `memory` keeps who hurt whom
 * between calls, for a fight told in pieces.
 */
export function learnt(log, levelOf, memory = { given: {}, last: {} }) {
  const xp = {};
  const add = (id, n, times) => { xp[id] = (xp[id] ?? 0) + n * times; };
  const { given, last } = memory;
  for (const e of log) {
    // No one learns from hitting its own.
    if (e.hits && !e.stray) {
      add(e.actor, e.hits, DONE_TIMES);
      add(e.target, e.hits, TAKEN_TIMES);
      if (e.severity) {
        const grade = SHAKES[e.severity];
        const pair = `${e.actor} ${e.target}`;
        const most = killXp(levelOf(e.target), levelOf(e.actor));
        const now = Math.min(most - (given[pair] ?? 0), 5 * grade * levelOf(e.target) * (e.melee ? 2 : 1));
        given[pair] = (given[pair] ?? 0) + now;
        add(e.actor, now, DONE_TIMES);
        add(e.target, 100 * grade, TAKEN_TIMES);
      }
      last[e.target] = e.actor;
    }
    const by = last[e.actor];
    if (e.out && by !== undefined) add(by, Math.max(0, killXp(levelOf(e.actor), levelOf(by)) - (given[`${by} ${e.actor}`] ?? 0)), DONE_TIMES);
  }
  return xp;
}
