//! The rival faction. Each step it buys a unit when it can keep its income
//! ahead of upkeep, or makes the best conquest open to an unused unit. It plays
//! nothing else yet.

use bevy::ecs::prelude::*;

use super::components::*;
use super::rules::{self, UnitInfo, snapshot};
use super::territory;
use super::tier::Tier;
use super::Command;
use crate::hex::Hex;

/// Units a faction may field at once.
const MAX_UNITS: usize = 8;

/// The next useful command for `side`, or `None` when it has nothing more to do.
pub fn next_command(world: &mut World, side: u8) -> Option<Command> {
    if let Some(c) = buy_if_able(world, side) {
        return Some(c);
    }
    let mut units: Vec<UnitInfo> = snapshot(world).into_iter().filter(|u| u.side == side && !u.acted && !u.tier.is_fixed()).collect();
    units.sort_by_key(|u| u.entity);
    for u in units {
        if let Some(to) = best_conquest(world, u) {
            return Some(Command::Move { unit: u.entity, to });
        }
    }
    None
}

/// The best tile this unit may take: towns first, then rivals, then neutral ground.
fn best_conquest(world: &mut World, u: UnitInfo) -> Option<Hex> {
    let province = territory::province_of(world, u.hex)?;
    let mut candidates: Vec<Hex> = province
        .tiles
        .iter()
        .flat_map(|t| t.neighbors())
        .filter(|h| territory::owner_at(world, *h) != Some(u.side) && territory::is_land(world, *h))
        .collect();
    candidates.sort();
    candidates.dedup();
    let mut best: Option<(i32, Hex)> = None;
    for h in candidates {
        if rules::can_conquer(world, u.entity, h).is_err() {
            continue;
        }
        let score = if territory::is_town(world, h) {
            30
        } else if territory::owner_at(world, h).is_some() {
            10
        } else {
            5
        };
        if best.is_none_or(|(s, _)| score > s) {
            best = Some((score, h));
        }
    }
    best.map(|(_, h)| h)
}

fn buy_if_able(world: &mut World, side: u8) -> Option<Command> {
    let all: Vec<UnitInfo> = snapshot(world);
    if all.iter().filter(|u| u.side == side).count() >= MAX_UNITS {
        return None;
    }
    let mut towns: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Town)>();
        q.iter(world).map(|(p, _)| p.0).collect()
    };
    towns.retain(|h| territory::owner_at(world, *h) == Some(side));
    towns.sort();
    for town in towns {
        let Some(province) = territory::province_of(world, town) else { continue };
        let income = province.tiles.len() as i32;
        let upkeep: i32 = all
            .iter()
            .filter(|u| u.side == side && province.tiles.binary_search(&u.hex).is_ok())
            .map(|u| u.tier.upkeep())
            .sum();
        let treasury = territory::coins_in(world, &province.towns);
        for tier in [Tier::Pikeman, Tier::Villager] {
            if treasury < tier.price() || income - upkeep - tier.upkeep() < 0 {
                continue;
            }
            if let Some(at) = free_tile(world, &province, &all) {
                return Some(Command::Buy { town, tier, at });
            }
        }
    }
    None
}

/// A free land tile in the province, nearest the town first.
fn free_tile(world: &mut World, province: &territory::Province, units: &[UnitInfo]) -> Option<Hex> {
    let town = province.towns[0];
    let mut tiles = province.tiles.clone();
    tiles.sort_by_key(|h| (h.distance(town), *h));
    tiles.into_iter().find(|h| {
        *h != town && !territory::is_town(world, *h) && territory::is_land(world, *h) && !units.iter().any(|u| u.hex == *h)
    })
}
