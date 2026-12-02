//! The Konkr-style simulation on the ECS. No rendering or input: the game sends
//! [`Command`]s and reads [`EventLog`]; the rival AI sends the same commands.

pub mod ai;
pub mod components;
pub mod economy;
pub mod rules;
pub mod relations;
pub mod rng;
pub mod scenario;
pub mod territory;
pub mod tier;

use std::collections::HashMap;

use bevy::ecs::prelude::*;

pub use components::*;
pub use tier::Tier;

use crate::hex::Hex;
use crate::mapgen::Tile;

/// Rounds before a game is a draw.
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
    Moved { unit: Entity, to: Hex },
    Merged { hex: Hex, tier: Tier },
    Conquered { hex: Hex, from: Option<u8> },
    TownCaptured { hex: Hex },
    Defeated { hex: Hex },
    Bought { hex: Hex, tier: Tier },
    /// A unit has turned rebel: it was cut off from its town, or its province couldn't pay.
    Rebelled { hex: Hex, cause: RebelCause },
    /// A rebel founded a base on this hex.
    RebelBaseFounded { hex: Hex },
    /// A rebel base spawned a new rebel on this hex.
    RebelSpawned { hex: Hex },
    /// A rebel took a coin from the province it stands on.
    Robbed { hex: Hex },
    Income { faction: u8, coins: i32 },
    TurnEnded { side: u8, round: u32 },
}

/// Why a unit turned rebel.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RebelCause {
    /// Its province has no town left, so it is cut off from its base.
    CutOff,
    /// Its province couldn't pay its upkeep.
    Unpaid,
}

/// Everything a player or the AI can ask a faction to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Command {
    /// Move, merge or conquer with a unit.
    Move { unit: Entity, to: Hex },
    /// Buy a unit of `tier` at the town on `town`, placed on `at`.
    Buy { town: Hex, tier: Tier, at: Hex },
    EndTurn,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CommandError {
    NoSuchUnit,
    NotYourTurn,
    /// The unit has already acted this turn.
    Acted,
    NoMove,
    Water,
    NotInProvince,
    OtherProvince,
    TooFar,
    /// Something protects the tile that this unit can't beat.
    Protected,
    /// The target is taken by a unit of the same faction that can't merge.
    Blocked,
    NoTown,
    NoProvince,
    NotOwned,
    /// Towers are fixed buildings and can't move.
    Fixed,
    Cannot { need: i32, have: i32 },
    Occupied,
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

/// A world with the map's tiles and the resources every system needs. Callers
/// place factions and units on top.
pub fn open_world(tiles: &[Tile], seed: u32) -> World {
    let mut world = World::new();
    world.insert_resource(rng::Rng::seeded(seed.wrapping_mul(2_654_435_761).wrapping_add(1)));
    world.insert_resource(Turn { side: 0, round: 1 });
    world.insert_resource(EventLog::default());
    world.insert_resource(relations::Relations::default());
    let mut index = HashMap::with_capacity(tiles.len());
    for tile in tiles {
        let e = world
            .spawn((HexPos(tile.hex), TileTerrain(tile.terrain), Owner::default()))
            .id();
        index.insert(tile.hex, e);
    }
    world.insert_resource(TileIndex(index));
    world
}

/// Applies one command. Rules are checked before anything changes, so an `Err`
/// leaves the world as it was.
pub fn apply_command(world: &mut World, cmd: Command) -> Result<(), CommandError> {
    let events = match cmd {
        Command::Move { unit, to } => rules::move_unit(world, unit, to)?,
        Command::Buy { town, tier, at } => rules::buy(world, town, tier, at)?,
        Command::EndTurn => end_turn(world),
    };
    world.resource_mut::<EventLog>().0.extend(events);
    territory::dissolve_orphans(world);
    Ok(())
}

/// Starts a faction's turn: its economy runs, and its units can act again.
pub fn begin_turn(world: &mut World) -> Vec<Event> {
    let side = world.resource::<Turn>().side;
    economy::begin_faction(world, side)
}

fn end_turn(world: &mut World) -> Vec<Event> {
    let turn = *world.resource::<Turn>();
    let mut events = vec![Event::TurnEnded { side: turn.side, round: turn.round }];
    let next = (turn.side + 1) % FACTIONS;
    let round = if next == 0 { turn.round + 1 } else { turn.round };
    world.insert_resource(Turn { side: next, round });
    if next == 0 {
        // Rebels act once per round, before the player's economy runs.
        events.extend(economy::rebels_act(world));
    }
    events.extend(begin_turn(world));
    events
}

/// The player wins by taking every rival town, and loses by losing all of theirs.
/// Past the round limit it is a draw.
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
    pub conquests: usize,
    pub rebellions: usize,
}

/// Plays a game to the end with the AI on every faction.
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
        conquests: count(|e| matches!(e, Event::Conquered { .. })),
        rebellions: count(|e| matches!(e, Event::Rebelled { .. })),
    }
}

#[cfg(test)]
mod tests;
