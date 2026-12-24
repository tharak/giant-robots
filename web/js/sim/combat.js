// The fighting of a round, after every unit has moved (sim/orders.js), by combat/percentile.js:
//
// - Attack phase: every faction's unit that is armed picks an enemy: any unit of another faction, a
//   or a zombie that it can reach (targetsOf), the one it does the most to for what that has left.
//   A blade reaches the hexes beside it; a gun its range, with a line of sight to the target
//   (vision.js) and no one it sees on the way, worse from beside it and from afar (combat/aim.js). Drones fly over all that. One that hides is not
//   picked until someone notices or finds it. Nothing is hurt yet: the picks are kept in the Attacks resource.
// - Damage phase: the robots act one at a time, in the order of their initiative, rolled as the round began (initiative.js). A
//   stunned one loses its turn. If its target is out by then it picks another. It keeps part of its
//   attack for parrying where that pays, and one with nothing to strike parries with all it has. The d100,
//   the hits and the criticals do the rest. A shot goes for the first robot on its line, its own side's too: one that
//   misses flies on, as far as the gun reaches; one that hits or is parried stops (fire). Then and leaks and breaches run on at the end of the round.
//   What befalls a robot stays until it is repaired (economy.js mending).
//
// A robot that is out stays on its hex, a wreck to repair or to take (robots.js wreck, salvage.js), and its pilot goes back to
// the mothership, hurt or not. A reactor's blast leaves nothing of the robot, and may kill the pilot (roster.js lose). What has no
// pilot, and a parasite's host, leaves the map. Whoever struck it last takes its minerals. Every pilot learns from what it gave and took, by the book, and goes up a level by itself.
// Then every unit on land its side does not hold takes it (rules.js settle).

import { distance, key, line, ray } from '../core/hex.js';
import { lineOfSight, hides, overlooks } from './vision.js';
import { FACTIONS } from './constants.js';
import { snapshot, standing, removeUnit, settle, killWorth, isPacifist } from './rules.js';
import { percentile } from '../combat/percentile.js';
import { initiativeOf, placeOf, byPlace, robotKey } from './initiative.js';
import { weaponOf } from '../combat/robots.js';
import { aim, parriesIt, bestParry, worth, left, learnt } from '../combat/aim.js';
import { isArmed, learn, sync, wreck } from './robots.js';
import { UnitType } from './tier.js';
import { lose } from './roster.js';
import * as relations from './relations.js';
import * as territory from './territory.js';

/** The robots on the map as the fight reads them, by entity, each knowing its hex. */
function battleOf(world) {
  const robots = {};
  for (const id of world.query('Robot', 'HexPos', 'Side')) {
    if (world.get(id, 'Robot').wreck) continue;
    robots[id] = world.get(id, 'Robot');
    robots[id].hex = world.get(id, 'HexPos').hex;
  }
  return { system: percentile, rng: world.resource('Dice'), aim, parries: parriesIt, robots };
}

/** The units on the map but for the wrecks: no one shoots at one, and a shot goes over it. */

/** The enemies `u` could strike from `hex`, among `units` (a snapshot). A pacifist holds its fire at the other factions (rules.js isPacifist). */
export function targetsOf(world, u, units, hex = u.hex) {
  const peace = isPacifist(world, u.side);
  const seen = units.filter((t) => t.entity !== u.entity && !t.wreck && !hides(world, u.side, t, units));
  const taken = new Set(seen.map((t) => key(t.hex)));
  const { flies } = weaponOf(u.robot);
  return seen.filter((t) => {
    if (t.side === u.side || (peace && t.side < FACTIONS)) return false;
    const d = distance(hex, t.hex);
    return d <= u.reach && (d <= 1 || flies || (lineOfSight(world, hex, t.hex) && clearShot(hex, t.hex, taken)));
  });
}

/** Whether no one stands on the straight line between `a` and `b`: `taken` holds the hexes, as keys, someone stands on. */
export const clearShot = (a, b, taken) => line(a, b).slice(1, -1).every((h) => !taken.has(key(h)));

/** Who a shot of `u` at `t` may fly on to if it misses: its own side's behind `t`, still in range. */
function behind(u, t, units) {
  const { ranged, flies, range } = weaponOf(u.robot);
  if (!ranged || flies) return [];
  const beyond = new Set(ray(u.hex, t.hex, range).slice(distance(u.hex, t.hex)).map(key));
  return units.filter((o) => o.side === u.side && o.entity !== u.entity && beyond.has(key(o.hex)));
}

