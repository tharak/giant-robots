//! The game view: a loadout screen, the battle on a hex map, and the robot
//! detail panel. Rendering and input only. Every rule lives in `sim`.

pub mod battle;
pub mod menu;
pub mod robot_view;
pub mod text;

use bevy::prelude::*;

use crate::hex::Hex;
use crate::mapgen::HEX_SIZE;
use crate::sim::{Outcome, Slot};
use crate::voronoi::biomes::Biome;

/// Sim pixels drawn per hex size unit; the view scale below is applied on top.
pub const ZOOM: f32 = 1.3;
/// Camera scale on the battle map: world units per screen pixel. Above 1 the
/// map is drawn smaller than its natural size.
pub const DEFAULT_VIEW_SCALE: f32 = 1.6;
pub const MIN_VIEW_SCALE: f32 = 0.6;
pub const MAX_VIEW_SCALE: f32 = 4.0;
/// Width of the right-hand panel, in screen pixels.
pub const PANEL_W: f32 = 360.0;

#[derive(States, Default, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Screen {
    #[default]
    Loadout,
    Battle,
    Over,
}

/// The player's choices on the loadout screen.
#[derive(Resource, Clone, Copy, Debug)]
pub struct Choice {
    pub preset: usize,
    pub seed: u32,
}

impl Default for Choice {
    fn default() -> Self {
        Self { preset: 0, seed: 1 }
    }
}

/// One live battle. The sim world lives here; the view reads it and sends it
/// commands.
#[derive(Resource)]
pub struct Session {
    pub world: World,
    pub selected: Option<Entity>,
    /// Units moved together as a formation. The selected unit is its last member.
    pub group: Vec<Entity>,
    /// A town the player has clicked: buy robots there.
    pub town: Option<Hex>,
    /// The hex under the cursor, if it is over the map.
    pub hover: Option<Hex>,
    /// Camera scale: world units per screen pixel.
    pub scale: f32,
    pub detail: bool,
    pub arm: Slot,
    pub aim: Option<Slot>,
    pub message: String,
    pub dirty: bool,
    pub ai_timer: Timer,
    /// Centre of the map, in screen-scaled world units.
    pub map_center: Vec2,
    pub outcome: Outcome,
}

/// Shared meshes and colours, made once at startup.
#[derive(Resource)]
pub struct Palette {
    pub hex: Handle<Mesh>,
    pub ring: Handle<Mesh>,
    pub biome: [Handle<ColorMaterial>; 6],
    /// Robot and tile colours per faction: 0 is the player, 1 and 2 are rivals.
    pub faction: [Handle<ColorMaterial>; 3],
    pub tint: [Handle<ColorMaterial>; 3],
    pub neutral: Handle<ColorMaterial>,
    pub camp: Handle<ColorMaterial>,
    pub reach: Handle<ColorMaterial>,
    pub select: Handle<ColorMaterial>,
    pub target: Handle<ColorMaterial>,
    pub ghost: Handle<ColorMaterial>,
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

#[derive(Component)]
pub struct MenuText;

pub struct GamePlugin;

impl Plugin for GamePlugin {
    fn build(&self, app: &mut App) {
        app.init_state::<Screen>()
            .init_resource::<Choice>()
            .add_systems(Startup, (setup_camera, setup_palette))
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
                    robot_view::draw_robots,
                )
                    .chain()
                    .run_if(in_state(Screen::Battle)),
            )
            .add_systems(OnEnter(Screen::Over), menu::enter_over)
            .add_systems(OnExit(Screen::Over), cleanup)
            .add_systems(Update, menu::over_input.run_if(in_state(Screen::Over)));
    }
}

fn setup_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

fn cleanup(mut commands: Commands, q: Query<Entity, With<Scoped>>) {
    for e in &q {
        commands.entity(e).despawn();
    }
}

pub fn biome_color(b: Biome) -> Color {
    match b {
        Biome::Ocean => Color::srgb(0.16, 0.32, 0.52),
        Biome::Tundra => Color::srgb(0.82, 0.90, 0.93),
        Biome::Forest => Color::srgb(0.14, 0.40, 0.20),
        Biome::Plains => Color::srgb(0.52, 0.70, 0.36),
        Biome::Swamp => Color::srgb(0.30, 0.38, 0.24),
        Biome::Desert => Color::srgb(0.82, 0.72, 0.52),
    }
}

pub fn biome_index(b: Biome) -> usize {
    match b {
        Biome::Ocean => 0,
        Biome::Tundra => 1,
        Biome::Forest => 2,
        Biome::Plains => 3,
        Biome::Swamp => 4,
        Biome::Desert => 5,
    }
}

fn setup_palette(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut mats: ResMut<Assets<ColorMaterial>>) {
    let r = HEX_SIZE * ZOOM;
    let biomes = [Biome::Ocean, Biome::Tundra, Biome::Forest, Biome::Plains, Biome::Swamp, Biome::Desert];
    let mut biome = Vec::new();
    for b in biomes {
        biome.push(mats.add(ColorMaterial::from_color(biome_color(b))));
    }
    let palette = Palette {
        hex: meshes.add(RegularPolygon::new(r * 0.97, 6)),
        ring: meshes.add(Annulus::new(r * 0.6, r * 0.7)),
        biome: biome.try_into().unwrap_or_else(|_| unreachable!("six biomes")),
        faction: [
            mats.add(ColorMaterial::from_color(Color::srgb(0.25, 0.6, 1.0))),
            mats.add(ColorMaterial::from_color(Color::srgb(1.0, 0.35, 0.3))),
            mats.add(ColorMaterial::from_color(Color::srgb(0.45, 0.85, 0.35))),
        ],
        tint: [
            mats.add(ColorMaterial::from_color(Color::srgba(0.25, 0.6, 1.0, 0.28))),
            mats.add(ColorMaterial::from_color(Color::srgba(1.0, 0.35, 0.3, 0.28))),
            mats.add(ColorMaterial::from_color(Color::srgba(0.45, 0.85, 0.35, 0.28))),
        ],
        neutral: mats.add(ColorMaterial::from_color(Color::srgb(0.85, 0.85, 0.85))),
        camp: mats.add(ColorMaterial::from_color(Color::srgb(0.5, 0.2, 0.6))),
        reach: mats.add(ColorMaterial::from_color(Color::srgba(0.4, 1.0, 0.9, 0.35))),
        select: mats.add(ColorMaterial::from_color(Color::srgb(1.0, 0.95, 0.3))),
        target: mats.add(ColorMaterial::from_color(Color::srgb(1.0, 0.2, 0.2))),
        ghost: mats.add(ColorMaterial::from_color(Color::srgba(1.0, 1.0, 1.0, 0.22))),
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

/// Places a pixel point from the sim on screen.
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
