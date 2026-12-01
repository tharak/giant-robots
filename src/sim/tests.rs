use super::*;
use crate::hex::Hex;
use crate::sim::combat;
use crate::sim::scenario::{RobotSpec, spawn_robot};

fn spec(ids: &[&str], seed: u32) -> RobotSpec {
    let mut rng = Rng::seeded(seed);
    RobotSpec {
        callsign: "Test".into(),
        build: 0,
        loadout: Loadout::from_ids(ids).unwrap(),
        pilot: Some(pilot::generate(&mut rng, 0)),
    }
}

/// A world with only the given robots on the given sides, turn 1 begun.
fn bare(robots: Vec<(u8, Hex, RobotSpec)>) -> (World, Vec<Entity>) {
    let mut world = open_world(&[], 1);
    let ents = robots.into_iter().map(|(side, hex, s)| spawn_robot(&mut world, side, hex, s)).collect();
    begin_turn(&mut world);
    (world, ents)
}

fn destroy(world: &mut World, robot: Entity, slot: Slot) {
    let mut ev = Vec::new();
    combat::damage_part(world, robot, slot, 100_000, &mut ev, false);
}

#[test]
fn a_lone_robot_works_on_its_own() {
    let (mut world, r) = bare(vec![(0, Hex::new(0, 0), spec(&["racer_legs", "vulcan"], 3))]);
    let caps = *world.get::<Capabilities>(r[0]).unwrap();
    assert!(caps.move_points > 0 && caps.ap == BASE_AP && caps.sight > 0);
    // With no towns this faction has already lost, but nothing should panic.
    assert_eq!(outcome(&mut world), Outcome::Lost);
}

#[test]
fn one_missing_leg_can_stand_back_up() {
    let (mut world, r) = bare(vec![(0, Hex::new(0, 0), spec(&["walker_legs", "walker_legs"], 4))]);
    destroy(&mut world, r[0], Slot::LeftLeg);
    assert!(world.get::<Status>(r[0]).unwrap().prone, "losing a leg knocks the robot down");
    apply_command(&mut world, Command::StandUp(r[0])).expect("one leg is enough to stand");
    assert!(!world.get::<Status>(r[0]).unwrap().prone);
}

#[test]
fn two_missing_legs_cannot_stand() {
    let (mut world, r) = bare(vec![(0, Hex::new(0, 0), spec(&["walker_legs", "walker_legs"], 5))]);
    destroy(&mut world, r[0], Slot::LeftLeg);
    destroy(&mut world, r[0], Slot::RightLeg);
    assert_eq!(apply_command(&mut world, Command::StandUp(r[0])), Err(CommandError::CannotStandUp));
}

#[test]
fn a_lost_head_is_blind_until_the_hatch_opens() {
    let (mut world, r) = bare(vec![(0, Hex::new(0, 0), spec(&["sensor_pod"], 6))]);
    destroy(&mut world, r[0], Slot::Head);
    world.run_schedule(Refresh);
    assert_eq!(world.get::<Capabilities>(r[0]).unwrap().sight, 0);
    apply_command(&mut world, Command::OpenCockpit(r[0])).unwrap();
    assert_eq!(world.get::<Capabilities>(r[0]).unwrap().sight, 2);
}

#[test]
fn an_open_cockpit_exposes_the_pilot() {
    let (mut world, r) = bare(vec![
        (0, Hex::new(0, 0), spec(&["beam_saber"], 7)),
        (1, Hex::new(1, 0), spec(&["armoured_helm"], 8)),
    ]);
    let (attacker, target) = (r[0], r[1]);
    // The enemy's hatch: set directly, since it is not our turn to open it.
    world.get_mut::<Status>(target).unwrap().cockpit_open = true;
    let pilot = world.get::<PilotedBy>(target).unwrap().0.unwrap();
    let max = world.get::<Pilot>(pilot).unwrap().max_health;

    let mut hits = 0;
    for _ in 0..200 {
        world.get_mut::<Energy>(attacker).unwrap().ap = 10;
        let events = combat::attack(&mut world, attacker, target, Slot::LeftArm, Some(Slot::Head)).unwrap();
        if events.iter().any(|e| matches!(e, Event::Shot { hit: true, .. })) {
            hits += 1;
        }
        if !world.get::<Pilot>(pilot).unwrap().alive() || !world.get::<Status>(target).unwrap().alive {
            break;
        }
    }
    assert!(hits > 0, "some shot should land in 200 tries");
    assert!(world.get::<Pilot>(pilot).unwrap().health < max, "the open cockpit should expose the pilot");
}

#[test]
fn a_closed_cockpit_protects_the_pilot_from_head_hits() {
    let (mut world, r) = bare(vec![
        (0, Hex::new(0, 0), spec(&["beam_saber"], 9)),
        (1, Hex::new(1, 0), spec(&["armoured_helm"], 10)),
    ]);
    let pilot = world.get::<PilotedBy>(r[1]).unwrap().0.unwrap();
    let max = world.get::<Pilot>(pilot).unwrap().max_health;
    for _ in 0..200 {
        world.get_mut::<Energy>(r[0]).unwrap().ap = 10;
        let _ = combat::attack(&mut world, r[0], r[1], Slot::LeftArm, Some(Slot::Head));
    }
    assert_eq!(world.get::<Pilot>(pilot).unwrap().health, max);
}

#[test]
fn only_the_side_to_move_can_command() {
    let (mut world, r) = bare(vec![
        (0, Hex::new(0, 0), spec(&["walker_legs"], 11)),
        (1, Hex::new(5, 0), spec(&["walker_legs"], 12)),
    ]);
    assert_eq!(apply_command(&mut world, Command::OpenCockpit(r[1])), Err(CommandError::NotYourTurn));
    apply_command(&mut world, Command::EndTurn).unwrap();
    assert!(apply_command(&mut world, Command::OpenCockpit(r[1])).is_ok());
}

#[test]
fn a_destroyed_torso_wrecks_the_robot_and_rolls_for_the_pilot() {
    let (mut world, r) = bare(vec![(0, Hex::new(0, 0), spec(&["walker_legs"], 13))]);
    let pilot = world.get::<PilotedBy>(r[0]).unwrap().0.unwrap();
    destroy(&mut world, r[0], Slot::Torso);
    assert!(!world.get::<Status>(r[0]).unwrap().alive);
    assert!(world.get::<PilotedBy>(r[0]).unwrap().0.is_none(), "the pilot has left the robot");
    let _ = pilot;
}

#[test]
fn presets_have_different_speed_and_firepower() {
    let caps = |name: &str| {
        let (_, ids) = PRESETS.iter().find(|(n, _)| *n == name).unwrap();
        let l = Loadout::from_ids(ids).unwrap();
        combat::derive(&Body::from_loadout(&l), &l, &CHASSIS, &Status { alive: true, prone: false, cockpit_open: false }).move_points
    };
    assert!(caps("Scout") > caps("Assault"));
    assert!(caps("Assault") > caps("Artillery"));
}

#[test]
fn battles_finish_and_repeat_for_the_same_seed() {
    for seed in 1..=12u32 {
        let mut a = scenario::skirmish(seed);
        let mut b = scenario::skirmish(seed);
        let ra = play_out(&mut a);
        let rb = play_out(&mut b);
        assert_ne!(ra.outcome, Outcome::Ongoing);
        assert_eq!(ra, rb, "seed {seed} should replay the same way");
    }
}