/** The one of `targets` that `u` does the most to, for what it has left, less what a miss may do to its own side behind. */
function pick(battle, u, targets, units) {
  let best = null;
  const does = (t) => { const odds = percentile.odds(battle, u.robot, { target: t.entity }); return { odds, value: worth(odds, left(battle, battle.robots[t.entity])) }; };
  for (const t of targets) {
    const { odds, value: gain } = does(t);
    const value = gain - (1 - odds.hit) * behind(u, t, units).reduce((sum, o) => sum + does(o).value, 0);
    if (!best || value > best.value + 1e-9) best = { t, value };
  }
  return best?.t ?? null;
}

/** Every armed unit picks its target (see the top of this file): the factions', the parasites' hosts, and the robots the scavengers drive. Returns the events. */
export function attackPhase(world) {
  const units = standing(world);
  const battle = battleOf(world);
  const attacks = [];
  const events = [];
  for (const u of units) {
    if (!u.armed) continue;
    const t = pick(battle, u, targetsOf(world, u, units), units);
    if (!t) continue;
    attacks.push({ attacker: u.entity, target: t.entity });
    events.push({ type: 'Attacked', unit: u.entity, target: t.entity, from: u.hex, hex: t.hex, melee: !weaponOf(u.robot).ranged });
  }
  world.setResource('Attacks', attacks);
  return events;
}

/**
 * The robots act, one at a time, each a step of its own (orders.js step), so the screen can show every strike:
 * `damageStart` puts them in the order of their initiative (initiative.js), `damageNext` lets the next robot act, and `damageEnd` removes the ones put
 * out and settles the hexes. The fight's state is kept in the Strikes resource between the steps.
 */
export function damageStart(world) {
  const battle = battleOf(world);
  // As they rolled when the round began; one that did not rolls now.
  const order = Object.values(battle.robots).map((r) => {
    const key = robotKey(world, r.id);
    return { r, roll: initiativeOf(world, key) ?? percentile.initiative(r, battle.rng), place: placeOf(world, key) };
  }).sort((a, b) => b.roll - a.roll || byPlace(a.place, b.place) || a.r.id - b.r.id);
  world.setResource('Strikes', { order: order.map(({ r }) => r.id), told: [] });
}

/** Whether the damage phase has begun its strikes. */
export const striking = (world) => Boolean(world.resource('Strikes'));

/**
 * The next robot in the initiative order acts, if any: it shakes off what stuns it, then strikes the enemy it
 * picked (or another, if that one is out). Robots with nothing to show are passed over. Returns the events, or
 * null when every robot has acted.
 */
export function damageNext(world) {
  const strikes = world.resource('Strikes');
  const attacks = new Map((world.resource('Attacks') ?? []).map((a) => [a.attacker, a.target]));
  const battle = battleOf(world);
  const round = world.resource('Turn')?.round ?? 0;
  while (strikes.order.length) {
    const id = strikes.order.shift();
    const r = battle.robots[id];
    if (!r || r.out) continue;
    const units = standing(world);
    const events = [];
    const log = teller(units, strikes.told, events);
    r.parrying = null;
    if (percentile.beforeTurn(battle, r, log) === null) strike(world, battle, r, units.find((u) => u.entity === id), units, attacks, round, log);
    if (events.length) return events;
  }
  return null;
}

/** What takes down what the fight says of a robot: kept in `told`, and as an event on its hex in `events`. */
function teller(units, told, events) {
  const viewOf = new Map(units.map((u) => [u.entity, u]));
  return (e) => {
    told.push(e);
    const at = viewOf.get(e.target ?? e.actor);
    events.push({ type: 'Fought', unit: e.actor, target: e.target ?? null, hex: at.hex, side: at.side, by: viewOf.get(e.actor)?.side ?? null, tone: e.tone, hits: e.hits ?? 0, severity: e.severity ?? null, parried: e.parried ?? false, out: e.out ?? null, text: e.text, detail: e.detail ?? null });
  };
}

