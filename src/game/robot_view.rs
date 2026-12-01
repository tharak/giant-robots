//! Wireframe robots, drawn in the style of a strategy game's unit outlines. Each
//! part is an outline coloured by its condition: green intact, yellow damaged,
//! red destroyed (with a cross). Drawn with gizmos every frame, so it follows
//! the sim without any spawned meshes.

use bevy::prelude::*;

use super::{Session, ZOOM, world_pos};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{BANDITS, Body, Castle, Condition, HexPos, Side, Slot, Status, Town, combat};

const INTACT: Color = Color::srgb(0.35, 1.0, 0.45);
const DAMAGED: Color = Color::srgb(1.0, 0.9, 0.2);
const DESTROYED: Color = Color::srgb(1.0, 0.25, 0.2);
const DERELICT: Color = Color::srgb(0.6, 0.6, 0.6);

/// Parts in robot units, with the robot's centre at the origin and its height
/// about 3 units. Rectangles are (centre, width, height).
const PARTS: [(Slot, Vec2, Vec2); 7] = [
    (Slot::Head, Vec2::new(0.0, 1.05), Vec2::new(0.5, 0.5)),
    (Slot::Torso, Vec2::new(0.0, 0.2), Vec2::new(1.0, 1.1)),
    (Slot::LeftArm, Vec2::new(-0.85, 0.2), Vec2::new(0.35, 0.95)),
    (Slot::RightArm, Vec2::new(0.85, 0.2), Vec2::new(0.35, 0.95)),
    (Slot::LeftLeg, Vec2::new(-0.35, -1.0), Vec2::new(0.4, 1.0)),
    (Slot::RightLeg, Vec2::new(0.35, -1.0), Vec2::new(0.4, 1.0)),
    (Slot::Backpack, Vec2::new(0.0, -0.1), Vec2::new(0.55, 0.35)),
];

fn rect(centre: Vec2, size: Vec2, scale: f32, lying: bool) -> [Vec2; 5] {
    let half = size / 2.0;
    let corners = [
        Vec2::new(-half.x, -half.y),
        Vec2::new(half.x, -half.y),
        Vec2::new(half.x, half.y),
        Vec2::new(-half.x, half.y),
    ];
    let mut out = [Vec2::ZERO; 5];
    for (i, c) in corners.iter().enumerate() {
        let mut p = centre + *c;
        if lying {
            // A downed robot lies on its side.
            p = Vec2::new(-p.y, p.x);
        }
        out[i] = p * scale;
    }
    out[4] = out[0];
    out
}

fn condition_colour(c: Condition, dead: bool, spent: bool) -> Color {
    if dead {
        return DERELICT;
    }
    let colour = match c {
        Condition::Intact => INTACT,
        Condition::Damaged => DAMAGED,
        Condition::Destroyed => DESTROYED,
    };
    if spent {
        // A unit with nothing left to do this turn is shown dimmed.
        let s = colour.to_srgba();
        return Color::srgba(s.red * 0.35, s.green * 0.35, s.blue * 0.35, 1.0);
    }
    colour
}

