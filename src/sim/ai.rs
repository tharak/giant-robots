//! Opponent logic. Each robot follows its pilot's style, and each faction buys
//! robots and takes ground. The AI only issues commands the rules accept, so it
//! can drive a whole battle headlessly.

use bevy::ecs::prelude::*;

use super::combat::{self, is_fighter, plan_shot};
use super::components::*;
use super::economy;
use super::parts::{Body, Condition, Loadout, PRESET_PRICE, Slot, Weapon};
use super::pilot::Style;
use super::politics::Attitudes;
use super::{Command, territory};
use crate::hex::Hex;

/// The next useful command for `side`, or `None` when it has nothing more to
/// do this turn.
pub fn next_command(world: &mut World, side: u8) -> Option<Command> {
    let robots = robots_of(world, |s| s == side);
    let enemies = robots_of(world, |s| s != side);
    if enemies.is_empty() {
        return None;
    }
    if let Some(c) = buy_if_able(world, side) {
        return Some(c);
    }
    for robot in robots {
        if !is_fighter(world, robot) {
            continue;
        }
        if let Some(c) = open_hatch_if_blind(world, robot) {
            return Some(c);
        }
        if let Some(c) = stand_if_able(world, robot) {
            return Some(c);
        }
        if let Some(c) = best_shot(world, robot, &enemies) {
            return Some(c);
        }
        if let Some(c) = reposition(world, robot, &enemies) {
            return Some(c);
        }
    }
    None
}

fn robots_of(world: &mut World, keep: impl Fn(u8) -> bool) -> Vec<Entity> {
    let mut q = world.query::<(Entity, &Side, &Status)>();
    let mut out: Vec<Entity> = q.iter(world).filter(|(_, s, st)| st.alive && keep(s.0)).map(|(e, _, _)| e).collect();
    out.sort();
    out
}

/// Buys the strongest robot the faction's towns can afford, while it has few.
fn buy_if_able(world: &mut World, side: u8) -> Option<Command> {
    let alive = robots_of(world, |s| s == side).len();
    if alive >= 5 {
        return None;
    }
    let mut towns: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Town)>();
        q.iter(world).map(|(p, _)| p.0).collect()
    };
    towns.retain(|h| territory::owner_at(world, *h) == Some(side));
    towns.sort();
    for town in towns {
        let have = economy::treasury_at(world, town);
        let preset = if have >= PRESET_PRICE[1] as i32 + 2 { 1 } else { 0 };
        if have >= PRESET_PRICE[preset] as i32 && economy::buy_spot(world, town).is_some() {
            return Some(Command::Buy { town, preset });
        }
    }
    None
}

fn open_hatch_if_blind(world: &World, robot: Entity) -> Option<Command> {
    let caps = *world.get::<Capabilities>(robot)?;
    let status = *world.get::<Status>(robot)?;
    let energy = *world.get::<Energy>(robot)?;
    (caps.sight == 0 && !status.cockpit_open && energy.ap >= 1).then_some(Command::OpenCockpit(robot))
}

fn stand_if_able(world: &World, robot: Entity) -> Option<Command> {
    let status = *world.get::<Status>(robot)?;
    let energy = *world.get::<Energy>(robot)?;
    let body = *world.get::<Body>(robot)?;
    let both_legs_gone = body.condition(Slot::LeftLeg) == Condition::Destroyed && body.condition(Slot::RightLeg) == Condition::Destroyed;
    (status.prone && energy.ap >= 2 && !both_legs_gone).then_some(Command::StandUp(robot))
}

/// How much this faction wants to shoot `target`: hostile rivals are preferred.
fn grudge_bonus(world: &World, side: u8, target: Entity) -> i32 {
    let target_side = world.get::<Side>(target).map_or(BANDITS, |s| s.0);
    if target_side >= FACTIONS {
        return 0;
    }
    let attitudes = world.get_resource::<Attitudes>().cloned().unwrap_or_default();
    -attitudes.of(side, target_side) / 10
}

/// The highest-value shot this robot can take now.
fn best_shot(world: &World, robot: Entity, enemies: &[Entity]) -> Option<Command> {
    let from = world.get::<HexPos>(robot)?.0;
    let side = world.get::<Side>(robot)?.0;
    let mut best: Option<(i32, Command)> = None;
    for arm in [Slot::LeftArm, Slot::RightArm] {
        for &target in enemies {
            let Ok(plan) = plan_shot(world, robot, target, arm, None) else { continue };
            let dist = from.distance(world.get::<HexPos>(target).unwrap().0);
            // Expected damage first, nearer and hated targets next.
            let score = plan.weapon.damage * plan.chance / 100 * 10 - dist + grudge_bonus(world, side, target);
            if best.is_none_or(|(s, _)| score > s) {
                best = Some((score, Command::Attack { attacker: robot, target, arm, aim: None }));
            }
        }
    }
    best.map(|(_, c)| c)
}

/// Moves toward the nearest enemy as far as the style wants, and takes ground
/// when it can. Returns `None` when no better hex is in reach.
fn reposition(world: &mut World, robot: Entity, enemies: &[Entity]) -> Option<Command> {
    let energy = *world.get::<Energy>(robot)?;
    if energy.mp <= 0 || world.get::<Status>(robot)?.prone {
        return None;
    }
    let from = world.get::<HexPos>(robot)?.0;
    let side = world.get::<Side>(robot)?.0;
    let target = enemies.iter().copied().min_by_key(|&e| from.distance(world.get::<HexPos>(e).unwrap().0))?;
    let target_pos = world.get::<HexPos>(target)?.0;
    let style = combat::style_of(world, robot)?;
    let loadout = *world.get::<Loadout>(robot)?;
    let hp = world.get::<Body>(robot)?.hp_ratio();

    // Range the robot wants to fight at, from the weapons it actually has.
    let weapons: Vec<Weapon> = [Slot::LeftArm, Slot::RightArm].iter().filter_map(|&s| loadout.weapon(s)).collect();
    let min_range = weapons.iter().map(|w| w.min_range).max().unwrap_or(1);
    let max_range = weapons.iter().map(|w| w.max_range).max().unwrap_or(3);

    let score = |hex: Hex, cost: u32| -> i32 {
        let d = hex.distance(target_pos);
        let primary = match style {
            Style::Aggressor => (d - min_range).max(0) * 10,
            Style::Sniper => (d - max_range).abs() * 10,
            Style::Skirmisher => {
                if hp < 0.5 {
                    -d * 10
                } else {
                    (d - min_range.max(2)).abs() * 10
                }
            }
            Style::Guardian => (d - max_range).max(0) * 10,
        };
        primary * 100 + cost as i32
    };

    let here = score(from, 0);
    let reach = combat::reachable(world, robot);
    let mut best: Option<(i32, Hex)> = None;
    for (&h, &c) in &reach {
        if h == from {
            continue;
        }
        // Taking ground is worth a lot: it is how the faction grows.
        let capture_bonus = if territory::owner_at(world, h) == Some(side) { 0 } else { -5000 };
        let s = score(h, c) + capture_bonus;
        if best.is_none_or(|(bs, bh)| (s, h) < (bs, bh)) {
            best = Some((s, h));
        }
    }
    let (s, to) = best?;
    (s < here).then_some(Command::Move { robot, to })
}
