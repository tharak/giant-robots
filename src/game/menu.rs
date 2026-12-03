//! The start screen and the result screen.

use bevy::prelude::*;

use super::colours::{self, paint};
use super::{Choice, MenuText, Scoped, Screen, Session, outcome_label};

fn menu_text(choice: &Choice) -> String {
    format!(
        "DOMINION ISLES\n\n\
         Take every rival town. You lose if you lose all of yours.\n\n\
         Each turn every province earns a coin per tile and pays its units.\n\
         Units that can't be paid rebel. Villager < Pikeman < Knight < Hero.\n\
         Two equal units merge into the next tier.\n\n\
         Map seed {}   R new map\n\nPress Enter to start.",
        choice.seed
    )
}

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
        TextColor(paint(colours::PALE)),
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
    if keys.just_pressed(KeyCode::KeyR) {
        choice.seed += 1;
    }
    if keys.just_pressed(KeyCode::Enter) {
        next.set(Screen::Battle);
    }
}

pub fn enter_over(mut commands: Commands, s: Res<Session>) {
    let headline = match outcome_label(s.outcome) {
        "Victory" => "Victory: every rival town is yours.",
        "Defeat" => "Defeat: you have lost every town.",
        _ => "Draw: neither side finished the job.",
    };
    commands.spawn((
        Scoped,
        Text::new(format!("{headline}\n\nPress Enter for a new map.")),
        TextFont::from_font_size(22.0),
        TextColor(paint(colours::CREAM)),
        Node { position_type: PositionType::Absolute, left: Val::Px(60.0), top: Val::Px(60.0), ..default() },
    ));
}

pub fn over_input(keys: Res<ButtonInput<KeyCode>>, mut choice: ResMut<Choice>, mut next: ResMut<NextState<Screen>>) {
    if keys.just_pressed(KeyCode::Enter) {
        choice.seed += 1;
        next.set(Screen::Loadout);
    }
}