/// Draws every robot on the map. Uses the bypassed `ResMut` so the text and
/// visuals are not rebuilt just because the outlines were.
pub fn draw_robots(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let selected = s.selected;
    let group = s.group.clone();
    let world = &mut s.world;
    let robots: Vec<(Entity, Hex, u8, bool, Body)> = {
        let mut q = world.query::<(Entity, &HexPos, &Side, &Status, &Body)>();
        q.iter(world).map(|(e, p, side, st, body)| (e, p.0, side.0, st.alive, *body)).collect()
    };
    let unit = HEX_SIZE * ZOOM * 0.3;
    for (robot, hex, side, alive, body) in robots {
        let centre = world_pos(hex);
        let fighting = combat::is_fighter(world, robot);
        let dead = !alive || (!fighting && side != BANDITS);
        let lying = world.get::<Status>(robot).is_some_and(|st| st.prone);
        let spent = combat::is_spent(world, robot);

        let ring_colour = if side == BANDITS {
            Color::srgb(0.7, 0.35, 0.85)
        } else {
            faction_colour(side)
        };
        gizmos.circle_2d(Isometry2d::from_translation(centre), HEX_SIZE * ZOOM * 0.62, ring_colour);

        for (slot, at, size) in PARTS {
            let condition = if dead { Condition::Destroyed } else { body.condition(slot) };
            let colour = condition_colour(condition, dead, spent);
            let pts = rect(at, size, unit, lying);
            gizmos.linestrip_2d(pts.map(|p| centre + p), colour);
            if condition == Condition::Destroyed {
                let (a, b) = (rect(at, size, unit, lying)[0], rect(at, size, unit, lying)[2]);
                gizmos.line_2d(centre + a, centre + b, colour);
                let (c, d) = (rect(at, size, unit, lying)[1], rect(at, size, unit, lying)[3]);
                gizmos.line_2d(centre + c, centre + d, colour);
            }
        }
        if selected == Some(robot) || group.contains(&robot) {
            gizmos.circle_2d(Isometry2d::from_translation(centre), HEX_SIZE * ZOOM * 0.8, Color::srgb(1.0, 0.95, 0.3));
        }
    }
}

fn faction_colour(side: u8) -> Color {
    match side {
        0 => Color::srgb(0.25, 0.6, 1.0),
        1 => Color::srgb(1.0, 0.35, 0.3),
        _ => Color::srgb(0.45, 0.85, 0.35),
    }
}

/// A castle outline in robot units: a keep with three battlements, centred on
/// the origin and about 2 units wide.
fn keep_outline(centre: Vec2, scale: f32) -> Vec<Vec<Vec2>> {
    let p = |x: f32, y: f32| centre + Vec2::new(x, y) * scale;
    vec![
        // Walls and the battlements along the top.
        vec![p(-1.0, -0.8), p(1.0, -0.8), p(1.0, 0.5), p(0.65, 0.5), p(0.65, 0.8), p(0.25, 0.8), p(0.25, 0.5), p(-0.25, 0.5), p(-0.25, 0.8), p(-0.65, 0.8), p(-0.65, 0.5), p(-1.0, 0.5), p(-1.0, -0.8)],
        // Gate.
        vec![p(-0.25, -0.8), p(-0.25, -0.35), p(0.25, -0.35), p(0.25, -0.8)],
    ]
}

/// Draws every town and castle: a white keep on a dark disc, so the base shows
/// over any faction colour. Castles are smaller, in amber.
pub fn draw_bases(mut s: ResMut<Session>, mut gizmos: Gizmos) {
    let s = s.bypass_change_detection();
    let world = &mut s.world;
    let sites: Vec<(Hex, bool)> = {
        let mut q = world.query::<(&HexPos, Option<&Town>, Option<&Castle>)>();
        q.iter(world).filter(|(_, t, k)| t.is_some() || k.is_some()).map(|(p, t, _)| (p.0, t.is_some())).collect()
    };
    let hex_size = HEX_SIZE * ZOOM;
    for (hex, is_town) in sites {
        let centre = world_pos(hex);
        if is_town {
            gizmos.circle_2d(Isometry2d::from_translation(centre), hex_size * 0.55, Color::srgb(0.05, 0.05, 0.08));
            gizmos.circle_2d(Isometry2d::from_translation(centre), hex_size * 0.56, Color::srgb(0.95, 0.95, 0.95));
            for line in keep_outline(centre, hex_size * 0.32) {
                gizmos.linestrip_2d(line, Color::srgb(0.95, 0.95, 0.95));
            }
        } else {
            for line in keep_outline(centre, hex_size * 0.2) {
                gizmos.linestrip_2d(line, Color::srgb(1.0, 0.8, 0.3));
            }
        }
    }
}
