//! Attack animations. The sim resolves a shot at once; this layer reads the
//! `Shot` events it logs and plays a short animation for each weapon type:
//! vulcan tracers, a beam rifle line, a lobbed cannon shell, and a saber arc.
//! Animations are drawn with gizmos and never change game state.

use bevy::prelude::*;

use super::{Session, ZOOM, world_pos};
use crate::mapgen::HEX_SIZE;
use crate::sim::{Event, EventLog, HexPos, Loadout};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    /// Rapid machine gun: a burst of short tracers.
    Gun,
    /// Beam rifle: a bright line that fades.
    Beam,
    /// Heavy cannon: a shell lobbed in an arc, then an explosion.
    Cannon,
    /// Beam saber: a slash across the target.
    Saber,
}

impl Kind {
    /// The animation for a weapon item, by its catalog id.
    pub fn for_item(id: &str) -> Kind {
        match id {
            "beam_rifle" => Kind::Beam,
            "heavy_cannon" => Kind::Cannon,
            "beam_saber" => Kind::Saber,
            _ => Kind::Gun,
        }
    }

    fn duration(self) -> f32 {
        match self {
            Kind::Gun => 0.55,
            Kind::Beam => 0.45,
            Kind::Cannon => 1.0,
            Kind::Saber => 0.4,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Effect {
    pub kind: Kind,
    pub from: Vec2,
    pub to: Vec2,
    pub hit: bool,
    pub elapsed: f32,
}

/// Animations waiting to play, and how far into the event log we have read.
#[derive(Resource, Default)]
pub struct Effects {
    pub seen: usize,
    pub active: Vec<Effect>,
}

impl Effects {
    pub fn reset(&mut self) {
        self.seen = 0;
        self.active.clear();
    }
}

/// Starts an animation for each new attack in the event log.
pub fn collect(mut s: ResMut<Session>, mut fx: ResMut<Effects>) {
    let world = &mut s.world;
    let events: Vec<Event> = world.resource::<EventLog>().0.get(fx.seen..).unwrap_or(&[]).to_vec();
    fx.seen = world.resource::<EventLog>().0.len();
    for event in events {
        let Event::Shot { attacker, target, arm, hit, .. } = event else { continue };
        let Some(from) = world.get::<HexPos>(attacker).map(|p| world_pos(p.0)) else { continue };
        let Some(to) = world.get::<HexPos>(target).map(|p| world_pos(p.0)) else { continue };
        let id = world.get::<Loadout>(attacker).and_then(|l| l.item(arm)).map_or("", |i| i.id);
        fx.active.push(Effect { kind: Kind::for_item(id), from, to, hit, elapsed: 0.0 });
    }
}

/// Plays every active animation for one frame, then drops the finished ones.
pub fn play(time: Res<Time>, mut fx: ResMut<Effects>, mut gizmos: Gizmos) {
    let dt = time.delta_secs();
    for e in fx.active.iter_mut() {
        e.elapsed += dt;
        draw(&mut gizmos, e);
    }
    fx.active.retain(|e| e.elapsed < e.kind.duration());
}

fn draw(g: &mut Gizmos, e: &Effect) {
    let t = (e.elapsed / e.kind.duration()).clamp(0.0, 1.0);
    let d = e.to - e.from;
    let dir = d.normalize_or_zero();
    let perp = Vec2::new(-dir.y, dir.x);
    let unit = HEX_SIZE * ZOOM;
    let impact = if e.hit { Color::srgb(1.0, 0.3, 0.25) } else { Color::srgb(0.7, 0.7, 0.7) };

    match e.kind {
        Kind::Gun => {
            // Three tracers, each a little behind the last.
            for i in 0..3 {
                let start = (t - i as f32 * 0.12).clamp(0.0, 1.0);
                let end = (start + 0.15).min(1.0);
                let off = perp * (i as f32 - 1.0) * 2.5;
                g.line_2d(e.from + d * start + off, e.from + d * end + off, Color::srgb(1.0, 0.85, 0.4));
            }
            if e.hit && t > 0.85 {
                let k = (t - 0.85) / 0.15;
                g.circle_2d(Isometry2d::from_translation(e.to), unit * 0.2 * k, impact);
            }
        }
        Kind::Beam => {
            let fade = 1.0 - t * 0.6;
            let beam = Color::srgba(0.4, 0.9, 1.0, fade);
            let core = Color::srgba(1.0, 1.0, 1.0, fade);
            g.line_2d(e.from, e.to, beam);
            g.line_2d(e.from + perp * 1.5, e.to + perp * 1.5, core);
            if e.hit {
                g.circle_2d(Isometry2d::from_translation(e.to), unit * (0.2 + 0.4 * t), impact);
            }
        }
        Kind::Cannon => {
            let flight = 0.7;
            if t < flight {
                // Shell arcs up and comes down on the target.
                let p = (t / flight).min(1.0);
                let arc = unit * 1.2 * (std::f32::consts::PI * p).sin();
                let at = e.from.lerp(e.to, p) + Vec2::new(0.0, arc);
                let trail = e.from.lerp(e.to, (p - 0.15).max(0.0)) + Vec2::new(0.0, unit * 1.2 * (std::f32::consts::PI * (p - 0.15).max(0.0)).sin());
                g.line_2d(trail, at, Color::srgba(1.0, 0.6, 0.2, 0.6));
                g.circle_2d(Isometry2d::from_translation(at), 3.0, Color::srgb(1.0, 0.7, 0.3));
            } else {
                let k = (t - flight) / (1.0 - flight);
                let colour = if e.hit { Color::srgba(1.0, 0.55, 0.2, 1.0 - k) } else { Color::srgba(0.7, 0.7, 0.7, 1.0 - k) };
                g.circle_2d(Isometry2d::from_translation(e.to), unit * (0.15 + 0.5 * k), colour);
            }
        }
        Kind::Saber => {
            // A slash swept across the target, drawn in the attack direction.
            let base = dir.to_angle();
            let sweep = (t * 2.0).min(1.0) * 110f32.to_radians();
            let start = base - 55f32.to_radians();
            let radius = unit * 0.55;
            let colour = if e.hit { Color::srgb(1.0, 0.9, 0.9) } else { Color::srgb(0.6, 0.6, 0.7) };
            let points: Vec<Vec2> = (0..=12)
                .map(|i| {
                    let a = start + sweep * i as f32 / 12.0;
                    e.to + Vec2::from_angle(a) * radius
                })
                .collect();
            g.linestrip_2d(points, colour);
        }
    }
}
