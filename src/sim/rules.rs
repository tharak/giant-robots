//! What a unit may do. A unit acts once per turn: it moves anywhere inside its
//! province, merges with an equal unit it lands on, or conquers a tile next to
//! its province. Conquest needs a unit stronger than everything protecting the
//! tile.

use bevy::ecs::prelude::*;

use super::components::*;
use super::tier::Tier;
use super::territory;
use super::{CommandError, Event, Turn, relations};
use crate::hex::Hex;

/// Strength a town adds to the tile it stands on and the tiles beside it.
pub const TOWN_STRENGTH: i32 = 1;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct UnitInfo {
    pub entity: Entity,
    pub hex: Hex,
    pub side: u8,
    pub tier: Tier,
    pub acted: bool,
}

/// Every unit on the map, in entity order.
pub fn snapshot(world: &mut World) -> Vec<UnitInfo> {
    let mut q = world.query::<(Entity, &HexPos, &Side, &Unit, &Acted)>();
    let mut out: Vec<UnitInfo> = q
        .iter(world)
        .map(|(e, p, s, u, a)| UnitInfo { entity: e, hex: p.0, side: s.0, tier: u.tier, acted: a.0 })
        .collect();
    out.sort_by_key(|u| u.entity);
    out
}

/// Strength of the strongest unit or town defending `hex`: enemy units and
/// towns that stand on it or beside it, belonging to the tile's owner.
/// Neutral tiles have no defence.
pub fn protection_at(world: &mut World, hex: Hex) -> i32 {
    let Some(owner) = territory::owner_at(world, hex) else { return 0 };
    let mut area = hex.neighbors().to_vec();
    area.push(hex);
    let mut best = 0;
    for u in snapshot(world) {
        if u.side == owner && area.contains(&u.hex) {
            best = best.max(u.tier.strength());
        }
    }
    for h in &area {
        if territory::is_town(world, *h) && territory::owner_at(world, *h) == Some(owner) {
            best = best.max(TOWN_STRENGTH);
        }
    }
    best
}

fn info(world: &mut World, unit: Entity) -> Result<UnitInfo, CommandError> {
    snapshot(world).into_iter().find(|u| u.entity == unit).ok_or(CommandError::NoSuchUnit)
}

/// The unit must exist, belong to the faction whose turn it is, and not have acted yet.
fn ensure_active(world: &mut World, unit: Entity) -> Result<UnitInfo, CommandError> {
    let u = info(world, unit)?;
    if u.side != world.resource::<Turn>().side {
        return Err(CommandError::NotYourTurn);
    }
    if u.acted {
        return Err(CommandError::Acted);
    }
    Ok(u)
}

/// Whether `unit` may conquer `to`: the tile must be land, next to the unit's
/// province, and not protected by anything the unit can't beat. Heroes are the
/// exception and can take any tile next to their province.
pub fn can_conquer(world: &mut World, unit: Entity, to: Hex) -> Result<(), CommandError> {
    let u = info(world, unit)?;
    if territory::owner_at(world, to) == Some(u.side) {
        return Err(CommandError::NoMove);
    }
    if !territory::is_land(world, to) {
        return Err(CommandError::Water);
    }
    let province = territory::province_of(world, u.hex).ok_or(CommandError::NotInProvince)?;
    if !to.neighbors().iter().any(|n| province.tiles.binary_search(n).is_ok()) {
        return Err(CommandError::TooFar);
    }
    if u.tier == Tier::Hero {
        return Ok(());
    }
    if u.tier.strength() > protection_at(world, to) {
        Ok(())
    } else {
        Err(CommandError::Protected)
    }
}

