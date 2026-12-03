//! The battle view: draws the map, turns clicks and keys into commands, and runs
//! the rivals' turns at a readable pace.

use bevy::input::mouse::AccumulatedMouseScroll;
use bevy::prelude::*;
use bevy::window::PrimaryWindow;

use super::colours::{self, paint};
use super::text;
use super::draw::{picture, robot, side_colour, tower};
use bevy::text::Justify;

use super::{
    BuildText, BuyText, DEFAULT_VIEW_SCALE, HeaderText, LogText, MAX_VIEW_SCALE, MIN_VIEW_SCALE, PANEL_W, PanelText, Palette, Readout, Recorded, Replay, ReplayButton,
    RestartButton, Scoped, Screen, Session, Visual, ZOOM, camera_centre, world_pos,
};
use crate::hex::Hex;
use crate::mapgen::{HEX_SIZE, Terrain};
use crate::sim::rules::{self, UnitInfo, snapshot};
use crate::sim::{self, Acted, Command, EventLog, HexPos, Outcome, RebelBase, Side, Tier, Town, TileTerrain, Turn, Unit, territory};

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
        let material = match terrain {
            Terrain::Water => palette.water.clone(),
            Terrain::Land => palette.land.clone(),
            Terrain::Forest => palette.forest.clone(),
            Terrain::Swamp => palette.swamp.clone(),
        };
        commands.spawn((Scoped, Mesh2d(palette.hex.clone()), MeshMaterial2d(material), Transform::from_xyz(p.x, p.y, 0.0)));
    }

    commands.insert_resource(Session {
        world,
        seed: choice.seed,
        selected: None,
        town: None,
        history: Vec::new(),
        placing: None,
        replay: None,
        hover: None,
        held_at: None,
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
        TextColor(paint(colours::WHITE)),
        Node { position_type: PositionType::Absolute, left: Val::Px(12.0), top: Val::Px(10.0), ..default() },
    ));
    commands.spawn((
        Scoped,
        PanelText,
        Text::new(""),
        text_font.clone(),
        TextColor(paint(colours::PALE)),
        Node {
            position_type: PositionType::Absolute,
            right: Val::Px(0.0),
            top: Val::Px(0.0),
            width: Val::Px(PANEL_W),
            height: Val::Percent(100.0),
            // The panel's text starts below the Replay and Restart buttons.
            padding: UiRect { left: Val::Px(12.0), right: Val::Px(12.0), top: Val::Px(52.0), bottom: Val::Px(12.0) },
            ..default()
        },
        BackgroundColor(paint(colours::NIGHT)),
    ));
    // The readouts and the buy list sit at the bottom centre of the map.
    commands
        .spawn((
            Scoped,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(0.0),
                right: Val::Px(PANEL_W),
                bottom: Val::Px(30.0),
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                row_gap: Val::Px(6.0),
                ..default()
            },
        ))
        .with_children(|col| {
            col.spawn(Node { flex_direction: FlexDirection::Row, column_gap: Val::Px(18.0), ..default() }).with_children(|row| {
                for (kind, colour) in [
                    (Readout::Coins, paint(colours::GOLD)),
                    (Readout::Upkeep, paint(colours::CORAL)),
                    (Readout::Next, paint(colours::LEAF)),
                    (Readout::Short, paint(colours::RED)),
                ] {
                    row.spawn((kind, Text::new(""), TextFont::from_font_size(15.0), TextColor(colour)));
                }
            });
            col.spawn((
                BuyText,
                Text::new(""),
                TextFont::from_font_size(13.0),
                TextColor(paint(colours::PALE)),
                TextLayout::justify(Justify::Center),
                Node { padding: UiRect::all(Val::Px(8.0)), ..default() },
                BackgroundColor(paint(colours::NIGHT)),
            ));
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
            BackgroundColor(paint(colours::SLATE)),
        ))
        .with_children(|b| {
            b.spawn((Text::new("Restart"), TextFont::from_font_size(14.0), TextColor(paint(colours::WHITE))));
        });
    commands
        .spawn((
            Scoped,
            ReplayButton,
            Button,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(192.0),
                top: Val::Px(10.0),
                width: Val::Px(84.0),
                height: Val::Px(28.0),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BackgroundColor(paint(colours::SLATE)),
        ))
        .with_children(|b| {
            b.spawn((Text::new("Replay"), TextFont::from_font_size(14.0), TextColor(paint(colours::WHITE))));
        });
    commands.spawn((
        Scoped,
        BuildText,
        Text::new(""),
        TextFont::from_font_size(11.0),
        TextColor(paint(colours::MIST)),
        Node { position_type: PositionType::Absolute, left: Val::Px(12.0), bottom: Val::Px(2.0), ..default() },
    ));
    commands.spawn((
        Scoped,
        LogText,
        Text::new(""),
        text_font,
        TextColor(paint(colours::PALE)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(12.0),
            bottom: Val::Px(26.0),
            width: Val::Px(340.0),
            padding: UiRect::all(Val::Px(8.0)),
            ..default()
        },
        BackgroundColor(paint(colours::NIGHT)),
    ));
}

