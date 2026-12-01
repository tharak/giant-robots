//! Territory: who holds each tile, and provinces. A province is connected tiles
//! of one owner that hold a town. A tile cut off from every town goes neutral.

use std::collections::{BTreeSet, HashSet, VecDeque};

use bevy::ecs::prelude::*;

use super::components::*;
use super::TileIndex;
use crate::hex::Hex;
use crate::mapgen::{MapData, Terrain};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Province {
    pub owner: u8,
    pub tiles: Vec<Hex>,
    /// Towns inside the province, in hex order.
    pub towns: Vec<Hex>,
}

pub fn tile_entity(world: &World, hex: Hex) -> Option<Entity> {
    world.resource::<TileIndex>().0.get(&hex).copied()
}

pub fn owner_at(world: &World, hex: Hex) -> Option<u8> {
    let tile = tile_entity(world, hex)?;
    world.get::<Owner>(tile).and_then(|o| o.0)
}

pub fn set_owner(world: &mut World, hex: Hex, owner: Option<u8>) {
    if let Some(tile) = tile_entity(world, hex) {
        world.get_mut::<Owner>(tile).unwrap().0 = owner;
    }
}

pub fn is_land(world: &World, hex: Hex) -> bool {
    tile_entity(world, hex).and_then(|t| world.get::<TileTerrain>(t)).is_some_and(|t| t.0 == Terrain::Land)
}

pub fn is_town(world: &World, hex: Hex) -> bool {
    tile_entity(world, hex).is_some_and(|t| world.get::<Town>(t).is_some())
}

/// Coins held by the given towns.
pub fn coins_in(world: &World, towns: &[Hex]) -> i32 {
    towns.iter().filter_map(|h| tile_entity(world, *h)).filter_map(|t| world.get::<Town>(t)).map(|t| t.coins).sum()
}

fn owned_by(world: &World, faction: u8) -> BTreeSet<Hex> {
    world.resource::<TileIndex>().0.keys().copied().filter(|h| owner_at(world, *h) == Some(faction)).collect()
}

/// Connected groups of one faction's tiles that hold a town.
pub fn provinces(world: &World, faction: u8) -> Vec<Province> {
    let owned = owned_by(world, faction);
    let mut seen: HashSet<Hex> = HashSet::new();
    let mut out = Vec::new();
    for &start in &owned {
        if seen.contains(&start) {
            continue;
        }
        let mut tiles = Vec::new();
        let mut towns = Vec::new();
        let mut queue = VecDeque::from([start]);
        seen.insert(start);
        while let Some(h) = queue.pop_front() {
            tiles.push(h);
            if is_town(world, h) {
                towns.push(h);
            }
            for n in h.neighbors() {
                if owned.contains(&n) && seen.insert(n) {
                    queue.push_back(n);
                }
            }
        }
        if !towns.is_empty() {
            tiles.sort();
            towns.sort();
            out.push(Province { owner: faction, tiles, towns });
        }
    }
    out
}

/// The province that holds `hex`, if it is in one.
pub fn province_of(world: &World, hex: Hex) -> Option<Province> {
    let faction = owner_at(world, hex)?;
    provinces(world, faction).into_iter().find(|p| p.tiles.binary_search(&hex).is_ok())
}

/// Towns owned by each faction. Neutral towns don't count.
pub fn towns_per_faction(world: &mut World) -> [usize; FACTIONS as usize] {
    let mut counts = [0usize; FACTIONS as usize];
    let mut q = world.query::<(&Town, &Owner)>();
    for (_, owner) in q.iter(world) {
        if let Some(f) = owner.0 {
            if (f as usize) < counts.len() {
                counts[f as usize] += 1;
            }
        }
    }
    counts
}

/// Tiles that no longer belong to a province go neutral.
pub fn dissolve_orphans(world: &mut World) {
    for faction in 0..FACTIONS {
        let kept: BTreeSet<Hex> = provinces(world, faction).into_iter().flat_map(|p| p.tiles).collect();
        for hex in owned_by(world, faction) {
            if !kept.contains(&hex) {
                set_owner(world, hex, None);
            }
        }
    }
}

/// The two most distant land regions to start from, plus a third far from both.
pub fn home_regions(map: &MapData) -> [usize; 3] {
    use crate::mapgen::HEX_SIZE;
    use bevy::math::Vec2;
    let mut regions: Vec<(usize, Vec<Hex>)> = Vec::new();
    for t in &map.tiles {
        if t.terrain == Terrain::Water {
            continue;
        }
        match regions.iter_mut().find(|(r, _)| *r == t.region) {
            Some((_, hexes)) => hexes.push(t.hex),
            None => regions.push((t.region, vec![t.hex])),
        }
    }
    let centre = |hexes: &[Hex]| {
        let n = hexes.len() as f32;
        hexes.iter().fold(Vec2::ZERO, |acc, h| acc + h.to_pixel(HEX_SIZE)) / n
    };
    let mut big: Vec<(usize, Vec2)> = regions.iter().filter(|(_, h)| h.len() >= 8).map(|(r, h)| (*r, centre(h))).collect();
    big.sort_by(|a, b| a.1.x.total_cmp(&b.1.x).then(a.0.cmp(&b.0)));
    let left = big.first().expect("land on the left").0;
    let right = big.last().expect("land on the right").0;
    let (lc, rc) = (big[0].1, big[big.len() - 1].1);
    let third = big
        .iter()
        .filter(|(r, _)| *r != left && *r != right)
        .max_by(|a, b| {
            let da = a.1.distance(lc).min(a.1.distance(rc));
            let db = b.1.distance(lc).min(b.1.distance(rc));
            da.total_cmp(&db).then(b.0.cmp(&a.0))
        })
        .expect("a third land region")
        .0;
    [left, right, third]
}

/// The land hex of `region` nearest its centre: where a town goes.
pub fn region_centre_hex(map: &MapData, region: usize) -> Hex {
    use crate::mapgen::HEX_SIZE;
    use bevy::math::Vec2;
    let hexes: Vec<Hex> = map.tiles.iter().filter(|t| t.region == region && t.terrain != Terrain::Water).map(|t| t.hex).collect();
    let n = hexes.len() as f32;
    let c: Vec2 = hexes.iter().fold(Vec2::ZERO, |acc, h| acc + h.to_pixel(HEX_SIZE)) / n;
    *hexes
        .iter()
        .min_by(|a, b| a.to_pixel(HEX_SIZE).distance(c).total_cmp(&b.to_pixel(HEX_SIZE).distance(c)))
        .expect("a region with land")
}