/// Moves, merges or conquers with `unit`, then spends its action.
pub fn move_unit(world: &mut World, unit: Entity, to: Hex) -> Result<Vec<Event>, CommandError> {
    let u = ensure_active(world, unit)?;
    if u.tier.is_fixed() {
        return Err(CommandError::Fixed);
    }
    if to == u.hex {
        return Err(CommandError::NoMove);
    }
    if territory::owner_at(world, to) == Some(u.side) {
        let province = territory::province_of(world, u.hex).ok_or(CommandError::NotInProvince)?;
        if province.tiles.binary_search(&to).is_err() {
            return Err(CommandError::OtherProvince);
        }
        let others: Vec<UnitInfo> = snapshot(world).into_iter().filter(|o| o.hex == to && o.entity != unit).collect();
        return match others.first() {
            None => {
                set_position(world, unit, to);
                Ok(vec![Event::Moved { unit, to }])
            }
            Some(other) if other.side == u.side && other.tier == u.tier && u.tier.next().is_some() => {
                let merged = u.tier.next().unwrap();
                world.despawn(unit);
                world.get_mut::<Unit>(other.entity).unwrap().tier = merged;
                Ok(vec![Event::Merged { hex: to, tier: merged }])
            }
            Some(_) => Err(CommandError::Blocked),
        };
    }

    can_conquer(world, unit, to)?;
    let from_owner = territory::owner_at(world, to);
    let attacker = u.side;
    // Taking a faction's tile costs its regard for the attacker: one coin, plus its town's treasury.
    if let Some(victim) = from_owner {
        let mut coins = 1;
        if territory::is_town(world, to) {
            coins += territory::coins_in(world, &[to]);
        }
        relations::penalise(world, victim, attacker, coins);
    }
    let mut events = Vec::new();
    for other in snapshot(world).into_iter().filter(|o| o.hex == to && o.entity != unit) {
        // Killing a faction's unit costs its coin price in regard. Rebels hold no regard.
        if other.side != REBELS {
            relations::penalise(world, other.side, attacker, other.tier.price());
        }
        world.despawn(other.entity);
        events.push(Event::Defeated { hex: to });
    }
    // Taking the ground takes its rebel base too.
    if let Some(tile) = territory::tile_entity(world, to) {
        world.entity_mut(tile).remove::<RebelBase>();
    }
    territory::set_owner(world, to, Some(u.side));
    if territory::is_town(world, to) {
        events.push(Event::TownCaptured { hex: to });
    }
    set_position(world, unit, to);
    world.get_mut::<Acted>(unit).unwrap().0 = true;
    events.push(Event::Conquered { hex: to, from: from_owner });
    Ok(events)
}

fn set_position(world: &mut World, unit: Entity, to: Hex) {
    world.get_mut::<HexPos>(unit).unwrap().0 = to;
    world.get_mut::<Acted>(unit).unwrap().0 = true;
}

/// Spawns a unit of `tier` for `side` on `hex`. `acted` says whether it starts already done for the turn.
pub fn spawn_unit(world: &mut World, side: u8, hex: Hex, tier: Tier, acted: bool) -> Entity {
    world.spawn((Side(side), HexPos(hex), Unit { tier }, Acted(acted))).id()
}

/// Takes coins from the towns in order, up to `amount`.
pub fn spend(world: &mut World, towns: &[Hex], amount: i32) {
    let mut left = amount;
    for h in towns {
        let Some(tile) = territory::tile_entity(world, *h) else { continue };
        let mut town = world.get_mut::<Town>(tile).unwrap();
        let take = town.coins.min(left);
        town.coins -= take;
        left -= take;
    }
}

/// Buys a unit of `tier` at the town on `town`, placed on a free tile of its province.
pub fn buy(world: &mut World, town: Hex, tier: Tier, at: Hex) -> Result<Vec<Event>, CommandError> {
    let side = world.resource::<Turn>().side;
    if !territory::is_town(world, town) {
        return Err(CommandError::NoTown);
    }
    if territory::owner_at(world, town) != Some(side) {
        return Err(CommandError::NotOwned);
    }
    let province = territory::province_of(world, town).ok_or(CommandError::NoProvince)?;
    let have = territory::coins_in(world, &province.towns);
    if have < tier.price() {
        return Err(CommandError::Cannot { need: tier.price(), have });
    }
    if province.tiles.binary_search(&at).is_err() || !territory::is_land(world, at) || territory::is_town(world, at) {
        return Err(CommandError::Occupied);
    }
    let occupant = snapshot(world).into_iter().find(|u| u.hex == at);
    match occupant {
        None => {
            spend(world, &province.towns, tier.price());
            spawn_unit(world, side, at, tier, false);
            Ok(vec![Event::Bought { hex: at, tier }])
        }
        // Placed on your own unit of the same tier: the two merge into the next tier.
        Some(o) if o.side == side && o.tier == tier && tier.next().is_some() => {
            let merged = tier.next().unwrap();
            spend(world, &province.towns, tier.price());
            world.get_mut::<Unit>(o.entity).unwrap().tier = merged;
            Ok(vec![Event::Merged { hex: at, tier: merged }])
        }
        Some(_) => Err(CommandError::Occupied),
    }
}
