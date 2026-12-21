// The fighting of a round, after every unit has moved (sim/orders.js), by combat/percentile.js:
//
// - Attack phase: every faction's unit that is armed picks an enemy: any unit of another faction, a
//   rebel or a zombie that it can reach (targetsOf), the one it does the most to for what that has left.
//   A blade reaches its own hex and those beside it; a gun its range, with a line of sight to the target
//   (vision.js), worse from beside it and from afar (combat/aim.js). One that hides in a shadow is not
//   picked until someone finds it. Nothing is hurt yet: the picks are kept in the Attacks resource.
// - Damage phase: the robots act one at a time, in the order of their initiative, rolled each round. A
//   stunned one loses its turn. If its target is out by then it picks another. It keeps part of its
//   attack for parrying where that pays, and one with nothing to strike parries with all it has. The d100,
//   the hits and the criticals do the rest, and leaks and breaches run on at the end of the round.
//   What befalls a robot stays until it is repaired at a mothership (economy.js upkeepPhase).
//
// A robot that is out leaves the map. Its pilot ejects and goes back to the faction's pool, hurt or
// not (roster.js comeHome); only a reactor's blast can kill it. Whoever struck it last takes its
// minerals. Every pilot learns from what it gave and took, by the book, and goes up a level by itself.
// Then every hex where a faction stands is settled (rules.js settle).

import { distance } from '../core/hex.js';
import { lineOfSight, hides } from './vision.js';
import { FACTIONS, NATURE } from './constants.js';
import { snapshot, unitSnapshot, removeUnit, settle, zombieFell, isZombie, killWorth, isPacifist } from './rules.js';
import { percentile } from '../combat/percentile.js';
import { weaponOf } from '../combat/robots.js';
import { aim, bestParry, worth, left, learnt } from '../combat/aim.js';
import { isArmed, learn, sync } from './robots.js';
import { UnitType } from './tier.js';
import { comeHome } from './roster.js';
import * as relations from './relations.js';
import * as territory from './territory.js';

/** The robots on the map as the fight reads them, by entity, each knowing its hex. */
function battleOf(world) {
  const robots = {};
  for (const id of world.query('Robot', 'HexPos', 'Side')) {
    robots[id] = world.get(id, 'Robot');
    robots[id].hex = world.get(id, 'HexPos').hex;
  }
  return { system: percentile, rng: world.resource('Dice'), aim, robots };
}

/** The enemies `u` could strike from `hex`, among `units` (a snapshot). A pacifist holds its fire at the other factions (rules.js isPacifist). */
export function targetsOf(world, u, units, hex = u.hex) {
  const peace = isPacifist(world, u.side);
  return units.filter((t) => {
    if (!t.robot || t.side === u.side || t.side === NATURE || (peace && t.side < FACTIONS)) return false;
    const d = distance(hex, t.hex);
    return d <= u.reach && (d <= 1 || lineOfSight(world, hex, t.hex)) && !hides(world, u.side, t, units);
  });
}

/** The one of `targets` that `u` does the most to, for what it has left. */
function pick(battle, u, targets) {
  let best = null;
  for (const t of targets) {
    const value = worth(percentile.odds(battle, u.robot, { target: t.entity }), left(battle, battle.robots[t.entity]));
    if (!best || value > best.value + 1e-9) best = { t, value };
  }
  return best?.t ?? null;
}

/** Every armed unit of a faction picks its target (see the top of this file). Returns the events. */
export function attackPhase(world) {
  const units = snapshot(world);
  const battle = battleOf(world);
  const attacks = [];
  const events = [];
  for (const u of units) {
    // A host fights for the parasites (sim/zombies.js); no other side but the factions attacks.
    if ((u.side >= FACTIONS && u.tier !== UnitType.HOST) || !u.armed) continue;
    const t = pick(battle, u, targetsOf(world, u, units));
    if (!t) continue;
    attacks.push({ attacker: u.entity, target: t.entity });
    events.push({ type: 'Attacked', unit: u.entity, target: t.entity, from: u.hex, hex: t.hex, melee: !weaponOf(u.robot).ranged });
  }
  world.setResource('Attacks', attacks);
  return events;
}

