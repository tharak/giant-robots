//! Plain components. Every robot carries all of its own state, so one robot
//! entity can be spawned and stepped on its own.

use bevy::ecs::prelude::*;

use super::parts::{BASE_AP, BASE_MOVE};

/// Faction 0 is the player; 1 and 2 are rivals. Units of [`BANDITS`] belong to no faction.
use crate::hex::Hex;
use crate::mapgen::Terrain;
use crate::voronoi::biomes::Biome;

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Side(pub u8);

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct HexPos(pub Hex);

#[derive(Component, Clone, Debug, PartialEq, Eq)]
pub struct Callsign(pub String);

/// The base robot every player starts from. Identical for all robots.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Chassis {
    pub move_base: i32,
    pub ap_base: i32,
}

pub const CHASSIS: Chassis = Chassis { move_base: BASE_MOVE, ap_base: BASE_AP };

/// Flags that change what the robot can do.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Status {
    /// The torso is intact. Once the torso is gone the robot is wreckage.
    pub alive: bool,
    /// On the ground. Set when a leg is lost; cleared by standing up.
    pub prone: bool,
    /// The hatch is open. With the head gone, this is the only way to see.
    pub cockpit_open: bool,
}

/// Abilities derived from the body and loadout. Refreshed by the schedule.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Capabilities {
    pub move_points: i32,
    pub ap: i32,
    /// Furthest hex the robot can target. Zero means blind.
    pub sight: i32,
}

/// Points spent this turn.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Energy {
    pub ap: i32,
    pub mp: i32,
    pub moved: bool,
}

/// The pilot in this robot, if any. A pilot who died or ejected leaves the
/// robot a derelict.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct PilotedBy(pub Option<Entity>);

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct TileTerrain(pub Terrain);

#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct TileBiome(pub Biome);

pub const FACTIONS: u8 = 3;
pub const BANDITS: u8 = 3;

/// Who holds a tile. `None` is neutral. Lives on every tile entity.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Owner(pub Option<u8>);

/// A town: a building that holds its province's coins and is needed for the
/// province to exist. Losing every town of a faction eliminates it.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Town {
    pub coins: i32,
}

/// A castle: a building that defends its tile and adds upkeep.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Castle;

/// A bandit camp. Looted coins gather here until they spawn a new bandit.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct BanditCamp {
    pub coins: i32,
}

/// Set when bandits took this tile's income this turn.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Looted(pub bool);

/// Index into `PRESETS`: which build a robot was bought as.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Build(pub usize);
