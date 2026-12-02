//! The rules, checked on small hand-built worlds so each rule stands alone.

use super::*;
use crate::hex::Hex;
use crate::mapgen::{self, Terrain};
use crate::sim::rules::{spawn_unit, snapshot};
use crate::sim::relations;

fn empty_world() -> World {
    let map = mapgen::generate(3, 24, 16);
    open_world(&map.tiles, 3)
}

fn land(world: &World, h: Hex) -> bool {
    territory::is_land(world, h)
}

/// Two adjacent land hexes, so a test has a home tile and a tile beside it.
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

fn owned(world: &mut World, hex: Hex, owner: u8) {
    territory::set_owner(world, hex, Some(owner));
}

fn town(world: &mut World, hex: Hex, owner: u8, coins: i32) {
    owned(world, hex, owner);
    let tile = territory::tile_entity(world, hex).unwrap();
    world.entity_mut(tile).insert(Town { coins });
}

fn unit(world: &mut World, side: u8, hex: Hex, tier: Tier) -> Entity {
    spawn_unit(world, side, hex, tier, false)
}

fn coins(world: &World, hex: Hex) -> i32 {
    world.get::<Town>(territory::tile_entity(world, hex).unwrap()).unwrap().coins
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
fn income_is_one_coin_per_tile_less_upkeep() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 20);
    owned(&mut world, next, 0);
    unit(&mut world, 0, next, Tier::Pikeman); // upkeep 6
    economy::begin_faction(&mut world, 0);
    assert_eq!(coins(&world, home), 20 + 2 - Tier::Pikeman.upkeep());
}

#[test]
fn a_province_that_cannot_pay_rebels() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    unit(&mut world, 0, home, Tier::Knight);
    unit(&mut world, 0, next, Tier::Villager);
    let events = economy::begin_faction(&mut world, 0);
    assert!(events.iter().any(|e| matches!(e, Event::Rebelled { .. })));
    assert!(snapshot(&mut world).iter().all(|u| u.side != 0), "every unit in the province rebelled");
}

#[test]
fn a_villager_cannot_take_ground_guarded_by_a_villager() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let attacker = unit(&mut world, 0, home, Tier::Villager);
    let guard_at = target.neighbors().into_iter().find(|n| *n != home && land(&world, *n) && *n != target).unwrap();
    town(&mut world, target, 1, 0);
    unit(&mut world, 1, guard_at, Tier::Villager);
    assert_eq!(apply_command(&mut world, Command::Move { unit: attacker, to: target }), Err(CommandError::Protected));
    assert_eq!(territory::owner_at(&world, target), Some(1));
}

#[test]
fn a_pikeman_takes_ground_guarded_by_a_villager() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    town(&mut world, home, 0, 0);
    let attacker = unit(&mut world, 0, home, Tier::Pikeman);
    owned(&mut world, target, 1);
    let guard_at = target.neighbors().into_iter().find(|n| *n != home && land(&world, *n) && *n != target).unwrap();
    unit(&mut world, 1, guard_at, Tier::Villager);
    apply_command(&mut world, Command::Move { unit: attacker, to: target }).expect("2 beats 1");
    assert_eq!(territory::owner_at(&world, target), Some(0));
}

#[test]
fn a_unit_only_protects_its_own_province_next_door() {
    let mut world = empty_world();
    let (home, target) = land_pair(&world);
    owned(&mut world, target, 1);
    let far = target.neighbors().into_iter().find(|n| *n != home && land(&world, *n) && *n != target).unwrap();
    // A rival unit two steps from the target does not protect it.
    let two_away = far.neighbors().into_iter().find(|n| n.distance(target) == 2 && land(&world, *n));
    if let Some(two_away) = two_away {
        unit(&mut world, 1, two_away, Tier::Hero);
        assert_eq!(rules::protection_at(&mut world, target), 0);
    }
}

#[test]
fn two_villagers_merge_into_a_pikeman() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    let mover = unit(&mut world, 0, home, Tier::Villager);
    unit(&mut world, 0, next, Tier::Villager);
    apply_command(&mut world, Command::Move { unit: mover, to: next }).expect("merge");
    let units = snapshot(&mut world);
    assert_eq!(units.len(), 1);
    assert_eq!(units[0].tier, Tier::Pikeman);
}

#[test]
fn heroes_do_not_merge() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    let mover = unit(&mut world, 0, home, Tier::Hero);
    unit(&mut world, 0, next, Tier::Hero);
    assert_eq!(apply_command(&mut world, Command::Move { unit: mover, to: next }), Err(CommandError::Blocked));
}

