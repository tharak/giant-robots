//! Drawing for units and bases, with gizmos every frame. A unit is a shape for
//! its tier, in its faction's colour; a unit that has acted is dimmed. A town is
//! a white keep on a dark disc, so it shows on any faction colour.

use bevy::prelude::*;

use super::{Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{Acted, HexPos, Side, Tier, Town, Unit};

fn faction_colour(side: u8) -> Color {
    match side {
        0 => Color::srgb(0.25, 0.6, 1.0),
        1 => Color::srgb(1.0, 0.35, 0.3),
        _ => Color::srgb(0.45, 0.85, 0.35),
    }
}

/// Points of a regular `n`-gon around `centre`, closed.
fn polygon(centre: Vec2, radius: f32, n: usize, turn: f32) -> Vec<Vec2> {
    let mut pts: Vec<Vec2> = (0..n)
        .map(|i| {
            let a = turn + std::f32::consts::TAU * i as f32 / n as f32;
            centre + Vec2::from_angle(a) * radius
        })
        .collect();
    pts.push(pts[0]);
    pts
}

/// Draws each unit as its tier's shape: villager circle, pikeman square,
/// knight triangle, hero hexagon.
pub fn draw_units(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let units: Vec<(Hex, u8, Tier, bool)> = {
        let mut q = world.query::<(&HexPos, &Side, &Unit, &Acted)>();
        q.iter(world).map(|(p, side, u, acted)| (p.0, side.0, u.tier, acted.0)).collect()
    };
    let radius = HEX_SIZE * ZOOM * 0.42;
    for (hex, side, tier, acted) in units {
        let centre = world_pos(hex);
        let mut colour = faction_colour(side);
        if acted {
            let c = colour.to_srgba();
            colour = Color::srgba(c.red * 0.5, c.green * 0.5, c.blue * 0.5, 1.0);
        }
        match tier {
            Tier::Villager => {
                gizmos.circle_2d(Isometry2d::from_translation(centre), radius * 0.7, colour);
            }
            Tier::Pikeman => {
                gizmos.linestrip_2d(polygon(centre, radius * 0.8, 4, std::f32::consts::FRAC_PI_4), colour);
            }
            Tier::Knight => {
                gizmos.linestrip_2d(polygon(centre, radius, 3, std::f32::consts::FRAC_PI_2), colour);
            }
            Tier::Hero => {
                gizmos.linestrip_2d(polygon(centre, radius, 6, 0.0), colour);
                gizmos.linestrip_2d(polygon(centre, radius * 0.45, 3, -std::f32::consts::FRAC_PI_2), colour);
            }
        }
    }
}

/// A castle outline, centred on the origin and about 2 units wide.
fn keep_outline(centre: Vec2, scale: f32) -> Vec<Vec<Vec2>> {
    let p = |x: f32, y: f32| centre + Vec2::new(x, y) * scale;
    vec![
        vec![p(-1.0, -0.8), p(1.0, -0.8), p(1.0, 0.5), p(0.65, 0.5), p(0.65, 0.8), p(0.25, 0.8), p(0.25, 0.5), p(-0.25, 0.5), p(-0.25, 0.8), p(-0.65, 0.8), p(-0.65, 0.5), p(-1.0, 0.5), p(-1.0, -0.8)],
        vec![p(-0.25, -0.8), p(-0.25, -0.35), p(0.25, -0.35), p(0.25, -0.8)],
    ]
}

/// Every town: a white keep on a dark disc.
pub fn draw_bases(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let towns: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Town)>();
        q.iter(world).map(|(p, _)| p.0).collect()
    };
    let size = HEX_SIZE * ZOOM;
    for hex in towns {
        let centre = world_pos(hex);
        gizmos.circle_2d(Isometry2d::from_translation(centre), size * 0.55, Color::srgb(0.05, 0.05, 0.08));
        gizmos.circle_2d(Isometry2d::from_translation(centre), size * 0.56, Color::srgb(0.95, 0.95, 0.95));
        for line in keep_outline(centre, size * 0.32) {
            gizmos.linestrip_2d(line, Color::srgb(0.95, 0.95, 0.95));
        }
    }
}
