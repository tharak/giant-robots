//! Bandits: units that went unpaid. They wander at random, loot the owned tile
//! they stop on, carry the coins to the nearest camp, and camps with three
//! coins spawn a new bandit.

use bevy::ecs::prelude::*;

use super::components::*;
use super::rng::Rng;
use super::{Event, combat, scenario, territory};
use crate::hex::Hex;

/// Coins a camp needs to spawn a bandit, and the cost of one.
pub const SPAWN_COST: i32 = 3;

/// Runs once after every faction has played, before the next round.
pub fn run_phase(world: &mut World) -> Vec<Event> {
    let mut events = Vec::new();
    let mut bandits: Vec<Entity> = {
        let mut q = world.query::<(Entity, &Side, &Status)>();
        q.iter(world).filter(|(_, s, st)| s.0 == BANDITS && st.alive).map(|(e, _, _)| e).collect()
    };
    bandits.sort();
    for bandit in bandits {
        events.extend(wander(world, bandit));
    }
    events.extend(spawn_from_camps(world));
    events
}

fn wander(world: &mut World, bandit: Entity) -> Vec<Event> {
    let caps = *world.get::<Capabilities>(bandit).unwrap();
    *world.get_mut::<Energy>(bandit).unwrap() = Energy { ap: 0, mp: caps.move_points, moved: false };
    let from = world.get::<HexPos>(bandit).unwrap().0;
    let reach: Vec<Hex> = free_reach(world, bandit).keys().copied().filter(|h| *h != from).collect();
    if reach.is_empty() {
        return Vec::new();
    }
    let pick = world.resource_mut::<Rng>().range(0, reach.len() as i32) as usize;
    let to = reach[pick];
    world.get_mut::<HexPos>(bandit).unwrap().0 = to;
    let mut events = vec![Event::Moved { robot: bandit, to }];

    if territory::owner_at(world, to).is_some() {
        if let Some(tile) = territory::tile_entity(world, to) {
            world.get_mut::<Looted>(tile).unwrap().0 = true;
        }
        events.push(Event::Looted { hex: to });
        if let Some(camp) = nearest_camp(world, to) {
            if let Some(tile) = territory::tile_entity(world, camp) {
                world.get_mut::<BanditCamp>(tile).unwrap().coins += 1;
            }
        }
    }
    events
}

/// Bandits ignore ownership, so they can cross any ground.
fn free_reach(world: &mut World, bandit: Entity) -> std::collections::BTreeMap<Hex, u32> {
    let from = world.get::<HexPos>(bandit).unwrap().0;
    let mp = world.get::<Energy>(bandit).unwrap().mp.max(0) as u32;
    let occupied: Vec<Hex> = {
        let mut q = world.query::<(Entity, &HexPos, &Status)>();
        q.iter(world).filter(|(e, _, st)| *e != bandit && st.alive).map(|(_, p, _)| p.0).collect()
    };
    let w: &World = world;
    crate::hex::costs_from(from, mp, |h| {
        if occupied.contains(&h) { None } else { combat::terrain_at(w, h).and_then(|t| t.move_cost()) }
    })
}

fn camps(world: &mut World) -> Vec<(Hex, i32)> {
    let mut q = world.query::<(&HexPos, &BanditCamp)>();
    let mut out: Vec<(Hex, i32)> = q.iter(world).map(|(p, c)| (p.0, c.coins)).collect();
    out.sort_by_key(|(h, _)| *h);
    out
}

fn nearest_camp(world: &mut World, from: Hex) -> Option<Hex> {
    camps(world).into_iter().map(|(h, _)| h).min_by_key(|h| (h.distance(from), *h))
}

fn spawn_from_camps(world: &mut World) -> Vec<Event> {
    let mut events = Vec::new();
    for (camp, coins) in camps(world) {
        if coins < SPAWN_COST {
            continue;
        }
        let Some(spot) = free_neighbour(world, camp) else { continue };
        let tile = territory::tile_entity(world, camp).unwrap();
        world.get_mut::<BanditCamp>(tile).unwrap().coins -= SPAWN_COST;
        let spec = scenario::bandit_spec(world);
        scenario::spawn_robot(world, BANDITS, spot, spec);
        events.push(Event::BanditSpawned { hex: spot });
    }
    events
}

/// A passable hex beside `camp` with no unit on it.
fn free_neighbour(world: &mut World, camp: Hex) -> Option<Hex> {
    camp.neighbors().into_iter().find(|h| {
        combat::terrain_at(world, *h).and_then(|t| t.move_cost()).is_some() && !occupied(world, *h)
    })
}

fn occupied(world: &mut World, hex: Hex) -> bool {
    let mut q = world.query::<(&HexPos, &Status)>();
    q.iter(world).any(|(p, st)| p.0 == hex && st.alive)
}
