//! Words on screen: the header, the robot panel and the event log. Pure
//! formatting over sim state.

use bevy::ecs::prelude::*;

use super::Session;
use crate::sim::combat;
use crate::sim::parts::{CASTLE_UPKEEP, PRESET_PRICE, PRESET_UPKEEP, PRESETS};
use crate::sim::territory;
use crate::sim::{
    BANDITS, Body, Build, Callsign, Capabilities, CommandError, Condition, Energy, Event, EventLog, HexPos, Loadout, Pilot,
    Side, Slot, Status, Turn,
};
use crate::hex::Hex;
use crate::mapgen::Terrain;

pub fn explain(e: CommandError) -> String {
    match e {
        CommandError::NoSuchUnit => "that unit is gone".into(),
        CommandError::Wrecked => "that robot is wrecked".into(),
        CommandError::NoPilot => "no pilot in that robot".into(),
        CommandError::NotYourTurn => "not your turn".into(),
        CommandError::NoTarget => "no valid target there".into(),
        CommandError::NoWeapon => "no weapon on that arm".into(),
        CommandError::WeaponBroken => "that arm is destroyed".into(),
        CommandError::OutOfRange => "out of weapon range".into(),
        CommandError::OutOfSight => "can't see that far (open the hatch if the head is gone)".into(),
        CommandError::NotEnoughAp { need, have } => format!("needs {need} AP, has {have}"),
        CommandError::Protected => "too well defended to take".into(),
        CommandError::NotOwned => "that tile isn't yours".into(),
        CommandError::NoTown => "no town there".into(),
        CommandError::Cannot { need, have } => format!("needs {need} coins, has {have}"),
        CommandError::Occupied => "no free space there".into(),
        CommandError::NoRoom => "no room for that".into(),
        CommandError::NoPath => "no path there".into(),
        CommandError::Prone => "the robot is down; stand up first (S)".into(),
        CommandError::NotProne => "the robot is already standing".into(),
        CommandError::CannotStandUp => "both legs are gone; it can't stand".into(),
    }
}

fn name(world: &World, e: Entity) -> String {
    world.get::<Callsign>(e).map_or("?".into(), |c| c.0.clone())
}

/// Short label drawn under a robot on the map.
pub fn robot_label(world: &World, robot: Entity) -> String {
    let hp = world.get::<Body>(robot).map_or(0.0, |b| b.hp_ratio());
    let mut flags = Vec::new();
    if let Some(st) = world.get::<Status>(robot) {
        if !st.alive {
            flags.push("WRECK");
        } else {
            if st.prone {
                flags.push("DOWN");
            }
            if st.cockpit_open {
                flags.push("HATCH");
            }
        }
    }
    if combat::active_pilot(world, robot).is_none() && world.get::<Status>(robot).is_some_and(|s| s.alive) {
        flags.push("NO PILOT");
    }
    if world.get::<Side>(robot).is_some_and(|s| s.0 == BANDITS) {
        return format!("BANDIT {}%", (hp * 100.0).round() as i32);
    }
    if combat::is_spent(world, robot) {
        flags.push("DONE");
    }
    let base = format!("{} {}%", name(world, robot), (hp * 100.0).round() as i32);
    if flags.is_empty() { base } else { format!("{base} {}", flags.join(" ")) }
}

pub fn header(s: &Session) -> String {
    let turn = s.world.resource::<Turn>();
    let whose = match (s.outcome, turn.side) {
        (crate::sim::Outcome::Ongoing, 0) => "Your turn".to_string(),
        (crate::sim::Outcome::Ongoing, side) => format!("Faction {side} is playing"),
        (o, _) => super::outcome_label(o).to_string(),
    };
    let controls = "Robot: click, then a lit hex to move/capture or a red ring to fire\nZ/X arm  Q aim  O hatch  S stand  C keep  D detail\nTown: click it, then 1 Scout / 2 Assault / 3 Artillery to buy\nE end turn  Esc clear";
    format!("Round {} | {whose}\n{controls}", turn.round)
}

