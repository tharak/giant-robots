// How each faction regards the others. Every pair starts at START_REGARD. When one
// faction takes a tile or kills a unit of another, the victim's regard for the
// attacker drops by the coin value taken, never below 0. Every other faction thinks a
// little better of the attacker: by half the value, rounded up, never above START.

import { FACTIONS, START_REGARD } from './constants.js';

export function newRelations() {
  return Array.from({ length: FACTIONS }, () => Array(FACTIONS).fill(START_REGARD));
}

/** How `observer` regards `attacker`. */
export function regard(world, observer, attacker) {
  return world.resource('Relations')[observer][attacker];
}

/**
 * `attacker` took `coins` of value from `victim`. The victim's regard for the attacker
 * drops by `coins`; every other faction's regard for the attacker rises by half of
 * `coins`, rounded up.
 */
export function penalise(world, victim, attacker, coins) {
  if (victim === attacker || victim >= FACTIONS || attacker >= FACTIONS) return;
  const gain = Math.floor((coins + 1) / 2);
  const rel = world.resource('Relations');
  rel[victim][attacker] = Math.max(rel[victim][attacker] - coins, 0);
  for (let observer = 0; observer < FACTIONS; observer++) {
    if (observer !== victim && observer !== attacker) {
      rel[observer][attacker] = Math.min(rel[observer][attacker] + gain, START_REGARD);
    }
  }
}
