//! Starting positions: a skirmish between two squads on a generated map.

use bevy::ecs::prelude::*;

use super::components::*;
use super::parts::{Body, Loadout, PRESETS};
use super::pilot::{self, Pilot};
use super::rng::Rng;
use super::{begin_turn, open_world};
use crate::hex::Hex;
use crate::mapgen::{self, MapData};

pub const COLS: i32 = 24;
pub const ROWS: i32 = 16;
pub const SQUAD_SIZE: usize = 3;

pub struct RobotSpec {
    pub callsign: String,
    pub loadout: Loadout,
    pub pilot: Pilot,
}

/// A squad of `SQUAD_SIZE` robots. `preset` fixes every robot's build; `None`
/// picks a random preset per robot.
pub fn squad(rng: &mut Rng, side: u8, preset: Option<usize>) -> Vec<RobotSpec> {
    (0..SQUAD_SIZE)
        .map(|i| {
            let pick = preset.unwrap_or_else(|| rng.range(0, PRESETS.len() as i32) as usize);
            let (name, ids) = PRESETS[pick];
            let loadout = Loadout::from_ids(ids).expect("presets are valid");
            let pilot = pilot::generate(rng, side as usize * SQUAD_SIZE + i);
            RobotSpec { callsign: format!("{name} {}", i + 1), loadout, pilot }
        })
        .collect()
}

/// Land hexes near a side's edge, every other one, so squads start spread out.
fn start_hexes(map: &MapData, side: u8, count: usize) -> Vec<Hex> {
    let mut land: Vec<Hex> = map.land().collect();
    land.sort_by_key(|h| (h.q, h.r));
    let (min_q, max_q) = (land.first().unwrap().q, land.last().unwrap().q);
    let mut zone: Vec<Hex> = if side == 0 {
        land.iter().copied().filter(|h| h.q <= min_q + 3).collect()
    } else {
        land.iter().copied().filter(|h| h.q >= max_q - 3).collect()
    };
    zone.sort_by_key(|h| h.r);
    let spaced: Vec<Hex> = zone.iter().copied().step_by(2).take(count).collect();
    assert!(spaced.len() >= count, "not enough land at the edge for a squad");
    spaced
}

/// A fresh skirmish world for `seed`, with random squads.
pub fn skirmish(seed: u32) -> World {
    skirmish_with(seed, None)
}

/// Like [`skirmish`], but the player's squad (side 0) uses `player_preset`.
pub fn skirmish_with(seed: u32, player_preset: Option<usize>) -> World {
    let map = mapgen::generate(seed, COLS, ROWS);
    let mut world = open_world(&map.tiles, seed);
    let mut rng = Rng::seeded(seed ^ 0x51ED_2701);
    for side in 0..2u8 {
        let preset = if side == 0 { player_preset } else { None };
        let specs = squad(&mut rng, side, preset);
        let hexes = start_hexes(&map, side, specs.len());
        for (spec, hex) in specs.into_iter().zip(hexes) {
            spawn_robot(&mut world, side, hex, spec);
        }
    }
    begin_turn(&mut world);
    world
}

/// Spawns a robot with everything it needs to act: body, loadout, status,
/// pilot, and its own energy. It works on its own in a bare world.
pub fn spawn_robot(world: &mut World, side: u8, hex: Hex, spec: RobotSpec) -> Entity {
    let pilot = world.spawn(spec.pilot).id();
    let body = Body::from_loadout(&spec.loadout);
    world
        .spawn((
            Side(side),
            HexPos(hex),
            Callsign(spec.callsign),
            CHASSIS,
            spec.loadout,
            body,
            Status { alive: true, prone: false, cockpit_open: false },
            Capabilities::default(),
            Energy::default(),
            PilotedBy(Some(pilot)),
        ))
        .id()
}

