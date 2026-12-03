//! Drawing for the hex grid, with gizmos every frame, and the sprites for units,
//! towns and rebel bases. The art is drawn as it is: the hex already shows the
//! owner's colour. A unit that has acted is dimmed.

use std::collections::HashMap;

use bevy::prelude::*;

use super::{Palette, Session, ZOOM, world_pos};
use crate::hex::{DIRECTIONS, Hex};
use crate::mapgen::HEX_SIZE;
use crate::sim::rules;
use crate::sim::{FACTIONS, HexPos, Owner, REBELS, Tier};

/// The robot sheet is four tiers down and four colours across; each cell is this many pixels square.
const CELL: f32 = 512.0;

/// The colour of a faction, as the hexes it owns are painted.
pub fn faction_colour(side: u8) -> Color {
    match side {
        0 => Color::srgb_u8(0x4d, 0x65, 0xb4),
        1 => Color::srgb_u8(0xb3, 0x38, 0x31),
        _ => Color::srgb_u8(0x54, 0x7e, 0x64),
    }
}

/// A robot of `tier` for `side`, drawn at `size` pixels. Acted units are dimmed.
pub fn robot(palette: &Palette, tier: Tier, side: u8, acted: bool, size: f32) -> Sprite {
    let row = tier as usize as f32;
    Sprite {
        image: palette.robots.clone(),
        rect: Some(Rect::new(0.0, row * CELL, CELL, (row + 1.0) * CELL)),
        custom_size: Some(Vec2::splat(size)),
        color: dimmed(side_colour(side), acted),
        ..default()
    }
}

/// Rebels are a light black, so they read apart from the factions. Hexes carry
/// the faction colours; units and bases are drawn as they are, except rebels.
pub fn side_colour(side: u8) -> Color {
    if side == REBELS { Color::srgb(0.36, 0.36, 0.39) } else { Color::WHITE }
}

/// A picture of `image` in `colour`, `size` pixels square.
pub fn picture(image: Handle<Image>, colour: Color, size: f32) -> Sprite {
    Sprite { image, color: colour, custom_size: Some(Vec2::splat(size)), ..default() }
}

/// A tower, dimmed when it has acted.
pub fn tower(palette: &Palette, side: u8, acted: bool, size: f32) -> Sprite {
    picture(palette.tower.clone(), dimmed(side_colour(side), acted), size)
}

/// A colour darkened by half when `acted`.
pub fn dimmed(colour: Color, acted: bool) -> Color {
    let c = colour.to_srgba();
    let dim = if acted { 0.5 } else { 1.0 };
    Color::srgb(c.red * dim, c.green * dim, c.blue * dim)
}

/// How far each hex corner is rounded off, as a share of the hex's circumradius.
pub const HEX_CORNER: f32 = 0.3;

/// Points on each corner arc of a rounded hex.
const ARC_POINTS: usize = 7;

/// The outline of a pointy-top hex with circumradius `r` and rounded corners, centred on
/// the origin. It is made of six corner arcs of `ARC_POINTS` points each, going around the
/// hex. Corner `i` is at 30° + 60°·i; the straight edge between corners `i` and `i + 1`
/// joins the last point of arc `i` to the first point of arc `i + 1`.
pub fn rounded_hex(r: f32) -> Vec<Vec2> {
    let rc = r * HEX_CORNER;
    // The corner arcs are centred on a smaller hexagon, so each arc stays rc from the edges.
    let centre_r = r - rc * 2.0 / 3f32.sqrt();
    let mut pts = Vec::with_capacity(6 * ARC_POINTS);
    for i in 0..6 {
        // An arc runs between the normals of the two edges beside its corner.
        let corner = std::f32::consts::FRAC_PI_6 + std::f32::consts::TAU * i as f32 / 6.0;
        let centre = Vec2::from_angle(corner) * centre_r;
        for s in 0..ARC_POINTS {
            let a = corner - std::f32::consts::FRAC_PI_6 + std::f32::consts::FRAC_PI_3 * s as f32 / (ARC_POINTS - 1) as f32;
            pts.push(centre + Vec2::from_angle(a) * rc);
        }
    }
    pts
}

/// Draws the outline of every hex, so the grid reads clearly. An edge shared by two hexes
/// of the same faction is not drawn, so each faction's land reads as one region.
pub fn draw_hex_borders(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let owners: HashMap<Hex, Option<u8>> = {
        let mut q = world.query::<(&HexPos, &Owner)>();
        q.iter(world).map(|(p, o)| (p.0, o.0)).collect()
    };
    let r = HEX_SIZE * ZOOM * 0.97;
    let neutral = Color::srgba(0.04, 0.06, 0.09, 0.7);
    let outline = rounded_hex(r);
    for (&hex, &owner) in &owners {
        // Every owned hex is outlined in its owner's colour; neutral hexes stay dark.
        let border = owner.filter(|f| *f < FACTIONS).map_or(neutral, faction_colour);
        let c = world_pos(hex);
        for (k, dir) in DIRECTIONS.iter().enumerate() {
            let allied = owner.is_some_and(|f| f < FACTIONS) && owners.get(&hex.add(*dir)) == Some(&owner);
            if allied {
                continue;
            }
            // Direction k points at the edge whose normal is at -60°·k, which is edge (5 - k).
            let edge = (5 + 6 - k) % 6;
            let next = (edge + 1) % 6;
            // The edge with the rounded corner arcs on either side of it.
            let pts: Vec<Vec2> = (edge * ARC_POINTS..=edge * ARC_POINTS + ARC_POINTS - 1)
                .chain(next * ARC_POINTS..=next * ARC_POINTS + ARC_POINTS - 1)
                .map(|i| c + outline[i])
                .collect();
            gizmos.linestrip_2d(pts, border);
        }
    }
}

/// A shield at the middle of every empty owned hex that something defends, with one
/// gold chevron for each point of defence. Hexes with a unit on them get no shield.
pub fn draw_shields(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let owned: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Owner)>();
        q.iter(world).filter(|(_, o)| o.0.is_some()).map(|(p, _)| p.0).collect()
    };
    let occupied: Vec<Hex> = rules::snapshot(world).iter().map(|u| u.hex).collect();
    for hex in owned {
        if occupied.contains(&hex) {
            continue;
        }
        let power = rules::protection_at(world, hex);
        if power > 0 {
            draw_shield(&mut gizmos, world_pos(hex), power);
        }
    }
}

/// One shield, `power` chevrons high, centred on `centre`.
fn draw_shield(gizmos: &mut Gizmos, centre: Vec2, power: i32) {
    let k = HEX_SIZE * ZOOM * 0.2;
    let outline = |scale: f32| -> Vec<Vec2> {
        [(-0.8, 0.9), (0.8, 0.9), (0.8, 0.1), (0.0, -1.0), (-0.8, 0.1), (-0.8, 0.9)]
            .iter()
            .map(|(x, y)| centre + Vec2::new(*x, *y) * k * scale)
            .collect()
    };
    gizmos.linestrip_2d(outline(1.0), Color::srgb(0.95, 0.95, 0.98));
    gizmos.linestrip_2d(outline(0.8), Color::srgb(0.1, 0.12, 0.16));
    for i in 0..power {
        let y = 0.45 - i as f32 * 0.3;
        let chevron: Vec<Vec2> = [(-0.5, y + 0.2), (0.0, y), (0.5, y + 0.2)].iter().map(|(x, y)| centre + Vec2::new(*x, *y) * k).collect();
        gizmos.linestrip_2d(chevron, Color::srgb(1.0, 0.85, 0.3));
    }
}
