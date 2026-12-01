//! Headless tactics and territory simulation on the ECS. No rendering or input:
//! the game sends [`Command`]s and reads [`EventLog`]; the AI sends the same
//! commands.

pub mod ai;
pub mod bandits;
pub mod combat;
pub mod components;
pub mod economy;
pub mod formation;
pub mod parts;
pub mod pilot;
pub mod politics;
pub mod rng;
pub mod scenario;
pub mod territory;

use std::collections::HashMap;

use bevy::ecs::prelude::*;
use bevy::ecs::schedule::ScheduleLabel;

pub use components::*;
pub use parts::{BASE_AP, BASE_MOVE, Body, CASTLE_PRICE, Condition, Item, Kind, Loadout, LoadoutError, PRESET_BUDGET, PRESET_PRICE, PRESET_UPKEEP, PRESETS, PartState, Slot, Weapon};
pub use pilot::{Pilot, Style};
pub use rng::Rng;

use crate::hex::Hex;
use crate::mapgen::Tile;

pub const MAX_ROUNDS: u32 = 40;

#[derive(Resource, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Turn {
    pub side: u8,
    pub round: u32,
}

#[derive(Resource, Default, Debug)]
pub struct EventLog(pub Vec<Event>);

#[derive(Resource, Default)]
pub struct TileIndex(pub HashMap<Hex, Entity>);

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Event {
    Moved { robot: Entity, to: Hex },
    Shot { attacker: Entity, target: Entity, arm: Slot, hit: bool, slot: Option<Slot>, damage: i32 },
    PartDestroyed { robot: Entity, slot: Slot },
    Knockdown { robot: Entity },
    StoodUp { robot: Entity },
    CockpitOpened { robot: Entity },
    CockpitClosed { robot: Entity },
    RobotDestroyed { robot: Entity },
    PilotKilled { pilot: Entity },
    PilotEjected { pilot: Entity },
    Captured { robot: Entity, hex: Hex, from: Option<u8> },
    TownCaptured { hex: Hex },
    Looted { hex: Hex },
    Turned { robot: Entity },
    BanditSpawned { hex: Hex },
    Bought { robot: Entity },
    CastleBuilt { hex: Hex },
    Income { faction: u8, coins: i32 },
    TurnEnded { side: u8, round: u32 },
}

/// Everything a player or the AI can ask a unit or faction to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Command {
    Move { robot: Entity, to: Hex },
    Attack { attacker: Entity, target: Entity, arm: Slot, aim: Option<Slot> },
    OpenCockpit(Entity),
    CloseCockpit(Entity),
    StandUp(Entity),
    /// Buy a robot of `preset` at the town on `town`.
    Buy { town: Hex, preset: usize },
    /// Raise a castle on one of your tiles.
    BuildCastle { at: Hex },
    EndTurn,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CommandError {
    NoSuchUnit,
    Wrecked,
    NoPilot,
    NotYourTurn,
    NoTarget,
    NoWeapon,
    WeaponBroken,
    OutOfRange,
    OutOfSight,
    NotEnoughAp { need: i32, have: i32 },
    NoPath,
    Prone,
    NotProne,
    CannotStandUp,
    /// The target ground is too well defended for this unit.
    Protected,
    NotOwned,
    NoTown,
    /// Not enough coins.
    Cannot { need: i32, have: i32 },
    Occupied,
    NoRoom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Ongoing,
    /// The faction with this number has won.
    Won(u8),
    /// The player has lost every town.
    Lost,
    Draw,
}

#[derive(ScheduleLabel, Debug, Clone, PartialEq, Eq, Hash)]
pub struct Refresh;

/// Systems that keep derived state in step after every command.
pub fn build_schedule() -> Schedule {
    let mut schedule = Schedule::new(Refresh);
    schedule.add_systems(combat::derive_capabilities);
    schedule
}

/// A world with the map's tiles and the resources every system needs, but no
/// units or owners. Callers place factions and units on top.
pub fn open_world(tiles: &[Tile], seed: u32) -> World {
    let mut world = World::new();
    world.insert_resource(Rng::seeded(seed.wrapping_mul(2_654_435_761).wrapping_add(1)));
    world.insert_resource(Turn { side: 0, round: 1 });
    world.insert_resource(EventLog::default());
    world.insert_resource(politics::Attitudes::default());
    let mut index = HashMap::with_capacity(tiles.len());
    for tile in tiles {
        let e = world
            .spawn((HexPos(tile.hex), TileTerrain(tile.terrain), TileBiome(tile.biome), Owner::default(), Looted::default()))
            .id();
        index.insert(tile.hex, e);
    }
    world.insert_resource(TileIndex(index));
    world.add_schedule(build_schedule());
    world
}

