//! How each faction regards the others. Every pair starts at `START`. When one
//! faction takes a tile or kills a unit of another, the victim's regard for the
//! attacker drops by the coin value taken, never below 0. Every other faction
//! thinks a little better of the attacker: by half the value, rounded up, never
//! above `START`.

use bevy::ecs::prelude::*;

use super::components::*;

/// Where every pair of factions starts, and the most regard can reach.
pub const START: i32 = 100;

const N: usize = FACTIONS as usize;

#[derive(Resource, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Relations(pub [[i32; N]; N]);

impl Default for Relations {
    fn default() -> Self {
        Self([[START; N]; N])
    }
}

/// How `observer` regards `attacker`.
pub fn regard(world: &World, observer: u8, attacker: u8) -> i32 {
    world.resource::<Relations>().0[observer as usize][attacker as usize]
}

/// `attacker` took `coins` of value from `victim`. The victim's regard for the
/// attacker drops by `coins`; every other faction's regard for the attacker
/// rises by half of `coins`, rounded up.
pub fn penalise(world: &mut World, victim: u8, attacker: u8, coins: i32) {
    if victim == attacker || victim >= FACTIONS || attacker >= FACTIONS {
        return;
    }
    let gain = (coins + 1) / 2;
    let rel = &mut world.resource_mut::<Relations>().0;
    rel[victim as usize][attacker as usize] = (rel[victim as usize][attacker as usize] - coins).max(0);
    for observer in 0..FACTIONS {
        if observer != victim && observer != attacker {
            let r = &mut rel[observer as usize][attacker as usize];
            *r = (*r + gain).min(START);
        }
    }
}
