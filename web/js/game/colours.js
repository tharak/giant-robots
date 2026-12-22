// The game's colours. The interface's are from the Resurrect 64 palette
// (lospec.com/palette-list/resurrect-64); the board's are neon on the dark of space. Each is
// named for what it is used for.
// The interface's colours are always solid: a state is shown by picking another palette colour,
// never by transparency. The board's hexes are open, with only a faint tint of their owner.

/** A palette colour as a CSS colour, from its hex value. */
export const css = (v) => `#${v.toString(16).padStart(6, '0')}`;

/** The darkest tone: outlines and shadows. */
export const INK = 0x2e222f;
/** Body text. */
export const PALE = 0xc7dcd0;
/** Minerals: the price of things, and what a side holds. */
export const MINERAL = 0x5fd3ff;
/** Upkeep, and the warning that a faction is short of minerals. */
export const CORAL = 0xf68181;
/** The cursor's selection. */
export const HIGHLIGHT = 0xfbff86;
/** Inside a ring: an enemy can strike that hex. */
export const DANGER = 0xff3b3b;
/** The tiles a unit can reach. */
export const REACH = 0x8ff8e2;

export const LAND = 0x676633;
/** The outline of a hex no one holds: a neon violet line. */
export const GRID = 0x7b4dff;
/** The dark of space behind the board, the menu and the previews. */
export const SPACE = 0x05040f;
/** Below land (what was water): a deep blue fill, so the open hexes have a colour of their own. */
export const BELOW_LAND = 0x13275e;
/** A nebula: the haze over its hex. */
export const NEBULA = 0x9b5cff;
/** The outline of ground above land: a cold silver neon round its wall. */
export const MOUNTAIN_LINE = 0xa9b4e8;
/** The energy belt round the rebels' fences: a pale grey, as they are no faction. */
export const REBEL_BELT = 0xb8b4c8;
/** The ring of the alien parasites and of the robots they have taken over. */
export const PARASITE = 0x8fd14f;
/** Rebels, a light black. */
export const REBEL = 0x625565;
/** Rebels that have acted: the next colour down the palette from REBEL. */
export const REBEL_ACTED = 0x3e3546;

/** The colour of each faction, neon: blue (you), red, green, purple, pink, yellow. */
export const FACTION_COLOURS = [0x2f7bff, 0xff2e63, 0x1fe08a, 0xa64dff, 0xff4fd8, 0xffd93d];
