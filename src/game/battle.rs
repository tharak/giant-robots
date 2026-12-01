//! The battle view: draws the sim, turns clicks and keys into commands, and
//! runs the enemy's turn at a readable pace.

use bevy::prelude::*;
use bevy::window::PrimaryWindow;

use super::text;
use super::{
    HeaderText, LogText, PANEL_W, PanelText, Palette, Scoped, Screen, Session, Visual, ZOOM, biome_index, world_pos,
};
use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::combat::{self, plan_shot};
use crate::mapgen::Terrain;
use crate::sim::{self, Command, HexPos, Outcome, Side, Slot, Status, TileBiome, TileTerrain, Turn};
use crate::voronoi::biomes::Biome;

/// Seconds between enemy actions, so the player can follow them.
const AI_STEP: f32 = 0.35;

pub fn enter_battle(
    mut commands: Commands,
    choice: Res<super::Choice>,
    palette: Res<Palette>,
    mut cams: Query<&mut Transform, With<Camera2d>>,
) {
    let mut world = sim::scenario::skirmish_with(choice.seed, Some(choice.preset));

    let tiles: Vec<(Hex, Terrain, Biome)> = {
        let mut q = world.query::<(&HexPos, &TileTerrain, &TileBiome)>();
        q.iter(&world).map(|(p, t, b)| (p.0, t.0, b.0)).collect()
    };
    let (mut lo, mut hi) = (Vec2::splat(f32::MAX), Vec2::splat(f32::MIN));
    for (hex, _, _) in &tiles {
        let p = hex.to_pixel(HEX_SIZE);
        lo = lo.min(p);
        hi = hi.max(p);
    }
    let map_center = (lo + hi) / 2.0 * ZOOM;

    for (hex, _, biome) in &tiles {
        let p = world_pos(*hex);
        commands.spawn((
            Scoped,
            Mesh2d(palette.hex.clone()),
            MeshMaterial2d(palette.biome[biome_index(*biome)].clone()),
            Transform::from_xyz(p.x, p.y, 0.0),
        ));
    }

    // Shift the view so the map sits left of the panel.
    for mut cam in &mut cams {
        cam.translation = Vec3::new(map_center.x + PANEL_W / 2.0, map_center.y, 0.0);
    }

    commands.insert_resource(Session {
        world,
        selected: None,
        detail: false,
        arm: Slot::LeftArm,
        aim: None,
        message: String::new(),
        dirty: true,
        ai_timer: Timer::from_seconds(AI_STEP, TimerMode::Repeating),
        map_center,
        outcome: Outcome::Ongoing,
    });

    let text_font = TextFont::from_font_size(13.0);
    commands.spawn((
        Scoped,
        HeaderText,
        Text::new(""),
        text_font.clone(),
        TextColor(Color::WHITE),
        Node { position_type: PositionType::Absolute, left: Val::Px(12.0), top: Val::Px(10.0), ..default() },
    ));
    commands.spawn((
        Scoped,
        PanelText,
        Text::new(""),
        text_font.clone(),
        TextColor(Color::srgb(0.85, 0.9, 1.0)),
        Node {
            position_type: PositionType::Absolute,
            right: Val::Px(0.0),
            top: Val::Px(0.0),
            width: Val::Px(PANEL_W),
            height: Val::Percent(100.0),
            padding: UiRect::all(Val::Px(12.0)),
            ..default()
        },
        BackgroundColor(Color::srgba(0.05, 0.07, 0.1, 0.94)),
    ));
    commands.spawn((
        Scoped,
        LogText,
        Text::new(""),
        text_font,
        TextColor(Color::srgb(0.75, 0.8, 0.9)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(12.0),
            bottom: Val::Px(10.0),
            width: Val::Px(560.0),
            padding: UiRect::all(Val::Px(8.0)),
            ..default()
        },
        BackgroundColor(Color::srgba(0.05, 0.07, 0.1, 0.8)),
    ));
}

