//! The start of a faction's turn. Each province earns a coin per tile and pays
//! the upkeep of its units. If it can't, every unit in it rebels, and so does a
//! unit cut off from its town. Rebels roam to random coin-earning tiles and rob
//! them. A rebel outside any rebel area founds a base, and a base with enough
//! coins spawns another rebel.

use bevy::ecs::prelude::*;

use super::components::*;
use super::rng::Rng;
use super::rules::{self, UnitInfo, snapshot};
use super::territory;
use super::tier::Tier;
use super::{Event, RebelCause};
use crate::hex::{self, Hex};

/// A rebel base holds every hex within this distance: rebels there don't found another.
pub const BASE_AREA: i32 = 2;
/// Coins a rebel base spends to spawn one rebel.
pub const SPAWN_COST: i32 = 3;

/// Income, upkeep and rebellion for `faction`, and fresh actions for its units.
pub fn begin_faction(world: &mut World, faction: u8) -> Vec<Event> {
    territory::dissolve_orphans(world);
    let mut events = Vec::new();

    for u in snapshot(world).into_iter().filter(|u| u.side == faction) {
        if territory::province_of(world, u.hex).is_none() {
            // Cut off from its base: the unit turns rebel.
            make_rebel(world, u.entity);
            events.push(Event::Rebelled { hex: u.hex, cause: RebelCause::CutOff });
        }
    }

    for province in territory::provinces(world, faction) {
        let income = province.tiles.len() as i32;
        let upkeep: i32 = snapshot(world)
            .iter()
            .filter(|u| u.side == faction && province.tiles.binary_search(&u.hex).is_ok())
            .map(|u| u.tier.upkeep())
            .sum();
        let budget = territory::coins_in(world, &province.towns) + income;
        let total = if budget < upkeep {
            // Can't pay: every unit in the province rebels.
            for u in snapshot(world) {
                if u.side == faction && province.tiles.binary_search(&u.hex).is_ok() {
                    make_rebel(world, u.entity);
                    events.push(Event::Rebelled { hex: u.hex, cause: RebelCause::Unpaid });
                }
            }
            budget
        } else {
            budget - upkeep
        };
        set_treasury(world, &province.towns, total.max(0));
        events.push(Event::Income { faction, coins: income });
    }

    for u in snapshot(world).into_iter().filter(|u| u.side == faction) {
        world.get_mut::<Acted>(u.entity).unwrap().0 = false;
    }
    events
}

fn make_rebel(world: &mut World, unit: Entity) {
    world.get_mut::<Side>(unit).unwrap().0 = REBELS;
    world.get_mut::<Acted>(unit).unwrap().0 = false;
    world.entity_mut(unit).remove::<RebelGoal>();
}

/// The round's rebel turn. Each rebel outside every rebel area founds a base
/// where it stands. A rebel on a coin tile robs the province and deposits the
/// coin in the nearest base, then every rebel walks toward a random coin tile.
/// Finally each base with enough coins spawns one rebel beside it.
pub fn rebels_act(world: &mut World) -> Vec<Event> {
    let mut events = Vec::new();
    let rebels: Vec<UnitInfo> = snapshot(world).into_iter().filter(|u| u.side == REBELS).collect();
    for r in rebels {
        if !in_base_area(world, r.hex) && found_base(world, r.hex) {
            events.push(Event::RebelBaseFounded { hex: r.hex });
        }
        if territory::province_of(world, r.hex).is_some() && rob(world, r.hex) {
            deposit(world, r.hex);
            events.push(Event::Robbed { hex: r.hex });
        }
        let goal = match rebel_goal(world, r.entity).filter(|g| *g != r.hex && is_coin_tile(world, *g)) {
            Some(g) => Some(g),
            None => random_coin_tile(world, r.hex),
        };
        let step = goal.and_then(|g| step_toward(world, r.hex, g));
        match step {
            Some(to) => {
                set_goal(world, r.entity, goal);
                if !snapshot(world).iter().any(|u| u.hex == to) {
                    world.get_mut::<HexPos>(r.entity).unwrap().0 = to;
                }
            }
            None => set_goal(world, r.entity, None),
        }
    }

    for base in bases(world) {
        let Some(tile) = territory::tile_entity(world, base) else { continue };
        if world.get::<RebelBase>(tile).map_or(0, |b| b.coins) < SPAWN_COST {
            continue;
        }
        let taken: Vec<Hex> = snapshot(world).iter().map(|u| u.hex).collect();
        let spot = base
            .neighbors()
            .into_iter()
            .find(|h| territory::is_land(world, *h) && !territory::is_town(world, *h) && !taken.contains(h));
        if let Some(at) = spot {
            world.get_mut::<RebelBase>(tile).unwrap().coins -= SPAWN_COST;
            rules::spawn_unit(world, REBELS, at, Tier::Villager, false);
            events.push(Event::RebelSpawned { hex: at });
        }
    }
    events
}

