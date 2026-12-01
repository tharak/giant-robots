//! Robot parts: the shared chassis, the gear catalog and loadouts.
//!
//! Every robot starts from the same chassis. Gear is bought with points and
//! decides how the robot moves, hits and sees. Damage is tracked per slot in
//! [`Body`], and the effects of a damaged slot are derived in `combat`.

use bevy::ecs::prelude::Component;

pub const BASE_MOVE: i32 = 4;
pub const BASE_AP: i32 = 3;
pub const PRESET_BUDGET: u32 = 30;
/// Coins to buy each preset at a town, and its upkeep and strength per turn.
/// Indexed like [`PRESETS`].
pub const PRESET_PRICE: [u32; 3] = [8, 10, 12];
pub const PRESET_UPKEEP: [i32; 3] = [1, 2, 3];
pub const PRESET_STRENGTH: [i32; 3] = [1, 2, 3];
/// Defence a town and a castle add to the tile they stand on, and beside it.
pub const TOWN_STRENGTH: i32 = 1;
pub const CASTLE_STRENGTH: i32 = 2;
/// Coins to raise a castle, and its upkeep per turn.
pub const CASTLE_PRICE: u32 = 6;
pub const CASTLE_UPKEEP: i32 = 1;
/// Weight a chassis carries for free. Each further 6 costs one move point.
pub const FREE_WEIGHT: i32 = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Slot {
    Head,
    Torso,
    LeftArm,
    RightArm,
    LeftLeg,
    RightLeg,
    Backpack,
}

impl Slot {
    pub const ALL: [Slot; 7] = [Slot::Head, Slot::Torso, Slot::LeftArm, Slot::RightArm, Slot::LeftLeg, Slot::RightLeg, Slot::Backpack];

    pub fn index(self) -> usize {
        self as usize
    }

    pub fn name(self) -> &'static str {
        match self {
            Slot::Head => "head",
            Slot::Torso => "torso",
            Slot::LeftArm => "left arm",
            Slot::RightArm => "right arm",
            Slot::LeftLeg => "left leg",
            Slot::RightLeg => "right leg",
            Slot::Backpack => "backpack",
        }
    }

    /// Structure of the bare chassis, before any armour gear.
    pub fn base_hp(self) -> i32 {
        match self {
            Slot::Head => 40,
            Slot::Torso => 120,
            Slot::LeftArm | Slot::RightArm => 60,
            Slot::LeftLeg | Slot::RightLeg => 70,
            Slot::Backpack => 30,
        }
    }
}

/// Which slots a piece of gear can be mounted in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Leg,
    Arm,
    Head,
    Torso,
    Backpack,
}

