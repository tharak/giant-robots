//! The start of a faction's turn. Each province earns a coin per tile and pays
//! the upkeep of its units. If it can't, every unit in it rebels. Units that
//! lost their town turn into bandits, who roam to the nearest coin-earning
//! tile and rob it.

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
            // Cut off from its base: the unit turns to banditry.
            let mut side = world.get_mut::<Side>(u.entity).unwrap();
            side.0 = BANDITS;
            world.get_mut::<Acted>(u.entity).unwrap().0 = false;
            events.push(Event::Outlawed { hex: u.hex });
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

/// Each bandit robs the province it stands in, or walks one step toward the
/// nearest tile that earns coins.
pub fn bandits_act(world: &mut World) -> Vec<Event> {
    let mut events = Vec::new();
    let bandits: Vec<_> = snapshot(world).into_iter().filter(|u| u.side == BANDITS).collect();
    for b in bandits {
        if let Some(province) = territory::province_of(world, b.hex) {
            let mut robbed = false;
            for h in &province.towns {
                if let Some(tile) = territory::tile_entity(world, *h) {
                    let mut town = world.get_mut::<Town>(tile).unwrap();
                    if town.coins > 0 {
                        town.coins -= 1;
                        robbed = true;
                        break;
                    }
                }
            }
            if robbed {
                events.push(Event::Robbed { hex: b.hex });
            }
            continue;
        }
        if b.tier.is_fixed() {
            // A castle cut off from its town stays put as a bandit camp.
            continue;
        }
        if let Some(step) = bandit_step(world, b.hex) {
            let occupied = snapshot(world).iter().any(|u| u.hex == step);
            if !occupied {
                world.get_mut::<HexPos>(b.entity).unwrap().0 = step;
            }
        }
    }
    events
}

/// The first step on the cheapest land path to the nearest coin-earning tile.
fn bandit_step(world: &mut World, from: crate::hex::Hex) -> Option<crate::hex::Hex> {
    let costs = crate::hex::costs_from(from, 400, |h| territory::is_land(world, h).then_some(1));
    let target = costs
        .iter()
        .filter(|(h, _)| territory::province_of(world, **h).is_some())
        .min_by_key(|(h, c)| (**c, **h))
        .map(|(h, _)| *h)?;
    let path = crate::hex::find_path(from, target, 400, |h| territory::is_land(world, h).then_some(1))?;
    path.get(1).copied()
}

/// The province's coins are kept in its towns: the first holds the total, the rest are emptied.
fn set_treasury(world: &mut World, towns: &[crate::hex::Hex], total: i32) {
    for (i, h) in towns.iter().enumerate() {
        if let Some(tile) = territory::tile_entity(world, *h) {
            world.get_mut::<Town>(tile).unwrap().coins = if i == 0 { total } else { 0 };
        }
    }
}
