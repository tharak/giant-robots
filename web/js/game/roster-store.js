// The people's rosters, kept in this browser between games (sim/roster.js): every unit they had at
// the end of a game, with its rank, perks and record. One roster per seat at this screen: player
// 1's, player 2's and so on. A roster starts empty: units bought join it.

/** Where seat `seat` (0 for player 1) keeps its roster. */
const keyOf = (seat) => (seat === 0 ? 'giant-robots.roster' : `giant-robots.roster.p${seat + 1}`);

/** The roster of seat `seat` as this browser keeps it, or an empty one. */
export function loadRoster(seat = 0, storage = globalThis.localStorage) {
  try {
    const kept = JSON.parse(storage?.getItem(keyOf(seat)) ?? 'null');
    if (Array.isArray(kept)) return kept;
  } catch {
    // A roster that no longer reads starts again empty.
  }
  return [];
}

/** The rosters of the first `count` seats. */
export function loadRosters(count = 6, storage = globalThis.localStorage) {
  return Array.from({ length: count }, (_, seat) => loadRoster(seat, storage));
}

/** Keeps `roster` in this browser for seat `seat`. */
export function saveRoster(roster, seat = 0, storage = globalThis.localStorage) {
  try {
    storage?.setItem(keyOf(seat), JSON.stringify(roster));
  } catch {
    // No storage (a private window): the roster lasts as long as the page.
  }
}

/** Deletes every seat's kept roster from this browser. */
export function clearRosters(count = 6, storage = globalThis.localStorage) {
  for (let seat = 0; seat < count; seat++) {
    try {
      storage?.removeItem(keyOf(seat));
    } catch {
      // No storage: nothing kept.
    }
  }
}