#[test]
fn a_unit_may_move_anywhere_in_its_province_once_per_turn() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    let u = unit(&mut world, 0, home, Tier::Villager);
    apply_command(&mut world, Command::Move { unit: u, to: next }).expect("inside the province");
    assert_eq!(apply_command(&mut world, Command::Move { unit: u, to: home }), Err(CommandError::Acted));
}

#[test]
fn a_merged_unit_can_act_in_the_round_it_is_created() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    let stay = unit(&mut world, 0, next, Tier::Villager);
    let mover = unit(&mut world, 0, home, Tier::Villager);
    apply_command(&mut world, Command::Move { unit: mover, to: next }).expect("merge");
    assert!(matches!(apply_command(&mut world, Command::Move { unit: stay, to: home }), Ok(_)), "the merged unit can still act");
}

#[test]
fn a_bought_unit_can_act_in_the_round_it_is_created() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 30);
    owned(&mut world, next, 0);
    apply_command(&mut world, Command::Buy { town: home, tier: Tier::Pikeman, at: next }).expect("buy");
    let bought = snapshot(&mut world)[0];
    assert!(!bought.acted, "a new unit can act on the turn it is bought");
    assert_eq!(coins(&world, home), 30 - Tier::Pikeman.price());
}

#[test]
fn buying_needs_the_coins() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 5);
    owned(&mut world, next, 0);
    assert!(matches!(apply_command(&mut world, Command::Buy { town: home, tier: Tier::Villager, at: next }), Err(CommandError::Cannot { .. })));
}

#[test]
fn losing_every_town_loses_the_game() {
    let mut world = empty_world();
    let (home, _) = land_pair(&world);
    town(&mut world, home, 1, 0);
    assert_eq!(outcome(&mut world), Outcome::Lost);
}

#[test]
fn the_same_seed_plays_the_same_game() {
    let mut a = scenario::skirmish(9);
    let mut b = scenario::skirmish(9);
    assert_eq!(play_out(&mut a), play_out(&mut b));
}

#[test]
fn rival_games_finish() {
    for seed in 1..=10u32 {
        let mut world = scenario::skirmish(seed);
        assert_ne!(play_out(&mut world).outcome, Outcome::Ongoing);
    }
}

#[test]
fn water_is_never_taken() {
    let mut world = empty_world();
    let map = mapgen::generate(3, 24, 16);
    let water = map.tiles.iter().find(|t| t.terrain == Terrain::Water).map(|t| t.hex);
    if let Some(water) = water {
        let (home, _) = land_pair(&world);
        town(&mut world, home, 0, 0);
        let u = unit(&mut world, 0, home, Tier::Hero);
        let near = home.neighbors().into_iter().find(|n| n.distance(water) <= 1 && !land(&world, *n));
        if let Some(_) = near {
            assert_eq!(rules::can_conquer(&mut world, u, water), Err(CommandError::Water));
        }
    }
}

#[test]
fn replaying_the_record_rebuilds_the_same_game() {
    // Undo works by replaying the record from the seed, so the replay must give the same units.
    let mut world = scenario::skirmish(7);
    let mut record = Vec::new();
    for _ in 0..3 {
        let side = world.resource::<Turn>().side;
        for _ in 0..64 {
            let Some(cmd) = ai::next_command(&mut world, side) else { break };
            apply_command(&mut world, cmd).expect("the AI only issues legal commands");
            record.push(cmd);
        }
        apply_command(&mut world, Command::EndTurn).expect("ending a turn is always legal");
        record.push(Command::EndTurn);
    }
    let mut replay = scenario::skirmish(7);
    for cmd in &record {
        apply_command(&mut replay, *cmd).expect("a recorded command replays");
    }
    assert_eq!(snapshot(&mut world), snapshot(&mut replay));
}

#[test]
fn a_unit_cut_off_from_its_town_turns_rebel() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    owned(&mut world, next, 0);
    unit(&mut world, 0, next, Tier::Villager);
    let events = economy::begin_faction(&mut world, 0);
    assert!(events.iter().any(|e| matches!(e, Event::Rebelled { .. })));
    let _ = home;
    let units = snapshot(&mut world);
    assert_eq!(units.len(), 1, "the unit is kept, not deleted");
    assert_eq!(units[0].side, REBELS);
}

#[test]
fn a_rebel_founds_a_base_outside_any_rebel_area() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    unit(&mut world, REBELS, next, Tier::Villager);
    let events = economy::rebels_act(&mut world);
    assert!(events.iter().any(|e| matches!(e, Event::RebelBaseFounded { .. })));
    let tile = territory::tile_entity(&world, next).unwrap();
    assert!(world.get::<RebelBase>(tile).is_some());
}

