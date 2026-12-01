//! The rules that turn damaged parts into lost abilities, and the shot and
//! damage resolution that causes the damage.

use std::collections::HashSet;

use bevy::ecs::prelude::*;

use super::components::*;
use super::parts::{Body, Condition, FREE_WEIGHT, Loadout, Slot, Weapon};
use super::pilot::{Pilot, Style};
use super::rng::Rng;
use super::{CommandError, Event, EventLog, TileIndex, Turn, politics, territory};
use crate::hex::{Hex, costs_from, find_path};
use crate::mapgen::Terrain;

/// Share of hits per slot, indexed like [`Slot::ALL`].
const HIT_WEIGHTS: [i32; 7] = [12, 28, 10, 10, 14, 14, 12];
/// Chance a pilot survives ejecting: base plus this much per point of nerve.
const EJECT_BASE: i32 = 40;

/// Abilities that follow from the body and loadout. Pure: the same inputs
/// always give the same result.
pub fn derive(body: &Body, loadout: &Loadout, chassis: &Chassis, status: &Status) -> Capabilities {
    // Intact parts count twice, damaged parts once, destroyed parts not at all.
    let factor = |slot: Slot| match body.condition(slot) {
        Condition::Intact => 2,
        Condition::Damaged => 1,
        Condition::Destroyed => 0,
    };
    let move_bonus = |slot: Slot| loadout.item(slot).map_or(0, |i| i.move_bonus);
    let ap_bonus = |slot: Slot| loadout.item(slot).map_or(0, |i| i.ap_bonus);

    let mut move_points = chassis.move_base;
    for slot in [Slot::LeftLeg, Slot::RightLeg, Slot::Backpack] {
        move_points += move_bonus(slot) * factor(slot) / 2;
    }
    move_points -= (loadout.weight() - FREE_WEIGHT).max(0) / 6;
    if !status.alive || status.prone {
        move_points = 0;
    }

    let mut ap = chassis.ap_base;
    for slot in [Slot::Torso, Slot::Backpack] {
        if body.condition(slot) != Condition::Destroyed {
            ap += ap_bonus(slot);
        }
    }
    if body.condition(Slot::Torso) == Condition::Damaged {
        ap -= 1;
    }
    if !status.alive {
        ap = 0;
    }

    // Cameras sit in the head. A damaged head sees worse; a lost head sees
    // nothing unless the pilot opens the hatch and looks with his own eyes.
    let sensor = loadout.item(Slot::Head).map_or(0, |i| i.sensor_bonus);
    let camera_sight = 6 + sensor;
    let sight = match body.condition(Slot::Head) {
        Condition::Intact => camera_sight,
        Condition::Damaged => camera_sight - 2,
        Condition::Destroyed => {
            if status.cockpit_open {
                2
            } else {
                0
            }
        }
    };

    Capabilities { move_points: move_points.max(0), ap: ap.max(0), sight: if status.alive { sight } else { 0 } }
}

/// Keeps [`Capabilities`] in step with the body, loadout and status.
pub fn derive_capabilities(mut robots: Query<(&Body, &Loadout, &Chassis, &Status, &mut Capabilities)>) {
    for (body, loadout, chassis, status, mut caps) in robots.iter_mut() {
        *caps = derive(body, loadout, chassis, status);
    }
}

/// The pilot in a robot, if they are still alive.
pub fn active_pilot(world: &World, robot: Entity) -> Option<Entity> {
    let pilot = world.get::<PilotedBy>(robot)?.0?;
    world.get::<Pilot>(pilot)?.alive().then_some(pilot)
}

/// Whether a robot whose faction is playing has used up its actions this turn.
pub fn is_spent(world: &World, robot: Entity) -> bool {
    let Some(energy) = world.get::<Energy>(robot) else { return false };
    let side = world.get::<Side>(robot).map_or(u8::MAX, |s| s.0);
    side == world.resource::<Turn>().side && is_fighter(world, robot) && energy.ap <= 0 && energy.mp <= 0
}

