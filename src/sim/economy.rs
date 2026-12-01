//! Konkr's economy. At the start of a faction's turn each of its provinces
//! earns a coin per tile, pays its units and castles, and keeps the surplus
//! in its towns. Units that can't be paid turn into bandits for good.

use bevy::ecs::prelude::*;

use super::components::*;
use super::parts::{Body, CASTLE_PRICE, CASTLE_UPKEEP, Loadout, PRESET_PRICE, PRESET_UPKEEP, PRESETS};
use super::territory::{self, Province};
use super::{CommandError, Event, Turn, combat, scenario};
use crate::hex::Hex;

/// HP restored to each intact part of a robot standing beside its own town.
const REPAIR_PER_TURN: i32 = 10;

/// Income, upkeep and unpaid units for one faction, at the start of its turn.
pub fn begin_faction(world: &mut World, faction: u8) -> Vec<Event> {
    territory::dissolve_orphans(world);
    let mut events = repair_at_towns(world, faction);

    for province in territory::provinces(world, faction) {
        let towns = town_entities(world, &province.towns);
        let looted = looted_tiles(world, &province);
        let income = province.tiles.len() as i32 - looted;
        clear_loot(world, &province);

        let mut budget = territory::coins_in(world, &province.towns) + income;
        budget -= castles_in(world, &province) * CASTLE_UPKEEP;

        let mut robots = robots_in(world, &province, faction);
        robots.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        for (robot, upkeep) in robots {
            if budget >= upkeep {
                budget -= upkeep;
            } else {
                events.extend(turn_to_bandit(world, robot));
            }
        }
        set_treasury(world, &towns, budget.max(0));
        events.push(Event::Income { faction, coins: income });
    }
    events
}

fn town_entities(world: &World, towns: &[Hex]) -> Vec<Entity> {
    towns.iter().filter_map(|h| territory::tile_entity(world, *h)).collect()
}

fn looted_tiles(world: &World, province: &Province) -> i32 {
    province
        .tiles
        .iter()
        .filter_map(|h| territory::tile_entity(world, *h))
        .filter(|t| world.get::<Looted>(*t).is_some_and(|l| l.0))
        .count() as i32
}

fn clear_loot(world: &mut World, province: &Province) {
    for h in &province.tiles {
        if let Some(t) = territory::tile_entity(world, *h) {
            world.get_mut::<Looted>(t).unwrap().0 = false;
        }
    }
}

fn castles_in(world: &World, province: &Province) -> i32 {
    province.tiles.iter().filter(|h| territory::is_castle(world, **h)).count() as i32
}

/// Living robots of `faction` standing on the province, with their upkeep.
fn robots_in(world: &mut World, province: &Province, faction: u8) -> Vec<(Entity, i32)> {
    let mut q = world.query::<(Entity, &HexPos, &Side, &Status, &Build)>();
    q.iter(world)
        .filter(|(_, p, s, st, _)| st.alive && s.0 == faction && province.tiles.binary_search(&p.0).is_ok())
        .map(|(e, _, _, _, b)| (e, PRESET_UPKEEP[b.0]))
        .collect()
}

/// Money goes into the first town; the rest are emptied.
fn set_treasury(world: &mut World, towns: &[Entity], total: i32) {
    for (i, t) in towns.iter().enumerate() {
        world.get_mut::<Town>(*t).unwrap().coins = if i == 0 { total } else { 0 };
    }
}

/// Takes coins from the towns in order, up to `amount`.
fn spend(world: &mut World, towns: &[Entity], amount: i32) {
    let mut left = amount;
    for t in towns {
        let mut town = world.get_mut::<Town>(*t).unwrap();
        let take = town.coins.min(left);
        town.coins -= take;
        left -= take;
    }
}

fn turn_to_bandit(world: &mut World, robot: Entity) -> Vec<Event> {
    world.get_mut::<Side>(robot).unwrap().0 = BANDITS;
    world.get_mut::<PilotedBy>(robot).unwrap().0 = None;
    vec![Event::Turned { robot }]
}

