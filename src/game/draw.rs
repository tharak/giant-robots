//! Drawing for units and bases, with gizmos every frame. A unit is a shape for
//! its tier, in its faction's colour; a unit that has acted is dimmed. A town is
//! a white keep on a dark disc, so it shows on any faction colour.

use bevy::prelude::*;

use super::{Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::rules::snapshot;
use crate::sim::{Acted, HexPos, Tier, Town, Unit, territory};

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

/// One tier's shape, drawn around `centre` at `size` (1.0 is the normal size).
fn draw_shape(gizmos: &mut Gizmos, centre: Vec2, tier: Tier, colour: Color, size: f32) {
    let radius = HEX_SIZE * ZOOM * 0.42 * size;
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

/// A unit's token: a dark outline with the shape in white on top, so it stands
/// out on any faction colour. A unit that has acted is grey.
fn draw_token(gizmos: &mut Gizmos, centre: Vec2, tier: Tier, acted: bool) {
    let inner = if acted { Color::srgb(0.6, 0.6, 0.62) } else { Color::srgb(0.98, 0.98, 1.0) };
    draw_shape(gizmos, centre, tier, Color::srgb(0.02, 0.02, 0.04), 1.3);
    draw_shape(gizmos, centre, tier, inner, 1.0);
}

/// Draws each unit as its tier's shape: villager circle, pikeman square,
/// knight triangle, hero hexagon.
pub fn draw_units(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let units: Vec<(Hex, Tier, bool)> = {
        let mut q = world.query::<(&HexPos, &Unit, &Acted)>();
        q.iter(world).map(|(p, u, acted)| (p.0, u.tier, acted.0)).collect()
    };
    for (hex, tier, acted) in units {
        draw_token(&mut gizmos, world_pos(hex), tier, acted);
    }
}

/// Whether a bought unit could stand on `hex`: free land inside your province.
pub fn can_place(world: &mut World, hex: Hex) -> bool {
    let Some(province) = territory::province_of(world, hex).filter(|p| p.owner == 0) else { return false };
    let taken = snapshot(world).iter().any(|u| u.hex == hex);
    !taken && !territory::is_town(world, hex) && territory::is_land(world, hex) && province.tiles.binary_search(&hex).is_ok()
}

/// Where a bought unit of the chosen tier would stand: a ghost of its token on
/// the hovered tile, if the tile is free and inside your province.
pub fn draw_preview(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let (Some(tier), Some(hex)) = (s.placing, s.hover) else { return };
    if !can_place(&mut s.world, hex) {
        return;
    }
    draw_shape(&mut gizmos, world_pos(hex), tier, Color::srgba(1.0, 1.0, 1.0, 0.8), 1.0);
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