/// Every rebel base, in hex order.
fn bases(world: &mut World) -> Vec<Hex> {
    let mut q = world.query::<(&HexPos, &RebelBase)>();
    let mut out: Vec<Hex> = q.iter(world).map(|(p, _)| p.0).collect();
    out.sort();
    out
}

fn in_base_area(world: &mut World, hex: Hex) -> bool {
    bases(world).iter().any(|b| b.distance(hex) <= BASE_AREA)
}

/// Founds a rebel base on a free land tile. Returns whether one was founded.
fn found_base(world: &mut World, hex: Hex) -> bool {
    if !territory::is_land(world, hex) || territory::is_town(world, hex) {
        return false;
    }
    let Some(tile) = territory::tile_entity(world, hex) else { return false };
    if world.get::<RebelBase>(tile).is_some() {
        return false;
    }
    world.entity_mut(tile).insert(RebelBase { coins: 0 });
    true
}

/// Takes one coin from the first province town that holds any. Returns whether it did.
fn rob(world: &mut World, hex: Hex) -> bool {
    let Some(province) = territory::province_of(world, hex) else { return false };
    for h in &province.towns {
        if let Some(tile) = territory::tile_entity(world, *h)
            && let Some(mut town) = world.get_mut::<Town>(tile)
            && town.coins > 0
        {
            town.coins -= 1;
            return true;
        }
    }
    false
}

/// Puts a coin into the rebel base nearest `hex`.
fn deposit(world: &mut World, hex: Hex) {
    let Some(base) = bases(world).into_iter().min_by_key(|b| (b.distance(hex), *b)) else { return };
    if let Some(tile) = territory::tile_entity(world, base) {
        world.get_mut::<RebelBase>(tile).unwrap().coins += 1;
    }
}

fn is_coin_tile(world: &mut World, hex: Hex) -> bool {
    territory::is_land(world, hex) && territory::province_of(world, hex).is_some()
}

/// A random tile that earns coins, other than `avoid`.
fn random_coin_tile(world: &mut World, avoid: Hex) -> Option<Hex> {
    let mut tiles: Vec<Hex> = Vec::new();
    for f in 0..FACTIONS {
        for province in territory::provinces(world, f) {
            tiles.extend(province.tiles);
        }
    }
    tiles.sort();
    tiles.dedup();
    tiles.retain(|h| *h != avoid);
    if tiles.is_empty() {
        return None;
    }
    let i = world.resource_mut::<Rng>().range(0, tiles.len() as i32) as usize;
    Some(tiles[i])
}

/// The first step on the cheapest land path from `from` to `target`.
fn step_toward(world: &mut World, from: Hex, target: Hex) -> Option<Hex> {
    let w: &World = world;
    let path = hex::find_path(from, target, 400, |h| territory::is_land(w, h).then_some(1))?;
    path.get(1).copied()
}

fn rebel_goal(world: &World, unit: Entity) -> Option<Hex> {
    world.get::<RebelGoal>(unit).and_then(|g| g.0)
}

fn set_goal(world: &mut World, unit: Entity, goal: Option<Hex>) {
    world.entity_mut(unit).insert(RebelGoal(goal));
}

/// The province's coins are kept in its towns: the first holds the total, the rest are emptied.
fn set_treasury(world: &mut World, towns: &[Hex], total: i32) {
    for (i, h) in towns.iter().enumerate() {
        if let Some(tile) = territory::tile_entity(world, *h) {
            world.get_mut::<Town>(tile).unwrap().coins = if i == 0 { total } else { 0 };
        }
    }
}
