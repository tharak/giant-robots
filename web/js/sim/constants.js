// Shared numbers for the simulation.

/** Player is faction 0; the two rivals are 1 and 2. */
export const FACTIONS = 3;

/**
 * Rebels, under this side number. Units turn rebel when they are cut off from their
 * town or their province can't pay. Rebels are not a faction: they have no towns and
 * no turn of their own.
 */
export const REBELS = 3;

/** Rounds before a game is a draw. */
export const MAX_ROUNDS = 40;

/** Strength a town adds to the tile it stands on and the tiles beside it. */
export const TOWN_STRENGTH = 1;

/** Where every pair of factions starts, and the most regard can reach. */
export const START_REGARD = 100;

/** Units a rival faction may field at once. */
export const MAX_UNITS = 8;

/** A rebel base holds every hex within this distance: rebels there don't create another. */
export const BASE_AREA = 2;

/** Coins a rebel base spends to spawn one rebel. */
export const SPAWN_COST = 3;

/** Villagers each faction starts with, and coins in a home town. */
export const START_UNITS = 2;
export const START_COINS = 20;

export const COLS = 24;
export const ROWS = 16;
