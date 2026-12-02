//! Plain components. Every unit, tile and town carries all of its own state, so
//! each one can be spawned and tested alone in a bare `World`.

use bevy::ecs::prelude::*;

use super::tier::Tier;
use crate::hex::Hex;
use crate::mapgen::Terrain;

/// Player is faction 0; the two rivals are 1 and 2.
pub const FACTIONS: u8 = 3;

/// Rebels, under this side number. Units turn rebel when they are cut off from
/// their town or their province can't pay. Rebels are not a faction: they have
/// no towns and no turn of their own.
pub const REBELS: u8 = 3;

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Side(pub u8);

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct HexPos(pub Hex);

/// Who holds a tile. `None` is neutral. Lives on every tile entity.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Owner(pub Option<u8>);

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct TileTerrain(pub Terrain);

/// A town: the building that anchors a province and holds its coins.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Town {
    pub coins: i32,
}

/// A unit of a faction.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Unit {
    pub tier: Tier,
}

/// True once the unit has acted this turn.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Acted(pub bool);

/// A rebel base on a tile: the coins it has robbed, which pay for new rebels.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct RebelBase {
    pub coins: i32,
}

/// The tile a rebel is heading for, if it has chosen one.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct RebelGoal(pub Option<crate::hex::Hex>);
