//! The game view: a start screen, the battle on a hex map, and the result screen.
//! Rendering and input only. Every rule lives in `sim`.

pub mod battle;
pub mod colours;
pub mod draw;
pub mod menu;
pub mod text;

use bevy::math::primitives::ConvexPolygon;
use bevy::prelude::*;

use colours::paint;

use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{Command, Outcome, Tier};

/// Sim pixels drawn per hex size unit; the view scale is applied on top.
pub const ZOOM: f32 = 1.3;
/// The zoom the map opens at, and the zoom shown as 1.00x in the readout.
pub const START_ZOOM: f32 = 1.5;
/// World units per screen pixel at zoom 1.00x. Above 1 draws the map smaller.
pub const BASE_VIEW_SCALE: f32 = 1.0;
/// Camera scale at the start: the base scale at the starting zoom.
pub const DEFAULT_VIEW_SCALE: f32 = BASE_VIEW_SCALE / START_ZOOM;
pub const MIN_VIEW_SCALE: f32 = 0.6;
pub const MAX_VIEW_SCALE: f32 = 4.0;
/// Marks the restart button.
#[derive(Component)]
pub struct RestartButton;

/// Marks the replay button.
#[derive(Component)]
pub struct ReplayButton;

/// The rivals' turn being replayed. The session's world is the replay; `live` is the game to return to.
pub struct Replay {
    pub live: World,
    pub queue: std::collections::VecDeque<Command>,
}

/// One command in the record: who made it and what happened.
#[derive(Clone)]
pub struct Recorded {
    pub side: u8,
    pub cmd: Command,
    pub text: String,
}

/// The coin, upkeep and balance readouts, each in its own colour.
#[derive(Component, Clone, Copy, PartialEq, Eq)]
pub enum Readout {
    Coins,
    Upkeep,
    Next,
    Short,
}

/// The commit this build came from, set by `scripts/build-web.sh`.
pub const BUILD: &str = match option_env!("BUILD_COMMIT") {
    Some(commit) => commit,
    None => "dev",
};

/// Width of the right-hand panel, in screen pixels.
pub const PANEL_W: f32 = 360.0;

#[derive(States, Default, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Screen {
    #[default]
    Loadout,
    Battle,
    Over,
}

/// The map the next battle is played on.
#[derive(Resource, Clone, Copy, Debug)]
pub struct Choice {
    pub seed: u32,
}

impl Default for Choice {
    fn default() -> Self {
        Self { seed: 1 }
    }
}

/// One live game. The sim world lives here; the view reads it and sends commands.
#[derive(Resource)]
pub struct Session {
    pub world: World,
    /// The map seed, so a restart can rebuild the same game.
    pub seed: u32,
    /// The player's unit that is selected.
    pub selected: Option<Entity>,
    /// A town the player has clicked.
    pub town: Option<Hex>,
    /// The unit bought and waiting to be placed on a free tile, shown as a preview.
    pub placing: Option<Tier>,
    /// Every command applied this game, newest last. Undo and replay rebuild the game from these.
    pub history: Vec<Recorded>,
    /// The rivals' turn being replayed, if any.
    pub replay: Option<Replay>,
    /// The hex under the cursor, if it is over the map.
    pub hover: Option<Hex>,
    /// The last hex the cursor was over, so a bought unit stays where the player last aimed it.
    pub held_at: Option<Hex>,
    /// Camera scale: world units per screen pixel.
    pub scale: f32,
    pub message: String,
    pub dirty: bool,
    pub ai_timer: Timer,
    /// Centre of the map, in world units.
    pub map_center: Vec2,
    pub outcome: Outcome,
}

/// Shared meshes and colours, made once at startup.
#[derive(Resource)]
pub struct Palette {
    pub hex: Handle<Mesh>,
    pub ring: Handle<Mesh>,
    pub land: Handle<ColorMaterial>,
    pub water: Handle<ColorMaterial>,
    pub forest: Handle<ColorMaterial>,
    pub swamp: Handle<ColorMaterial>,
    /// Owned tiles, by faction: 0 is the player, 1 and 2 are rivals.
    pub faction: [Handle<ColorMaterial>; 3],
    pub reach: Handle<ColorMaterial>,
    pub select: Handle<ColorMaterial>,
    /// The robot art: a strip of four tiers, untinted.
    pub robots: Handle<Image>,
    /// The tower picture, used for towers and rebel bases.
    pub tower: Handle<Image>,
    /// The town pictures, from the smallest base to the largest.
    pub bases: [Handle<Image>; 5],
}

/// Anything created for the current screen. Removed when the screen ends.
#[derive(Component)]
pub struct Scoped;