/// Side panel for a town: coins, the province it anchors, and what it costs to buy.
fn town_panel(s: &mut Session, town: Hex) -> String {
    let world = &mut s.world;
    let mut lines = vec![format!("Town at {},{}", town.q, town.r)];
    match territory::province_of(world, town) {
        Some(p) => {
            let coins = territory::coins_in(world, &p.towns);
            let robots = province_robots(world, &p);
            let castles = p.tiles.iter().filter(|h| territory::is_castle(world, **h)).count() as i32;
            let upkeep: i32 = robots.iter().map(|(_, u)| *u).sum::<i32>() + castles * CASTLE_UPKEEP;
            lines.push(format!("Treasury {coins} coins"));
            lines.push(format!("Province: {} tiles, {} towns", p.tiles.len(), p.towns.len()));
            lines.push(format!("Income {} a turn, upkeep {} a turn", p.tiles.len(), upkeep));
            lines.push(format!("Units here: {}, castles: {castles}", robots.len()));
        }
        None => lines.push("Not part of a province".into()),
    }
    lines.push(String::new());
    lines.push("Buy here:".into());
    for (i, (name, _)) in PRESETS.iter().enumerate() {
        lines.push(format!("  {} {name}: {} coins", i + 1, PRESET_PRICE[i]));
    }
    lines.push(String::new());
    lines.push("Click a unit or an empty tile to leave the town.".into());
    if !s.message.is_empty() {
        lines.push(String::new());
        lines.push(s.message.clone());
    }
    lines.join("\n")
}

fn province_robots(world: &mut World, p: &territory::Province) -> Vec<(Entity, i32)> {
    let mut q = world.query::<(Entity, &HexPos, &Side, &Status, &Build)>();
    q.iter(world)
        .filter(|(_, pos, side, st, _)| st.alive && side.0 == p.owner && p.tiles.binary_search(&pos.0).is_ok())
        .map(|(e, _, _, _, b)| (e, PRESET_UPKEEP[b.0]))
        .collect()
}

fn slot_line(world: &World, robot: Entity, slot: Slot) -> String {
    let body = world.get::<Body>(robot).unwrap();
    let part = body.part(slot);
    let state = match body.condition(slot) {
        Condition::Intact => "ok",
        Condition::Damaged => "DAMAGED",
        Condition::Destroyed => "DESTROYED",
    };
    let fit = world.get::<Loadout>(robot).and_then(|l| l.item(slot)).map_or("-", |i| i.id);
    format!("{:<10} {:>3}/{:<3} {:<10} {}", slot.name(), part.hp.max(0), part.max_hp, state, fit)
}

/// What the damage is doing to this robot right now.
fn effects(world: &World, robot: Entity) -> Vec<String> {
    let body = *world.get::<Body>(robot).unwrap();
    let status = *world.get::<Status>(robot).unwrap();
    let mut out = Vec::new();
    if !status.alive {
        out.push("Wrecked: torso destroyed.".into());
        return out;
    }
    for (slot, label) in [(Slot::LeftLeg, "left leg"), (Slot::RightLeg, "right leg")] {
        match body.condition(slot) {
            Condition::Damaged => out.push(format!("{label} damaged: moves slower.")),
            Condition::Destroyed => out.push(format!("{label} lost: knocked down.")),
            Condition::Intact => {}
        }
    }
    match body.condition(Slot::Head) {
        Condition::Damaged => out.push("Head damaged: sees 2 hexes less, -10 accuracy.".into()),
        Condition::Destroyed if status.cockpit_open => out.push("Head lost: blind, but the open hatch gives 2 hexes of pilot sight.".into()),
        Condition::Destroyed => out.push("Head lost: cameras out. Open the hatch (O) to see.".into()),
        Condition::Intact => {}
    }
    for (slot, label) in [(Slot::LeftArm, "left arm"), (Slot::RightArm, "right arm")] {
        match body.condition(slot) {
            Condition::Damaged => out.push(format!("{label} damaged: -15 accuracy.")),
            Condition::Destroyed => out.push(format!("{label} lost: weapon gone.")),
            Condition::Intact => {}
        }
    }
    match body.condition(Slot::Torso) {
        Condition::Damaged => out.push("Torso damaged: 1 less AP each turn.".into()),
        _ => {}
    }
    if body.condition(Slot::Backpack) == Condition::Destroyed {
        out.push("Backpack lost: its gear is gone.".into());
    }
    if status.prone {
        out.push("Down: no movement until it stands (S).".into());
    }
    if status.cockpit_open {
        out.push("Hatch open: head and torso hits wound the pilot.".into());
    }
    out
}

