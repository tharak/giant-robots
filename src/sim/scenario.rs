//! Starting positions: three factions, each with a home region, a town holding
//! coins, and two villagers. Everything else is neutral.

use bevy::ecs::prelude::*;

use super::components::*;
use super::rules::{self, snapshot};
use super::territory;
use super::tier::Tier;
use super::{begin_turn, open_world};
use crate::hex::Hex;
use crate::mapgen::{self, Terrain};

pub const COLS: i32 = 24;
pub const ROWS: i32 = 16;
/// Villagers each faction starts with.
pub const START_UNITS: usize = 2;
/// Coins in a home town at the start.
pub const START_COINS: i32 = 20;

/// A fresh game for `seed`, with turn 1 of the player begun.
pub fn skirmish(seed: u32) -> World {
    let map = mapgen::generate(seed, COLS, ROWS);
    let mut world = open_world(&map.tiles, seed);
    let homes = territory::home_regions(&map);
    for (faction, region) in homes.iter().enumerate() {
        let f = faction as u8;
        for t in map.tiles.iter().filter(|t| t.region == *region && t.terrain == Terrain::Land) {
            territory::set_owner(&mut world, t.hex, Some(f));
        }
        let town = territory::region_centre_hex(&map, *region);
        let tile = territory::tile_entity(&world, town).expect("town tile");
        world.entity_mut(tile).insert(Town { coins: START_COINS });
        for spot in unit_spots(&mut world, town, f, START_UNITS) {
            rules::spawn_unit(&mut world, f, spot, Tier::Villager, false);
        }
    }
    begin_turn(&mut world);
    world
}

/// Free land hexes near a town, closest first, for a faction's first units.
fn unit_spots(world: &mut World, town: Hex, faction: u8, count: usize) -> Vec<Hex> {
    let taken: Vec<Hex> = snapshot(world).iter().map(|u| u.hex).collect();
    let mut spots: Vec<Hex> = town
        .within(2)
        .into_iter()
        .filter(|h| *h != town && territory::owner_at(world, *h) == Some(faction))
        .filter(|h| territory::is_land(world, *h) && !taken.contains(h))
        .collect();
    spots.sort_by_key(|h| (h.distance(town), *h));
    spots.truncate(count);
    assert!(spots.len() == count, "home region too small for its first units");
    spots
}