/// Runs a command and reports refusals in the message line.
fn act(s: &mut Session, cmd: Command) {
    match sim::apply_command(&mut s.world, cmd) {
        Ok(()) => {
            s.message.clear();
            s.dirty = true;
        }
        Err(e) => s.message = format!("Can't do that: {}", text::explain(e)),
    }
}

fn player_turn(s: &Session) -> bool {
    s.world.resource::<Turn>().side == 0 && s.outcome == Outcome::Ongoing
}

fn owner(world: &World, robot: Entity) -> u8 {
    world.get::<Side>(robot).map_or(u8::MAX, |s| s.0)
}

/// The living robot standing on `hex`, if any.
fn robot_at(world: &mut World, hex: Hex) -> Option<Entity> {
    let mut q = world.query::<(Entity, &HexPos, &Status)>();
    q.iter(world).find(|(_, p, st)| p.0 == hex && st.alive).map(|(e, _, _)| e)
}

pub fn input(
    mut s: ResMut<Session>,
    mouse: Res<ButtonInput<MouseButton>>,
    keys: Res<ButtonInput<KeyCode>>,
    window: Single<&Window, With<PrimaryWindow>>,
) {
    if !player_turn(&s) {
        return;
    }
    let s = &mut *s;

    if keys.just_pressed(KeyCode::KeyE) {
        s.selected = None;
        act(s, Command::EndTurn);
        return;
    }
    if keys.just_pressed(KeyCode::KeyD) {
        s.detail = !s.detail;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::Digit1) {
        s.arm = Slot::LeftArm;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::Digit2) {
        s.arm = Slot::RightArm;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::KeyQ) {
        s.aim = next_aim(s.aim);
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::Escape) {
        s.selected = None;
        s.dirty = true;
    }
    if let Some(sel) = s.selected {
        if keys.just_pressed(KeyCode::KeyO) {
            let open = s.world.get::<Status>(sel).is_some_and(|st| st.cockpit_open);
            act(s, if open { Command::CloseCockpit(sel) } else { Command::OpenCockpit(sel) });
        }
        if keys.just_pressed(KeyCode::KeyS) {
            act(s, Command::StandUp(sel));
        }
    }

    if mouse.just_pressed(MouseButton::Left)
        && let Some(cursor) = window.cursor_position()
    {
        let size = Vec2::new(window.width(), window.height());
        if cursor.x < size.x - PANEL_W {
            click(s, cursor, size);
        }
    }
}

fn next_aim(aim: Option<Slot>) -> Option<Slot> {
    let order = [None, Some(Slot::Head), Some(Slot::Torso), Some(Slot::LeftLeg), Some(Slot::RightLeg), Some(Slot::Backpack)];
    let i = order.iter().position(|a| *a == aim).unwrap_or(0);
    order[(i + 1) % order.len()]
}

fn click(s: &mut Session, cursor: Vec2, window: Vec2) {
    let hex = super::hex_at_cursor(s, cursor, window);
    let occupant = robot_at(&mut s.world, hex);
    let mine = |w: &World, r: Entity| owner(w, r) == 0 && combat::is_fighter(w, r);
    match (s.selected, occupant) {
        (_, Some(r)) if mine(&s.world, r) => {
            s.selected = Some(r);
            s.dirty = true;
        }
        (Some(sel), Some(target)) if owner(&s.world, target) != 0 => {
            let (arm, aim) = (s.arm, s.aim);
            act(s, Command::Attack { attacker: sel, target, arm, aim });
        }
        (Some(sel), None) if combat::reachable(&mut s.world, sel).contains_key(&hex) => {
            act(s, Command::Move { robot: sel, to: hex });
        }
        _ => {
            s.selected = None;
            s.dirty = true;
        }
    }
}

