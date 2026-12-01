//! Exact cells and the neighbour graph from a Delaunay triangulation.
//! Every triangle edge joins two sites whose cells share a border; a cell is
//! the map rectangle cut by the perpendicular bisector to each neighbour.

use delaunator::{Point, next_halfedge, triangulate};

use super::Vec2;

#[derive(Clone, Debug)]
pub struct Delaunay {
    pub points: Vec<Vec2>,
    /// Site indices, three per triangle.
    pub triangles: Vec<usize>,
    pub neighbors: Vec<Vec<usize>>,
}

impl Delaunay {
    pub fn build(sites: &[Vec2]) -> Self {
        let pts: Vec<Point> = sites.iter().map(|s| Point { x: s.x as f64, y: s.y as f64 }).collect();
        let t = triangulate(&pts);
        let mut neighbors = vec![Vec::new(); sites.len()];
        for e in 0..t.triangles.len() {
            let (a, b) = (t.triangles[e], t.triangles[next_halfedge(e)]);
            neighbors[a].push(b);
            neighbors[b].push(a);
        }
        for n in &mut neighbors {
            n.sort_unstable();
            n.dedup();
        }
        Self { points: sites.to_vec(), triangles: t.triangles, neighbors }
    }

    /// The exact cell of site `i`, clipped to `[0, w] × [0, h]`.
    pub fn cell_polygon(&self, i: usize, w: f32, h: f32) -> Vec<Vec2> {
        let mut poly = vec![Vec2::new(0.0, 0.0), Vec2::new(w, 0.0), Vec2::new(w, h), Vec2::new(0.0, h)];
        let s = self.points[i];
        for &j in &self.neighbors[i] {
            let o = self.points[j];
            poly = clip_half_plane(&poly, (s + o) * 0.5, o - s);
            if poly.is_empty() {
                break;
            }
        }
        poly
    }
}

/// Keeps the part of `poly` where `(p - origin) · normal <= 0`.
pub fn clip_half_plane(poly: &[Vec2], origin: Vec2, normal: Vec2) -> Vec<Vec2> {
    let side = |p: Vec2| (p - origin).dot(normal);
    let mut out = Vec::with_capacity(poly.len() + 1);
    for k in 0..poly.len() {
        let (a, b) = (poly[k], poly[(k + 1) % poly.len()]);
        let (da, db) = (side(a), side(b));
        if da <= 0.0 {
            out.push(a);
        }
        if (da < 0.0 && db > 0.0) || (da > 0.0 && db < 0.0) {
            out.push(a + (b - a) * (da / (da - db)));
        }
    }
    out
}

/// Shoelace area.
pub fn polygon_area(poly: &[Vec2]) -> f32 {
    let mut a = 0.0;
    for k in 0..poly.len() {
        let (p, q) = (poly[k], poly[(k + 1) % poly.len()]);
        a += p.x * q.y - q.x * p.y;
    }
    a.abs() * 0.5
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cells_tile_the_map() {
        let sites = vec![Vec2::new(20.0, 20.0), Vec2::new(80.0, 25.0), Vec2::new(50.0, 70.0), Vec2::new(10.0, 60.0)];
        let d = Delaunay::build(&sites);
        let total: f32 = (0..sites.len()).map(|i| polygon_area(&d.cell_polygon(i, 100.0, 100.0))).sum();
        assert!((total - 10_000.0).abs() < 1.0, "cells should cover the map, got {total}");
    }
}
