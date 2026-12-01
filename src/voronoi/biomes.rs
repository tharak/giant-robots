//! A Voronoi world map: edge regions are ocean so the land is always an
//! island; inland regions get a biome from latitude plus jitter.

use super::Vec2;
use super::grid::{NO_OWNER, OwnerGrid};
use super::rng::ParkMiller;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Biome {
    Ocean,
    Tundra,
    Forest,
    Plains,
    Swamp,
    Desert,
}

impl Biome {
    /// Latitude band: `t` is 0 at the top of the map, 1 at the bottom.
    pub fn from_latitude(t: f32) -> Biome {
        if t < 0.3 {
            Biome::Tundra
        } else if t < 0.45 {
            Biome::Forest
        } else if t < 0.6 {
            Biome::Plains
        } else if t < 0.72 {
            Biome::Swamp
        } else {
            Biome::Desert
        }
    }
}

/// Regions that touch the map edge *and* have their site in the outer
/// `coast` fraction of the map become ocean. Edge regions with an inland
/// site stay land, so the map is mostly land with a water rim.
pub fn assign_biomes(sites: &[Vec2], grid: &OwnerGrid, seed: u32, coast: f32) -> Vec<Biome> {
    let mut rng = ParkMiller::new(seed as i64);
    let (w, h) = (grid.w as f32, grid.h as f32);
    let mut ocean = vec![false; sites.len()];
    for o in grid.edge_owners() {
        if o == NO_OWNER {
            continue;
        }
        let s = sites[o as usize];
        let inland = s.x > w * coast && s.x < w * (1.0 - coast) && s.y > h * coast && s.y < h * (1.0 - coast);
        ocean[o as usize] = !inland;
    }
    sites
        .iter()
        .enumerate()
        .map(|(i, s)| {
            // Draw for every cell so a cell's biome doesn't depend on its neighbours.
            let jitter = (rng.next_float() - 0.5) * 0.3;
            if ocean[i] { Biome::Ocean } else { Biome::from_latitude(s.y / h + jitter) }
        })
        .collect()
}
