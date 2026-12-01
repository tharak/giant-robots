//! Territory: who holds each tile, provinces, unit strength, and the rule for
//! taking ground. Konkr's rules: a province is connected tiles of one owner
//! that hold a town, and a tile is taken only by a unit stronger than every
//! defender on it and beside it.

use std::collections::{BTreeSet, HashSet, VecDeque};

use bevy::ecs::prelude::*;

use super::combat::active_pilot;
use super::components::*;
use super::parts::{Body, CASTLE_STRENGTH, Condition, PRESET_STRENGTH, TOWN_STRENGTH};
use super::{CommandError, TileIndex};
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

/// Every hex of one faction, sorted.
fn owned_by(world: &World, faction: u8) -> BTreeSet<Hex> {
    let index = &world.resource::<TileIndex>().0;
    index.keys().copied().filter(|h| owner_at(world, *h) == Some(faction)).collect()
}

/// Connected groups of one faction's tiles. A group with no town is not a
/// province.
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

/// The province containing `hex`, if any.
pub fn province_of(world: &World, hex: Hex) -> Option<Province> {
    let faction = owner_at(world, hex)?;
    provinces(world, faction).into_iter().find(|p| p.tiles.binary_search(&hex).is_ok())
}

pub fn is_town(world: &World, hex: Hex) -> bool {
    tile_entity(world, hex).is_some_and(|t| world.get::<Town>(t).is_some())
}

pub fn is_castle(world: &World, hex: Hex) -> bool {
    tile_entity(world, hex).is_some_and(|t| world.get::<Castle>(t).is_some())
}

/// Coins held by the given towns.
pub fn coins_in(world: &World, towns: &[Hex]) -> i32 {
    towns.iter().filter_map(|h| tile_entity(world, *h)).filter_map(|t| world.get::<Town>(t)).map(|t| t.coins).sum()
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

/// Turns tiles that no longer touch a town back to neutral, as Konkr does
/// when a province is cut off.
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

/// Strength 0 to 4 of a unit. The build sets the base, a robot that is still
/// nearly undamaged adds one, and a damaged torso or a knocked-down robot
/// loses one each. Wrecked robots and derelicts have none.
pub fn robot_strength(world: &World, robot: Entity) -> i32 {
    let Some(status) = world.get::<Status>(robot) else { return 0 };
    let side = world.get::<Side>(robot).map_or(0, |s| s.0);
    if !status.alive || (side != BANDITS && active_pilot(world, robot).is_none()) {
        return 0;
    }
    let build = world.get::<Build>(robot).map_or(0, |b| b.0);
    let body = world.get::<Body>(robot);
    let mut s = PRESET_STRENGTH[build];
    if body.is_some_and(|b| b.hp_ratio() > 0.9) {
        s += 1;
    }
    if body.is_some_and(|b| b.condition(super::Slot::Torso) == Condition::Damaged) {
        s -= 1;
    }
    if status.prone {
        s -= 1;
    }
    s.clamp(0, 4)
}

/// The strongest defence on `hex` and beside it against `attacker`: hostile
/// units, and buildings not held by the attacker.
pub fn defence_at(world: &mut World, hex: Hex, attacker: u8) -> i32 {
    let mut area = hex.neighbors().to_vec();
    area.push(hex);
    let mut best = 0;
    for h in &area {
        if let Some(tile) = tile_entity(world, *h) {
            let held_by_attacker = world.get::<Owner>(tile).and_then(|o| o.0) == Some(attacker);
            if !held_by_attacker {
                if world.get::<Town>(tile).is_some() {
                    best = best.max(TOWN_STRENGTH);
                }
                if world.get::<Castle>(tile).is_some() {
                    best = best.max(CASTLE_STRENGTH);
                }
            }
        }
    }
    let mut q = world.query::<(Entity, &HexPos, &Side, &Status)>();
    let units: Vec<(Entity, Hex, u8)> =
        q.iter(world).filter(|(_, p, s, st)| st.alive && s.0 != attacker && area.contains(&p.0)).map(|(e, p, s, _)| (e, p.0, s.0)).collect();
    for (e, _, _) in units {
        best = best.max(robot_strength(world, e));
    }
    best
}

/// Whether `robot` may step onto `to`: own ground is always open; other ground
/// must touch one of the faction's provinces and needs a strength above every
/// defender there. Ground cut off from a town would just be lost again.
pub fn can_capture(world: &mut World, robot: Entity, to: Hex) -> Result<(), CommandError> {
    let side = world.get::<Side>(robot).ok_or(CommandError::NoSuchUnit)?.0;
    if owner_at(world, to) == Some(side) {
        return Ok(());
    }
    let touches_province = to.neighbors().into_iter().any(|n| owner_at(world, n) == Some(side) && province_of(world, n).is_some());
    if !touches_province {
        return Err(CommandError::Protected);
    }
    let strength = robot_strength(world, robot);
    if strength <= 0 || strength <= defence_at(world, to, side) {
        return Err(CommandError::Protected);
    }
    Ok(())
}

/// The two most distant land regions to start from, plus a third far from both.
pub fn home_regions(map: &MapData) -> [usize; 3] {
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
        let sum = hexes.iter().fold(bevy::math::Vec2::ZERO, |acc, h| acc + h.to_pixel(crate::mapgen::HEX_SIZE));
        sum / n
    };
    let mut big: Vec<(usize, bevy::math::Vec2)> =
        regions.iter().filter(|(_, h)| h.len() >= 8).map(|(r, h)| (*r, centre(h))).collect();
    big.sort_by(|a, b| a.1.x.total_cmp(&b.1.x).then(a.0.cmp(&b.0)));
    let left = big.first().expect("a map with land on the left").0;
    let right = big.last().expect("a map with land on the right").0;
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
    let hexes: Vec<Hex> = map.tiles.iter().filter(|t| t.region == region && t.terrain != Terrain::Water).map(|t| t.hex).collect();
    let n = hexes.len() as f32;
    let sum = hexes.iter().fold(bevy::math::Vec2::ZERO, |acc, h| acc + h.to_pixel(crate::mapgen::HEX_SIZE));
    let c = sum / n;
    *hexes
        .iter()
        .min_by(|a, b| {
            a.to_pixel(crate::mapgen::HEX_SIZE).distance(c).total_cmp(&b.to_pixel(crate::mapgen::HEX_SIZE).distance(c))
        })
        .expect("a region with land")
}