/// Plays one enemy command per step.
pub fn ai_turn(time: Res<Time>, mut s: ResMut<Session>) {
    if s.outcome != Outcome::Ongoing || s.world.resource::<Turn>().side != 1 {
        return;
    }
    if !s.ai_timer.tick(time.delta()).just_finished() {
        return;
    }
    let s = &mut *s;
    let cmd = sim::ai::next_command(&mut s.world, 1).unwrap_or(Command::EndTurn);
    act(s, cmd);
}

pub fn check_outcome(mut s: ResMut<Session>, mut next: ResMut<NextState<Screen>>) {
    if s.outcome != Outcome::Ongoing {
        return;
    }
    let outcome = sim::outcome(&mut s.world);
    if outcome != Outcome::Ongoing {
        s.outcome = outcome;
        next.set(Screen::Over);
    }
}

/// Redraws the robots, highlights and rings after any change to the sim.
pub fn sync_visuals(
    mut commands: Commands,
    mut s: ResMut<Session>,
    palette: Res<Palette>,
    old: Query<Entity, With<Visual>>,
) {
    if !s.dirty {
        return;
    }
    s.dirty = false;
    for e in &old {
        commands.entity(e).despawn();
    }

    // Read the overlay inputs before borrowing the world.
    let on_turn = player_turn(&s);
    let selected = s.selected.filter(|_| on_turn);
    let arm = s.arm;
    let aim = s.aim;
    let world = &mut s.world;
    let robots: Vec<(Entity, Hex, u8, bool)> = {
        let mut q = world.query::<(Entity, &HexPos, &Side, &Status)>();
        q.iter(world).map(|(e, p, side, st)| (e, p.0, side.0, st.alive)).collect()
    };

    // Movement and attack overlays for the selected robot, on the player's turn.
    if let Some(sel) = selected {
        let here = world.get::<HexPos>(sel).map(|p| p.0);
        for hex in combat::reachable(world, sel).keys() {
            if Some(*hex) != here {
                commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.reach.clone()), Transform::from_xyz(world_pos(*hex).x, world_pos(*hex).y, 0.5)));
            }
        }
        for (e, hex, side, alive) in &robots {
            if *side != 0 && *alive && plan_shot(world, sel, *e, arm, aim).is_ok() {
                let p = world_pos(*hex);
                commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.target.clone()), Transform::from_xyz(p.x, p.y, 2.5)));
            }
        }
    }

    for (e, hex, side, alive) in robots {
        let p = world_pos(hex);
        let fighting = combat::is_fighter(world, e);
        let color = if !alive || !fighting {
            palette.wreck.clone()
        } else if side == 0 {
            palette.player.clone()
        } else {
            palette.enemy.clone()
        };
        commands.spawn((Scoped, Visual, Mesh2d(palette.disc.clone()), MeshMaterial2d(color), Transform::from_xyz(p.x, p.y, 1.0)));
        commands.spawn((
            Scoped,
            Visual,
            Text2d::new(text::robot_label(world, e)),
            TextFont::from_font_size(10.0),
            TextColor(Color::WHITE),
            Transform::from_xyz(p.x, p.y - HEX_SIZE * ZOOM * 1.05, 3.0),
        ));
        if selected == Some(e) {
            commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.select.clone()), Transform::from_xyz(p.x, p.y, 2.0)));
        }
    }
}

pub fn update_text(
    mut s: ResMut<Session>,
    mut header: Query<&mut Text, (With<HeaderText>, Without<PanelText>, Without<LogText>)>,
    mut panel: Query<&mut Text, (With<PanelText>, Without<HeaderText>, Without<LogText>)>,
    mut log: Query<&mut Text, (With<LogText>, Without<HeaderText>, Without<PanelText>)>,
) {
    if !s.is_changed() {
        return;
    }
    for mut t in &mut header {
        t.0 = text::header(&s);
    }
    let body = text::panel(&mut s);
    for mut t in &mut panel {
        t.0 = body.clone();
    }
    for mut t in &mut log {
        t.0 = text::log(&s.world);
    }
}
