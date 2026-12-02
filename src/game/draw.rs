//! Drawing for bases and the hex grid, with gizmos every frame, and the robot
//! sprites. A town is a white keep on a dark disc, so it shows on any faction
//! colour. Units are the white robot art tinted in their faction's colour; a
//! unit that has acted is dimmed.

use bevy::prelude::*;

use super::{Palette, Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{BANDITS, HexPos, Tier, Town};

/// The robot sheet is four tiers down and four colours across; each cell is this many pixels square.
const CELL: f32 = 512.0;

/// The tint for a side: the faction colours, and a dusty brown for bandits.
pub fn tint(side: u8) -> Color {
    match side {
        0 => Color::srgb(0.25, 0.6, 1.0),
        1 => Color::srgb(1.0, 0.35, 0.3),
        2 => Color::srgb(0.45, 0.85, 0.35),
        BANDITS => Color::srgb(0.72, 0.52, 0.3),
        _ => Color::WHITE,
    }
}

/// A robot of `tier` for `side`, drawn at `size` pixels. Acted units are dimmed.
pub fn robot(palette: &Palette, tier: Tier, side: u8, acted: bool, size: f32) -> Sprite {
    let c = tint(side).to_srgba();
    let dim = if acted { 0.5 } else { 1.0 };
    let row = tier as usize as f32;
    Sprite {
        image: palette.robots.clone(),
        rect: Some(Rect::new(0.0, row * CELL, CELL, (row + 1.0) * CELL)),
        custom_size: Some(Vec2::splat(size)),
        color: Color::srgb(c.red * dim, c.green * dim, c.blue * dim),
        ..default()
    }
}

/// A castle: a dimmed-when-acted block in its side's colour, standing on its tile.
/// There is no castle art yet, so this is a plain block.
pub fn castle(side: u8, acted: bool, size: f32) -> Sprite {
    let c = tint(side).to_srgba();
    let dim = if acted { 0.5 } else { 1.0 };
    Sprite::from_color(Color::srgb(c.red * dim, c.green * dim, c.blue * dim), Vec2::new(size * 0.6, size * 0.9))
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

/// Draws a thin outline around every hex, so the grid reads clearly.
pub fn draw_hex_borders(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let hexes: Vec<Hex> = {
        let mut q = world.query::<&HexPos>();
        q.iter(world).map(|p| p.0).collect()
    };
    let r = HEX_SIZE * ZOOM * 0.97;
    let border = Color::srgba(0.04, 0.06, 0.09, 0.7);
    for hex in hexes {
        let c = world_pos(hex);
        // Pointy-top hex corners, closed.
        let pts: Vec<Vec2> = (0..=6)
            .map(|i| c + Vec2::from_angle(std::f32::consts::FRAC_PI_6 + std::f32::consts::TAU * (i % 6) as f32 / 6.0) * r)
            .collect();
        gizmos.linestrip_2d(pts, border);
    }
}
