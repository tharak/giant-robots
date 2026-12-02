//! Builds a hex battlefield from a Voronoi world. Each hex takes the biome of
//! the Voronoi region under its centre, and the biome sets the terrain.

use std::collections::HashMap;

use bevy::math::Vec2;

use crate::hex::Hex;
use crate::voronoi::biomes::{Biome, assign_biomes};
use crate::voronoi::grid::voronoi_grid;
use crate::voronoi::metric::Metric;
use crate::voronoi::sites::VoronoiConfig;

/// Circumradius of one hex, in the Voronoi pixel space.
pub const HEX_SIZE: f32 = 16.0;
/// Regions in the Voronoi diagram behind a battlefield.
pub const REGION_COUNT: usize = 24;
/// Share of the map (from each edge) where edge regions count as sea.
const COAST: f32 = 0.1;

/// Plains are open ground. Water, forest and swamp are obstacles: no unit enters them.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Terrain {
    Water,
    Land,
    Forest,
    Swamp,
}

/// Share of forest and swamp hexes that are obstacles; the rest are open ground.
const OBSTACLE_PERCENT: u32 = 40;

impl Terrain {
    /// The terrain of a hex in `biome`. Forest and swamp are scattered through
    /// their regions as obstacles; hash decides which hexes, so the same seed always
    /// gives the same map.
    pub fn of_hex(b: Biome, hex: Hex, seed: u32) -> Terrain {
        let patch = hash(seed, hex) % 100 < OBSTACLE_PERCENT;
        match b {
            Biome::Ocean => Terrain::Water,
            Biome::Plains => Terrain::Land,
            Biome::Forest if patch => Terrain::Forest,
            Biome::Swamp if patch => Terrain::Swamp,
            Biome::Forest | Biome::Swamp => Terrain::Land,
        }
    }

    /// Whether units can stand here, build, and own it.
    pub fn is_open(self) -> bool {
        self == Terrain::Land
    }

    pub fn name(self) -> &'static str {
        match self {
            Terrain::Water => "water",
            Terrain::Land => "land",
            Terrain::Forest => "forest",
            Terrain::Swamp => "swamp",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Tile {
    pub hex: Hex,
    pub biome: Biome,
    pub terrain: Terrain,
    /// Voronoi region this hex falls in: the unit of territory.
    pub region: usize,
}

#[derive(Clone, Debug)]
pub struct MapData {
    pub seed: u32,
    pub tiles: Vec<Tile>,
    index: HashMap<Hex, usize>,
}

impl MapData {
    pub fn tile_at(&self, hex: Hex) -> Option<&Tile> {
        self.index.get(&hex).map(|&i| &self.tiles[i])
    }

    pub fn terrain_at(&self, hex: Hex) -> Option<Terrain> {
        self.tile_at(hex).map(|t| t.terrain)
    }

    /// Hexes that a unit can stand on.
    pub fn land(&self) -> impl Iterator<Item = Hex> + '_ {
        self.tiles.iter().filter(|t| t.terrain.is_open()).map(|t| t.hex)
    }
}

/// A well-mixed hash of a hex and the seed.
fn hash(seed: u32, hex: Hex) -> u32 {
    let mut x = seed as u64 ^ ((hex.q as u32 as u64) << 32) ^ (hex.r as u32 as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    (x ^ (x >> 31)) as u32
}

/// Generates a `cols` × `rows` battlefield (odd-r offset layout) from `seed`.
pub fn generate(seed: u32, cols: i32, rows: i32) -> MapData {
    let centres: Vec<(Hex, Vec2)> = (0..rows)
        .flat_map(|row| (0..cols).map(move |col| Hex::from_offset(col, row)))
        .map(|h| (h, h.to_pixel(HEX_SIZE)))
        .collect();

    let (min, max) = centres.iter().fold((Vec2::splat(f32::MAX), Vec2::splat(f32::MIN)), |(lo, hi), (_, p)| {
        (lo.min(*p), hi.max(*p))
    });
    let origin = Vec2::splat(HEX_SIZE) - min;
    let w = (max.x - min.x + 2.0 * HEX_SIZE).ceil() as u32;
    let h = (max.y - min.y + 2.0 * HEX_SIZE).ceil() as u32;

    let cfg = VoronoiConfig { seed, sites: REGION_COUNT, metric: Metric::Euclidean, relax: 2, w, h };
    let sites = cfg.relaxed_sites();
    let grid = voronoi_grid(&sites, w, h, cfg.metric);
    let biomes = assign_biomes(&sites, &grid, seed, COAST);

    let mut tiles = Vec::with_capacity(centres.len());
    let mut index = HashMap::with_capacity(centres.len());
    for (hex, pixel) in centres {
        let p = pixel + origin;
        let x = (p.x as u32).min(w - 1);
        let y = (p.y as u32).min(h - 1);
        let region = grid.at(x, y) as usize;
        let biome = biomes[region];
        index.insert(hex, tiles.len());
        tiles.push(Tile { hex, biome, terrain: Terrain::of_hex(biome, hex, seed), region });
    }
    MapData { seed, tiles, index }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_same_map() {
        let a = generate(7, 24, 16);
        let b = generate(7, 24, 16);
        assert_eq!(a.tiles, b.tiles);
    }

    #[test]
    fn different_seeds_differ() {
        assert_ne!(generate(1, 24, 16).tiles, generate(2, 24, 16).tiles);
    }

    #[test]
    fn most_seeds_give_a_third_open_land() {
        for seed in 1..=12 {
            let m = generate(seed, 24, 16);
            let land = m.land().count();
            assert!(land * 3 > m.tiles.len(), "seed {seed}: open {land} of {}", m.tiles.len());
        }
    }

    #[test]
    fn map_is_an_island_with_land_inside() {
        let m = generate(99, 24, 16);
        assert_eq!(m.tiles.len(), 24 * 16);
        let land = m.land().count();
        assert!(land > m.tiles.len() / 3, "too little open land: {land}");
        assert!(land < m.tiles.len(), "no water at all");
        assert!(m.tiles.iter().any(|t| t.terrain == Terrain::Water));
    }
}