/// Applies one command. Rules are checked before anything changes, so an
/// `Err` leaves the world as it was.
pub fn apply_command(world: &mut World, cmd: Command) -> Result<(), CommandError> {
    let events = match cmd {
        Command::Move { robot, to } => combat::move_robot(world, robot, to)?,
        Command::Attack { attacker, target, arm, aim } => combat::attack(world, attacker, target, arm, aim)?,
        Command::OpenCockpit(robot) => combat::set_cockpit(world, robot, true)?,
        Command::CloseCockpit(robot) => combat::set_cockpit(world, robot, false)?,
        Command::StandUp(robot) => combat::stand_up(world, robot)?,
        Command::Buy { town, preset } => economy::buy(world, town, preset)?,
        Command::BuildCastle { at } => economy::build_castle(world, at)?,
        Command::EndTurn => end_turn(world),
    };
    combat::log(world, events);
    territory::dissolve_orphans(world);
    world.run_schedule(Refresh);
    Ok(())
}

/// Starts a faction's turn: its economy runs, then its robots get their action
/// and movement points back. Other factions' robots spend nothing.
pub fn begin_turn(world: &mut World) -> Vec<Event> {
    let side = world.resource::<Turn>().side;
    let events = economy::begin_faction(world, side);
    world.run_schedule(Refresh);
    let mut q = world.query::<(Entity, &Side, &Status, &Capabilities)>();
    let plan: Vec<(Entity, u8, bool, Capabilities)> = q.iter(world).map(|(e, s, st, c)| (e, s.0, st.alive, *c)).collect();
    for (robot, owner, alive, caps) in plan {
        let energy = if owner == side && alive {
            Energy { ap: caps.ap, mp: caps.move_points, moved: false }
        } else {
            Energy::default()
        };
        world.entity_mut(robot).insert(energy);
    }
    events
}

fn end_turn(world: &mut World) -> Vec<Event> {
    let turn = *world.resource::<Turn>();
    let mut events = vec![Event::TurnEnded { side: turn.side, round: turn.round }];
    let next = (turn.side + 1) % FACTIONS;
    if next == 0 {
        // Bandits move once all factions have played; then opinions settle.
        events.extend(bandits::run_phase(world));
        let biggest = largest_faction(world);
        if let Some(mut attitudes) = world.get_resource_mut::<politics::Attitudes>() {
            attitudes.drift();
            if let Some(f) = biggest {
                attitudes.bully(f);
            }
        }
    }
    let round = if next == 0 { turn.round + 1 } else { turn.round };
    world.insert_resource(Turn { side: next, round });
    events.extend(begin_turn(world));
    events
}

/// The faction holding the most tiles, if it is alone at the top.
fn largest_faction(world: &mut World) -> Option<u8> {
    let mut counts = [0usize; FACTIONS as usize];
    let mut q = world.query::<&Owner>();
    for owner in q.iter(world) {
        if let Some(f) = owner.0 {
            counts[f as usize] += 1;
        }
    }
    let max = *counts.iter().max()?;
    if max == 0 || counts.iter().filter(|c| **c == max).count() > 1 {
        return None;
    }
    counts.iter().position(|c| *c == max).map(|f| f as u8)
}

/// Who has won. The player wins by taking every rival town, and loses by losing
/// all of theirs; past the round limit it is a draw.
pub fn outcome(world: &mut World) -> Outcome {
    let towns = territory::towns_per_faction(world);
    let round = world.resource::<Turn>().round;
    if towns[0] == 0 {
        Outcome::Lost
    } else if towns[1] == 0 && towns[2] == 0 {
        Outcome::Won(0)
    } else if round > MAX_ROUNDS {
        Outcome::Draw
    } else {
        Outcome::Ongoing
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Report {
    pub outcome: Outcome,
    pub rounds: u32,
    pub robots_destroyed: usize,
    pub pilots_killed: usize,
    pub captures: usize,
    pub bandits_made: usize,
}

/// Plays the battle to the end with the AI on every faction.
pub fn play_out(world: &mut World) -> Report {
    loop {
        match outcome(world) {
            Outcome::Ongoing => {}
            outcome => return report(world, outcome),
        }
        let side = world.resource::<Turn>().side;
        for _ in 0..64 {
            let Some(cmd) = ai::next_command(world, side) else { break };
            apply_command(world, cmd).expect("the AI only issues legal commands");
        }
        apply_command(world, Command::EndTurn).expect("ending a turn is always legal");
    }
}

fn report(world: &World, outcome: Outcome) -> Report {
    let log = &world.resource::<EventLog>().0;
    let count = |f: fn(&Event) -> bool| log.iter().filter(|e| f(e)).count();
    Report {
        outcome,
        rounds: world.resource::<Turn>().round,
        robots_destroyed: count(|e| matches!(e, Event::RobotDestroyed { .. })),
        pilots_killed: count(|e| matches!(e, Event::PilotKilled { .. })),
        captures: count(|e| matches!(e, Event::Captured { .. })),
        bandits_made: count(|e| matches!(e, Event::Turned { .. })),
    }
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod territory_tests;
