// The game's colours. The interface's are from the Resurrect 64 palette
// (lospec.com/palette-list/resurrect-64); the board's are neon on the dark of space. Each is
// named for what it is used for.
// The interface's colours are always solid: a state is shown by picking another palette colour,
// never by transparency. The board's hexes are open, with only a faint tint of their owner.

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
/** Minerals: the price of things, and what a side holds. */
export const MINERAL = 0x5fd3ff;
/** The gold shields that show defence on an empty tile. */
export const GOLD = 0xf9c22b;
/** Upkeep, and the warning that a faction is short of minerals. */
export const CORAL = 0xf68181;
/** A bad reading, such as a shortfall. */
export const RED = 0xe83b3b;
/** A good reading, such as income that covers the upkeep. */
export const LEAF = 0x91db69;
/** Warm highlight text on the menus. */
export const CREAM = 0xfdcbb0;
/** The cursor's selection. */
export const HIGHLIGHT = 0xfbff86;
/** Inside a ring: an enemy can strike that hex. */
export const DANGER = 0xff3b3b;
/** The line around a fence: the fenced tiles rebels can't step onto. */
export const FENCE = 0xf79617;
/** The tiles a unit can reach. */
export const REACH = 0x8ff8e2;

export const LAND = 0x676633;
/** Below land: the void between islands. */
export const WATER = 0x0a0f2c;
/** Mountains: the dusk violet of an asteroid field, apart from the rebels' grey. */
export const MOUNTAIN = 0x3a2763;
/** The outline of a hex no one holds: a neon violet line. */
export const GRID = 0x7b4dff;
/** The dark of space behind the board, the menu and the previews. */
export const SPACE = 0x05040f;
/** Below land (what was water): a deep blue fill, so the open hexes have a colour of their own. */
export const BELOW_LAND = 0x13275e;
/** A nebula (Konkr's swamp): the haze over its hex. */
export const NEBULA = 0x9b5cff;
/** The outline of ground above land: a cold silver neon round its wall. */
export const MOUNTAIN_LINE = 0xa9b4e8;
/** The outline of ground below land: a dim steel blue round the edge of the void. */
export const BELOW_LINE = 0x3a4470;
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
/** The same factions once they have acted: each dimmed. */
export const FACTION_ACTED = [0x1d4799, 0x991c3b, 0x138653, 0x632e99, 0x992f81, 0x998225];
