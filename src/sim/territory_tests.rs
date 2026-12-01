//! Rules for territory, the economy, bandits and politics, on small hand-built
//! worlds so each rule can be checked on its own.

use super::*;
use crate::hex::Hex;
use crate::mapgen::{self, Terrain};
use crate::sim::scenario::{RobotSpec, spawn_robot};
use crate::sim::parts::PRESET_UPKEEP;
use crate::sim::{bandits, economy, politics, territory};

/// A bare world on a generated map, with turn 1 of faction 0 begun.
fn empty_world() -> World {
    let map = mapgen::generate(3, 24, 16);
    open_world(&map.tiles, 3)
}

/// Two adjacent land hexes, so tests have a home tile and a tile beside it.
fn land_pair(world: &World) -> (Hex, Hex) {
    let mut hexes: Vec<Hex> = world.resource::<TileIndex>().0.keys().copied().collect();
    hexes.sort();
    for h in hexes {
        if !land(world, h) {
            continue;
        }
        if let Some(n) = h.neighbors().into_iter().find(|n| land(world, *n)) {
            return (h, n);
        }
    }
    panic!("the map has adjacent land");
}

fn land(world: &World, h: Hex) -> bool {
    combat::terrain_at(world, h).is_some_and(|t| t != Terrain::Water)
}

fn robot(world: &mut World, side: u8, hex: Hex, build: usize, seed: u32) -> Entity {
    let mut rng = Rng::seeded(seed);
    let spec = RobotSpec {
        callsign: format!("R{seed}"),
        build,
        loadout: Loadout::from_ids(PRESETS[build].1).unwrap(),
        pilot: Some(pilot::generate(&mut rng, seed as usize)),
    };
    spawn_robot(world, side, hex, spec)
}

fn town(world: &mut World, hex: Hex, owner: u8, coins: i32) {
    territory::set_owner(world, hex, Some(owner));
    let tile = territory::tile_entity(world, hex).unwrap();
    world.entity_mut(tile).insert(Town { coins });
}

fn owned(world: &mut World, hex: Hex, owner: u8) {
    territory::set_owner(world, hex, Some(owner));
}

#[test]
fn a_province_needs_a_town() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    owned(&mut world, home, 0);
    owned(&mut world, next, 0);
    assert!(territory::provinces(&world, 0).is_empty(), "no town, no province");
    town(&mut world, home, 0, 0);
    let provinces = territory::provinces(&world, 0);
    assert_eq!(provinces.len(), 1);
    assert_eq!(provinces[0].tiles.len(), 2);
}

#[test]
fn cutting_a_province_off_from_its_town_frees_the_tiles() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    territory::dissolve_orphans(&mut world);
    assert_eq!(territory::owner_at(&world, next), Some(0));
    // A tile with no town beside it and no route to one goes neutral.
    let lone = next.neighbors().into_iter().find(|n| land(&world, *n) && *n != home && n.distance(home) >= 2);
    if let Some(lone) = lone {
        owned(&mut world, lone, 0);
        territory::set_owner(&mut world, home, None);
        territory::dissolve_orphans(&mut world);
        assert_eq!(territory::owner_at(&world, lone), None);
    }
}

#[test]
fn a_province_earns_a_coin_a_tile_and_pays_its_units() {
    let mut world = empty_world();
    let (home, _) = land_pair(&world);
    town(&mut world, home, 0, 20);
    // Scout upkeep is 1 a turn.
    robot(&mut world, 0, home, 0, 1);
    economy::begin_faction(&mut world, 0);
    let coins = territory::coins_in(&world, &[home]);
    assert_eq!(coins, 20 + 1 - PRESET_UPKEEP[0]);
}

#[test]
fn unpaid_units_turn_into_bandits_for_good() {
    let mut world = empty_world();
    let (home, _) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let a = robot(&mut world, 0, home, 2, 2);
    let b = robot(&mut world, 0, home, 2, 3);
    economy::begin_faction(&mut world, 0);
    assert_eq!(world.get::<Side>(a).unwrap().0, BANDITS);
    assert_eq!(world.get::<Side>(b).unwrap().0, BANDITS);
    assert_eq!(world.get::<PilotedBy>(a).unwrap().0, None);
}

#[test]
fn a_stronger_defender_stops_a_capture() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let attacker = robot(&mut world, 0, home, 0, 4); // Scout, strength 1
    let guard_at = target.neighbors().into_iter().find(|n| *n != home && land(&world, *n) && *n != target).unwrap();
    robot(&mut world, 1, guard_at, 1, 5); // Assault, strength 2
    world.get_mut::<Energy>(attacker).unwrap().mp = 10;
    assert_eq!(combat::move_robot(&mut world, attacker, target).err(), Some(CommandError::Protected));
    assert_eq!(territory::owner_at(&world, target), None);
}

