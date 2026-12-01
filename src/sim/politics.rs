//! How the rivals feel about each other. Attacks and captures leave a grudge,
//! the biggest faction makes itself a target, and opinions fade over time.

use bevy::ecs::prelude::Resource;

use super::components::FACTIONS;

const GRUDGE: i32 = 20;
const BULLY: i32 = 5;
const DRIFT: i32 = 5;

/// `opinion[of][toward]` in -100..=100. Positive is friendly.
#[derive(Resource, Clone, Debug, PartialEq, Eq)]
pub struct Attitudes {
    pub opinion: [[i32; FACTIONS as usize]; FACTIONS as usize],
}

impl Default for Attitudes {
    fn default() -> Self {
        Self { opinion: [[0; FACTIONS as usize]; FACTIONS as usize] }
    }
}

impl Attitudes {
    pub fn of(&self, of: u8, toward: u8) -> i32 {
        self.opinion[of as usize][toward as usize]
    }

    fn shift(&mut self, of: u8, toward: u8, by: i32) {
        let v = &mut self.opinion[of as usize][toward as usize];
        *v = (*v + by).clamp(-100, 100);
    }

    /// Each round opinions fade toward neutral.
    pub fn drift(&mut self) {
        for row in self.opinion.iter_mut() {
            for v in row.iter_mut() {
                *v -= v.signum() * (*v).abs().min(DRIFT);
            }
        }
    }

    /// The faction with the most tiles becomes a target for the others.
    pub fn bully(&mut self, biggest: u8) {
        for other in 0..FACTIONS {
            if other != biggest {
                self.shift(other, biggest, -BULLY);
            }
        }
    }

    /// `victim` resents `attacker` for attacking or taking its ground.
    pub fn grudge(&mut self, victim: u8, attacker: u8) {
        self.shift(victim, attacker, -GRUDGE);
    }
}

/// Records a grudge in the world's attitudes, if the world has any.
pub fn grudge(world: &mut bevy::ecs::prelude::World, victim: u8, attacker: u8) {
    if let Some(mut a) = world.get_resource_mut::<Attitudes>() {
        a.grudge(victim, attacker);
    }
}
