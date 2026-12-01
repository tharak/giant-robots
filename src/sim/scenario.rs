//! Starting positions: three factions, each holding a home region with a town,
//! and neutral ground with bandit camps and an abandoned town to take.

use bevy::ecs::prelude::*;

use super::components::*;
use super::parts::{Body, Loadout, PRESETS};
use super::pilot::{self, Pilot};
use super::rng::Rng;
use super::{begin_turn, open_world, territory};
use crate::hex::Hex;
use crate::mapgen::{self, Terrain};

pub const COLS: i32 = 24;
pub const ROWS: i32 = 16;
/// Robots each faction starts with.
pub const SQUAD_SIZE: usize = 2;
/// Coins in a home town when the battle starts.
pub const START_COINS: i32 = 20;

pub struct RobotSpec {
    pub callsign: String,
    /// Index into `PRESETS`.
    pub build: usize,
    pub loadout: Loadout,
    /// `None` for bandits, who have no pilot.
    pub pilot: Option<Pilot>,
}

/// A squad of `SQUAD_SIZE` robots. `preset` fixes every robot's build; `None`
/// picks a random preset per robot.
pub fn squad(rng: &mut Rng, faction: u8, preset: Option<usize>) -> Vec<RobotSpec> {
    (0..SQUAD_SIZE)
        .map(|i| {
            let build = preset.unwrap_or_else(|| rng.range(0, PRESETS.len() as i32) as usize);
            let (name, ids) = PRESETS[build];
            let loadout = Loadout::from_ids(ids).expect("presets are valid");
            let pilot = pilot::generate(rng, faction as usize * SQUAD_SIZE + i);
            RobotSpec { callsign: format!("{name} {}", i + 1), build, loadout, pilot: Some(pilot) }
        })
        .collect()
}

/// A bandit's body: the first preset, with no pilot.
pub fn bandit_spec(_world: &World) -> RobotSpec {
    let (_, ids) = PRESETS[0];
    RobotSpec { callsign: "Bandit".into(), build: 0, loadout: Loadout::from_ids(ids).expect("presets are valid"), pilot: None }
}

/// A fresh skirmish world for `seed`, with random squads.
pub fn skirmish(seed: u32) -> World {
    skirmish_with(seed, None)
}

/// Like [`skirmish`], but the player's squad (faction 0) uses `player_preset`.
pub fn skirmish_with(seed: u32, player_preset: Option<usize>) -> World {
    let map = mapgen::generate(seed, COLS, ROWS);
    let mut world = open_world(&map.tiles, seed);
    let homes = territory::home_regions(&map);
    let mut rng = Rng::seeded(seed ^ 0x51ED_2701);

    let mut taken: Vec<Hex> = Vec::new();
    for (faction, region) in homes.iter().enumerate() {
        let f = faction as u8;
        for t in map.tiles.iter().filter(|t| t.region == *region && t.terrain != Terrain::Water) {
            territory::set_owner(&mut world, t.hex, Some(f));
        }
        let town = territory::region_centre_hex(&map, *region);
        let tile = territory::tile_entity(&world, town).expect("town tile");
        world.entity_mut(tile).insert(Town { coins: START_COINS });
        taken.push(town);

        let preset = if f == 0 { player_preset } else { None };
        let specs = squad(&mut rng, f, preset);
        let spots = unit_spots(&mut world, town, f, specs.len());
        for (spec, hex) in specs.into_iter().zip(spots) {
            spawn_robot(&mut world, f, hex, spec);
        }
    }

    // Neutral ground: two bandit camps and an abandoned town to capture.
    let mut neutral: Vec<Hex> = map
        .tiles
        .iter()
        .filter(|t| t.terrain != Terrain::Water && territory::owner_at(&world, t.hex).is_none())
        .filter(|t| taken.iter().all(|h| h.distance(t.hex) >= 6))
        .map(|t| t.hex)
        .collect();
    neutral.sort();
    for _ in 0..2 {
        if neutral.is_empty() {
            break;
        }
        let i = rng.range(0, neutral.len() as i32) as usize;
        let camp = neutral.remove(i);
        let tile = territory::tile_entity(&world, camp).expect("camp tile");
        world.entity_mut(tile).insert(BanditCamp { coins: 0 });
    }
    if !neutral.is_empty() {
        let i = rng.range(0, neutral.len() as i32) as usize;
        let tile = territory::tile_entity(&world, neutral[i]).expect("town tile");
        world.entity_mut(tile).insert(Town { coins: 0 });
    }

    begin_turn(&mut world);
    world
}

/// Free land hexes near a home town, closest first, for its first units.
fn unit_spots(world: &mut World, town: Hex, faction: u8, count: usize) -> Vec<Hex> {
    let mut spots: Vec<Hex> = town
        .within(2)
        .into_iter()
        .filter(|h| *h != town)
        .filter(|h| territory::owner_at(world, *h) == Some(faction))
        .filter(|h| world.resource::<super::TileIndex>().0.get(h).is_some())
        .filter(|h| super::combat::terrain_at(world, *h).and_then(|t| t.move_cost()).is_some())
        .collect();
    spots.sort_by_key(|h| (h.distance(town), *h));
    spots.truncate(count);
    assert!(spots.len() == count, "home region too small for its squad");
    spots
}

/// Spawns a robot with everything it needs to act: body, loadout, status,
/// build, optional pilot, and its own energy. It works on its own in a bare world.
pub fn spawn_robot(world: &mut World, side: u8, hex: Hex, spec: RobotSpec) -> Entity {
    let pilot = spec.pilot.map(|p| world.spawn(p).id());
    let body = Body::from_loadout(&spec.loadout);
    world
        .spawn((
            Side(side),
            HexPos(hex),
            Callsign(spec.callsign),
            CHASSIS,
            Build(spec.build),
            spec.loadout,
            body,
            Status { alive: true, prone: false, cockpit_open: false },
            Capabilities::default(),
            Energy::default(),
            PilotedBy(pilot),
        ))
        .id()
}
