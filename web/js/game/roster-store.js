// Your roster, kept in this browser between games (sim/roster.js): the recruits you call in, with
// their ranks, perks and records. A first visit draws a new roster of ROSTER_SIZE recruits.

import { newRoster, rosterRng } from '../sim/roster.js';

const KEY = 'giant-robots.roster';

/** Your roster as this browser keeps it; a new one, kept from now on, when there is none. */
export function loadRoster(storage = globalThis.localStorage) {
  try {
    const kept = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (Array.isArray(kept)) return kept;
  } catch {
    // A roster that no longer reads is replaced by a new one.
  }
  const roster = newRoster(rosterRng());
  saveRoster(roster, storage);
  return roster;
}

/** Keeps `roster` in this browser. */
export function saveRoster(roster, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(roster));
  } catch {
    // No storage (a private window): the roster lasts as long as the page.
  }
}
