// The fighting, by combat/percentile.js. A robot strikes in its own turn (sim/round.js), and what comes of it takes effect at once.
//
// - Whom: any unit of another side in reach (targetsOf): another faction's, a parasite, a scavenger's.
//   A blade reaches the hexes beside it; a gun its range, with a line of sight to the target
//   (vision.js) and no one it sees on the way, worse from beside it and from afar (combat/aim.js). Drones fly over all that. One that hides is not
//   struck at until someone notices or finds it. The computer takes the one it does the most to for what that has left (aimOf).
// - The turn begins (beginTurn): a stunned robot loses it, one that must defend parries and may only walk.
// - The strike (strike): the robot keeps part of its attack for parrying where that pays, and one that does not strike parries with
//   all it has (guard), until its next turn. The d100, the hits and the criticals do the rest. A shot goes for the first robot on its line, its own
//   side's too: one that misses flies on, as far as the gun reaches; one that hits or is parried stops.
// - What befalls a robot stays until it is repaired (economy.js mending). Leaks and breaches run on at the end of the round (endFighting).
//
// A robot that is out stays on its hex, a wreck to repair or to take (robots.js wreck, salvage.js), and its pilot goes back to
// the mothership, hurt or not. A reactor's blast leaves nothing of the robot, and may kill the pilot (roster.js lose). What has no
// pilot, and a parasite's host, leaves the map. Whoever struck it last takes its minerals. Every pilot learns from what it gave and took, by the book, and goes up a level by itself.

import { distance, key, line, ray } from '../core/hex.js';
import { lineOfSight, hides, overlooks } from './vision.js';
import { FACTIONS } from './constants.js';
import { snapshot, standing, removeUnit, settle, killWorth, isPacifist } from './rules.js';
import { percentile } from '../combat/percentile.js';
import { placeOf, byPlace, robotKey } from './initiative.js';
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

/** The enemy the unit `id` would strike from where it stands: the one it does the most to. Its entity, or null with none in reach. */
export function aimOf(world, id) {
  const units = standing(world);
  const u = units.find((o) => o.entity === id);
  return u?.armed ? pick(battleOf(world), u, targetsOf(world, u, units), units)?.entity ?? null : null;
}

/** What a strike of the unit `id` at `target` would do, on average (percentile.js odds): { hit, damage, critical }. */
export const oddsOf = (world, id, target) => {
  const battle = battleOf(world);
  return percentile.odds(battle, battle.robots[id], { target });
};

/**
 * The robot of the unit `id` begins its turn: it shakes off what stuns it (percentile.js beforeTurn). Returns the events, and
 * `why` it cannot act as it would, or null: 'off' and 'stunned' lose the turn, 'defending' only the strike.
 */
export function beginTurn(world, id) {
  const battle = battleOf(world);
  const events = [];
  battle.robots[id].parrying = null;
  const why = percentile.beforeTurn(battle, battle.robots[id], teller(standing(world), [], events));
  return { events, why };
}

/** The robot of the unit `id` ends its turn without a strike: it parries with all it has until its next. */
export function guard(world, id) {
  world.get(id, 'Robot').parry = 50;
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

/** The unit `id` strikes the unit `target`, one of its targetsOf. Returns the events, with what comes of it. */
export function strike(world, id, target) {
  const round = world.resource('Turn')?.round ?? 0;
  const battle = battleOf(world);
  const units = standing(world);
  const [r, t] = [battle.robots[id], battle.robots[target]];
  const { side } = units.find((u) => u.entity === id);
  const told = [];
  const events = [];
  const log = teller(units, told, events);
  r.parrying = target;
  const parry = bestParry(battle, r, t);
  for (const met of onTheWay(world, battle, r, t, units)) {
    // A pacifist's shot spares the other factions (rules.js isPacifist).
    if (met.entity !== target && met.side !== side && met.side < FACTIONS && isPacifist(world, side)) continue;
    r.fought = round;
    battle.robots[met.entity].fought = round;
    const came = percentile.attack(battle, r, { target: met.entity, parry }, met.side === side ? (e) => log({ ...e, stray: true }) : log);
    if (came !== 'missed') break;
  }
  // Striking from hiding gave it away; it may hide again only after a round without a strike (vision.js stealth).
  r.hidden = false;
  r.struck = round;
  return [...events, ...aftermath(world, battle, told)];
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

/** The end of a round's fighting: leaks and breaches run on, and a unit on land its side does not hold takes it. Returns the events. */
export function endFighting(world) {
  const battle = battleOf(world);
  const told = [];
  const events = [];
  const log = teller(standing(world), told, events);
  for (const r of Object.values(battle.robots)) if (!r.out) percentile.endRound(battle, r, log);
  events.push(...aftermath(world, battle, told));
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** What comes of what the fight `told`: the pilots learn, and the robots put out become wrecks or leave the map. Returns the events. */
function aftermath(world, battle, told) {
  const viewOf = new Map(standing(world).map((u) => [u.entity, u]));
  const events = lessons(world, told, battle);
  const robots = Object.values(battle.robots);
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
  // What the others lost may slow them.
  const hurt = new Set(told.flatMap((e) => [e.actor, e.target]));
  for (const r of robots) if (hurt.has(r.id) && !r.out && !r.wreck) sync(world, r.id);
  return events;
}

/**
 * A round of fighting with no one walking: every armed unit, by initiative, strikes whom it would (aimOf), then the
 * fighting ends. For the examples (examples.js). Returns the events.
 */
export function standoff(world) {
  const events = [];
  const place = (id) => placeOf(world, robotKey(world, id));
  for (const id of standing(world).map((u) => u.entity).sort((a, b) => byPlace(place(a), place(b)))) {
    if (!world.has(id, 'Robot') || world.get(id, 'Robot').wreck) continue;
    const { events: said, why } = beginTurn(world, id);
    events.push(...said);
    const target = why === null ? aimOf(world, id) : null;
    if (target !== null) events.push(...strike(world, id, target));
    else if (why === null && isArmed(world.get(id, 'Robot'))) guard(world, id);
  }
  return [...events, ...endFighting(world)];
}

/** The pilots learn from what the fight `told` (combat/aim.js learnt). The Fight resource keeps who hurt whom from round to round. */
function lessons(world, told, battle) {
  if (!world.resource('Fight')) world.setResource('Fight', { given: {}, last: {} });
  // What fights with no pilot, a host or a tower, teaches as one of level 1; what cannot fight has level 0.
  const levels = Object.fromEntries(Object.values(battle.robots).map((r) => [r.id, r.spec.crew === false && r.spec.armed !== false ? 1 : r.spec.pilot.level]));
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
