//! The battle view: draws the map, turns clicks and keys into commands, and runs
//! the rivals' turns at a readable pace.

use bevy::input::mouse::AccumulatedMouseScroll;
use bevy::prelude::*;
use bevy::window::PrimaryWindow;

use super::text;
use super::{
    BuildText, DEFAULT_VIEW_SCALE, HeaderText, LogText, Readout, RestartButton, MAX_VIEW_SCALE, MIN_VIEW_SCALE, PANEL_W, PanelText, Palette, Scoped, Screen,
    Session, Visual, ZOOM, camera_centre, world_pos,
};
use crate::hex::Hex;
use crate::mapgen::{HEX_SIZE, Terrain};
use crate::sim::rules::{self, UnitInfo, snapshot};
use crate::sim::{self, Command, HexPos, Outcome, Tier, TileTerrain, Turn, territory};

/// Seconds between rival actions, so the player can follow them.
const AI_STEP: f32 = 0.35;

pub fn enter_battle(mut commands: Commands, choice: Res<super::Choice>, palette: Res<Palette>) {
    let mut world = sim::scenario::skirmish(choice.seed);

    let tiles: Vec<(Hex, Terrain)> = {
        let mut q = world.query::<(&HexPos, &TileTerrain)>();
        q.iter(&world).map(|(p, t)| (p.0, t.0)).collect()
    };
    let (mut lo, mut hi) = (Vec2::splat(f32::MAX), Vec2::splat(f32::MIN));
    for (hex, _) in &tiles {
        let p = hex.to_pixel(HEX_SIZE);
        lo = lo.min(p);
        hi = hi.max(p);
    }
    let map_center = (lo + hi) / 2.0 * ZOOM;

    for (hex, terrain) in &tiles {
        let p = world_pos(*hex);
        let material = if *terrain == Terrain::Water { palette.water.clone() } else { palette.land.clone() };
        commands.spawn((Scoped, Mesh2d(palette.hex.clone()), MeshMaterial2d(material), Transform::from_xyz(p.x, p.y, 0.0)));
    }

    commands.insert_resource(Session {
        world,
        seed: choice.seed,
        selected: None,
        town: None,
        placing: None,
        hover: None,
        scale: DEFAULT_VIEW_SCALE,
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
    // The readouts sit in one row under the header, each in its own colour.
    commands
        .spawn((
            Scoped,
            Node { position_type: PositionType::Absolute, left: Val::Px(12.0), top: Val::Px(86.0), flex_direction: FlexDirection::Row, column_gap: Val::Px(18.0), ..default() },
        ))
        .with_children(|row| {
            for (kind, colour) in [
                (Readout::Coins, Color::srgb(1.0, 0.85, 0.3)),
                (Readout::Upkeep, Color::srgb(1.0, 0.45, 0.4)),
                (Readout::Next, Color::srgb(0.5, 1.0, 0.55)),
                (Readout::Short, Color::srgb(1.0, 0.3, 0.3)),
            ] {
                row.spawn((kind, Text::new(""), TextFont::from_font_size(15.0), TextColor(colour)));
            }
        });
    commands
        .spawn((
            Scoped,
            RestartButton,
            Button,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(12.0),
                top: Val::Px(10.0),
                width: Val::Px(84.0),
                height: Val::Px(28.0),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BackgroundColor(Color::srgb(0.25, 0.3, 0.42)),
        ))
        .with_children(|b| {
            b.spawn((Text::new("Restart"), TextFont::from_font_size(14.0), TextColor(Color::WHITE)));
        });
    commands.spawn((
        Scoped,
        BuildText,
        Text::new(""),
        TextFont::from_font_size(11.0),
        TextColor(Color::srgb(0.6, 0.66, 0.78)),
        Node { position_type: PositionType::Absolute, left: Val::Px(12.0), bottom: Val::Px(2.0), ..default() },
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
            bottom: Val::Px(26.0),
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
            s.placing = None;
            s.dirty = true;
        }
        Err(e) => s.message = format!("Can't do that: {}", text::explain(e)),
    }
}

fn player_turn(s: &Session) -> bool {
    s.world.resource::<Turn>().side == 0 && s.outcome == Outcome::Ongoing
}

/// The unit standing on `hex`, if any.
fn unit_on(world: &mut World, hex: Hex) -> Option<UnitInfo> {
    snapshot(world).into_iter().find(|u| u.hex == hex)
}

/// The most coins any one of your provinces holds: the most a single unit can cost.
pub fn best_treasury(world: &mut World) -> i32 {
    territory::provinces(world, 0).iter().map(|p| territory::coins_in(world, &p.towns)).max().unwrap_or(0)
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

    let hover = window.cursor_position().filter(|c| c.x < size.x - PANEL_W).map(|c| super::hex_at_cursor(&s, c, size));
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
        s.town = None;
        act(s, Command::EndTurn);
        return;
    }
    if keys.just_pressed(KeyCode::Escape) {
        s.selected = None;
        s.town = None;
        s.placing = None;
        s.dirty = true;
    }
    for (key, tier) in [(KeyCode::Digit1, Tier::Villager), (KeyCode::Digit2, Tier::Pikeman), (KeyCode::Digit3, Tier::Knight), (KeyCode::Digit4, Tier::Hero)] {
        if keys.just_pressed(key) {
            if best_treasury(&mut s.world) < tier.price() {
                s.message = format!("Not enough coins for a {} ({} needed).", tier.name(), tier.price());
            } else {
                s.placing = Some(tier);
                s.message = format!("Click a free tile in your province to place a {}.", tier.name());
            }
            s.dirty = true;
        }
    }

    // Placing a unit works like moving one: drag the ghost and let go on the tile to place it.
    let released = if s.placing.is_some() {
        mouse.just_released(MouseButton::Left)
    } else {
        mouse.just_pressed(MouseButton::Left)
    };
    if released
        && let Some(cursor) = window.cursor_position()
    {
        let size = Vec2::new(window.width(), window.height());
        if cursor.x < size.x - PANEL_W {
            click(s, cursor, size);
        }
    }
}

fn click(s: &mut Session, cursor: Vec2, window: Vec2) {
    let hex = super::hex_at_cursor(s, cursor, window);
    if let Some(tier) = s.placing {
        // Buy from the province's first town; its coins are pooled across the province.
        match territory::province_of(&s.world, hex).filter(|p| p.owner == 0) {
            Some(p) => {
                let town = p.towns[0];
                act(s, Command::Buy { town, tier, at: hex });
            }
            None => s.message = "Pick a tile inside one of your provinces.".into(),
        }
        s.dirty = true;
        return;
    }
    let here = unit_on(&mut s.world, hex);
    match (s.selected, here) {
        // A unit is selected: moving onto anything else (including a friend to merge with) is an order.
        (Some(sel), Some(u)) if u.entity == sel => {
            s.selected = None;
        }
        (Some(sel), _) => {
            act(s, Command::Move { unit: sel, to: hex });
            // A unit that moved is done for the turn; a refused move keeps it selected.
            if s.message.is_empty() {
                s.selected = None;
            }
        }
        (None, Some(u)) if u.side == 0 => {
            s.selected = Some(u.entity);
            s.town = None;
            s.dirty = true;
        }
        (None, _) if territory::is_town(&s.world, hex) && territory::owner_at(&s.world, hex) == Some(0) => {
            s.town = Some(hex);
            s.dirty = true;
        }
        _ => {
            s.town = None;
            s.dirty = true;
        }
    }
    s.dirty = true;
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

/// Hexes the unit may move, merge or conquer onto this turn.
pub fn reach_targets(world: &mut World, unit: Entity) -> Vec<Hex> {
    let Some(u) = snapshot(world).into_iter().find(|x| x.entity == unit) else { return Vec::new() };
    let Some(province) = territory::province_of(world, u.hex) else { return Vec::new() };
    if u.acted {
        return Vec::new();
    }
    let all = snapshot(world);
    let mut out = Vec::new();
    for t in &province.tiles {
        if *t == u.hex {
            continue;
        }
        match all.iter().find(|o| o.hex == *t) {
            None => out.push(*t),
            Some(o) if o.side == u.side && o.tier == u.tier && u.tier.next().is_some() => out.push(*t),
            _ => {}
        }
    }
    let mut edge: Vec<Hex> = province.tiles.iter().flat_map(|t| t.neighbors()).collect();
    edge.sort();
    edge.dedup();
    for h in edge {
        if territory::owner_at(world, h) != Some(u.side) && rules::can_conquer(world, unit, h).is_ok() {
            out.push(h);
        }
    }
    out
}

/// Redraws tile colours, overlays and labels after any change to the sim.
pub fn sync_visuals(mut commands: Commands, mut s: ResMut<Session>, palette: Res<Palette>, old: Query<Entity, With<Visual>>) {
    if !s.dirty {
        return;
    }
    s.dirty = false;
    for e in &old {
        commands.entity(e).despawn();
    }

    let on_turn = player_turn(&s);
    let selected = s.selected.filter(|_| on_turn);
    let town = s.town;
    let placing = s.placing;
    let hover = s.hover;
    let world = &mut s.world;

    // Owned land is painted in its owner's colour.
    let owned: Vec<(Hex, u8)> = {
        let mut q = world.query::<(&HexPos, &sim::Owner, &TileTerrain)>();
        q.iter(world).filter_map(|(p, o, t)| o.0.filter(|_| t.0 == Terrain::Land).map(|f| (p.0, f))).collect()
    };
    for (hex, f) in owned {
        let p = world_pos(hex);
        commands.spawn((
            Scoped,
            Visual,
            Mesh2d(palette.hex.clone()),
            MeshMaterial2d(palette.faction[f as usize].clone()),
            Transform::from_xyz(p.x, p.y, 0.2),
        ));
    }

    // Where a bought unit would stand, on the hovered tile.
    if let (Some(_), Some(hex)) = (placing, hover) {
        if super::draw::can_place(world, hex) {
            let p = world_pos(hex);
            commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.ghost.clone()), Transform::from_xyz(p.x, p.y, 0.6)));
        }
    }

    // Every tile in a province earns a coin each turn: label it at the bottom.
    for f in 0..sim::FACTIONS {
        for province in territory::provinces(world, f) {
            for hex in province.tiles {
                let p = world_pos(hex);
                commands.spawn((
                    Scoped,
                    Visual,
                    Text2d::new("+1"),
                    TextFont::from_font_size(9.0),
                    TextColor(Color::srgb(1.0, 0.85, 0.3)),
                    Transform::from_xyz(p.x, p.y - HEX_SIZE * ZOOM * 0.7, 2.5),
                ));
            }
        }
    }

    if let Some(t) = town {
        let p = world_pos(t);
        commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.select.clone()), Transform::from_xyz(p.x, p.y, 2.0)));
    }

    if let Some(sel) = selected {
        for hex in reach_targets(world, sel) {
            let p = world_pos(hex);
            commands.spawn((Scoped, Visual, Mesh2d(palette.hex.clone()), MeshMaterial2d(palette.reach.clone()), Transform::from_xyz(p.x, p.y, 0.5)));
        }
        if let Some(pos) = world.get::<HexPos>(sel) {
            let p = world_pos(pos.0);
            commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.select.clone()), Transform::from_xyz(p.x, p.y, 2.0)));
        }
    }
}