#[test]
fn a_stronger_unit_takes_defended_ground() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let attacker = robot(&mut world, 0, home, 2, 6); // Artillery, strength 3
    let guard_at = target.neighbors().into_iter().find(|n| *n != home && land(&world, *n) && *n != target).unwrap();
    robot(&mut world, 1, guard_at, 1, 7); // Assault, strength 2
    world.get_mut::<Energy>(attacker).unwrap().mp = 10;
    combat::move_robot(&mut world, attacker, target).expect("3 beats 2");
    assert_eq!(territory::owner_at(&world, target), Some(0));
    assert_eq!(world.get::<Energy>(attacker).unwrap().mp, 0, "taking ground ends the move");
}

#[test]
fn buying_spends_coins_and_places_a_robot_beside_the_town() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 20);
    owned(&mut world, next, 0);
    let before = world.query::<&Side>().iter(&world).count();
    apply_command(&mut world, Command::Buy { town: home, preset: 0 }).unwrap();
    assert_eq!(territory::coins_in(&world, &[home]), 20 - PRESET_PRICE[0] as i32);
    assert_eq!(world.query::<&Side>().iter(&world).count(), before + 1);
}

#[test]
fn a_bought_unit_never_lands_on_the_town() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 60);
    owned(&mut world, next, 0);
    apply_command(&mut world, Command::Buy { town: home, preset: 0 }).unwrap();
    let mut q = world.query::<(&HexPos, &Side, &Status)>();
    let on_town = q.iter(&world).any(|(p, s, st)| p.0 == home && s.0 == 0 && st.alive);
    assert!(!on_town, "the new unit must not cover the town");
}

#[test]
fn buying_needs_the_coins() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 2);
    owned(&mut world, next, 0);
    assert!(matches!(apply_command(&mut world, Command::Buy { town: home, preset: 0 }), Err(CommandError::Cannot { .. })));
}

#[test]
fn a_camp_with_three_coins_spawns_a_bandit() {
    let mut world = empty_world();
    let (camp, _) = land_pair(&world);
    let tile = territory::tile_entity(&world, camp).unwrap();
    world.entity_mut(tile).insert(BanditCamp { coins: 3 });
    bandits::run_phase(&mut world);
    assert_eq!(world.get::<BanditCamp>(tile).unwrap().coins, 0);
    let mut q = world.query::<&Side>();
    assert!(q.iter(&world).any(|s| s.0 == BANDITS));
}

#[test]
fn a_capture_breeds_a_grudge() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, target, 1);
    let attacker = robot(&mut world, 0, home, 2, 8);
    world.get_mut::<Energy>(attacker).unwrap().mp = 10;
    combat::move_robot(&mut world, attacker, target).expect("nothing defends the tile");
    assert!(world.resource::<politics::Attitudes>().of(1, 0) < 0);
}

#[test]
fn losing_every_town_loses_the_game() {
    let mut world = empty_world();
    let (home, _) = land_pair(&world);
    town(&mut world, home, 1, 0);
    assert_eq!(outcome(&mut world), Outcome::Lost);
}

#[test]
fn holding_the_towns_of_both_rivals_wins() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    assert_eq!(outcome(&mut world), Outcome::Won(0));
    let _ = target;
}

#[test]
fn the_same_seed_gives_the_same_fight() {
    let a = scenario::skirmish(9);
    let b = scenario::skirmish(9);
    let mut a = a;
    let mut b = b;
    assert_eq!(play_out(&mut a), play_out(&mut b));
}

#[test]
fn a_group_gets_a_distinct_stop_for_each_unit() {
    let mut world = empty_world();
    let (home, _) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let spots: Vec<Hex> = home.within(1).into_iter().filter(|h| *h != home && land(&world, *h)).take(3).collect();
    for h in &spots {
        owned(&mut world, *h, 0);
    }
    let units: Vec<Entity> = spots.iter().enumerate().map(|(i, h)| robot(&mut world, 0, *h, 0, 30 + i as u32)).collect();
    for u in &units {
        world.get_mut::<Energy>(*u).unwrap().mp = 10;
    }
    let plan = crate::sim::formation::plan(&mut world, &units, home.add(Hex::new(3, 0)));
    assert_eq!(plan.len(), 3, "every unit can move");
    let mut stops: Vec<Hex> = plan.iter().map(|p| p.1).collect();
    stops.sort();
    stops.dedup();
    assert_eq!(stops.len(), 3, "no two units share a stop");
}
