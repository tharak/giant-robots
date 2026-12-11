// The game's colours, all from the Resurrect 64 palette
// (lospec.com/palette-list/resurrect-64). Each is named for what it is used for.
// Colours are always solid: a state is shown by picking another palette colour,
// never by transparency.

/** A palette colour as a CSS colour, from its hex value. */
export const css = (v) => `#${v.toString(16).padStart(6, '0')}`;

/** The darkest tone: outlines and shadows. */
export const INK = 0x2e222f;
/** Panels behind text. */
export const NIGHT = 0x323353;
/** Buttons. */
export const SLATE = 0x484a77;
/** Dimmed text. */
export const MIST = 0x9babb2;
/** Body text. */
export const PALE = 0xc7dcd0;
export const WHITE = 0xffffff;
/** Coins, and the gold shields that show defence on an empty tile. */
export const GOLD = 0xf9c22b;
/** Upkeep, and the warning that a faction is short of coins. */
export const CORAL = 0xf68181;
/** A bad reading, such as a shortfall. */
export const RED = 0xe83b3b;
/** A good reading, such as income that covers the upkeep. */
export const LEAF = 0x91db69;
/** Warm highlight text on the menus. */
export const CREAM = 0xfdcbb0;
/** The cursor's selection. */
export const HIGHLIGHT = 0xfbff86;
/** The line around a fence: the fenced tiles rebels can't step onto. */
export const FENCE = 0xf79617;
/** The tiles a unit can reach. */
export const REACH = 0x8ff8e2;

export const LAND = 0x676633;
export const WATER = 0x0b5e65;
/** Mountains: an earthy brown, apart from the rebels' grey. */
export const MOUNTAIN = 0x8b6d4c;
/** Rebels, a light black. */
export const REBEL = 0x625565;
/** Rebels that have acted: the next colour down the palette from REBEL. */
export const REBEL_ACTED = 0x3e3546;

/** The colour of each faction: blue (you), red, green, purple, rust, sand. */
export const FACTION_COLOURS = [0x4d65b4, 0xb33831, 0x547e64, 0x905ea9, 0xcd683d, 0xfbb954];
/** The same factions once they have acted: the next colour down the palette. */
export const FACTION_ACTED = [0x484a77, 0x6e2727, 0x374e4a, 0x6b3e75, 0x9e4539, 0xe6904e];
