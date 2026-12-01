//! Mulberry32, the same generator `space-game` uses for its simulation.

use bevy::ecs::prelude::Resource;

#[derive(Resource, Clone, Debug)]
pub struct Rng {
    state: u32,
}

impl Rng {
    pub fn seeded(seed: u32) -> Self {
        Self { state: seed }
    }

    pub fn next_u32(&mut self) -> u32 {
        self.state = self.state.wrapping_add(0x6D2B_79F5);
        let mut t = self.state;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        t ^ (t >> 14)
    }

    /// Uniform in [0, 1).
    pub fn next_f32(&mut self) -> f32 {
        self.next_u32() as f32 / 4_294_967_296.0
    }

    /// Uniform integer in [lo, hi).
    pub fn range(&mut self, lo: i32, hi: i32) -> i32 {
        lo + (self.next_u32() % (hi - lo) as u32) as i32
    }

    /// Index picked with probability proportional to `weights`.
    pub fn weighted(&mut self, weights: &[i32]) -> usize {
        let total: i32 = weights.iter().sum();
        let mut roll = self.range(0, total);
        for (i, w) in weights.iter().enumerate() {
            if roll < *w {
                return i;
            }
            roll -= w;
        }
        weights.len() - 1
    }
}
