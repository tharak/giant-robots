// Shared numbers for the simulation.

/**
 * The most factions a game can have: the player is faction 0, the rivals 1 to 5. A map gives each
 * home region (1 to 6) a faction; a faction with no home is out of the game from the start, and
 * the turn passes over it (sim/world.js). Our own islands and the random island use three.
 */
export const FACTIONS = 6;

/**
 * Rebels, under this side number. Units turn rebel when they are cut off from their
 * base or their province can't pay. Rebels are not a faction: they have no bases and
 * no turn of their own.
 */
export const REBELS = FACTIONS;

/**
 * Zombies, under this side number: the zombie, the ladder zombie and the haunted base. Like the
 * rebels they are not a faction: they hold no tiles and act once a round (sim/zombies.js).
 */
export const ZOMBIES = FACTIONS + 1;

/**
 * Nature, under this side number: what stands on the map and belongs to no one, from Konkr's maps:
 * chests, presents, bunnies, spawners and refuges. It never acts and holds no tiles; a unit takes
 * what it holds by taking its hex.
 */
export const NATURE = FACTIONS + 2;

/** Rounds before a game is a draw: battles on the random maps' size run to 60 or 70 (tools/fairness.mjs). */
export const MAX_ROUNDS = 100;


/** Where every pair of factions starts, and the most regard can reach. */
export const START_REGARD = 100;

/** Units a rival faction may field at once. */
export const MAX_UNITS = 8;

/** Coins a rebel base spends to spawn one rebel. */
export const SPAWN_COST = 3;

/** Villagers each faction starts with (in a battle, turned into minerals to deploy its pool: scenario.js withPools), and coins in a home base. */
export const START_UNITS = 3;
export const START_COINS = 20;

/** The size of a random map, in hexes: big enough that battles last and units rank up. */
export const COLS = 32;
export const ROWS = 22;
