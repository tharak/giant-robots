// Shared numbers for the simulation.

/**
 * The most factions a game can have: the player is faction 0, the rivals 1 to 5. A map gives each
 * home region (1 to 6) a faction; a faction with no home is out of the game from the start, and
 * it has no turns (sim/round.js). Our own islands and the random island use three.
 */
export const FACTIONS = 6;

/**
 * The alien parasites, under this side number (the code calls them zombies): the parasite, the climbing one, the
 * robots they took and the infested mothership. They are not a faction: they hold no tiles, and act by themselves once a round
 * (sim/zombies.js).
 */
export const ZOMBIES = FACTIONS;

/** The scavengers (sim/scavengers.js), who take robots that lie still. No faction either. */
export const SCAVENGERS = FACTIONS + 1;

/** Rounds before a game is a draw: battles on the random maps' size run to 60 or 70 (tools/fairness.mjs). */
export const MAX_ROUNDS = 100;
/** Rounds a battle of the hangar lasts at most (scenario.js fieldGame): then the side that lost fewer robots has won. */
export const FIELD_ROUNDS = 30;

/** Where every pair of factions starts, and the most regard can reach. */
export const START_REGARD = 100;

/** The minerals in each mothership before the first income (7 on a random map): enough for the three robots it starts with to come out at once (rules.js canPower), more than its home can keep going. */
export const START_COINS = 30;

/** The size of a random map, in hexes: big enough that battles last and pilots go up levels. */
export const COLS = 32;
export const ROWS = 22;

/** How far a mothership sends energy, and a relay with a pilot of no Signaling, in hexes (energy.js). */
export const ENERGY_REACH = 5;