pub fn is_fighter(world: &World, robot: Entity) -> bool {
    world.get::<Status>(robot).is_some_and(|s| s.alive) && active_pilot(world, robot).is_some()
}

/// Checks that a robot can be ordered now: it exists, is standing, has a
/// pilot, and belongs to the side whose turn it is.
pub fn ensure_active(world: &World, robot: Entity) -> Result<(), CommandError> {
    let side = world.get::<Side>(robot).ok_or(CommandError::NoSuchUnit)?.0;
    if !world.get::<Status>(robot).ok_or(CommandError::NoSuchUnit)?.alive {
        return Err(CommandError::Wrecked);
    }
    if active_pilot(world, robot).is_none() {
        return Err(CommandError::NoPilot);
    }
    if side != world.resource::<Turn>().side {
        return Err(CommandError::NotYourTurn);
    }
    Ok(())
}

pub fn terrain_at(world: &World, hex: Hex) -> Option<Terrain> {
    let tile = *world.resource::<TileIndex>().0.get(&hex)?;
    world.get::<TileTerrain>(tile).map(|t| t.0)
}

fn occupied_except(world: &mut World, robot: Entity) -> HashSet<Hex> {
    let mut q = world.query::<(Entity, &HexPos, &Status)>();
    q.iter(world).filter(|(e, _, s)| *e != robot && s.alive).map(|(_, p, _)| p.0).collect()
}

pub fn move_robot(world: &mut World, robot: Entity, to: Hex) -> Result<Vec<Event>, CommandError> {
    ensure_active(world, robot)?;
    if world.get::<Status>(robot).unwrap().prone {
        return Err(CommandError::Prone);
    }
    let from = world.get::<HexPos>(robot).unwrap().0;
    if from == to {
        return Ok(Vec::new());
    }
    let side = world.get::<Side>(robot).unwrap().0;
    let mp = world.get::<Energy>(robot).unwrap().mp.max(0) as u32;
    let occupied = occupied_except(world, robot);
    // Own ground is open; any other hex can only be the final step, where it is captured.
    let path = {
        let w: &World = world;
        find_path(from, to, mp, |h| {
            if occupied.contains(&h) {
                return None;
            }
            if h != to && territory::owner_at(w, h) != Some(side) {
                return None;
            }
            terrain_at(w, h).and_then(|t| t.move_cost())
        })
    }
    .ok_or(CommandError::NoPath)?;
    territory::can_capture(world, robot, to)?;

    let cost: u32 = path.iter().skip(1).filter_map(|h| terrain_at(world, *h).and_then(|t| t.move_cost())).sum();
    {
        let mut energy = world.get_mut::<Energy>(robot).unwrap();
        energy.mp -= cost as i32;
        energy.moved = true;
    }
    world.get_mut::<HexPos>(robot).unwrap().0 = to;

    let mut events = vec![Event::Moved { robot, to }];
    let from_owner = territory::owner_at(world, to);
    if from_owner != Some(side) {
        territory::set_owner(world, to, Some(side));
        events.push(Event::Captured { robot, hex: to, from: from_owner });
        if territory::is_town(world, to) {
            events.push(Event::TownCaptured { hex: to });
        }
        if let Some(victim) = from_owner {
            politics::grudge(world, victim, side);
        }
        // Taking ground ends the move.
        world.get_mut::<Energy>(robot).unwrap().mp = 0;
    }
    Ok(events)
}

pub fn set_cockpit(world: &mut World, robot: Entity, open: bool) -> Result<Vec<Event>, CommandError> {
    ensure_active(world, robot)?;
    if world.get::<Status>(robot).unwrap().cockpit_open == open {
        return Ok(Vec::new());
    }
    if open {
        spend_ap(world, robot, 1)?;
    }
    world.get_mut::<Status>(robot).unwrap().cockpit_open = open;
    Ok(vec![if open { Event::CockpitOpened { robot } } else { Event::CockpitClosed { robot } }])
}