/// Runs a command, records it, and reports refusals in the message line.
fn act(s: &mut Session, cmd: Command) {
    let side = s.world.resource::<Turn>().side;
    let start = s.world.resource::<EventLog>().0.len();
    match sim::apply_command(&mut s.world, cmd) {
        Ok(()) => {
            let events = s.world.resource::<EventLog>().0[start..].to_vec();
            s.history.push(Recorded { side, cmd, text: text::describe(&events) });
            s.message.clear();
            s.placing = None;
            s.dirty = true;
        }
        Err(e) => s.message = format!("Can't do that: {}", text::explain(e)),
    }
}

/// Undoes the player's last action, which may be ending a turn: everything the
/// rivals and rebels did after it is undone too. The game is rebuilt from the
/// seed and the commands that remain, so every earlier round comes back exactly.
pub fn undo_last(s: &mut Session) {
    let Some(idx) = s.history.iter().rposition(|r| r.side == 0) else {
        s.message = "Nothing to undo.".into();
        s.dirty = true;
        return;
    };
    let undone = s.history[idx].text.clone();
    s.history.truncate(idx);
    s.world = rebuild(s.seed, &s.history);
    s.selected = None;
    s.town = None;
    s.placing = None;
    s.message = format!("Undone: {undone}");
    s.dirty = true;
}

/// The game as it stands after `history`, rebuilt from the seed.
fn rebuild(seed: u32, history: &[Recorded]) -> World {
    let mut world = sim::scenario::skirmish(seed);
    // Every command in the record was legal when it ran, and the rebuild starts from the same world.
    for r in history {
        let _ = sim::apply_command(&mut world, r.cmd);
    }
    world
}

/// Replays the rivals' moves since the player last ended a turn, from the state
/// where that turn ended, one command per step. Then the live game returns.
fn start_replay(s: &mut Session) {
    let Some(end) = s.history.iter().rposition(|r| r.side == 0 && r.cmd == Command::EndTurn) else {
        s.message = "Nothing to replay yet.".into();
        s.dirty = true;
        return;
    };
    let queue: std::collections::VecDeque<Command> = s.history[end + 1..].iter().map(|r| r.cmd).collect();
    if queue.is_empty() {
        s.message = "The rivals have not moved yet.".into();
        s.dirty = true;
        return;
    }
    let start = rebuild(s.seed, &s.history[..=end]);
    let live = std::mem::replace(&mut s.world, start);
    s.replay = Some(Replay { live, queue });
    s.selected = None;
    s.town = None;
    s.message = "Replaying the rivals' turn.".into();
    s.dirty = true;
}

/// Starts the replay of the rivals' last turn.
pub fn replay_button(mut s: ResMut<Session>, buttons: Query<&Interaction, (Changed<Interaction>, With<ReplayButton>)>) {
    if !buttons.iter().any(|i| *i == Interaction::Pressed) || !player_turn(&s) {
        return;
    }
    start_replay(&mut s);
}

