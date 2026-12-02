//! Words on screen: the header, the side panel, and the event log. Pure
//! formatting over sim state.

use bevy::ecs::prelude::*;

use super::Session;
use crate::hex::Hex;
use crate::sim::rules::{self, snapshot};
use crate::sim::{CommandError, Event, EventLog, FACTIONS, RebelBase, RebelCause, Tier, TileTerrain, Turn, relations, territory};

pub fn explain(e: CommandError) -> String {
    match e {
        CommandError::NoSuchUnit => "that unit is gone".into(),
        CommandError::NotYourTurn => "not your turn".into(),
        CommandError::Acted => "that unit has already acted this turn".into(),
        CommandError::NoMove => "it's already there".into(),
        CommandError::Water => "units can't enter water, forest or swamp".into(),
        CommandError::NotInProvince => "that unit isn't inside a province".into(),
        CommandError::OtherProvince => "units can only move inside their own province".into(),
        CommandError::TooFar => "that tile doesn't touch your province".into(),
        CommandError::Protected => "a stronger unit or town protects that tile".into(),
        CommandError::Blocked => "that tile is held by a unit that can't merge with yours".into(),
        CommandError::NoTown => "no town there".into(),
        CommandError::NoProvince => "that town has no province".into(),
        CommandError::NotOwned => "that tile isn't yours".into(),
        CommandError::Cannot { need, have } => format!("needs {need} coins, has {have}"),
        CommandError::Occupied => "that spot is taken or outside the province".into(),
        CommandError::Fixed => "towers stay where they are".into(),
    }
}

fn terrain_name(world: &World, hex: Hex) -> &'static str {
    territory::tile_entity(world, hex).and_then(|e| world.get::<TileTerrain>(e)).map_or("unknown", |t| t.0.name())
}

/// One line about the hex under the cursor.
fn tile_line(world: &World, hex: Hex) -> String {
    let owner = match territory::owner_at(world, hex) {
        Some(0) => "yours".to_string(),
        Some(f) => format!("faction {f}"),
        None => "neutral".to_string(),
    };
    let town = if territory::is_town(world, hex) { ", town" } else { "" };
    let base = match territory::tile_entity(world, hex).and_then(|e| world.get::<RebelBase>(e)) {
        Some(b) => format!(", rebel base with {} coins", b.coins),
        None => String::new(),
    };
    format!("Hex {},{}: {}{town}{base}, {owner}", hex.q, hex.r, terrain_name(world, hex))
}

/// Your money across all provinces.
pub struct Finance {
    pub coins: i32,
    pub upkeep: i32,
    /// Coins left after upkeep is paid, next turn.
    pub next: i32,
    /// Provinces that can't pay their upkeep.
    pub short: usize,
}

pub fn finance(world: &mut World) -> Finance {
    let mut f = Finance { coins: 0, upkeep: 0, next: 0, short: 0 };
    let mut income = 0;
    for p in territory::provinces(world, 0) {
        let held = territory::coins_in(world, &p.towns);
        let units: i32 = snapshot(world)
            .iter()
            .filter(|u| u.side == 0 && p.tiles.binary_search(&u.hex).is_ok())
            .map(|u| u.tier.upkeep())
            .sum();
        let earn = p.tiles.len() as i32;
        f.coins += held;
        income += earn;
        f.upkeep += units;
        if held + earn - units < 0 {
            f.short += 1;
        }
    }
    f.next = f.coins + income - f.upkeep;
    f
}

pub fn header(s: &mut Session) -> String {
    let turn = s.world.resource::<Turn>();
    let whose = match (s.outcome, turn.side) {
        (crate::sim::Outcome::Ongoing, 0) => "Your turn".to_string(),
        (crate::sim::Outcome::Ongoing, side) => format!("Faction {side} is playing"),
        (o, _) => super::outcome_label(o).to_string(),
    };
    let controls = "Unit: click it, then a lit hex to move, merge or conquer (any other click deselects)\nBuy: press 1 Villager, 2 Pikeman, 3 Knight, 4 Hero or 5 Tower, then click a free tile to place it\nE end turn  Esc clear  right click: undo  Replay  scroll/+/- zoom";
    format!("Round {} | {whose}\n{controls}", turn.round)
}

/// Side panel: the hovered tile, then the selected unit, the town, or the overview.
/// The weakest of your ready units that can move, merge or conquer onto `hex` this turn.
fn weakest_taker(world: &mut World, hex: Hex) -> String {
    let mut best: Option<(i32, Tier, Entity)> = None;
    for u in snapshot(world).into_iter().filter(|u| u.side == 0 && !u.acted) {
        if super::battle::reach_targets(world, u.entity).contains(&hex) {
            let key = (u.tier.strength(), u.tier, u.entity);
            if best.is_none_or(|b| (b.0, b.1) > (key.0, key.1)) {
                best = Some(key);
            }
        }
    }
    match best {
        Some((_, tier, _)) => format!("Weakest unit that can take it: {}", tier.name()),
        None => "No unit of yours can take it this turn".into(),
    }
}

/// The buy list, shown at the bottom of the map.
pub fn buy_list(s: &mut Session) -> String {
    let placing = s.placing;
    let world = &mut s.world;
    let mut lines = Vec::new();
    lines.push("Buy (press a number, then click a free tile):".into());
    let affordable = super::battle::best_treasury(world);
    for (i, tier) in Tier::ALL.iter().enumerate() {
        let note = if affordable < tier.price() { "  (not enough coins)" } else { "" };
        let mark = if placing == Some(*tier) { ">" } else { " " };
        lines.push(format!("{mark}{} {}: {} coins, upkeep {}/turn{note}", i + 1, tier.name(), tier.price(), tier.upkeep()));
    }
    lines.join("\n")
}