pub fn stand_up(world: &mut World, robot: Entity) -> Result<Vec<Event>, CommandError> {
    ensure_active(world, robot)?;
    if !world.get::<Status>(robot).unwrap().prone {
        return Err(CommandError::NotProne);
    }
    let body = *world.get::<Body>(robot).unwrap();
    if body.condition(Slot::LeftLeg) == Condition::Destroyed && body.condition(Slot::RightLeg) == Condition::Destroyed {
        return Err(CommandError::CannotStandUp);
    }
    spend_ap(world, robot, 2)?;
    world.get_mut::<Status>(robot).unwrap().prone = false;
    // Standing up gives back the robot's ground speed for the rest of the turn.
    let caps = derive(&body, &*world.get::<Loadout>(robot).unwrap(), &CHASSIS, &*world.get::<Status>(robot).unwrap());
    world.get_mut::<Energy>(robot).unwrap().mp = caps.move_points;
    Ok(vec![Event::StoodUp { robot }])
}

fn spend_ap(world: &mut World, robot: Entity, cost: i32) -> Result<(), CommandError> {
    let have = world.get::<Energy>(robot).unwrap().ap;
    if have < cost {
        return Err(CommandError::NotEnoughAp { need: cost, have });
    }
    world.get_mut::<Energy>(robot).unwrap().ap -= cost;
    Ok(())
}

/// Everything about a shot that is decided before any dice are rolled.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ShotPlan {
    pub weapon: Weapon,
    /// Percent chance of hitting, clamped to 5..=95.
    pub chance: i32,
}

/// Checks whether `attacker` can fire `arm` at `target` now, and if so
/// returns the chance to hit. Read-only, so the AI can use it to test shots.
pub fn plan_shot(world: &World, attacker: Entity, target: Entity, arm: Slot, aim: Option<Slot>) -> Result<ShotPlan, CommandError> {
    ensure_active(world, attacker)?;
    let loadout = *world.get::<Loadout>(attacker).unwrap();
    let body = *world.get::<Body>(attacker).unwrap();
    let status = *world.get::<Status>(attacker).unwrap();
    let caps = *world.get::<Capabilities>(attacker).unwrap();
    let energy = *world.get::<Energy>(attacker).unwrap();
    let pilot_entity = active_pilot(world, attacker).ok_or(CommandError::NoPilot)?;
    let pilot = world.get::<Pilot>(pilot_entity).unwrap();

    let weapon = loadout.weapon(arm).ok_or(CommandError::NoWeapon)?;
    if body.condition(arm) == Condition::Destroyed {
        return Err(CommandError::WeaponBroken);
    }

    let target_side = world.get::<Side>(target).ok_or(CommandError::NoTarget)?.0;
    let target_status = *world.get::<Status>(target).ok_or(CommandError::NoTarget)?;
    if !target_status.alive || target_side == world.get::<Side>(attacker).unwrap().0 {
        return Err(CommandError::NoTarget);
    }
    let from = world.get::<HexPos>(attacker).unwrap().0;
    let to = world.get::<HexPos>(target).unwrap().0;
    let range = from.distance(to);
    if range < weapon.min_range || range > weapon.max_range {
        return Err(CommandError::OutOfRange);
    }
    if range > caps.sight {
        return Err(CommandError::OutOfSight);
    }
    if energy.ap < weapon.ap_cost {
        return Err(CommandError::NotEnoughAp { need: weapon.ap_cost, have: energy.ap });
    }

    let (style_acc, _) = pilot.style.shot_mods(range, energy.moved);
    let mut acc = weapon.accuracy + pilot.aim + style_acc;
    if body.condition(arm) == Condition::Damaged {
        acc -= 15;
    }
    if body.condition(Slot::Head) == Condition::Damaged {
        acc -= 10;
    }
    if status.prone {
        acc -= 20;
    }
    if aim.is_some() {
        acc -= 20;
    }

    let mut evasion = terrain_at(world, to).map_or(0, |t| t.cover());
    if let Some(tp) = active_pilot(world, target) {
        let p = world.get::<Pilot>(tp).unwrap();
        evasion += p.evasion + p.style.shot_mods(range, false).1;
    }
    if world.get::<Status>(target).unwrap().prone {
        evasion -= 20;
    }

    Ok(ShotPlan { weapon, chance: (acc - evasion).clamp(5, 95) })
}

