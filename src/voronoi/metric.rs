//! Distance metrics and nearest-site queries.

use super::Vec2;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub enum Metric {
    /// Straight-line distance: borders at any angle.
    #[default]
    Euclidean,
    /// |dx| + |dy|: borders of horizontal, vertical and 45° pieces.
    Manhattan,
    /// max(|dx|, |dy|): boxy borders.
    Chebyshev,
}

pub fn distance(a: Vec2, b: Vec2, metric: Metric) -> f32 {
    let (dx, dy) = ((a.x - b.x).abs(), (a.y - b.y).abs());
    match metric {
        Metric::Euclidean => (dx * dx + dy * dy).sqrt(),
        Metric::Manhattan => dx + dy,
        Metric::Chebyshev => dx.max(dy),
    }
}

/// Sites sorted by x, for fast nearest queries over whole images. Every
/// metric is at least |dx|, so a sweep outward from the query's x can stop
/// once |dx| passes the current answer. Ties go to the lower index.
#[derive(Clone, Debug)]
pub struct SiteIndex {
    sorted: Vec<(f32, f32, usize)>,
    metric: Metric,
}

impl SiteIndex {
    pub fn new(sites: &[Vec2], metric: Metric) -> Self {
        let mut sorted: Vec<(f32, f32, usize)> = sites.iter().enumerate().map(|(i, s)| (s.x, s.y, i)).collect();
        sorted.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.2.cmp(&b.2)));
        Self { sorted, metric }
    }

    /// Nearest site index, or `None` when there are no sites.
    pub fn nearest(&self, p: Vec2) -> Option<usize> {
        let mut best: Option<usize> = None;
        let mut best_d = f32::INFINITY;
        let start = self.sorted.partition_point(|s| s.0 < p.x);
        let consider = |x: f32, y: f32, i: usize, best: &mut Option<usize>, best_d: &mut f32| {
            let d = distance(Vec2::new(x, y), p, self.metric);
            if d < *best_d || (d == *best_d && best.is_some_and(|b| i < b)) {
                *best_d = d;
                *best = Some(i);
            }
        };
        for &(x, y, i) in &self.sorted[start..] {
            if x - p.x > best_d {
                break;
            }
            consider(x, y, i, &mut best, &mut best_d);
        }
        for &(x, y, i) in self.sorted[..start].iter().rev() {
            if p.x - x > best_d {
                break;
            }
            consider(x, y, i, &mut best, &mut best_d);
        }
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn index_agrees_with_brute_force() {
        let sites: Vec<Vec2> = (0..30).map(|i| Vec2::new((i * 37 % 100) as f32, (i * 53 % 80) as f32)).collect();
        for metric in [Metric::Euclidean, Metric::Manhattan, Metric::Chebyshev] {
            let index = SiteIndex::new(&sites, metric);
            for y in 0..80 {
                for x in 0..100 {
                    let p = Vec2::new(x as f32 + 0.5, y as f32 + 0.5);
                    let brute = (0..sites.len())
                        .min_by(|&a, &b| distance(sites[a], p, metric).total_cmp(&distance(sites[b], p, metric)).then(a.cmp(&b)));
                    assert_eq!(index.nearest(p), brute);
                }
            }
        }
    }
}