/// Starts the same map again from its seed.
pub fn restart_button(
    mut s: ResMut<Session>,
    buttons: Query<&Interaction, (Changed<Interaction>, With<RestartButton>)>,
) {
    if !buttons.iter().any(|i| *i == Interaction::Pressed) {
        return;
    }
    s.world = sim::scenario::skirmish(s.seed);
    s.selected = None;
    s.town = None;
    s.placing = None;
    s.outcome = Outcome::Ongoing;
    s.ai_timer.reset();
    s.message = "New game.".into();
    s.dirty = true;
}

pub fn update_text(
    mut s: ResMut<Session>,
    mut readouts: Query<(&Readout, &mut Text), (Without<HeaderText>, Without<PanelText>, Without<LogText>, Without<BuildText>)>,
    mut header: Query<&mut Text, (With<HeaderText>, Without<PanelText>, Without<LogText>, Without<BuildText>, Without<Readout>)>,
    mut panel: Query<&mut Text, (With<PanelText>, Without<HeaderText>, Without<LogText>, Without<BuildText>, Without<Readout>)>,
    mut log: Query<&mut Text, (With<LogText>, Without<HeaderText>, Without<PanelText>, Without<BuildText>, Without<Readout>)>,
    mut build: Query<&mut Text, (With<BuildText>, Without<HeaderText>, Without<PanelText>, Without<LogText>, Without<Readout>)>,
) {
    if !s.is_changed() {
        return;
    }
    let zoom = super::BASE_VIEW_SCALE / s.scale;
    for mut t in &mut build {
        t.0 = format!("build {} | zoom {zoom:.2}x", super::BUILD);
    }
    let f = text::finance(&mut s.world);
    for (kind, mut t) in &mut readouts {
        t.0 = match kind {
            Readout::Coins => format!("Coins {}", f.coins),
            Readout::Upkeep => format!("Upkeep -{}", f.upkeep),
            Readout::Next => format!("After upkeep {}", f.next),
            Readout::Short if f.short > 0 => format!("REBELLION: {} province(s) can't pay", f.short),
            Readout::Short => String::new(),
        };
    }
    for mut t in &mut header {
        t.0 = text::header(&mut s);
    }
    let body = text::panel(&mut s);
    for mut t in &mut panel {
        t.0 = body.clone();
    }
    for mut t in &mut log {
        t.0 = text::log(&s.world);
    }
}