pub fn attack(world: &mut World, attacker: Entity, target: Entity, arm: Slot, aim: Option<Slot>) -> Result<Vec<Event>, CommandError> {
    let plan = plan_shot(world, attacker, target, arm, aim)?;
    world.get_mut::<Energy>(attacker).unwrap().ap -= plan.weapon.ap_cost;

    let roll = world.resource_mut::<Rng>().next_f32() * 100.0;
    let hit = roll < plan.chance as f32;
    let mut events = Vec::new();
    if !hit {
        events.push(Event::Shot { attacker, target, arm, hit: false, slot: None, damage: 0 });
        return Ok(events);
    }

    let slot = match aim {
        Some(slot) => slot,
        None => {
            let idx = world.resource_mut::<Rng>().weighted(&HIT_WEIGHTS);
            Slot::ALL[idx]
        }
    };
    let damage = plan.weapon.damage;
    events.push(Event::Shot { attacker, target, arm, hit: true, slot: Some(slot), damage });

    // An open cockpit exposes the pilot to hits on the head and torso.
    if world.get::<Status>(target).unwrap().cockpit_open && matches!(slot, Slot::Head | Slot::Torso) {
        if let Some(pilot) = world.get::<PilotedBy>(target).and_then(|p| p.0) {
            wound_pilot(world, pilot, damage / 2, &mut events);
        }
    }
    damage_part(world, target, slot, damage, &mut events, true);
    Ok(events)
}

fn wound_pilot(world: &mut World, pilot: Entity, amount: i32, events: &mut Vec<Event>) {
    let Some(mut p) = world.get_mut::<Pilot>(pilot) else { return };
    if !p.alive() {
        return;
    }
    p.health -= amount;
    if p.health <= 0 {
        events.push(Event::PilotKilled { pilot });
    }
}

/// Deals `dmg` to one slot. Overkill spills into the torso when `spill` is
/// set. Losing a leg knocks the robot down; losing the torso wrecks it and
/// rolls for the pilot's ejection; a destroyed backpack explodes into the
/// torso.
pub fn damage_part(world: &mut World, robot: Entity, slot: Slot, dmg: i32, events: &mut Vec<Event>, spill: bool) {
    let overflow = {
        let Some(mut body) = world.get_mut::<Body>(robot) else { return };
        let part = &mut body.parts[slot.index()];
        if part.hp <= 0 {
            return;
        }
        part.hp -= dmg;
        if part.hp > 0 {
            return;
        }
        let over = -part.hp;
        part.hp = 0;
        over
    };
    events.push(Event::PartDestroyed { robot, slot });

    match slot {
        Slot::Torso => {
            if let Some(mut status) = world.get_mut::<Status>(robot) {
                status.alive = false;
            }
            events.push(Event::RobotDestroyed { robot });
            eject_pilot(world, robot, events);
        }
        Slot::LeftLeg | Slot::RightLeg => {
            if let Some(mut status) = world.get_mut::<Status>(robot) {
                status.prone = true;
            }
            events.push(Event::Knockdown { robot });
        }
        Slot::Backpack if spill => damage_part(world, robot, Slot::Torso, 10, events, false),
        _ => {}
    }
    if spill && overflow > 0 && slot != Slot::Torso {
        damage_part(world, robot, Slot::Torso, overflow, events, false);
    }
}

/// Rolls whether a pilot survives ejecting from a wrecked robot.
fn eject_pilot(world: &mut World, robot: Entity, events: &mut Vec<Event>) {
    let Some(pilot) = world.get::<PilotedBy>(robot).and_then(|p| p.0) else { return };
    world.get_mut::<PilotedBy>(robot).unwrap().0 = None;
    let Some(nerve) = world.get::<Pilot>(pilot).filter(|p| p.alive()).map(|p| p.nerve) else { return };
    let chance = (EJECT_BASE + nerve * 3).clamp(10, 90) as f32;
    let roll = world.resource_mut::<Rng>().next_f32() * 100.0;
    if roll < chance {
        events.push(Event::PilotEjected { pilot });
    } else {
        world.get_mut::<Pilot>(pilot).unwrap().health = 0;
        events.push(Event::PilotKilled { pilot });
    }
}