/// Heals intact parts of robots that stand beside one of their faction's towns.
fn repair_at_towns(world: &mut World, faction: u8) -> Vec<Event> {
    let towns: Vec<Hex> = {
        let mut q = world.query::<(&HexPos, &Town)>();
        let mut t: Vec<Hex> = q.iter(world).map(|(p, _)| p.0).collect();
        t.retain(|h| territory::owner_at(world, *h) == Some(faction));
        t
    };
    let robots: Vec<(Entity, Hex)> = {
        let mut q = world.query::<(Entity, &HexPos, &Side, &Status)>();
        q.iter(world).filter(|(_, _, s, st)| s.0 == faction && st.alive).map(|(e, p, _, _)| (e, p.0)).collect()
    };
    for (robot, hex) in robots {
        if !towns.iter().any(|t| t.distance(hex) <= 1) {
            continue;
        }
        if let Some(mut body) = world.get_mut::<Body>(robot) {
            for part in body.parts.iter_mut() {
                if part.hp > 0 {
                    part.hp = (part.hp + REPAIR_PER_TURN).min(part.max_hp);
                }
            }
        }
    }
    Vec::new()
}

/// Coins in the towns of the province holding `town`, or 0.
pub fn treasury_at(world: &World, town: Hex) -> i32 {
    territory::province_of(world, town).map_or(0, |p| territory::coins_in(world, &p.towns))
}

/// A free walkable hex in the town's province, nearest the town first, where a
/// new unit can stand. Never the town or a castle itself, so the base stays
/// clickable.
pub fn buy_spot(world: &mut World, town: Hex) -> Option<Hex> {
    let province = territory::province_of(world, town)?;
    let mut tiles = province.tiles.clone();
    tiles.sort_by_key(|h| (h.distance(town), *h));
    tiles.into_iter().find(|h| {
        *h != town
            && !territory::is_town(world, *h)
            && !territory::is_castle(world, *h)
            && combat::terrain_at(world, *h).and_then(|t| t.move_cost()).is_some()
            && !occupied(world, *h)
    })
}

fn occupied(world: &mut World, hex: Hex) -> bool {
    let mut q = world.query::<(&HexPos, &Status)>();
    q.iter(world).any(|(p, st)| p.0 == hex && st.alive)
}

/// Buys a robot of `preset` at the town on `town`.
pub fn buy(world: &mut World, town: Hex, preset: usize) -> Result<Vec<Event>, CommandError> {
    let side = world.resource::<Turn>().side;
    if preset >= PRESETS.len() {
        return Err(CommandError::NoRoom);
    }
    if !territory::is_town(world, town) {
        return Err(CommandError::NoTown);
    }
    if territory::owner_at(world, town) != Some(side) {
        return Err(CommandError::NotOwned);
    }
    let price = PRESET_PRICE[preset] as i32;
    let have = treasury_at(world, town);
    if have < price {
        return Err(CommandError::Cannot { need: price, have });
    }
    let spot = buy_spot(world, town).ok_or(CommandError::Occupied)?;
    let province = territory::province_of(world, town).ok_or(CommandError::NoTown)?;
    let towns = town_entities(world, &province.towns);
    spend(world, &towns, price);

    let (name, ids) = PRESETS[preset];
    let loadout = Loadout::from_ids(ids).expect("presets are valid");
    let count = world.query::<&Side>().iter(world).filter(|s| s.0 == side).count();
    let pilot = {
        let mut rng = world.resource_mut::<super::Rng>();
        super::pilot::generate(&mut rng, side as usize * 3 + count)
    };
    let spec = scenario::RobotSpec { callsign: format!("{name} {}", count + 1), build: preset, loadout, pilot: Some(pilot) };
    let robot = scenario::spawn_robot(world, side, spot, spec);
    Ok(vec![Event::Bought { robot }])
}

/// Raises a castle on one of your tiles.
pub fn build_castle(world: &mut World, at: Hex) -> Result<Vec<Event>, CommandError> {
    let side = world.resource::<Turn>().side;
    if territory::owner_at(world, at) != Some(side) {
        return Err(CommandError::NotOwned);
    }
    if territory::is_castle(world, at) || territory::is_town(world, at) || occupied(world, at) {
        return Err(CommandError::Occupied);
    }
    let province = territory::province_of(world, at).ok_or(CommandError::NotOwned)?;
    let have = territory::coins_in(world, &province.towns);
    if have < CASTLE_PRICE as i32 {
        return Err(CommandError::Cannot { need: CASTLE_PRICE as i32, have });
    }
    let towns = town_entities(world, &province.towns);
    spend(world, &towns, CASTLE_PRICE as i32);
    let tile = territory::tile_entity(world, at).expect("owned tiles exist");
    world.entity_mut(tile).insert(Castle);
    Ok(vec![Event::CastleBuilt { hex: at }])
}