/// Side panel: the selected robot in brief or in full, or the squad list.
/// The living robot standing on `hex`, if any.
fn robot_on(world: &mut World, hex: Hex) -> Option<Entity> {
    let mut q = world.query::<(Entity, &HexPos, &Status)>();
    q.iter(world).find(|(_, p, st)| p.0 == hex && st.alive).map(|(e, _, _)| e)
}

fn terrain_name(t: Terrain) -> &'static str {
    match t {
        Terrain::Water => "water",
        Terrain::Forest => "forest",
        Terrain::Open => "open ground",
        Terrain::Swamp => "swamp",
    }
}

/// One line about the hex under the cursor: terrain, cover and owner.
fn tile_line(world: &World, hex: Hex) -> String {
    let terrain = combat::terrain_at(world, hex).map_or("off map", terrain_name);
    let cover = combat::terrain_at(world, hex).map_or(0, |t| t.cover());
    let owner = match territory::owner_at(world, hex) {
        Some(0) => "yours".to_string(),
        Some(f) => format!("faction {f}"),
        None => "neutral".to_string(),
    };
    format!("Hex {},{}: {terrain}, cover {cover}, {owner}", hex.q, hex.r)
}

/// Side panel. A hovered unit is shown in full; otherwise the town or the
/// selected robot, or the squad list.
pub fn panel(s: &mut Session) -> String {
    let hovered = s.hover.and_then(|h| robot_on(&mut s.world, h));
    if hovered.is_none()
        && let Some(town) = s.town
    {
        return town_panel(s, town);
    }
    let (robot, detail) = match hovered {
        Some(r) => (Some(r), true),
        None => (s.selected, s.detail),
    };
    let tile = s.hover.map(|h| tile_line(&s.world, h));
    let group = s.group.len();
    let (arm, aim, message) = (s.arm, s.aim, s.message.clone());
    let world = &mut s.world;
    let mut lines = Vec::new();
    if let Some(tile) = tile {
        lines.push(tile);
        lines.push(String::new());
    }
    if group > 1 {
        lines.push(format!("Group: {group} units. Click an empty hex to move in formation."));
        lines.push(String::new());
    }
    if let Some(sel) = robot.filter(|e| world.get::<Status>(*e).is_some()) {
        lines.push(format!("{}  ({})", name(world, sel), if world.get::<Side>(sel).map_or(0, |s| s.0) == 0 { "yours" } else { "enemy" }));
        if let Some(p) = combat::active_pilot(world, sel).and_then(|p| world.get::<Pilot>(p)) {
            lines.push(format!("Pilot {} | {} | health {}/{}", p.name, p.style.name(), p.health, p.max_health));
        } else {
            lines.push("No pilot: derelict".into());
        }
        let caps = *world.get::<Capabilities>(sel).unwrap();
        let energy = *world.get::<Energy>(sel).unwrap();
        lines.push(format!("Move {}/{} | AP {}/{} | sight {}", energy.mp.max(0), caps.move_points, energy.ap, caps.ap, caps.sight));
        let status = world.get::<Status>(sel).unwrap();
        lines.push(format!("Hatch {}", if status.cockpit_open { "open" } else { "closed" }));
        if world.get::<Side>(sel).is_some_and(|s| s.0 == 0) {
            lines.push(format!("Arm {}  aim {}", arm.name(), aim.map_or("any", |a| a.name())));
        }
        lines.push(String::new());
        if detail {
            lines.push(format!("{:<10} {:>7} {:<10} {}", "slot", "hp", "state", "part"));
            for slot in Slot::ALL {
                lines.push(slot_line(world, sel, slot));
            }
            lines.push(String::new());
            lines.push("Effects:".into());
            let fx = effects(world, sel);
            if fx.is_empty() {
                lines.push("  none, fully intact".into());
            }
            lines.extend(fx.into_iter().map(|l| format!("  {l}")));
            if let Some(l) = world.get::<Loadout>(sel) {
                lines.push(String::new());
                lines.push(format!("Build: cost {} | weight {}", l.cost(), l.weight()));
            }
        } else {
            for slot in [Slot::Head, Slot::Torso, Slot::LeftArm, Slot::RightArm, Slot::LeftLeg, Slot::RightLeg] {
                let body = world.get::<Body>(sel).unwrap();
                let c = match body.condition(slot) {
                    Condition::Intact => "ok",
                    Condition::Damaged => "DAMAGED",
                    Condition::Destroyed => "GONE",
                };
                lines.push(format!("{:<10} {}", slot.name(), c));
            }
            lines.push(String::new());
            lines.push("D for the full damage report".into());
        }
    } else {
        lines.push("Your squad".into());
        lines.push(String::new());
        let mut q = world.query::<(Entity, &Side, &Callsign)>();
        let mut rows: Vec<(Entity, String)> = q
            .iter(world)
            .filter(|(_, s, _)| s.0 == 0)
            .map(|(e, _, c)| (e, c.0.clone()))
            .collect();
        rows.sort_by(|a, b| a.1.cmp(&b.1));
        for (e, label) in rows {
            let state = if !world.get::<Status>(e).is_some_and(|s| s.alive) {
                "wrecked".to_string()
            } else if combat::active_pilot(world, e).is_none() {
                "no pilot".to_string()
            } else {
                format!("{:.0}% structure", world.get::<Body>(e).unwrap().hp_ratio() * 100.0)
            };
            lines.push(format!("{label}: {state}"));
        }
        lines.push(String::new());
        lines.push("Click one of your robots to select it.".into());
    }
    if !message.is_empty() {
        lines.push(String::new());
        lines.push(message);
    }
    lines.join("\n")
}