impl Kind {
    pub fn slots(self) -> &'static [Slot] {
        match self {
            Kind::Leg => &[Slot::LeftLeg, Slot::RightLeg],
            Kind::Arm => &[Slot::LeftArm, Slot::RightArm],
            Kind::Head => &[Slot::Head],
            Kind::Torso => &[Slot::Torso],
            Kind::Backpack => &[Slot::Backpack],
        }
    }

    pub fn fits(self, slot: Slot) -> bool {
        self.slots().contains(&slot)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Weapon {
    pub damage: i32,
    /// Base chance to hit, before pilot, style and target modifiers.
    pub accuracy: i32,
    pub min_range: i32,
    pub max_range: i32,
    pub ap_cost: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Item {
    pub id: &'static str,
    pub kind: Kind,
    pub cost: u32,
    pub weight: i32,
    /// Extra structure added to the slot.
    pub hp: i32,
    /// Movement points added while the slot is intact (halved when damaged).
    pub move_bonus: i32,
    pub ap_bonus: i32,
    pub sensor_bonus: i32,
    pub weapon: Option<Weapon>,
}

const fn gear(id: &'static str, kind: Kind, cost: u32, weight: i32) -> Item {
    Item { id, kind, cost, weight, hp: 0, move_bonus: 0, ap_bonus: 0, sensor_bonus: 0, weapon: None }
}

const fn shot(damage: i32, accuracy: i32, min_range: i32, max_range: i32, ap_cost: i32) -> Option<Weapon> {
    Some(Weapon { damage, accuracy, min_range, max_range, ap_cost })
}

pub const CATALOG: &[Item] = &[
    Item { hp: 0, move_bonus: 2, ..gear("racer_legs", Kind::Leg, 6, 2) },
    Item { hp: 20, move_bonus: 1, ..gear("walker_legs", Kind::Leg, 4, 4) },
    Item { hp: 60, ..gear("stomper_legs", Kind::Leg, 7, 7) },
    Item { weapon: shot(8, 80, 1, 4, 1), ..gear("vulcan", Kind::Arm, 5, 2) },
    Item { weapon: shot(22, 70, 2, 6, 2), ..gear("beam_rifle", Kind::Arm, 9, 3) },
    Item { weapon: shot(40, 55, 3, 8, 3), ..gear("heavy_cannon", Kind::Arm, 12, 6) },
    Item { weapon: shot(28, 75, 1, 1, 1), ..gear("beam_saber", Kind::Arm, 7, 3) },
    Item { sensor_bonus: 2, ..gear("sensor_pod", Kind::Head, 4, 1) },
    Item { hp: 25, ..gear("armoured_helm", Kind::Head, 4, 2) },
    Item { ap_bonus: 1, ..gear("reactor_core", Kind::Torso, 6, 2) },
    Item { hp: 40, ..gear("armour_plate", Kind::Torso, 5, 4) },
    Item { move_bonus: 1, ..gear("booster_pack", Kind::Backpack, 5, 3) },
    Item { ap_bonus: 1, ..gear("power_cell", Kind::Backpack, 5, 2) },
];

pub fn find(id: &str) -> Option<Item> {
    CATALOG.iter().find(|i| i.id == id).copied()
}

/// Ready-made builds for the three archetypes: fast and fragile, balanced,
/// and slow with one heavy gun.
pub const PRESETS: &[(&str, &[&str])] = &[
    ("Scout", &["racer_legs", "racer_legs", "vulcan", "beam_saber", "sensor_pod"]),
    ("Assault", &["walker_legs", "walker_legs", "beam_rifle", "beam_saber", "armoured_helm"]),
    ("Artillery", &["stomper_legs", "stomper_legs", "heavy_cannon", "sensor_pod"]),
];

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LoadoutError {
    Unknown(String),
    NoRoom(&'static str),
    Mismatch(&'static str),
    OverBudget { cost: u32, budget: u32 },
}

/// What one robot carries, one optional item per slot.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct Loadout {
    pub slots: [Option<Item>; 7],
}

impl Loadout {
    /// Mounts each item in the first free slot it fits.
    pub fn from_ids(ids: &[&str]) -> Result<Loadout, LoadoutError> {
        let mut loadout = Loadout::default();
        for id in ids {
            let item = find(id).ok_or_else(|| LoadoutError::Unknown(id.to_string()))?;
            let slot = item
                .kind
                .slots()
                .iter()
                .copied()
                .find(|s| loadout.slots[s.index()].is_none())
                .ok_or(LoadoutError::NoRoom(item.id))?;
            loadout.slots[slot.index()] = Some(item);
        }
        Ok(loadout)
    }

    pub fn validate(&self, budget: u32) -> Result<(), LoadoutError> {
        for slot in Slot::ALL {
            if let Some(item) = self.slots[slot.index()] {
                if !item.kind.fits(slot) {
                    return Err(LoadoutError::Mismatch(item.id));
                }
            }
        }
        let cost = self.cost();
        if cost > budget { Err(LoadoutError::OverBudget { cost, budget }) } else { Ok(()) }
    }

    pub fn cost(&self) -> u32 {
        self.slots.iter().flatten().map(|i| i.cost).sum()
    }

    pub fn weight(&self) -> i32 {
        self.slots.iter().flatten().map(|i| i.weight).sum()
    }

    pub fn item(&self, slot: Slot) -> Option<Item> {
        self.slots[slot.index()]
    }

    pub fn weapon(&self, slot: Slot) -> Option<Weapon> {
        self.item(slot).and_then(|i| i.weapon)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PartState {
    pub hp: i32,
    pub max_hp: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Condition {
    Intact,
    /// At or below half structure: works, but worse.
    Damaged,
    Destroyed,
}

impl PartState {
    pub fn condition(&self) -> Condition {
        if self.hp <= 0 {
            Condition::Destroyed
        } else if self.hp * 2 <= self.max_hp {
            Condition::Damaged
        } else {
            Condition::Intact
        }
    }
}

/// Structure of every slot. Lives on the robot entity.
#[derive(Component, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Body {
    pub parts: [PartState; 7],
}

impl Body {
    pub fn from_loadout(loadout: &Loadout) -> Body {
        let parts = Slot::ALL.map(|slot| {
            let max_hp = slot.base_hp() + loadout.item(slot).map_or(0, |i| i.hp);
            PartState { hp: max_hp, max_hp }
        });
        Body { parts }
    }

    pub fn part(&self, slot: Slot) -> PartState {
        self.parts[slot.index()]
    }

    pub fn condition(&self, slot: Slot) -> Condition {
        self.part(slot).condition()
    }

    pub fn hp_ratio(&self) -> f32 {
        let hp: i32 = self.parts.iter().map(|p| p.hp.max(0)).sum();
        let max: i32 = self.parts.iter().map(|p| p.max_hp).sum();
        hp as f32 / max as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_preset_fits_its_budget_and_slots() {
        for (name, ids) in PRESETS {
            let loadout = Loadout::from_ids(ids).unwrap_or_else(|e| panic!("{name}: {e:?}"));
            loadout.validate(PRESET_BUDGET).unwrap_or_else(|e| panic!("{name}: {e:?}"));
        }
    }

    #[test]
    fn over_budget_is_rejected() {
        let loadout = Loadout::from_ids(&["heavy_cannon", "heavy_cannon", "stomper_legs", "stomper_legs"]).unwrap();
        assert!(matches!(loadout.validate(PRESET_BUDGET), Err(LoadoutError::OverBudget { .. })));
    }

    #[test]
    fn arms_and_legs_fill_in_order() {
        let loadout = Loadout::from_ids(&["vulcan", "beam_saber"]).unwrap();
        assert_eq!(loadout.weapon(Slot::LeftArm).unwrap().damage, 8);
        assert_eq!(loadout.weapon(Slot::RightArm).unwrap().damage, 28);
        assert!(loadout.weapon(Slot::RightLeg).is_none());
    }
}
