//! Group movement. A group keeps its shape: each unit aims for the spot it
//! would hold if the group's centre moved onto the target. Each then takes the
//! nearest hex it can reach that no other unit has taken, so the group ends as
//! close to the formation as the ground allows.

use std::collections::BTreeMap;

use bevy::ecs::prelude::*;

use super::combat;
use super::components::HexPos;
use crate::hex::Hex;

/// Where each unit should stop for a group to move onto `target`.
/// Units with no reachable hex are left out.
pub fn plan(world: &mut World, robots: &[Entity], target: Hex) -> Vec<(Entity, Hex)> {
    let units: Vec<(Entity, Hex)> = robots.iter().filter_map(|r| world.get::<HexPos>(*r).map(|p| (*r, p.0))).collect();
    if units.is_empty() {
        return Vec::new();
    }
    let n = units.len() as f32;
    let (sq, sr) = units.iter().fold((0.0f32, 0.0f32), |(a, b), (_, p)| (a + p.q as f32, b + p.r as f32));
    let anchor = Hex::round_frac(sq / n, sr / n);

    let ideal: Vec<Hex> = units.iter().map(|(_, p)| target.add(Hex::new(p.q - anchor.q, p.r - anchor.r))).collect();
    let reach: Vec<BTreeMap<Hex, u32>> = units.iter().map(|(r, _)| combat::reachable(world, *r)).collect();

    // Units furthest from their formation spot choose first.
    let mut order: Vec<usize> = (0..units.len()).collect();
    order.sort_by_key(|&i| std::cmp::Reverse(units[i].1.distance(ideal[i])));

    let mut taken: Vec<Hex> = Vec::new();
    let mut out = Vec::new();
    for i in order {
        let pick = reach[i]
            .keys()
            .filter(|h| !taken.contains(h))
            .min_by_key(|h| (h.distance(ideal[i]), h.distance(target), **h))
            .copied();
        if let Some(h) = pick {
            taken.push(h);
            out.push((units[i].0, h));
        }
    }
    out
}
