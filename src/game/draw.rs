//! Drawing for units and bases, with gizmos every frame. A unit is a shape for
//! its tier, in its faction's colour; a unit that has acted is dimmed. A town is
//! a white keep on a dark disc, so it shows on any faction colour.

use bevy::prelude::*;

use super::{Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::rules::snapshot;
use crate::sim::{Acted, HexPos, Side, Tier, Town, Unit, territory};

/// A closed rectangle around `centre` with `size`, scaled by `scale`.
fn rect(centre: Vec2, size: Vec2, scale: f32) -> Vec<Vec2> {
    let h = size / 2.0;
    let corners = [Vec2::new(-h.x, -h.y), Vec2::new(h.x, -h.y), Vec2::new(h.x, h.y), Vec2::new(-h.x, h.y), Vec2::new(-h.x, -h.y)];
    corners.iter().map(|c| (centre + *c) * scale).collect()
}

/// One unit's silhouette in robot units (about 2.5 tall), as rectangles and lines.
struct Silhouette {
    rects: &'static [(Vec2, Vec2)],
    lines: &'static [(Vec2, Vec2)],
}

/// Original robot art, one silhouette per tier: villager, an agile scout with a
/// gatling arm and a blade; pikeman, a balanced mech with a rifle and a beam
/// saber; knight, a heavy mech with a cannon arm; hero, a tall crested mech.
const SILHOUETTES: [Silhouette; 4] = [
    // Villager (agile): slim frame, long legs, visor head, gatling arm, blade.
    Silhouette {
        rects: &[
            (Vec2::new(0.0, 1.2), Vec2::new(0.4, 0.4)),
            (Vec2::new(0.0, 0.35), Vec2::new(0.6, 1.0)),
            (Vec2::new(0.5, 0.3), Vec2::new(0.25, 1.0)),
            (Vec2::new(-0.5, 0.3), Vec2::new(0.25, 0.9)),
            (Vec2::new(0.0, -0.25), Vec2::new(0.5, 0.3)),
            (Vec2::new(-0.2, -1.2), Vec2::new(0.2, 1.2)),
            (Vec2::new(0.2, -1.2), Vec2::new(0.2, 1.2)),
            (Vec2::new(0.75, -0.2), Vec2::new(0.4, 0.2)),
        ],
        lines: &[
            (Vec2::new(-0.6, -0.5), Vec2::new(-0.9, -1.3)),
            (Vec2::new(0.0, 1.45), Vec2::new(0.0, 1.8)),
        ],
    },
    // Pikeman (balanced): medium frame, rifle in the right hand, beam saber at the left.
    Silhouette {
        rects: &[
            (Vec2::new(0.0, 1.15), Vec2::new(0.45, 0.45)),
            (Vec2::new(0.0, 0.25), Vec2::new(0.85, 1.1)),
            (Vec2::new(-0.55, 0.6), Vec2::new(0.3, 0.3)),
            (Vec2::new(0.55, 0.6), Vec2::new(0.3, 0.3)),
            (Vec2::new(-0.3, -1.0), Vec2::new(0.35, 1.0)),
            (Vec2::new(0.3, -1.0), Vec2::new(0.35, 1.0)),
            (Vec2::new(0.7, -0.2), Vec2::new(0.2, 1.4)),
        ],
        lines: &[(Vec2::new(-0.7, -0.5), Vec2::new(-0.95, -1.5))],
    },
    // Knight (heavy): bulky torso and legs, a cannon on the right arm, a shoulder pack.
    Silhouette {
        rects: &[
            (Vec2::new(0.0, 1.1), Vec2::new(0.55, 0.5)),
            (Vec2::new(0.0, 0.15), Vec2::new(1.2, 1.1)),
            (Vec2::new(-0.85, 0.1), Vec2::new(0.4, 0.9)),
            (Vec2::new(0.9, -0.1), Vec2::new(0.5, 1.1)),
            (Vec2::new(1.2, -0.5), Vec2::new(0.9, 0.3)),
            (Vec2::new(-0.35, -1.0), Vec2::new(0.5, 1.0)),
            (Vec2::new(0.35, -1.0), Vec2::new(0.5, 1.0)),
            (Vec2::new(0.0, 0.6), Vec2::new(0.6, 0.35)),
        ],
        lines: &[(Vec2::new(-0.25, 1.1), Vec2::new(0.25, 1.1))],
    },
    // Hero: tall head with a crest, broad chest with a diamond core, cape line.
    Silhouette {
        rects: &[
            (Vec2::new(0.0, 1.3), Vec2::new(0.5, 0.5)),
            (Vec2::new(0.0, 0.25), Vec2::new(1.2, 1.2)),
            (Vec2::new(-0.98, 0.3), Vec2::new(0.3, 1.0)),
            (Vec2::new(0.98, 0.3), Vec2::new(0.3, 1.0)),
            (Vec2::new(-0.4, -1.0), Vec2::new(0.45, 1.0)),
            (Vec2::new(0.4, -1.0), Vec2::new(0.45, 1.0)),
        ],
        lines: &[
            (Vec2::new(0.0, 1.6), Vec2::new(0.0, 2.0)),
            (Vec2::new(-0.2, 1.9), Vec2::new(0.0, 2.0)),
            (Vec2::new(0.2, 1.9), Vec2::new(0.0, 2.0)),
            (Vec2::new(-0.6, -0.6), Vec2::new(0.6, -0.6)),
        ],
    },
];

/// A unit as original robot art in its faction colour, with a white border
/// around every part. Higher tiers are drawn larger. Acted units are dimmed.
fn draw_robot(gizmos: &mut Gizmos, centre: Vec2, tier: Tier, side: u8, acted: bool) {
    let base = faction_colour(side);
    let colour = if acted {
        let c = base.to_srgba();
        Color::srgba(c.red * 0.5, c.green * 0.5, c.blue * 0.5, 1.0)
    } else {
        base
    };
    let scale = HEX_SIZE * ZOOM * 0.16 * [0.7, 0.85, 1.0, 1.15][tier as usize];
    let border = Color::srgb(1.0, 1.0, 1.0);
    let silhouette = &SILHOUETTES[tier as usize];
    gizmos.circle_2d(Isometry2d::from_translation(centre), HEX_SIZE * ZOOM * 0.5, border);
    gizmos.circle_2d(Isometry2d::from_translation(centre), HEX_SIZE * ZOOM * 0.46, colour);
    for (at, size) in silhouette.rects {
        let outer: Vec<Vec2> = rect(*at, *size, scale * 1.2).into_iter().map(|p| centre + p).collect();
        gizmos.linestrip_2d(outer, border);
        let inner: Vec<Vec2> = rect(*at, *size, scale).into_iter().map(|p| centre + p).collect();
        gizmos.linestrip_2d(inner, colour);
    }
    for (from, to) in silhouette.lines {
        gizmos.line_2d(centre + *from * scale * 1.2, centre + *to * scale * 1.2, border);
        gizmos.line_2d(centre + *from * scale, centre + *to * scale, colour);
    }
}

fn faction_colour(side: u8) -> Color {
    match side {
        0 => Color::srgb(0.25, 0.6, 1.0),
        1 => Color::srgb(1.0, 0.35, 0.3),
        _ => Color::srgb(0.45, 0.85, 0.35),
    }
}

/// Draws each unit as a wireframe robot in its faction colour.
pub fn draw_units(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let units: Vec<(Hex, u8, Tier, bool)> = {
        let mut q = world.query::<(&HexPos, &Side, &Unit, &Acted)>();
        q.iter(world).map(|(p, side, u, acted)| (p.0, side.0, u.tier, acted.0)).collect()
    };
    for (hex, side, tier, acted) in units {
        draw_robot(&mut gizmos, world_pos(hex), tier, side, acted);
    }
}

/// Whether a bought unit could stand on `hex`: free land inside your province.
pub fn can_place(world: &mut World, hex: Hex) -> bool {
    let Some(province) = territory::province_of(world, hex).filter(|p| p.owner == 0) else { return false };
    let taken = snapshot(world).iter().any(|u| u.hex == hex);
    !taken && !territory::is_town(world, hex) && territory::is_land(world, hex) && province.tiles.binary_search(&hex).is_ok()
}

/// Where a bought unit of the chosen tier would stand: a ghost robot on the
/// hovered tile, if the tile is free and inside your province.
pub fn draw_preview(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let (Some(tier), Some(hex)) = (s.placing, s.hover) else { return };
    if !can_place(&mut s.world, hex) {
        return;
    }
    draw_robot(&mut gizmos, world_pos(hex), tier, 0, false);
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