/// Per-battle drawings, rebuilt whenever the sim changes.
#[derive(Component)]
pub struct Visual;

#[derive(Component)]
pub struct HeaderText;

#[derive(Component)]
pub struct PanelText;

#[derive(Component)]
pub struct LogText;

/// The buy list, at the bottom centre of the map.
#[derive(Component)]
pub struct BuyText;

/// The build commit and zoom value, bottom left.
#[derive(Component)]
pub struct BuildText;

#[derive(Component)]
pub struct MenuText;

pub struct GamePlugin;

impl Plugin for GamePlugin {
    fn build(&self, app: &mut App) {
        app.init_state::<Screen>()
            .init_resource::<Choice>()
            .add_systems(PreStartup, (setup_camera, setup_palette))
            .add_systems(Startup, open_on_map)
            .add_systems(OnEnter(Screen::Loadout), menu::enter_loadout)
            .add_systems(OnExit(Screen::Loadout), cleanup)
            .add_systems(Update, (menu::loadout_input, menu::refresh_loadout).run_if(in_state(Screen::Loadout)))
            .add_systems(OnEnter(Screen::Battle), battle::enter_battle)
            .add_systems(OnExit(Screen::Battle), cleanup)
            .add_systems(
                Update,
                (
                    battle::view_controls,
                    battle::input,
                    battle::ai_turn,
                    battle::check_outcome,
                    battle::sync_visuals,
                    battle::update_text,
                    battle::restart_button,
                    battle::replay_button,
                                    draw::draw_hex_borders,
                                    draw::draw_shields,
                )
                    .chain()
                    .run_if(in_state(Screen::Battle)),
            )
            .add_systems(OnEnter(Screen::Over), menu::enter_over)
            .add_systems(OnExit(Screen::Over), cleanup)
            .add_systems(Update, menu::over_input.run_if(in_state(Screen::Over)));
    }
}

/// The game opens straight onto the map. A state change made at startup takes
/// effect on the first frame, once the shared resources exist.
fn open_on_map(mut next: ResMut<NextState<Screen>>) {
    next.set(Screen::Battle);
}

fn setup_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

fn cleanup(mut commands: Commands, q: Query<Entity, With<Scoped>>) {
    for e in &q {
        commands.entity(e).despawn();
    }
}

fn setup_palette(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut mats: ResMut<Assets<ColorMaterial>>, assets: Res<AssetServer>) {
    let r = HEX_SIZE * ZOOM;
    let mut solid = |c: Color| mats.add(ColorMaterial::from_color(c));
    let palette = Palette {
        hex: meshes.add(ConvexPolygon::new(draw::rounded_hex(r * 0.97)).expect("a rounded hex is convex").mesh().build()),
        ring: meshes.add(Annulus::new(r * 0.6, r * 0.7)),
        land: solid(paint(colours::LAND)),
        water: solid(paint(colours::WATER)),
        forest: solid(paint(colours::FOREST)),
        swamp: solid(paint(colours::SWAMP)),
        faction: colours::FACTION_COLOURS.map(|c| solid(paint(c))),
        reach: solid(paint(colours::REACH)),
        select: solid(paint(colours::HIGHLIGHT)),
        robots: assets.load("robots.png"),
        tower: assets.load("tower.png"),
        bases: std::array::from_fn(|i| assets.load(format!("base_level{}.png", i + 1))),
    };
    commands.insert_resource(palette);
}

/// Converts a window cursor position to a hex on the map.
pub fn hex_at_cursor(session: &Session, cursor: Vec2, window: Vec2) -> Hex {
    let centre = camera_centre(session);
    let world = Vec2::new(
        centre.x + (cursor.x - window.x / 2.0) * session.scale,
        centre.y - (cursor.y - window.y / 2.0) * session.scale,
    );
    Hex::from_pixel(world / ZOOM, HEX_SIZE)
}

/// Where the camera looks: the map is centred left of the side panel.
pub fn camera_centre(session: &Session) -> Vec2 {
    session.map_center + Vec2::new(PANEL_W / 2.0 * session.scale, 0.0)
}

/// Places a sim pixel point on screen.
pub fn world_pos(hex: Hex) -> Vec2 {
    hex.to_pixel(HEX_SIZE) * ZOOM
}

pub fn outcome_label(o: Outcome) -> &'static str {
    match o {
        Outcome::Ongoing => "Ongoing",
        Outcome::Won(0) => "Victory",
        Outcome::Won(_) | Outcome::Lost => "Defeat",
        Outcome::Draw => "Draw",
    }
}
