//! The loadout screen (choose a build and deploy) and the result screen.

use bevy::prelude::*;

use super::{Choice, MenuText, Scoped, Screen, Session, outcome_label};
use crate::sim::combat;
use crate::sim::{Body, CHASSIS, Loadout, PRESET_PRICE, PRESET_UPKEEP, PRESETS, Slot, Status, Weapon};

fn best_weapon(l: &Loadout) -> Option<Weapon> {
    [Slot::LeftArm, Slot::RightArm].iter().filter_map(|&s| l.weapon(s)).max_by_key(|w| w.damage)
}

fn menu_text(choice: &Choice) -> String {
    let mut out = String::from("GIANT ROBOTS\n\nChoose the build your robots will be bought as:\n\n");
    for (i, (name, ids)) in PRESETS.iter().enumerate() {
        let l = Loadout::from_ids(ids).expect("presets are valid");
        let status = Status { alive: true, prone: false, cockpit_open: false };
        let caps = combat::derive(&Body::from_loadout(&l), &l, &CHASSIS, &status);
        let weapon = best_weapon(&l).map_or("no weapon".to_string(), |w| {
            format!("{} dmg, {}% base accuracy, range {}-{}", w.damage, w.accuracy, w.min_range, w.max_range)
        });
        let mark = if i == choice.preset { ">" } else { " " };
        out.push_str(&format!(
            "{mark} [{}] {name:<10} price {} coins  upkeep {}/turn  weight {}  move {}\n      {weapon}\n",
            i + 1,
            PRESET_PRICE[i],
            PRESET_UPKEEP[i],
            l.weight(),
            caps.move_points,
        ));
    }
    out.push_str(&format!("\nYou start with 20 coins in your home town and two robots.\nMap seed {}   R new map\n\nPress 1-3 to pick, Enter to deploy.", choice.seed));
    out
}

/// Runs on the first frame too, before the camera exists, so it takes the
/// camera as an optional query rather than a `Single` that would skip the system.
pub fn enter_loadout(mut commands: Commands, choice: Res<Choice>, mut cams: Query<(&mut Transform, &mut Projection), With<Camera2d>>) {
    for (mut cam, mut projection) in &mut cams {
        cam.translation = Vec3::ZERO;
        if let Projection::Orthographic(ortho) = &mut *projection {
            ortho.scale = 1.0;
        }
    }
    commands.spawn((
        Scoped,
        MenuText,
        Text::new(menu_text(&choice)),
        TextFont::from_font_size(18.0),
        TextColor(Color::srgb(0.9, 0.93, 1.0)),
        Node { position_type: PositionType::Absolute, left: Val::Px(60.0), top: Val::Px(60.0), ..default() },
    ));
}

pub fn refresh_loadout(choice: Res<Choice>, mut texts: Query<&mut Text, With<MenuText>>) {
    if !choice.is_changed() {
        return;
    }
    for mut t in &mut texts {
        t.0 = menu_text(&choice);
    }
}

pub fn loadout_input(keys: Res<ButtonInput<KeyCode>>, mut choice: ResMut<Choice>, mut next: ResMut<NextState<Screen>>) {
    for (key, preset) in [(KeyCode::Digit1, 0), (KeyCode::Digit2, 1), (KeyCode::Digit3, 2)] {
        if keys.just_pressed(key) {
            choice.preset = preset;
        }
    }
    if keys.just_pressed(KeyCode::KeyR) {
        choice.seed += 1;
    }
    if keys.just_pressed(KeyCode::Enter) {
        next.set(Screen::Battle);
    }
}

pub fn enter_over(mut commands: Commands, s: Res<Session>) {
    let headline = match outcome_label(s.outcome) {
        "Victory" => "Victory: the enemy squad is down.",
        "Defeat" => "Defeat: your squad is down.",
        _ => "Draw: neither side could finish the fight.",
    };
    commands.spawn((
        Scoped,
        Text::new(format!("{headline}\n\nPress Enter for a new battle.")),
        TextFont::from_font_size(22.0),
        TextColor(Color::srgb(0.95, 0.9, 0.7)),
        Node { position_type: PositionType::Absolute, left: Val::Px(60.0), top: Val::Px(60.0), ..default() },
    ));
}

pub fn over_input(keys: Res<ButtonInput<KeyCode>>, mut choice: ResMut<Choice>, mut next: ResMut<NextState<Screen>>) {
    if keys.just_pressed(KeyCode::Enter) {
        choice.seed += 1;
        next.set(Screen::Loadout);
    }
}
