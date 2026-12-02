//! Plain components. Every unit, tile and town carries all of its own state, so
//! each one can be spawned and tested alone in a bare `World`.

use bevy::ecs::prelude::*;

use super::tier::Tier;
use crate::hex::Hex;
use crate::mapgen::Terrain;

/// Player is faction 0; the two rivals are 1 and 2.
pub const FACTIONS: u8 = 3;

/// Units cut off from their base turn into bandits under this side number.
/// Bandits are not a faction: they have no towns and take no turn of their own.
pub const BANDITS: u8 = 3;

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
