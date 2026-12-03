//! The game's colours, all from the Resurrect 64 palette
//! (lospec.com/palette-list/resurrect-64). Each is named for what it is used for.

use bevy::prelude::*;

/// A palette colour, from its hex value. Colours are always solid: a state is shown by
/// picking another palette colour, never by transparency.
pub fn paint(v: u32) -> Color {
    Color::srgb_u8((v >> 16) as u8, (v >> 8) as u8, v as u8)
}

/// The darkest tone: outlines and shadows.
pub const INK: u32 = 0x2e222f;
/// Panels behind text.
pub const NIGHT: u32 = 0x323353;
/// Buttons.
pub const SLATE: u32 = 0x484a77;
/// Dimmed text.
pub const MIST: u32 = 0x9babb2;
/// Body text.
pub const PALE: u32 = 0xc7dcd0;
pub const WHITE: u32 = 0xffffff;
/// Coins, and the defence chevrons.
pub const GOLD: u32 = 0xf9c22b;
/// Upkeep, and the warning that a faction is short of coins.
pub const CORAL: u32 = 0xf68181;
/// A bad reading, such as a shortfall.
pub const RED: u32 = 0xe83b3b;
/// A good reading, such as income that covers the upkeep.
pub const LEAF: u32 = 0x91db69;
/// Warm highlight text on the menus.
pub const CREAM: u32 = 0xfdcbb0;
/// The cursor's selection.
pub const HIGHLIGHT: u32 = 0xfbff86;
/// The tiles a unit can reach.
pub const REACH: u32 = 0x8ff8e2;

pub const LAND: u32 = 0x676633;
pub const WATER: u32 = 0x0b5e65;
pub const FOREST: u32 = 0x165a4c;
pub const SWAMP: u32 = 0x4c3e24;
/// Rebels, a light black.
pub const REBEL: u32 = 0x625565;
/// Rebels that have acted: the next colour down the palette from `REBEL`.
pub const REBEL_ACTED: u32 = 0x3e3546;

/// The colour of each faction: blue, red, green.
pub const FACTION_COLOURS: [u32; 3] = [0x4d65b4, 0xb33831, 0x547e64];