/** `r` (its unit `u`) strikes: the one it took aim at, or another in reach if that one is out. */
function strike(world, battle, r, u, units, attacks, round, log) {
  if (!isArmed(r)) return;
  let target = attacks.get(r.id);
  if (target === undefined || !battle.robots[target] || battle.robots[target].out) {
    const now = { ...u, reach: weaponOf(r).ranged ? weaponOf(r).range : 1 };
    const left = units.filter((t) => !t.robot.out);
    target = pick(battle, now, targetsOf(world, now, left), left)?.entity;
  }
  if (target === undefined) {
    r.parry = 50;
    return;
  }
  const t = battle.robots[target];
  // A hand lost since it took aim may leave it out of reach.
  if (distance(r.hex, t.hex) > (weaponOf(r).ranged ? weaponOf(r).range : 1)) return;
  r.parrying = target;
  const parry = bestParry(battle, r, t);
  for (const { entity, side } of onTheWay(world, battle, r, t, units)) {
    // A pacifist's shot spares the other factions (rules.js isPacifist).
    if (entity !== target && side !== u.side && side < FACTIONS && isPacifist(world, u.side)) continue;
    r.fought = round;
    battle.robots[entity].fought = round;
    const came = percentile.attack(battle, r, { target: entity, parry }, side === u.side ? (e) => log({ ...e, stray: true }) : log);
    if (came !== 'missed') break;
  }
  // Striking from hiding gave it away; it may hide again only after a round without a strike (vision.js stealth).
  r.hidden = false;
  r.struck = round;
}

/** Those the strike of `r` at `t` meets, one after the other as long as it misses: `t` alone for a blade or drones; for a shot, everyone on its line as far as it reaches. */
function onTheWay(world, battle, r, t, units) {
  const w = weaponOf(r);
  const at = new Map(units.filter((u) => u.entity !== r.id && !battle.robots[u.entity]?.out).map((u) => [key(u.hex), u]));
  if (!w.ranged || w.flies) return [at.get(key(t.hex))].filter(Boolean);
  const met = [];
  for (const h of ray(r.hex, t.hex, w.range)) {
    const u = at.get(key(h));
    if (u) met.push(u);
    // Higher ground stops it, once it has passed over that hex.
    if (!overlooks(world, r.hex, h)) break;
  }
  return met;
}

/** The end of the damage phase: leaks and breaches run on, the pilots learn, the ones put out become wrecks or leave the map, and hexes are settled. Returns the events. */
export function damageEnd(world) {
  const strikes = world.resource('Strikes') ?? { told: [] };
  world.setResource('Strikes', null);
  const units = standing(world);
  const viewOf = new Map(units.map((u) => [u.entity, u]));
  const battle = battleOf(world);
  const events = [];
  const log = teller(units, strikes.told, events);
  const robots = Object.values(battle.robots);
  for (const r of robots) if (!r.out) percentile.endRound(battle, r, log);
  events.push(...lessons(world, strikes.told, battle));

  const memory = world.resource('Fight');
  for (const r of robots.filter((o) => o.out)) {
    const t = viewOf.get(r.id);
    const by = memory.last[r.id];
    const winner = by !== undefined && !battle.robots[by]?.out && world.has(by, 'Coins') ? by : null;
    const side = viewOf.get(by)?.side;
    if (side !== undefined && t.side < FACTIONS && side < FACTIONS) relations.penalise(world, t.side, side, killWorth(world, r.id));
    if (winner !== null) world.get(winner, 'Coins').coins += t.coins;
    const stays = t.tier === UnitType.ROBOT && r.out !== 'breach';
    events.push({ type: world.has(r.id, 'Base') ? 'BaseDestroyed' : 'Defeated', hex: t.hex, coins: t.coins, side: t.side, name: t.name, why: r.out, fate: r.fate, wreck: stays });
    if (stays) {
      world.get(r.id, 'Coins').coins = 0;
      wreck(world, r.id);
      continue;
    }
    lose(world, r.id);
    removeUnit(world, r.id);
  }
  for (const r of robots) if (!r.out && !r.wreck) sync(world, r.id);
  world.setResource('Attacks', []);
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** The whole damage phase at once: every robot acts, then the end. */
export function damagePhase(world) {
  damageStart(world);
  const events = [];
  for (let e = damageNext(world); e; e = damageNext(world)) events.push(...e);
  return [...events, ...damageEnd(world)];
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

/** The hexes to settle: where a faction's unit, no wreck, stands on land it does not hold. */
export function unsettled(world) {
  return standing(world)
    .filter((u) => u.side < FACTIONS && territory.isLand(world, u.hex) && territory.ownerAt(world, u.hex) !== u.side)
    .map((u) => u.hex)
    .sort((a, b) => a.r - b.r || a.q - b.q);
}