#[test]
fn a_rebel_robs_the_province_and_deposits_in_its_base() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 5);
    owned(&mut world, next, 0);
    unit(&mut world, REBELS, next, Tier::Villager);
    let events = economy::rebels_act(&mut world);
    assert!(events.iter().any(|e| matches!(e, Event::Robbed { .. })));
    assert_eq!(coins(&world, home), 4);
    let tile = territory::tile_entity(&world, next).unwrap();
    assert_eq!(world.get::<RebelBase>(tile).unwrap().coins, 1);
}

#[test]
fn a_rebel_base_with_three_coins_spawns_one_rebel_beside_it() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    owned(&mut world, next, 0);
    let tile = territory::tile_entity(&world, next).unwrap();
    world.entity_mut(tile).insert(RebelBase { coins: 3 });
    economy::rebels_act(&mut world);
    let rebels: Vec<_> = snapshot(&mut world).into_iter().filter(|u| u.side == REBELS).collect();
    assert_eq!(rebels.len(), 1);
    assert!(rebels[0].hex.distance(next) == 1, "the new rebel stands beside its base");
    assert_eq!(world.get::<RebelBase>(tile).unwrap().coins, 0);
    let _ = home;
}

#[test]
fn a_rebel_walks_toward_a_coin_tile() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 5);
    owned(&mut world, next, 0);
    let start = home
        .within(3)
        .into_iter()
        .find(|h| land(&world, *h) && territory::owner_at(&world, *h).is_none())
        .expect("unclaimed land three steps from home");
    let far = unit(&mut world, REBELS, start, Tier::Villager);
    let dist = |h: Hex| h.distance(home).min(h.distance(next));
    economy::rebels_act(&mut world);
    let after = snapshot(&mut world).into_iter().find(|u| u.entity == far).unwrap().hex;
    assert!(dist(after) < dist(start), "a rebel takes a step towards a coin tile");
}

#[test]
fn a_third_faction_thinks_a_little_better_of_the_attacker() {
    // The example: C takes a coin of land from B. B drops by 1, and A rises by half a coin, rounded up.
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 1);
    let mut rel = world.resource_mut::<relations::Relations>();
    rel.0[1][2] = 80;
    rel.0[0][2] = 70;
    drop(rel);
    relations::penalise(&mut world, 1, 2, 1);
    assert_eq!(relations::regard(&world, 1, 2), 79);
    assert_eq!(relations::regard(&world, 0, 2), 71);
}

#[test]
fn a_victim_remembers_being_robbed_of_a_province_tile_and_regard_never_goes_below_zero() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 1, 0);
    owned(&mut world, next, 1);
    let attacker = unit(&mut world, 0, next, Tier::Hero);
    let _ = attacker;
    relations::penalise(&mut world, 1, 0, 500);
    assert_eq!(relations::regard(&world, 1, 0), 0);
    assert_eq!(relations::regard(&world, 0, 1), relations::START, "only the victim's regard moves");
}

#[test]
fn taking_a_rival_tile_lowers_the_rivals_regard_for_the_attacker() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 1);
    let u = unit(&mut world, 0, home, Tier::Hero);
    apply_command(&mut world, Command::Move { unit: u, to: next }).expect("the hero takes the tile");
    assert!(relations::regard(&world, 1, 0) < relations::START);
}

#[test]
fn a_hero_can_attack_a_hero() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 1);
    unit(&mut world, 1, next, Tier::Hero);
    let u = unit(&mut world, 0, home, Tier::Hero);
    apply_command(&mut world, Command::Move { unit: u, to: next }).expect("heroes attack each other");
}

#[test]
fn an_equal_unit_cannot_attack_a_protected_tile() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 1);
    unit(&mut world, 1, next, Tier::Pikeman);
    let u = unit(&mut world, 0, home, Tier::Pikeman);
    assert_eq!(apply_command(&mut world, Command::Move { unit: u, to: next }), Err(CommandError::Protected));
}

#[test]
fn buying_onto_your_own_same_tier_unit_merges_them() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 30);
    owned(&mut world, next, 0);
    let standing = unit(&mut world, 0, next, Tier::Villager);
    apply_command(&mut world, Command::Buy { town: home, tier: Tier::Villager, at: next }).expect("merge by placing");
    assert_eq!(world.get::<Unit>(standing).unwrap().tier, Tier::Pikeman);
    assert_eq!(snapshot(&mut world).len(), 1);
}

#[test]
fn a_tower_cannot_move() {
    let mut world = empty_world();
    let (home, next) = land_pair(&world);
    town(&mut world, home, 0, 0);
    owned(&mut world, next, 0);
    let tower = unit(&mut world, 0, next, Tier::Tower);
    assert_eq!(apply_command(&mut world, Command::Move { unit: tower, to: home }), Err(CommandError::Fixed));
}
