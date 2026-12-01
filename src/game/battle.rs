//! The battle view: draws the sim, turns clicks and keys into commands, and
//! runs the rivals' turns at a readable pace.

use bevy::prelude::*;
use bevy::window::PrimaryWindow;

use super::text;
use super::{
    DEFAULT_VIEW_SCALE, HeaderText, LogText, MAX_VIEW_SCALE, MIN_VIEW_SCALE, PANEL_W, PanelText, Palette, Scoped, Screen,
    Session, Visual, ZOOM, biome_index, camera_centre, world_pos,
};
use bevy::input::mouse::AccumulatedMouseScroll;
use crate::hex::Hex;
use crate::mapgen::{HEX_SIZE, Terrain};
use crate::sim::combat::{self, plan_shot};
use crate::sim::{self, BanditCamp, Castle, Command, HexPos, Outcome, Owner, Side, Slot, Status, Town, TileBiome, TileTerrain, Turn, territory};
use crate::voronoi::biomes::Biome;

/// Seconds between rival actions, so the player can follow them.
const AI_STEP: f32 = 0.35;

pub fn enter_battle(
    mut commands: Commands,
    choice: Res<super::Choice>,
    palette: Res<Palette>,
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

    commands.insert_resource(Session {
        world,
        selected: None,
        group: Vec::new(),
        town: None,
        hover: None,
        scale: DEFAULT_VIEW_SCALE,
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
        s.group.clear();
        s.town = None;
        act(s, Command::EndTurn);
        return;
    }
    if keys.just_pressed(KeyCode::KeyD) {
        s.detail = !s.detail;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::KeyZ) {
        s.arm = Slot::LeftArm;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::KeyX) {
        s.arm = Slot::RightArm;
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::KeyQ) {
        s.aim = next_aim(s.aim);
        s.dirty = true;
    }
    if keys.just_pressed(KeyCode::Escape) {
        s.selected = None;
        s.group.clear();
        s.town = None;
        s.dirty = true;
    }
    if let Some(town) = s.town {
        for (key, preset) in [(KeyCode::Digit1, 0), (KeyCode::Digit2, 1), (KeyCode::Digit3, 2)] {
            if keys.just_pressed(key) {
                act(s, Command::Buy { town, preset });
            }
        }
    }
    if let Some(sel) = s.selected {
        if keys.just_pressed(KeyCode::KeyO) {
            let open = s.world.get::<Status>(sel).is_some_and(|st| st.cockpit_open);
            act(s, if open { Command::CloseCockpit(sel) } else { Command::OpenCockpit(sel) });
        }
        if keys.just_pressed(KeyCode::KeyS) {
            act(s, Command::StandUp(sel));
        }
        if keys.just_pressed(KeyCode::KeyC) {
            let at = s.world.get::<HexPos>(sel).map(|p| p.0);
            if let Some(at) = at {
                act(s, Command::BuildCastle { at });
            }
        }
    }

    if mouse.just_pressed(MouseButton::Left)
        && let Some(cursor) = window.cursor_position()
    {
        let size = Vec2::new(window.width(), window.height());
        let shift = keys.pressed(KeyCode::ShiftLeft) || keys.pressed(KeyCode::ShiftRight);
        if cursor.x < size.x - PANEL_W {
            click(s, cursor, size, shift);
        }
    }
}

fn next_aim(aim: Option<Slot>) -> Option<Slot> {
    let order = [None, Some(Slot::Head), Some(Slot::Torso), Some(Slot::LeftLeg), Some(Slot::RightLeg), Some(Slot::Backpack)];
    let i = order.iter().position(|a| *a == aim).unwrap_or(0);
    order[(i + 1) % order.len()]
}

fn click(s: &mut Session, cursor: Vec2, window: Vec2, shift: bool) {
    let hex = super::hex_at_cursor(s, cursor, window);
    let occupant = robot_at(&mut s.world, hex);
    let mine = |w: &World, r: Entity| owner(w, r) == 0 && combat::is_fighter(w, r);
    match occupant {
        Some(r) if mine(&s.world, r) => {
            if shift {
                match s.group.iter().position(|g| *g == r) {
                    Some(i) => {
                        s.group.remove(i);
                    }
                    None => s.group.push(r),
                }
            } else {
                s.group = vec![r];
            }
            s.selected = Some(r);
            s.town = None;
        }
        Some(target) if owner(&s.world, target) != 0 && s.selected.is_some() => {
            let (attacker, arm, aim) = (s.selected.unwrap(), s.arm, s.aim);
            act(s, Command::Attack { attacker, target, arm, aim });
        }
        None if !s.group.is_empty() => move_group(s, hex),
        None if territory::is_town(&s.world, hex) && territory::owner_at(&s.world, hex) == Some(0) => {
            s.selected = None;
            s.group.clear();
            s.town = Some(hex);
        }
        _ => {
            s.selected = None;
            s.group.clear();
            s.town = None;
        }
    }
    s.dirty = true;
}

/// Moves the group in formation onto `target`, each unit taking its planned hex.
fn move_group(s: &mut Session, target: Hex) {
    let group = s.group.clone();
    let plan = sim::formation::plan(&mut s.world, &group, target);
    if plan.is_empty() {
        s.message = "No unit in the group can get there.".into();
        return;
    }
    let (mut moved, mut blocked) = (0, 0);
    for (robot, to) in plan {
        if s.world.get::<HexPos>(robot).map(|p| p.0) == Some(to) {
            continue;
        }
        match sim::apply_command(&mut s.world, Command::Move { robot, to }) {
            Ok(()) => moved += 1,
            Err(_) => blocked += 1,
        }
    }
    s.message = if blocked > 0 { format!("{moved} moved, {blocked} blocked") } else { format!("{moved} moved") };
}

/// Plays one rival command per step.
pub fn ai_turn(time: Res<Time>, mut s: ResMut<Session>) {
    if s.outcome != Outcome::Ongoing || s.world.resource::<Turn>().side == 0 {
        return;
    }
    if !s.ai_timer.tick(time.delta()).just_finished() {
        return;
    }
    let s = &mut *s;
    let side = s.world.resource::<Turn>().side;
    let cmd = sim::ai::next_command(&mut s.world, side).unwrap_or(Command::EndTurn);
    act(s, cmd);
}

/// Zoom with the wheel or +/-, track the hovered hex, and place the camera.
pub fn view_controls(
    mut s: ResMut<Session>,
    scroll: Res<AccumulatedMouseScroll>,
    keys: Res<ButtonInput<KeyCode>>,
    window: Single<&Window, With<PrimaryWindow>>,
    mut cams: Query<(&mut Transform, &mut Projection), With<Camera2d>>,
) {
    let size = Vec2::new(window.width(), window.height());
    let mut scale = s.scale;
    if scroll.delta.y != 0.0 {
        scale *= 1.0 - scroll.delta.y * 0.1;
    }
    if keys.just_pressed(KeyCode::Equal) {
        scale *= 0.9;
    }
    if keys.just_pressed(KeyCode::Minus) {
        scale /= 0.9;
    }
    let scale = scale.clamp(MIN_VIEW_SCALE, MAX_VIEW_SCALE);
    if scale != s.scale {
        s.scale = scale;
        s.dirty = true;
    }

    let hover = window
        .cursor_position()
        .filter(|c| c.x < size.x - PANEL_W)
        .map(|c| super::hex_at_cursor(&s, c, size));
    if hover != s.hover {
        s.hover = hover;
        s.dirty = true;
    }

    let centre = camera_centre(&s);
    for (mut transform, mut projection) in &mut cams {
        transform.translation = centre.extend(0.0);
        if let Projection::Orthographic(ortho) = &mut *projection {
            ortho.scale = s.scale;
        }
    }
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

/// Redraws the map overlays, robots and labels after any change to the sim.
pub fn sync_visuals(mut commands: Commands, mut s: ResMut<Session>, palette: Res<Palette>, old: Query<Entity, With<Visual>>) {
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
    let group = if on_turn { s.group.clone() } else { Vec::new() };
    let hover = s.hover;
    let town = s.town;
    let arm = s.arm;
    let aim = s.aim;
    let world = &mut s.world;

    // Where the group would stop if it moved onto the hovered hex.
    let preview = match hover {
        Some(h) if !group.is_empty() => sim::formation::plan(world, &group, h),
        _ => Vec::new(),
    };
    for (_, to) in &preview {
        let p = world_pos(*to);
        commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.ghost.clone()), Transform::from_xyz(p.x, p.y, 0.7)));
    }

    // Territory: tint owned tiles, and mark towns, camps and castles.
    let tiles: Vec<(Hex, Option<u8>, bool, bool, bool)> = {
        let mut q = world.query::<(&HexPos, &Owner, Option<&Town>, Option<&BanditCamp>, Option<&Castle>)>();
        q.iter(world).map(|(p, o, t, c, k)| (p.0, o.0, t.is_some(), c.is_some(), k.is_some())).collect()
    };
    for (hex, owner, is_town, is_camp, is_castle) in &tiles {
        let p = world_pos(*hex);
        if let Some(f) = owner {
            commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.tint[*f as usize].clone()), Transform::from_xyz(p.x, p.y, 0.2)));
        }
        if *is_town {
            let coins = territory::tile_entity(world, *hex).and_then(|t| world.get::<Town>(t)).map_or(0, |t| t.coins);
            let mat = owner.map_or(palette.neutral.clone(), |f| palette.faction[f as usize].clone());
            commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(mat), Transform::from_xyz(p.x, p.y, 0.9)));
            commands.spawn((
                Scoped,
                Visual,
                Text2d::new(format!("TOWN {coins}g")),
                TextFont::from_font_size(9.0),
                TextColor(Color::WHITE),
                Transform::from_xyz(p.x, p.y + HEX_SIZE * ZOOM * 0.75, 3.0),
            ));
        }
        if *is_camp {
            let coins = territory::tile_entity(world, *hex).and_then(|t| world.get::<BanditCamp>(t)).map_or(0, |c| c.coins);
            commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.camp.clone()), Transform::from_xyz(p.x, p.y, 0.9)));
            commands.spawn((
                Scoped,
                Visual,
                Text2d::new(format!("CAMP {coins}")),
                TextFont::from_font_size(9.0),
                TextColor(Color::srgb(0.8, 0.6, 0.9)),
                Transform::from_xyz(p.x, p.y + HEX_SIZE * ZOOM * 0.75, 3.0),
            ));
        }
        if *is_castle {
            commands.spawn((
                Scoped,
                Visual,
                Text2d::new("KEEP"),
                TextFont::from_font_size(9.0),
                TextColor(Color::WHITE),
                Transform::from_xyz(p.x, p.y + HEX_SIZE * ZOOM * 0.75, 3.0),
            ));
        }
    }
    if let Some(t) = town {
        let p = world_pos(t);
        commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.select.clone()), Transform::from_xyz(p.x, p.y, 2.0)));
    }

    // Movement and attack overlays for the selected robot, on the player's turn.
    let robots: Vec<(Entity, Hex, u8, bool)> = {
        let mut q = world.query::<(Entity, &HexPos, &Side, &Status)>();
        q.iter(world).map(|(e, p, side, st)| (e, p.0, side.0, st.alive)).collect()
    };
    if let Some(sel) = selected {
        let here = world.get::<HexPos>(sel).map(|p| p.0);
        for hex in combat::reachable(world, sel).keys() {
            if Some(*hex) != here {
                let p = world_pos(*hex);
                commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.reach.clone()), Transform::from_xyz(p.x, p.y, 0.5)));
            }
        }
        for (e, hex, side, alive) in &robots {
            if *side != 0 && *alive && plan_shot(world, sel, *e, arm, aim).is_ok() {
                let p = world_pos(*hex);
                commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.target.clone()), Transform::from_xyz(p.x, p.y, 2.5)));
            }
        }
    }

    for (e, hex, _, _) in robots {
        let p = world_pos(hex);
        commands.spawn((
            Scoped,
            Visual,
            Text2d::new(text::robot_label(world, e)),
            TextFont::from_font_size(10.0),
            TextColor(Color::WHITE),
            Transform::from_xyz(p.x, p.y - HEX_SIZE * ZOOM * 1.05, 3.0),
        ));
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
