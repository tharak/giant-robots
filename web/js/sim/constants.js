// Shared numbers for the simulation.

/** Player is faction 0; the two rivals are 1 and 2. */
export const FACTIONS = 3;

/**
 * Rebels, under this side number. Units turn rebel when they are cut off from their
 * base or their province can't pay. Rebels are not a faction: they have no bases and
 * no turn of their own.
 */
export const REBELS = 3;

/**
 * Zombies, under this side number: the zombie, the ladder zombie and the haunted base. Like the
 * rebels they are not a faction: they hold no tiles and act once a round (sim/zombies.js).
 */
export const ZOMBIES = 4;

/** Rounds before a game is a draw. */
export const MAX_ROUNDS = 40;


/** Where every pair of factions starts, and the most regard can reach. */
export const START_REGARD = 100;

/** Units a rival faction may field at once. */
export const MAX_UNITS = 8;

/** Coins a rebel base spends to spawn one rebel. */
export const SPAWN_COST = 3;

/** Villagers each faction starts with, and coins in a home base. */
export const START_UNITS = 2;
export const START_COINS = 20;

export const COLS = 24;
export const ROWS = 16;