/** The robots act: the strikes of the attack phase are made, the ones put out leave the map, and hexes are settled. Returns the events. */
export function damagePhase(world) {
  const attacks = new Map((world.resource('Attacks') ?? []).map((a) => [a.attacker, a.target]));
  const units = snapshot(world);
  const viewOf = new Map(units.map((u) => [u.entity, u]));
  const battle = battleOf(world);
  const round = world.resource('Turn')?.round ?? 0;
  const events = [];
  const told = [];
  // What the fight says of a robot is an event on its hex.
  const log = (e) => {
    told.push(e);
    const at = viewOf.get(e.target ?? e.actor);
    events.push({ type: 'Fought', unit: e.actor, target: e.target ?? null, hex: at.hex, side: at.side, tone: e.tone, text: e.text, detail: e.detail ?? null });
  };
  const robots = Object.values(battle.robots);
  const order = robots.map((r) => ({ r, roll: percentile.initiative(r, battle.rng) })).sort((a, b) => b.roll - a.roll || a.r.id - b.r.id);
  for (const { r } of order) {
    if (r.out) continue;
    r.parrying = null;
    if (percentile.beforeTurn(battle, r, log) !== null) continue;
    const u = viewOf.get(r.id);
    if (u.side >= FACTIONS || !isArmed(r)) continue;
    let target = attacks.get(r.id);
    if (target === undefined || battle.robots[target].out) {
      const now = { ...u, reach: weaponOf(r).ranged ? weaponOf(r).range : 1 };
      target = pick(battle, now, targetsOf(world, now, units.filter((t) => !t.robot?.out)))?.entity;
    }
    if (target === undefined) {
      r.parry = 50;
      continue;
    }
    const t = battle.robots[target];
    // A hand lost since it took aim may leave it out of reach.
    if (distance(r.hex, t.hex) > (weaponOf(r).ranged ? weaponOf(r).range : 1)) continue;
    r.fought = round;
    t.fought = round;
    r.parrying = target;
    percentile.attack(battle, r, { target, parry: bestParry(battle, r, t) }, log);
  }
  for (const r of robots) if (!r.out) percentile.endRound(battle, r, log);
  events.push(...lessons(world, told, battle));

  const memory = world.resource('Fight');
  for (const r of robots.filter((o) => o.out)) {
    const t = viewOf.get(r.id);
    const by = memory.last[r.id];
    const winner = by !== undefined && !battle.robots[by]?.out && world.has(by, 'Coins') ? by : null;
    const side = viewOf.get(by)?.side;
    if (side !== undefined && t.side < FACTIONS && side < FACTIONS) relations.penalise(world, t.side, side, killWorth(world, r.id));
    if (winner !== null) world.get(winner, 'Coins').coins += t.coins;
    events.push({ type: world.has(r.id, 'Base') ? 'BaseDestroyed' : 'Defeated', hex: t.hex, coins: t.coins, side: t.side, name: t.name, why: r.out, fate: r.fate });
    comeHome(world, r.id);
    removeUnit(world, r.id);
    if (isZombie(t)) events.push(...zombieFell(world, t.hex, territory.ownerAt(world, t.hex)));
  }
  for (const r of robots) if (!r.out) sync(world, r.id);
  world.setResource('Attacks', []);
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** The pilots learn from what the fight `told` (combat/aim.js learnt). The Fight resource keeps who hurt whom from round to round. */
function lessons(world, told, battle) {
  if (!world.resource('Fight')) world.setResource('Fight', { given: {}, last: {} });
  const levels = Object.fromEntries(Object.values(battle.robots).map((r) => [r.id, r.spec.pilot.level]));
  // A robot already gone may have hurt one that goes out now.
  const xp = learnt(told, (id) => levels[id] ?? 1, world.resource('Fight'));
  const events = [];
  for (const [key, gained] of Object.entries(xp)) {
    const id = Number(key);
    if (!world.has(id, 'Robot') || world.get(id, 'Side').side >= FACTIONS) continue;
    if (learn(world, id, gained)) events.push({ type: 'LevelUp', unit: id, hex: world.get(id, 'HexPos').hex, side: world.get(id, 'Side').side, name: world.get(id, 'Robot').spec.called, level: world.get(id, 'Robot').spec.pilot.level });
  }
  return events;
}

/** The hexes to settle: where two sides stand, or a faction's unit stands on land it does not hold. */
export function unsettled(world) {
  const found = new Map();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (side >= NATURE) continue;
    const h = world.get(id, 'HexPos').hex;
    const k = `${h.q},${h.r}`;
    const seen = found.get(k);
    if (seen) seen.sides.add(side);
    else found.set(k, { h, sides: new Set([side]) });
  }
  return [...found.values()]
    .filter(({ h, sides }) => sides.size > 1 || ([...sides][0] < FACTIONS && territory.isLand(world, h) && territory.ownerAt(world, h) !== [...sides][0]))
    .map(({ h }) => h)
    .sort((a, b) => a.r - b.r || a.q - b.q);
}