/// Buys a unit of `tier` on the first free tile of a province that can pay for it.
fn buy_tier(s: &mut Session, tier: Tier) {
    if best_treasury(&mut s.world) < tier.price() {
        s.message = format!("Not enough coins for a {} ({} needed).", tier.name(), tier.price());
    } else if !any_spot(&mut s.world, tier) {
        s.message = format!("No free tile in a province that can pay for a {}.", tier.name());
    } else {
        s.selected = None;
        s.town = None;
        s.placing = Some(tier);
        s.message = format!("Click a free tile in a province that can pay to place the {}. Esc cancels.", tier.name());
    }
    s.dirty = true;
}

/// Whether a unit of `tier` could be placed on `hex`: in one of your provinces
/// whose coins cover the price, on free land or on your own unit of the same
/// tier (they merge).
pub fn can_place(world: &mut World, hex: Hex, tier: Tier) -> bool {
    let Some(province) = territory::province_of(world, hex).filter(|p| p.owner == 0) else { return false };
    if territory::coins_in(world, &province.towns) < tier.price() {
        return false;
    }
    if territory::is_town(world, hex) || !territory::is_land(world, hex) {
        return false;
    }
    match snapshot(world).into_iter().find(|u| u.hex == hex) {
        None => true,
        Some(o) => o.side == 0 && o.tier == tier && tier.next().is_some(),
    }
}

/// Whether any tile in your provinces could take a unit of `tier`.
fn any_spot(world: &mut World, tier: Tier) -> bool {
    !placement_spots(world, tier).is_empty()
}

/// The tiles in your provinces that a unit of `tier` can be placed on.
fn placement_spots(world: &mut World, tier: Tier) -> Vec<Hex> {
    let tiles: Vec<Hex> = territory::provinces(world, 0).into_iter().flat_map(|p| p.tiles).collect();
    tiles.into_iter().filter(|h| can_place(world, *h, tier)).collect()
}

/// Buys the placing unit on `hex`, from the first town of the province it is in.
fn place_at(s: &mut Session, hex: Hex) {
    let Some(tier) = s.placing else { return };
    if !can_place(&mut s.world, hex, tier) {
        s.message = "Pick a free tile inside one of your provinces that can pay.".into();
        s.dirty = true;
        return;
    }
    let town = territory::province_of(&s.world, hex).and_then(|p| p.towns.first().copied());
    match town {
        Some(town) => act(s, Command::Buy { town, tier, at: hex }),
        None => s.message = "Pick a free tile inside one of your provinces that can pay.".into(),
    }
    s.dirty = true;
}

fn player_turn(s: &Session) -> bool {
    s.replay.is_none() && s.world.resource::<Turn>().side == 0 && s.outcome == Outcome::Ongoing
}

/// The unit standing on `hex`, if any.
fn unit_on(world: &mut World, hex: Hex) -> Option<UnitInfo> {
    snapshot(world).into_iter().find(|u| u.hex == hex)
}

/// Upkeep of the units in the province that holds the town at `hex`, which sets the town's picture.
fn base_upkeep(world: &mut World, hex: Hex) -> i32 {
    let Some(province) = territory::province_of(world, hex) else { return 0 };
    snapshot(world).iter().filter(|u| u.side == province.owner && province.tiles.binary_search(&u.hex).is_ok()).map(|u| u.tier.upkeep()).sum()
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
    if let Some(h) = hover {
        s.held_at = Some(h);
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
        s.placing = None;
        act(s, Command::EndTurn);
        return;
    }
    if keys.just_pressed(KeyCode::Escape) {
        s.selected = None;
        s.town = None;
        s.placing = None;
        s.dirty = true;
    }
    for (key, tier) in [(KeyCode::Digit1, Tier::Villager), (KeyCode::Digit2, Tier::Pikeman), (KeyCode::Digit3, Tier::Knight), (KeyCode::Digit4, Tier::Hero), (KeyCode::Digit5, Tier::Tower)] {
        if keys.just_pressed(key) {
            buy_tier(s, tier);
        }
    }

    // The right button cancels a unit being placed; otherwise it undoes the last action.
    if mouse.just_pressed(MouseButton::Right) && s.placing.is_some() {
        s.placing = None;
        s.message.clear();
        s.dirty = true;
        return;
    }
    if mouse.just_pressed(MouseButton::Right)
        && let Some(cursor) = window.cursor_position()
        && cursor.x < window.width() - PANEL_W
    {
        undo_last(s);
        return;
    }

    if mouse.just_pressed(MouseButton::Left)
        && let Some(cursor) = window.cursor_position()
    {
        let size = Vec2::new(window.width(), window.height());
        if cursor.x < size.x - PANEL_W {
            if s.placing.is_some() {
                let hex = super::hex_at_cursor(s, cursor, size);
                place_at(s, hex);
            } else {
                click(s, cursor, size);
            }
        }
    }
}