/// Hexes a robot can reach this turn: own ground it can walk across, plus
/// any ground it is strong enough to capture as the last step.
pub fn reachable(world: &mut World, robot: Entity) -> std::collections::BTreeMap<Hex, u32> {
    let from = world.get::<HexPos>(robot).unwrap().0;
    let side = world.get::<Side>(robot).unwrap().0;
    let mp = world.get::<Energy>(robot).unwrap().mp.max(0) as u32;
    let occupied = occupied_except(world, robot);
    let inner = {
        let w: &World = world;
        costs_from(from, mp, |h| {
            if occupied.contains(&h) || territory::owner_at(w, h) != Some(side) {
                None
            } else {
                terrain_at(w, h).and_then(|t| t.move_cost())
            }
        })
    };
    let mut out = inner.clone();
    for (&h, &c) in &inner {
        for n in h.neighbors() {
            if inner.contains_key(&n) || occupied.contains(&n) {
                continue;
            }
            let Some(step) = terrain_at(world, n).and_then(|t| t.move_cost()) else { continue };
            let total = c + step;
            if total > mp || territory::can_capture(world, robot, n).is_err() {
                continue;
            }
            let best = out.entry(n).or_insert(total);
            *best = (*best).min(total);
        }
    }
    out
}

/// Records events into the log, the way every command does.
pub fn log(world: &mut World, events: Vec<Event>) {
    world.resource_mut::<EventLog>().0.extend(events);
}

/// Style for the AI and any caller that needs it.
pub fn style_of(world: &World, robot: Entity) -> Option<Style> {
    let pilot = active_pilot(world, robot)?;
    Some(world.get::<Pilot>(pilot)?.style)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sim::parts::{Loadout, Slot};

    fn full_body(l: &Loadout) -> Body {
        Body::from_loadout(l)
    }

    fn damage_to(body: &mut Body, slot: Slot, hp: i32) {
        body.parts[slot.index()].hp = hp;
    }

    fn alive() -> Status {
        Status { alive: true, prone: false, cockpit_open: false }
    }

    #[test]
    fn damaged_leg_moves_slower_than_intact() {
        let l = Loadout::from_ids(&["racer_legs", "racer_legs"]).unwrap();
        let intact = derive(&full_body(&l), &l, &CHASSIS, &alive());
        let mut body = full_body(&l);
        let max = body.part(Slot::LeftLeg).max_hp;
        damage_to(&mut body, Slot::LeftLeg, max / 2);
        let hurt = derive(&body, &l, &CHASSIS, &alive());
        assert!(hurt.move_points < intact.move_points, "{hurt:?} vs {intact:?}");
    }

    #[test]
    fn lost_head_is_blind_until_the_hatch_opens() {
        let l = Loadout::from_ids(&["sensor_pod"]).unwrap();
        let mut body = full_body(&l);
        damage_to(&mut body, Slot::Head, 0);
        assert_eq!(derive(&body, &l, &CHASSIS, &alive()).sight, 0);
        let open = Status { cockpit_open: true, ..alive() };
        assert_eq!(derive(&body, &l, &CHASSIS, &open).sight, 2);
    }

    #[test]
    fn intact_head_sees_further_with_a_sensor_pod() {
        let bare = Loadout::default();
        let pod = Loadout::from_ids(&["sensor_pod"]).unwrap();
        let s = alive();
        assert!(derive(&full_body(&pod), &pod, &CHASSIS, &s).sight > derive(&full_body(&bare), &bare, &CHASSIS, &s).sight);
    }

    #[test]
    fn wrecked_robot_has_no_abilities() {
        let l = Loadout::from_ids(&["vulcan", "walker_legs"]).unwrap();
        let caps = derive(&full_body(&l), &l, &CHASSIS, &Status { alive: false, prone: false, cockpit_open: false });
        assert_eq!(caps, Capabilities::default());
    }
}