pub fn panel(s: &mut Session) -> String {
    let (selected, town, message) = (s.selected, s.town, s.message.clone());
    let hover = s.hover;
    let history = s.history.clone();
    let world = &mut s.world;
    let mut lines = Vec::new();
    if let Some(h) = hover {
        lines.push(tile_line(world, h));
        lines.push(weakest_taker(world, h));
        lines.push(String::new());
    }

    if let Some(sel) = selected {
        if let Some(u) = snapshot(world).into_iter().find(|u| u.entity == sel) {
            lines.push(format!("{} (yours)", u.tier.name()));
            lines.push(format!("Strength {}  Upkeep {}/turn", u.tier.strength(), u.tier.upkeep()));
            if u.tier.is_fixed() {
                lines.push("Fixed: it defends the tiles beside it".into());
            } else {
                lines.push(if u.acted { "Done for this turn".into() } else { "Ready to act".into() });
            }
            if let Some(p) = territory::province_of(world, u.hex) {
                lines.push(String::new());
                province_lines(world, &p, &mut lines);
            } else {
                lines.push("Cut off from its base: it turns rebel at the start of your next turn.".into());
            }
        }
    } else if let Some(t) = town {
        lines.push("Town".into());
        if let Some(p) = territory::province_of(world, t) {
            province_lines(world, &p, &mut lines);
        }
    } else {
        let mine = snapshot(world).into_iter().filter(|u| u.side == 0).count();
        let towns = territory::towns_per_faction(world)[0];
        lines.push("Your squad".into());
        lines.push(format!("{mine} units, {towns} towns"));
        lines.push("Regard for you (starts at 100):".into());
        for f in 1..FACTIONS {
            lines.push(format!("  Faction {f}: {}", relations::regard(world, f, 0)));
        }
        lines.push(String::new());
        lines.push("Click one of your units or towns.".into());
    }

    // The record of your actions, newest last.
    let record: Vec<&str> = history.iter().filter(|r| r.side == 0).rev().take(8).map(|r| r.text.as_str()).collect();
    if !record.is_empty() {
        lines.push(String::new());
        lines.push("Your actions (newest first):".into());
        for text in record {
            lines.push(format!(" {text}"));
        }
    }

    if !message.is_empty() {
        lines.push(String::new());
        lines.push(message);
    }
    lines.join("\n")
}

fn province_lines(world: &mut World, p: &territory::Province, lines: &mut Vec<String>) {
    let coins = territory::coins_in(world, &p.towns);
    let units: Vec<rules::UnitInfo> = snapshot(world).into_iter().filter(|u| u.side == p.owner && p.tiles.binary_search(&u.hex).is_ok()).collect();
    let upkeep: i32 = units.iter().map(|u| u.tier.upkeep()).sum();
    lines.push(format!("Province: {} tiles, {} towns, {} units", p.tiles.len(), p.towns.len(), units.len()));
    lines.push(format!("Income {} / upkeep {} per turn", p.tiles.len(), upkeep));
    lines.push(format!("Treasury {coins} coins"));
}

/// The events of one command, as one line for the record.
pub fn describe(events: &[Event]) -> String {
    events.iter().map(event_line).collect::<Vec<_>>().join("; ")
}

fn event_line(e: &Event) -> String {
    match e {
        Event::Moved { to, .. } => format!("A unit moves to {},{}", to.q, to.r),
        Event::Merged { hex, tier } => format!("Units merge into a {} at {},{}", tier.name(), hex.q, hex.r),
        Event::Conquered { hex, from } => format!(
            "A tile falls at {},{} ({})",
            hex.q,
            hex.r,
            from.map_or("neutral".to_string(), |f| format!("faction {f}"))
        ),
        Event::TownCaptured { hex } => format!("A town falls at {},{}", hex.q, hex.r),
        Event::Defeated { hex } => format!("A unit is defeated at {},{}", hex.q, hex.r),
        Event::Bought { hex, tier } => format!("A {} is bought at {},{}", tier.name(), hex.q, hex.r),
        Event::Robbed { hex } => format!("Rebels rob the province at {},{}", hex.q, hex.r),
        Event::Rebelled { hex, cause } => {
            let why = match cause {
                RebelCause::CutOff => "it is cut off from its town",
                RebelCause::Unpaid => "its province can't pay its upkeep",
            };
            format!("A unit turns rebel at {},{}: {why}", hex.q, hex.r)
        }
        Event::RebelBaseFounded { hex } => format!("Rebels found a base at {},{}", hex.q, hex.r),
        Event::RebelSpawned { hex } => format!("A rebel base spawns a rebel at {},{}", hex.q, hex.r),
        Event::Income { faction, coins } => format!("Faction {faction} earns {coins} coins"),
        Event::TurnEnded { side, round } => format!("-- side {} ends turn {round} --", if *side == 0 { "you".to_string() } else { side.to_string() }),
    }
}

/// The most recent events, newest last.
pub fn log(world: &World) -> String {
    let events = &world.resource::<EventLog>().0;
    let start = events.len().saturating_sub(8);
    let lines: Vec<String> = events[start..].iter().map(event_line).collect();
    if lines.is_empty() { "The game begins.".into() } else { lines.join("\n") }
}

