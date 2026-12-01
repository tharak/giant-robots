//! Pilots: people in the cockpit. They have a fighting style, skills, and
//! health. The cockpit exposes them, and they can die.

use bevy::ecs::prelude::Component;

use super::rng::Rng;

pub const PILOT_HEALTH: i32 = 30;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Style {
    /// Closes to short range and fires hard.
    Aggressor,
    /// Holds at long range and does not shoot on the move.
    Sniper,
    /// Hard to hit, but fires wide.
    Skirmisher,
    /// Holds the line and is hard to shift.
    Guardian,
}

impl Style {
    pub const ALL: [Style; 4] = [Style::Aggressor, Style::Sniper, Style::Skirmisher, Style::Guardian];

    pub fn name(self) -> &'static str {
        match self {
            Style::Aggressor => "Aggressor",
            Style::Sniper => "Sniper",
            Style::Skirmisher => "Skirmisher",
            Style::Guardian => "Guardian",
        }
    }

    /// Accuracy and evasion modifiers for a shot at `range` (`moved` = the
    /// robot moved this turn).
    pub fn shot_mods(self, range: i32, moved: bool) -> (i32, i32) {
        match self {
            Style::Aggressor => (if range <= 2 { 10 } else { -5 }, 0),
            Style::Sniper => (if moved { -10 } else if range >= 3 { 15 } else { 0 }, 0),
            Style::Skirmisher => (-5, 10),
            Style::Guardian => (0, 10),
        }
    }
}

#[derive(Component, Clone, Debug, PartialEq, Eq)]
pub struct Pilot {
    pub name: String,
    pub style: Style,
    pub aim: i32,
    pub evasion: i32,
    /// Chance to survive ejecting from a wrecked robot.
    pub nerve: i32,
    pub health: i32,
    pub max_health: i32,
}

impl Pilot {
    pub fn alive(&self) -> bool {
        self.health > 0
    }
}

const NAMES: [&str; 8] = ["Aoi Kurata", "Rin Tesker", "Mako Ishida", "Dasha Orin", "Hiro Vance", "Sol Ueda", "Ilse Maro", "Kenji Dor"];

pub fn generate(rng: &mut Rng, index: usize) -> Pilot {
    let style = Style::ALL[rng.range(0, Style::ALL.len() as i32) as usize];
    Pilot {
        name: NAMES[index % NAMES.len()].to_string(),
        style,
        aim: rng.range(5, 21),
        evasion: rng.range(5, 21),
        nerve: rng.range(5, 21),
        health: PILOT_HEALTH,
        max_health: PILOT_HEALTH,
    }
}
