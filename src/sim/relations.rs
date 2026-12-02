//! How each faction regards the others. Every pair starts at `START`. Taking a
//! tile or killing a unit costs the victim's regard for the attacker, by the
//! coin value of what was taken. The cost is halved when the victim ranks below
//! the attacker, and regard never drops below 0.

use bevy::ecs::prelude::*;
use std::cmp::Reverse;

use super::components::*;

/// Where every pair of factions starts.
pub const START: i32 = 100;

const N: usize = FACTIONS as usize;

#[derive(Resource, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Relations(pub [[i32; N]; N]);

impl Default for Relations {
    fn default() -> Self {
        Self([[START; N]; N])
    }
}

/// How `victim` regards `attacker`.
pub fn regard(world: &World, victim: u8, attacker: u8) -> i32 {
    world.resource::<Relations>().0[victim as usize][attacker as usize]
}

/// Lowers `victim`'s regard for `attacker` by `coins`, halved (rounded up) when
/// the victim ranks below the attacker. Never below 0.
pub fn penalise(world: &mut World, victim: u8, attacker: u8, coins: i32) {
    if victim == attacker || victim >= FACTIONS || attacker >= FACTIONS {
        return;
    }
    let cost = if ranks_above(world, attacker, victim) { (coins + 1) / 2 } else { coins };
    let r = &mut world.resource_mut::<Relations>().0[victim as usize][attacker as usize];
    *r = (*r - cost).max(0);
}

/// The factions in ranking order: most tiles first, ties to the lower number.
pub fn ranking(world: &mut World) -> Vec<u8> {
    let mut tiles = [0usize; N];
    let mut q = world.query::<&Owner>();
    for owner in q.iter(world) {
        if let Some(f) = owner.0.filter(|f| *f < FACTIONS) {
            tiles[f as usize] += 1;
        }
    }
    let mut order: Vec<u8> = (0..FACTIONS).collect();
    order.sort_by_key(|f| (Reverse(tiles[*f as usize]), *f));
    order
}

fn ranks_above(world: &mut World, a: u8, b: u8) -> bool {
    let order = ranking(world);
    let pos = |f: u8| order.iter().position(|x| *x == f);
    pos(a) < pos(b)
}
