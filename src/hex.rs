//! Pointy-top hex math in axial coordinates. Pure, no ECS.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BinaryHeap, HashMap};

use bevy::math::Vec2;

const SQRT3: f32 = 1.732_050_8;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Default)]
pub struct Hex {
    pub q: i32,
    pub r: i32,
}

pub const DIRECTIONS: [Hex; 6] = [
    Hex { q: 1, r: 0 },
    Hex { q: 1, r: -1 },
    Hex { q: 0, r: -1 },
    Hex { q: -1, r: 0 },
    Hex { q: -1, r: 1 },
    Hex { q: 0, r: 1 },
];

impl Hex {
    pub const fn new(q: i32, r: i32) -> Self {
        Self { q, r }
    }

    /// Converts from "odd-r" offset coordinates (odd rows shifted right).
    pub fn from_offset(col: i32, row: i32) -> Self {
        Self { q: col - (row - (row & 1)) / 2, r: row }
    }

    pub fn add(self, o: Hex) -> Hex {
        Hex { q: self.q + o.q, r: self.r + o.r }
    }

    pub fn neighbors(self) -> [Hex; 6] {
        DIRECTIONS.map(|d| self.add(d))
    }

    pub fn distance(self, o: Hex) -> i32 {
        let (dq, dr) = (self.q - o.q, self.r - o.r);
        (dq.abs() + dr.abs() + (dq + dr).abs()) / 2
    }

    /// Pixel centre with the hex's `size` (circumradius).
    pub fn to_pixel(self, size: f32) -> Vec2 {
        Vec2::new(SQRT3 * size * (self.q as f32 + self.r as f32 / 2.0), 1.5 * size * self.r as f32)
    }

    /// The hex containing a pixel point.
    pub fn from_pixel(p: Vec2, size: f32) -> Hex {
        let q = (SQRT3 / 3.0 * p.x - p.y / 3.0) / size;
        let r = (2.0 / 3.0 * p.y) / size;
        Hex::round_axial(q, r)
    }

    fn round_axial(q: f32, r: f32) -> Hex {
        let (x, z) = (q, r);
        let y = -x - z;
        let (mut rx, ry, mut rz) = (x.round(), y.round(), z.round());
        let (dx, dy, dz) = ((rx - x).abs(), (ry - y).abs(), (rz - z).abs());
        if dx > dy && dx > dz {
            rx = -ry - rz;
        } else if dy <= dz {
            rz = -rx - ry;
        }
        Hex { q: rx as i32, r: rz as i32 }
    }

    /// The hex nearest to fractional axial coordinates.
    pub fn round_frac(q: f32, r: f32) -> Hex {
        Hex::round_axial(q, r)
    }

    /// Every hex within `radius` steps of `self`, including `self`.
    pub fn within(self, radius: i32) -> Vec<Hex> {
        let mut out = Vec::new();
        for dq in -radius..=radius {
            for dr in (-radius).max(-dq - radius)..=radius.min(-dq + radius) {
                out.push(self.add(Hex::new(dq, dr)));
            }
        }
        out
    }

    /// Hexes on the straight line from `self` to `o`, both ends included.
    pub fn line_to(self, o: Hex) -> Vec<Hex> {
        let n = self.distance(o);
        if n == 0 {
            return vec![self];
        }
        (0..=n)
            .map(|i| {
                let t = i as f32 / n as f32;
                let q = self.q as f32 + (o.q - self.q) as f32 * t + 1e-6;
                let r = self.r as f32 + (o.r - self.r) as f32 * t + 1e-6;
                Hex::round_axial(q, r)
            })
            .collect()
    }
}

/// Cheapest path from `start` to `goal` over hexes where `cost` returns
/// `Some(step_cost)`, with total cost at most `max_cost`. Dijkstra over
/// the hex grid; `goal` itself must be enterable.
pub fn find_path(start: Hex, goal: Hex, max_cost: u32, cost: impl Fn(Hex) -> Option<u32>) -> Option<Vec<Hex>> {
    let mut best: HashMap<Hex, u32> = HashMap::new();
    let mut came: HashMap<Hex, Hex> = HashMap::new();
    let mut heap = BinaryHeap::new();
    best.insert(start, 0);
    heap.push(Reverse((0u32, start)));
    while let Some(Reverse((g, at))) = heap.pop() {
        if at == goal {
            let mut path = vec![goal];
            let mut cur = goal;
            while let Some(&prev) = came.get(&cur) {
                path.push(prev);
                cur = prev;
            }
            path.reverse();
            return Some(path);
        }
        if g > *best.get(&at).unwrap_or(&u32::MAX) {
            continue;
        }
        for n in at.neighbors() {
            let Some(c) = cost(n) else { continue };
            let ng = g + c;
            if ng > max_cost {
                continue;
            }
            if ng < *best.get(&n).unwrap_or(&u32::MAX) {
                best.insert(n, ng);
                came.insert(n, at);
                heap.push(Reverse((ng, n)));
            }
        }
    }
    None
}

/// Every hex reachable from `start` for at most `max_cost`, with the cheapest
/// cost to reach it. Ordered by hex, so callers iterate deterministically.
pub fn costs_from(start: Hex, max_cost: u32, cost: impl Fn(Hex) -> Option<u32>) -> BTreeMap<Hex, u32> {
    let mut best: HashMap<Hex, u32> = HashMap::new();
    let mut heap = BinaryHeap::new();
    best.insert(start, 0);
    heap.push(Reverse((0u32, start)));
    while let Some(Reverse((g, at))) = heap.pop() {
        if g > *best.get(&at).unwrap_or(&u32::MAX) {
            continue;
        }
        for n in at.neighbors() {
            let Some(c) = cost(n) else { continue };
            let ng = g + c;
            if ng <= max_cost && ng < *best.get(&n).unwrap_or(&u32::MAX) {
                best.insert(n, ng);
                heap.push(Reverse((ng, n)));
            }
        }
    }
    best.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distances_match_the_ring_sizes() {
        let o = Hex::new(0, 0);
        assert_eq!(o.within(1).len(), 7);
        assert_eq!(o.within(2).len(), 19);
        assert!(o.within(3).iter().all(|h| o.distance(*h) <= 3));
        assert_eq!(Hex::new(2, -1).distance(Hex::new(-1, 2)), 3);
    }

    #[test]
    fn pixel_round_trip() {
        for q in -5..=5 {
            for r in -5..=5 {
                let h = Hex::new(q, r);
                assert_eq!(Hex::from_pixel(h.to_pixel(16.0), 16.0), h);
            }
        }
    }

    #[test]
    fn line_has_distance_plus_one_hexes() {
        let (a, b) = (Hex::new(-3, 1), Hex::new(4, -2));
        let line = a.line_to(b);
        assert_eq!(line.len() as i32, a.distance(b) + 1);
        assert_eq!(line[0], a);
        assert_eq!(*line.last().unwrap(), b);
    }

    #[test]
    fn path_avoids_blocked_hexes_and_respects_cost() {
        let wall = |h: Hex| if h.q == 1 && h.r < 3 { None } else { Some(1) };
        let path = find_path(Hex::new(0, 0), Hex::new(2, 0), 20, wall).expect("reachable");
        assert!(path.iter().all(|h| wall(*h).is_some()));
        // The wall (q=1, r<3) forces a detour through r=3: seven steps.
        assert_eq!(path.len() as i32 - 1, 7);
        assert!(find_path(Hex::new(0, 0), Hex::new(2, 0), 6, wall).is_none());
    }
}