fn event_line(world: &World, e: &Event) -> String {
    match e {
        Event::Moved { robot, to } => format!("{} moves to {},{}", name(world, *robot), to.q, to.r),
        Event::Shot { attacker, target, arm, hit, slot, damage } => {
            if *hit {
                format!(
                    "{} hits {}'s {} for {damage}",
                    name(world, *attacker),
                    name(world, *target),
                    slot.map_or("?", |s| s.name())
                ) + &format!(" ({})", arm.name())
            } else {
                format!("{} misses {} ({})", name(world, *attacker), name(world, *target), arm.name())
            }
        }
        Event::PartDestroyed { robot, slot } => format!("{} loses its {}", name(world, *robot), slot.name()),
        Event::Knockdown { robot } => format!("{} goes down", name(world, *robot)),
        Event::StoodUp { robot } => format!("{} stands up", name(world, *robot)),
        Event::CockpitOpened { robot } => format!("{} opens its hatch", name(world, *robot)),
        Event::CockpitClosed { robot } => format!("{} closes its hatch", name(world, *robot)),
        Event::RobotDestroyed { robot } => format!("{} is wrecked", name(world, *robot)),
        Event::PilotKilled { pilot } => format!("{} dies", world.get::<Pilot>(*pilot).map_or("A pilot".into(), |p| p.name.clone())),
        Event::PilotEjected { pilot } => format!("{} ejects safely", world.get::<Pilot>(*pilot).map_or("A pilot".into(), |p| p.name.clone())),
        Event::Captured { robot, hex, from } => format!("{} takes {},{} from {}", name(world, *robot), hex.q, hex.r, from.map_or("neutral".to_string(), |f| format!("faction {f}"))),
        Event::TownCaptured { hex } => format!("A town falls at {},{}", hex.q, hex.r),
        Event::Looted { hex } => format!("Bandits loot {},{}", hex.q, hex.r),
        Event::Turned { robot } => format!("{} turns bandit", name(world, *robot)),
        Event::BanditSpawned { hex } => format!("A bandit camp spawns a bandit at {},{}", hex.q, hex.r),
        Event::Bought { robot } => format!("{} is bought", name(world, *robot)),
        Event::CastleBuilt { hex } => format!("A castle goes up at {},{}", hex.q, hex.r),
        Event::Income { faction, coins } => format!("Faction {faction} earns {coins} coins"),
        Event::TurnEnded { side, round } => format!("-- side {} ends turn {round} --", if *side == 0 { "you" } else { "enemy" }),
    }
}

/// The most recent events, newest last.
pub fn log(world: &World) -> String {
    let events = &world.resource::<EventLog>().0;
    let start = events.len().saturating_sub(8);
    let lines: Vec<String> = events[start..].iter().map(|e| event_line(world, e)).collect();
    if lines.is_empty() { "Battle begins.".into() } else { lines.join("\n") }
}
