// Shared numbers for the simulation.

/**
 * The most factions a game can have: the player is faction 0, the rivals 1 to 5. A map gives each
 * home region (1 to 6) a faction; a faction with no home is out of the game from the start, and
 * no one waits for it (sim/orders.js). Our own islands and the random island use three.
 */
export const FACTIONS = 6;

/** Rebels, under this side number. They are not a faction: they hold no tiles, give no orders and act once a round (sim/economy.js). */
export const REBELS = FACTIONS;

/**
 * The alien parasites, under this side number (the code calls them zombies): the parasite, the climbing one, the
 * robots they took and the infested mothership. Like the rebels they are not a faction (sim/zombies.js).
 */
export const ZOMBIES = FACTIONS + 1;

/** Rounds before a game is a draw: battles on the random maps' size run to 60 or 70 (tools/fairness.mjs). */
export const MAX_ROUNDS = 100;

/** Where every pair of factions starts, and the most regard can reach. */
export const START_REGARD = 100;

/** Minerals a rebel base spends to spawn one rebel. */
export const SPAWN_COST = 3;

/** The minerals in each mothership before the first income (7 on a random map): enough to deploy the first few robots of the pool. */
export const START_COINS = 44;

/** The size of a random map, in hexes: big enough that battles last and pilots go up levels. */
export const COLS = 32;
export const ROWS = 22;
