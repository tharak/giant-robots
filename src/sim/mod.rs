//! Headless tactics simulation on the ECS. No rendering or input: the game
//! sends [`Command`]s and reads [`EventLog`]; the AI sends the same commands.

pub mod ai;
pub mod combat;
pub mod components;
pub mod parts;
pub mod pilot;
pub mod rng;
pub mod scenario;

use std::collections::HashMap;

use bevy::ecs::prelude::*;
use bevy::ecs::schedule::ScheduleLabel;

pub use components::*;
pub use parts::CATALOG;
pub use parts::PRESETS;
pub use parts::{BASE_AP, BASE_MOVE};
pub use parts::{Body, Condition, Item, Kind, Loadout, LoadoutError, PRESET_BUDGET, PartState, Slot, Weapon};
pub use pilot::{Pilot, Style, generate as generate_pilot};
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
    TurnEnded { side: u8, round: u32 },
}

/// Everything a player or the AI can ask a unit to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Command {
    Move { robot: Entity, to: Hex },
    Attack { attacker: Entity, target: Entity, arm: Slot, aim: Option<Slot> },
    OpenCockpit(Entity),
    CloseCockpit(Entity),
    StandUp(Entity),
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
    NotEnoughMp,
    NoPath,
    Prone,
    NotProne,
    CannotStandUp,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Ongoing,
    Won(u8),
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
/// units. Callers spawn robots on top with [`scenario::spawn_robot`].
pub fn open_world(tiles: &[Tile], seed: u32) -> World {
    let mut world = World::new();
    world.insert_resource(Rng::seeded(seed.wrapping_mul(2_654_435_761).wrapping_add(1)));
    world.insert_resource(Turn { side: 0, round: 1 });
    world.insert_resource(EventLog::default());
    let mut index = HashMap::with_capacity(tiles.len());
    for tile in tiles {
        let e = world.spawn((HexPos(tile.hex), TileTerrain(tile.terrain), TileBiome(tile.biome))).id();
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
        Command::EndTurn => end_turn(world),
    };
    combat::log(world, events);
    world.run_schedule(Refresh);
    Ok(())
}

/// Starts a side's turn: each standing robot gets its action and movement
/// points back. The other side's robots spend nothing.
pub fn begin_turn(world: &mut World) {
    world.run_schedule(Refresh);
    let side = world.resource::<Turn>().side;
    let mut q = world.query::<(Entity, &Side, &Status, &Capabilities)>();
    let plan: Vec<(Entity, u8, bool, Capabilities)> =
        q.iter(world).map(|(e, s, st, c)| (e, s.0, st.alive, *c)).collect();
    for (robot, owner, alive, caps) in plan {
        let energy = if owner == side && alive {
            Energy { ap: caps.ap, mp: caps.move_points, moved: false }
        } else {
            Energy::default()
        };
        world.entity_mut(robot).insert(energy);
    }
}

fn end_turn(world: &mut World) -> Vec<Event> {
    let turn = *world.resource::<Turn>();
    let next = (turn.side + 1) % 2;
    let round = if next == 0 { turn.round + 1 } else { turn.round };
    world.insert_resource(Turn { side: next, round });
    begin_turn(world);
    vec![Event::TurnEnded { side: turn.side, round: turn.round }]
}

/// Fighting robots per side are those that are alive and piloted.
pub fn outcome(world: &mut World) -> Outcome {
    let mut fighters = [0usize; 2];
    let mut q = world.query::<(Entity, &Side)>();
    let robots: Vec<(Entity, u8)> = q.iter(world).map(|(e, s)| (e, s.0)).collect();
    for (robot, side) in robots {
        if combat::is_fighter(world, robot) {
            fighters[side as usize] += 1;
        }
    }
    match (fighters[0], fighters[1]) {
        (0, 0) => Outcome::Draw,
        (0, _) => Outcome::Won(1),
        (_, 0) => Outcome::Won(0),
        _ if world.resource::<Turn>().round > MAX_ROUNDS => Outcome::Draw,
        _ => Outcome::Ongoing,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Report {
    pub outcome: Outcome,
    pub rounds: u32,
    pub robots_destroyed: usize,
    pub pilots_killed: usize,
}

/// Plays the battle to the end with the AI on both sides.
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
    Report {
        outcome,
        rounds: world.resource::<Turn>().round,
        robots_destroyed: log.iter().filter(|e| matches!(e, Event::RobotDestroyed { .. })).count(),
        pilots_killed: log.iter().filter(|e| matches!(e, Event::PilotKilled { .. })).count(),
    }
}

#[cfg(test)]
mod tests;
