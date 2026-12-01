//! Owner maps: which site owns each pixel.

use super::Vec2;
use super::metric::{Metric, SiteIndex};

pub const NO_OWNER: u32 = u32::MAX;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OwnerGrid {
    pub w: u32,
    pub h: u32,
    pub owner: Vec<u32>,
}

impl OwnerGrid {
    #[inline]
    pub fn at(&self, x: u32, y: u32) -> u32 {
        self.owner[(y * self.w + x) as usize]
    }

    /// Owners of pixels on the map's edge.
    pub fn edge_owners(&self) -> Vec<u32> {
        let mut out = Vec::new();
        for x in 0..self.w {
            out.push(self.at(x, 0));
            out.push(self.at(x, self.h - 1));
        }
        for y in 0..self.h {
            out.push(self.at(0, y));
            out.push(self.at(self.w - 1, y));
        }
        out.sort_unstable();
        out.dedup();
        out
    }
}

/// Nearest site at every pixel centre.
pub fn voronoi_grid(sites: &[Vec2], w: u32, h: u32, metric: Metric) -> OwnerGrid {
    let index = SiteIndex::new(sites, metric);
    let mut owner = vec![NO_OWNER; (w * h) as usize];
    for y in 0..h {
        for x in 0..w {
            let c = Vec2::new(x as f32 + 0.5, y as f32 + 0.5);
            owner[(y * w + x) as usize] = index.nearest(c).map_or(NO_OWNER, |i| i as u32);
        }
    }
    OwnerGrid { w, h, owner }
}