fn click(s: &mut Session, cursor: Vec2, window: Vec2) {
    let hex = super::hex_at_cursor(s, cursor, window);
    let here = unit_on(&mut s.world, hex);
    match (s.selected, here) {
        // A unit is selected: a lit hex is an order (move, merge or conquer); a left click anywhere else deselects it.
        (Some(sel), _) => {
            if reach_targets(&mut s.world, sel).contains(&hex) {
                act(s, Command::Move { unit: sel, to: hex });
                // A unit that moved is done for the turn; a refused move keeps it selected.
                if s.message.is_empty() {
                    s.selected = None;
                }
            } else {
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

/// Plays one rival command per step, or one step of a replay.
pub fn ai_turn(time: Res<Time>, mut s: ResMut<Session>) {
    if !s.ai_timer.tick(time.delta()).just_finished() {
        return;
    }
    let s = &mut *s;
    if let Some(replay) = s.replay.as_mut() {
        match replay.queue.pop_front() {
            Some(cmd) => {
                let _ = sim::apply_command(&mut s.world, cmd);
            }
            None => {
                s.world = s.replay.take().unwrap().live;
                s.message = "Replay finished.".into();
            }
        }
        s.dirty = true;
        return;
    }
    if s.outcome != Outcome::Ongoing || s.world.resource::<Turn>().side == 0 {
        return;
    }
    let side = s.world.resource::<Turn>().side;
    let cmd = sim::ai::next_command(&mut s.world, side).unwrap_or(Command::EndTurn);
    act(s, cmd);
}

pub fn check_outcome(mut s: ResMut<Session>, mut next: ResMut<NextState<Screen>>) {
    if s.outcome != Outcome::Ongoing || s.replay.is_some() {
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
    if u.acted || u.tier.is_fixed() {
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
    let placing = s.placing;
    let hover = s.hover;
    let held_at = s.held_at;
    let selected = s.selected.filter(|_| on_turn);
    let town = s.town;
    let world = &mut s.world;

    // Owned land is painted in its owner's colour.
    let owned: Vec<(Hex, u8)> = {
        let mut q = world.query::<(&HexPos, &sim::Owner, &TileTerrain)>();
        q.iter(world).filter_map(|(p, o, t)| o.0.filter(|_| t.0.is_open()).map(|f| (p.0, f))).collect()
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

    // A bought unit is held: the tiles it can go on are lit, and the unit follows the cursor
    // (or stays on the last tile it was over). It shows grey over a tile it cannot take.
    if let Some(tier) = placing {
        let spots = placement_spots(world, tier);
        for hex in &spots {
            let p = world_pos(*hex);
            commands.spawn((Scoped, Visual, Mesh2d(palette.ring.clone()), MeshMaterial2d(palette.select.clone()), Transform::from_xyz(p.x, p.y, 2.0)));
        }
        if let Some(hex) = hover.or(held_at).or(spots.first().copied()) {
            let p = world_pos(hex);
            let size = HEX_SIZE * ZOOM * 1.5 * [0.7, 0.85, 1.0, 1.15, 1.0][tier as usize];
            let mut sprite = if tier.is_fixed() { tower(&palette, 0, false, size * 1.1) } else { robot(&palette, tier, 0, false, size) };
            sprite.color = if spots.contains(&hex) { side_colour(0, false) } else { paint(colours::MIST) };
            commands.spawn((Scoped, Visual, sprite, Transform::from_xyz(p.x, p.y, 1.6)));
        }
    }

    // Towns: the base picture for their province's upkeep, in their owner's colour.
    let towns: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Town)>();
        q.iter(world).map(|(p, _)| p.0).collect()
    };
    for hex in towns {
        let level = (base_upkeep(world, hex) / 10).clamp(1, 5) as usize - 1;
        let p = world_pos(hex);
        commands.spawn((Scoped, Visual, picture(palette.bases[level].clone(), paint(colours::WHITE), HEX_SIZE * ZOOM * 2.0), Transform::from_xyz(p.x, p.y, 1.4)));
    }

    // Rebel bases: the tower picture in the rebel colour.
    let rebel_bases: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &RebelBase)>();
        q.iter(world).map(|(p, _)| p.0).collect()
    };
    for hex in rebel_bases {
        let p = world_pos(hex);
        commands.spawn((Scoped, Visual, picture(palette.tower.clone(), side_colour(sim::REBELS, false), HEX_SIZE * ZOOM * 1.6), Transform::from_xyz(p.x, p.y, 1.4)));
    }

    // Every unit: towers as the tower picture, the rest as robot art, in their side's colour.
    let units: Vec<(Hex, u8, Tier, bool)> = {
        let mut q = world.query::<(&HexPos, &Side, &Unit, &Acted)>();
        q.iter(world).map(|(p, side, u, acted)| (p.0, side.0, u.tier, acted.0)).collect()
    };
    for (hex, side, tier, acted) in units {
        let p = world_pos(hex);
        let size = HEX_SIZE * ZOOM * 1.5 * [0.7, 0.85, 1.0, 1.15, 1.0][tier as usize];
        let sprite = if tier.is_fixed() { tower(&palette, side, acted, size * 1.1) } else { robot(&palette, tier, side, acted, size) };
        commands.spawn((Scoped, Visual, sprite, Transform::from_xyz(p.x, p.y, 1.5)));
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
                    TextColor(paint(colours::GOLD)),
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
    s.history.clear();
    s.replay = None;
    s.placing = None;
    s.selected = None;
    s.town = None;
    s.outcome = Outcome::Ongoing;
    s.ai_timer.reset();
    s.message = "New game.".into();
    s.dirty = true;
}

pub fn update_text(
    mut s: ResMut<Session>,
    mut readouts: Query<(&Readout, &mut Text), (Without<HeaderText>, Without<PanelText>, Without<LogText>, Without<BuildText>, Without<BuyText>)>,
    mut header: Query<&mut Text, (With<HeaderText>, Without<PanelText>, Without<LogText>, Without<BuildText>, Without<Readout>, Without<BuyText>)>,
    mut panel: Query<&mut Text, (With<PanelText>, Without<HeaderText>, Without<LogText>, Without<BuildText>, Without<Readout>, Without<BuyText>)>,
    mut log: Query<&mut Text, (With<LogText>, Without<HeaderText>, Without<PanelText>, Without<BuildText>, Without<Readout>, Without<BuyText>)>,
    mut build: Query<&mut Text, (With<BuildText>, Without<HeaderText>, Without<PanelText>, Without<LogText>, Without<Readout>, Without<BuyText>)>,
    mut buy: Query<&mut Text, (With<BuyText>, Without<HeaderText>, Without<PanelText>, Without<LogText>, Without<Readout>, Without<BuildText>)>,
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
    let buy_body = text::buy_list(&mut s);
    for mut t in &mut buy {
        t.0 = buy_body.clone();
    }
    let body = text::panel(&mut s);
    for mut t in &mut panel {
        t.0 = body.clone();
    }
    for mut t in &mut log {
        t.0 = text::log(&s.world);
    }
}
