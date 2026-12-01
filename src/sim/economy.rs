//! The start of a faction's turn. Each province earns a coin per tile and pays
//! the upkeep of its units. If it can't, every unit in it rebels. Units that
//! lost their town are stranded and lost.

use bevy::ecs::prelude::*;

use super::components::*;
use super::rules::snapshot;
use super::territory;
use super::Event;

/// Income, upkeep and rebellion for `faction`, and fresh actions for its units.
pub fn begin_faction(world: &mut World, faction: u8) -> Vec<Event> {
    territory::dissolve_orphans(world);
    let mut events = Vec::new();

    for u in snapshot(world).into_iter().filter(|u| u.side == faction) {
        if territory::province_of(world, u.hex).is_none() {
            world.despawn(u.entity);
            events.push(Event::Stranded { hex: u.hex });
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
                    world.despawn(u.entity);
                    events.push(Event::Rebelled { hex: u.hex });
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

/// The province's coins are kept in its towns: the first holds the total, the rest are emptied.
fn set_treasury(world: &mut World, towns: &[crate::hex::Hex], total: i32) {
    for (i, h) in towns.iter().enumerate() {
        if let Some(tile) = territory::tile_entity(world, *h) {
            world.get_mut::<Town>(tile).unwrap().coins = if i == 0 { total } else { 0 };
        }
    }
}
