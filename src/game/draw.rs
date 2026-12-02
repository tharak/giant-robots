//! Drawing for the hex grid, with gizmos every frame, and the sprites for units,
//! towns and rebel bases. Units are the white robot art tinted in their side's
//! colour, and a unit that has acted is dimmed.

use bevy::prelude::*;

use super::{Palette, Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{HexPos, REBELS, Tier};

/// The robot sheet is four tiers down and four colours across; each cell is this many pixels square.
const CELL: f32 = 512.0;

/// The tint for a side: the faction colours, and a dusty brown for rebels.
pub fn tint(side: u8) -> Color {
    match side {
        0 => Color::srgb(0.25, 0.6, 1.0),
        1 => Color::srgb(1.0, 0.35, 0.3),
        2 => Color::srgb(0.45, 0.85, 0.35),
        REBELS => Color::srgb(0.72, 0.52, 0.3),
        _ => Color::WHITE,
    }
}

/// A robot of `tier` for `side`, drawn at `size` pixels. Acted units are dimmed.
pub fn robot(palette: &Palette, tier: Tier, side: u8, acted: bool, size: f32) -> Sprite {
    let row = tier as usize as f32;
    Sprite {
        image: palette.robots.clone(),
        rect: Some(Rect::new(0.0, row * CELL, CELL, (row + 1.0) * CELL)),
        custom_size: Some(Vec2::splat(size)),
        color: dimmed(tint(side), acted),
        ..default()
    }
}

/// A picture of `image` in `colour`, `size` pixels square.
pub fn picture(image: Handle<Image>, colour: Color, size: f32) -> Sprite {
    Sprite { image, color: colour, custom_size: Some(Vec2::splat(size)), ..default() }
}

/// A tower: the tower picture in its side's colour, dimmed when it has acted.
pub fn tower(palette: &Palette, side: u8, acted: bool, size: f32) -> Sprite {
    picture(palette.tower.clone(), dimmed(tint(side), acted), size)
}

/// A colour darkened by half when `acted`.
pub fn dimmed(colour: Color, acted: bool) -> Color {
    let c = colour.to_srgba();
    let dim = if acted { 0.5 } else { 1.0 };
    Color::srgb(c.red * dim, c.green * dim, c.blue * dim)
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
