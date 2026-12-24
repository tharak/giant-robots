// A round, phase by phase (the Turn resource's `phase`):
//
//   1. income   every faction's hexes make minerals and its units collect them (economy.js).
//   2. upkeep   every faction's minerals become energy for its units (energy.js), and those may act again.
//   3. plan     every robot has rolled its initiative (initiative.js), and every faction gives its orders at once (Order commands: a Move
//               or a Deploy). Each is checked against its own plan as it stands when that robot's turn comes (planAs), then the faction says
//               it is Ready. Nothing moves yet.
//   4. move     the orders play out one robot at a time (Step commands), the highest initiative first, whatever its side. An order that
//               can no longer be carried out is skipped. A hex holds one unit, and one whose way is blocked stops short (walk). The hexes
//               it walked through become its side's before the next one sets out.
//   5. attack   every armed unit picks the enemy it will strike (combat.js).
//   6. damage   the robots strike in the order of their initiative, one a step (Step commands), then the ones put
//               out fall, and a unit on land its side does not hold takes it. Then the zombies and the scavengers
//               act, robots that lie still are taken (salvage.js), and the robots that did not strike hide, or are noticed (vision.js).
//
// A game starts in the planning of round 1, its first income and upkeep already run. Every phase
// but planning is carried out by Step commands, so the seed and the command list are the whole game.

import { sameHex } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { CommandError } from './errors.js';
import { checkMove, checkDeploy, mayComeOut, canSetOut, canStep, comeOut, arrive, takeStep, snapshot, standing, unitSnapshot, removeUnit } from './rules.js';
import { openEnded, maneuver } from '../combat/percentile.js';
import * as territory from './territory.js';
import { incomePhase, upkeepPhase } from './economy.js';
import { attackPhase, damageStart, damageNext, damageEnd, striking } from './combat.js';
import { hides, stealth, notice } from './vision.js';
import { zombiesAct } from './zombies.js';
import { scavengersAct } from './scavengers.js';
import { salvage } from './salvage.js';
import { rollInitiative, robotKey, recruitKey, placeOf, byPlace } from './initiative.js';
import { nextCommand } from './ai.js';
import { inGame } from './world.js';

/** The kinds of command a faction may order. */
const ORDER_TYPES = ['Move', 'Deploy'];

/** A fresh round's planning: no orders, no one ready. */
export function planningTurn(round) {
  return { round, phase: 'plan', ready: [], step: 0 };
}

/** Empty orders for every faction. */
export function noOrders() {
  return Array.from({ length: FACTIONS }, () => []);
}

/** The orders `side` has given this round, in order. */
export function ordersOf(world, side) {
  return world.resource('Orders')?.[side] ?? [];
}

/** The phase the round is in. */
export function phaseOf(world) {
  return world.resource('Turn').phase;
}

/** Whether the round is being planned (else its orders are playing out). */
export function planning(world) {
  return phaseOf(world) === 'plan';
}

/** Whether `side` has ended its planning this round. */
export function isReady(world, side) {
  return world.resource('Turn').ready.includes(side);
}

/** The name (initiative.js) of the robot that `order`, one of `side`'s `orders` or a new one, is for. */
function robotOf(world, side, orders, order) {
  if (order.type === 'Deploy') return recruitKey(side, order.recruit);
  // A unit still to be deployed is known by the entity it has in the plan, which may be another's in the game.
  const deployed = orders.find((o) => o.type === 'Deploy' && o.makes === order.unit);
  return deployed ? recruitKey(side, deployed.recruit) : robotKey(world, order.unit);
}

/** `side`'s `orders` as they will play out, by the initiative of their robots: each { order, key, place, index }, `index` its place among those given. */
const inTurn = (world, side, orders) => orders
  .map((order, index) => ({ order, index, key: robotOf(world, side, orders, order) }))
  .map((o) => ({ ...o, place: placeOf(world, o.key) }))
  .sort((a, b) => byPlace(a.place, b.place) || a.index - b.index);

/** Plays `order` on `view`, a plan, along the path it has. The unit it deploys gets the entity it is known by there (`makes`). */
function playPlanned(view, order) {
  const next = view.nextId;
  if (order.makes !== undefined) view.nextId = order.makes;
  try {
    execute(view, order);
  } finally {
    view.nextId = Math.max(next, view.nextId);
  }
}

/** What no order changes, which a plan need not copy. */
const STAYS = ['EventLog', 'TileIndex', 'TileTerrain', 'Initiative', 'Orders'];

/** The world as `side` knows it, to plan on: the units hidden from it are taken off, so its plan gives nothing hidden away. Every roll comes off there (the Plan resource). */
function blankPlan(world, side) {
  const view = known(world.clone(STAYS), side);
  view.setResource('Plan', true);
  return view;
}

/** Plays the orders `list` (inTurn) on `view`, a plan, passing over any the rules refuse. */
function playAll(view, list) {
  for (const { order } of list) {
    try {
      playPlanned(view, order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return view;
}

/**
 * The world as `side` plans it: a copy with its orders so far played out by the rules, one after
 * the other in the order of initiative, as if no one else moved and every roll came off. The screen shows a player their own plan this way.
 */
export function projection(world, side, orders = ordersOf(world, side)) {
  return playAll(blankPlan(world, side), inTurn(world, side, orders));
}

/** `side`'s `orders` about the robot `key`: those played out by the time it is its turn, its own too, and those that come `later`. */
function around(world, side, orders, key) {
  const place = placeOf(world, key);
  const all = inTurn(world, side, orders);
  const first = (o) => o.key === key || o.place < place || (o.place === place && place === Infinity);
  return { before: all.filter(first), later: all.filter((o) => !first(o)) };
}

/**
 * The plan of `side` as it stands when the turn of the robot `key` comes: the faster ones have carried out their orders, the
 * slower ones stand where they are. Where those are to go is taken (the Reserved resource). What the robot may be ordered is checked here.
 */
export function planAs(world, side, key, orders = ordersOf(world, side)) {
  const { before, later } = around(world, side, orders, key);
  const view = playAll(blankPlan(world, side), before);
  // Only where each ends: a robot deployed and sent on leaves the hex it came out to.
  const ends = new Map(later.map(({ key: k, order }) => [k, order.to ?? order.at]));
  view.setResource('Reserved', [...ends.values()]);
  return view;
}

/** How many of `side`'s orders have been carried out when the turn of the robot `key` comes: robots of the same number plan on the same world. */
export const turnIn = (world, side, key) => around(world, side, ordersOf(world, side), key).before.length;

/** The robot of the unit `unit` of `side`'s plan, or of the recruit `recruit` when that is null: its name, for planAs. */
export const plannedRobot = (world, side, unit, recruit) => robotOf(world, side, ordersOf(world, side), unit === null ? { type: 'Deploy', recruit } : { type: 'Move', unit });

/**
 * Plays `order` (of `order.side`) on `view`, a faction's plan, as the move phase will. Throws a CommandError when the
 * rules refuse it. Returns the order as it is kept, with the way it goes: `path`, how many of its hexes are `sure`, and the
 * `chance` that it gets there. A Deploy has the entity its unit gets in the plan (`makes`), so a later order for that
 * unit finds it in the move phase, where it gets another (unitFor).
 */
function planOrder(view, order) {
  const { path, sure, chance, u } = wayOf(view, order);
  const kept = { ...order, path, sure, chance, ...(u ? { from: u.hex } : {}) };
  playPlanned(view, kept);
  return kept;
}

/**
 * `side`'s `orders` with `order` added, if the rules allow it when its robot's turn comes and every slower robot can still do
 * what it was told; else it throws a CommandError. The slower ones find their way anew. Returns the `orders` and the plan they make (`view`, as projection).
 */
function withOrder(world, side, orders, order) {
  const given = { ...order, side };
  delete given.makes;
  const key = robotOf(world, side, orders, given);
  const view = planAs(world, side, key, orders);
  if (given.type === 'Deploy') given.makes = Math.max(world.nextId, ...orders.map((o) => (o.makes ?? 0) + 1));
  const kept = planOrder(view, given);
  view.setResource('Reserved', []);
  const out = [...orders];
  for (const { order: o, index } of around(world, side, orders, key).later) {
    try {
      out[index] = planOrder(view, o);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      throw new CommandError('InTheWay');
    }
  }
  return { orders: [...out, kept], view };
}

/** `side` gives the order `order` (a Move or Deploy), if the rules allow it in its plan. */
export function giveOrder(world, side, order) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  if (isReady(world, side)) throw new CommandError('Ready');
  if (!ORDER_TYPES.includes(order?.type)) throw new CommandError('NoSuchCommand');
  const { orders } = withOrder(world, side, ordersOf(world, side), order);
  world.resource('Orders')[side] = orders;
  return [{ type: 'Ordered', side, order: orders.at(-1) }];
}

/**
 * The entity `order` acts on in `world`: its unit, or, for a unit deployed this round, the entity
 * that deployment made here (the Deployed resource: `side:planned entity` -> entity).
 */
function unitFor(world, order) {
  const deployed = world.resource('Deployed')?.[`${order.side}:${order.unit}`];
  if (deployed !== undefined) return deployed;
  // Its deployment came to nothing: whoever has that entity here is another.
  const lost = world.resource('Plan') !== true && ordersOf(world, order.side).some((o) => o.type === 'Deploy' && o.makes === order.unit);
  return lost ? null : order.unit;
}

/** The way `order` goes on `world` as it stands (rules.js checkMove, checkDeploy). Throws a CommandError when the rules refuse it. */
function wayOf(world, order) {
  if (order.type === 'Deploy') return checkDeploy(world, order.side, order.from, order.at, order.recruit);
  const unit = unitFor(world, order);
  if (!world.has(unit, 'Unit')) throw new CommandError('NoSuchUnit');
  if (world.get(unit, 'Side').side !== order.side) throw new CommandError('NotYours');
  return checkMove(world, unit, order.to);
}

/** Carries out one order ({ type, side, ... }) at once, by the rules, on `world` as it stands. Throws a CommandError when refused. */
export function carryOut(world, order) {
  return execute(world, { ...order, path: wayOf(world, order).path });
}

/** Carries out `order` along its `path`, as far as that goes, and its side takes the hexes it walked through. Throws a CommandError when it can't set out. Returns the events. */
function execute(world, order) {
  const events = [];
  const walker = setOut(world, order, events);
  if (walker) events.push(walk(world, walker));
  const taken = events.flatMap((e) => (e.type === 'Deployed' ? [e.hex] : e.path)).flatMap((h) => takeStep(world, order.side, h));
  return [...events, ...taken];
}

/** `order` begins: the unit it moves, as walk takes it, or null. A robot deployed comes out of the mothership first, on another hex beside it if the one it was to is taken. */
function setOut(world, order, events) {
  if (order.type === 'Move') {
    const unit = unitFor(world, order);
    if (!world.has(unit, 'Unit') || world.get(unit, 'Side').side !== order.side) throw new CommandError('NoSuchUnit');
    canSetOut(world, unit);
    return { unit, side: order.side, path: order.path };
  }
  const recruit = mayComeOut(world, order.side, order.from, order.recruit);
  const free = !standing(world).some((u) => sameHex(u.hex, order.path[0]));
  const [out, ...path] = free ? order.path : wayOf(world, order).path;
  const rebuilt = Boolean(recruit.afoot);
  const unit = comeOut(world, order.side, recruit, order.from, out);
  if (order.makes !== undefined) {
    if (!world.resource('Deployed')) world.setResource('Deployed', {});
    world.resource('Deployed')[`${order.side}:${order.makes}`] = unit;
  }
  events.push({ type: 'Deployed', unit, hex: out, side: order.side, name: recruit.spec.called, rebuilt });
  return path.length ? { unit, side: order.side, path } : null;
}

/**
 * The unit `unit` of `side` walks along `path`, a hex at a time. What is hard takes a roll (combat/skills.js EASE): a
 * sprint, once, as it sets out, or it only runs; a step above or below land, or it stops before it. It stops short of a
 * unit in its way too. Returns the event. In a plan every roll comes off.
 */
function walk(world, { unit, side, path }) {
  const dice = world.resource('Dice');
  const u = unitSnapshot(world, unit);
  const planned = world.resource('Plan') === true;
  const comesOff = (what) => planned || !u.maneuvers || maneuver(openEnded(dice), u.maneuvers[what]);
  const costOf = (h) => u.costs?.[territory.groundAt(world, h).way] ?? 1;
  const sprints = path.reduce((sum, h) => sum + costOf(h), 0) > u.moveAmount;
  const moves = u.moveAmount + (sprints && comesOff('sprint') ? u.sprint : 0);
  /** Why it can't take its next step, onto `h`, or null when it can. */
  const stops = (h, cost) => {
    if (cost > moves) return 'sprint';
    if (!canStep(world, u, h) || standing(world).some((o) => o.entity !== unit && sameHex(o.hex, h))) return 'blocked';
    const { way, rolls } = territory.groundAt(world, h);
    return rolls && !comesOff(way) ? way : null;
  };
  const walked = [];
  let cost = 0;
  let why = null;
  for (const h of path) {
    cost += costOf(h);
    why = stops(h, cost);
    if (why) break;
    arrive(world, unit, h);
    walked.push(h);
  }
  // One that got nowhere for a slip has spent its move all the same.
  if (why && why !== 'blocked') world.get(unit, 'Acted').acted = true;
  return { type: why ? 'Stopped' : 'Moved', why, unit, name: u.name ?? u.unitName, side, from: u.hex, to: walked.at(-1) ?? u.hex, path: walked, hidden: u.hidden };
}

/** `side` has given all its orders. When every faction in the game has, they start playing out. */
export function markReady(world, side) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  const turn = world.resource('Turn');
  if (!turn.ready.includes(side)) turn.ready.push(side);
  const events = [{ type: 'Ready', side }];
  if (factionsPlaying(world).every((f) => turn.ready.includes(f))) {
    turn.phase = 'move';
    turn.step = 0;
    world.setResource('Moves', movesOf(world));
    events.push({ type: 'Resolving', round: turn.round });
  }
  return events;
}

/** The factions still in the game, in side order: the ones whose orders the round waits for. */
export function factionsPlaying(world) {
  const out = [];
  for (let f = 0; f < FACTIONS; f++) if (inGame(world, f)) out.push(f);
  return out;
}

/**
 * Carries out the next piece of the round: in the move phase one robot's order (and, with
 * none left, the attack phase); in each later phase, the whole phase. Returns the events.
 */
export function step(world) {
  const turn = world.resource('Turn');
  switch (phaseOf(world)) {
    case 'move': {
      const events = moveStep(world);
      if (events) return events;
      turn.phase = 'attack';
      return [{ type: 'Phase', phase: 'attack' }, ...step(world)];
    }
    case 'attack':
      turn.phase = 'damage';
      return attackPhase(world);
    case 'damage': {
      // One robot's strike a step, so each can be seen; then the end of the phase.
      if (!striking(world)) damageStart(world);
      const strikes = damageNext(world);
      if (strikes) return strikes;
      const events = damageEnd(world);
      // The round's last moves: the zombies.
      events.push(...zombiesAct(world));
      // The scavengers, and whoever stands beside a robot that lies still takes it.
      events.push(...scavengersAct(world), ...salvage(world));
      // The robots that did not strike roll to hide, and those around them to notice them.
      stealth(world, turn.round);
      events.push(...notice(world));
      turn.phase = 'income';
      return events;
    }
    case 'income':
      turn.phase = 'upkeep';
      return factionsPlaying(world).flatMap((f) => incomePhase(world, f));
    case 'upkeep': {
      const events = factionsPlaying(world).flatMap((f) => upkeepPhase(world, f));
      events.push({ type: 'RoundEnded', round: turn.round });
      world.setResource('Turn', planningTurn(turn.round + 1));
      world.setResource('Orders', noOrders());
      world.setResource('Deployed', {});
      rollInitiative(world);
      return events;
    }
    default:
      throw new CommandError('NotResolving');
  }
}

/** Every side's orders in the order they play out: by initiative, and those of robots that did not roll as they were given, a side at a time. */
function movesOf(world) {
  return world.resource('Orders')
    .flatMap((orders, side) => inTurn(world, side, orders))
    .sort((a, b) => byPlace(a.place, b.place) || a.index - b.index || a.order.side - b.order.side)
    .map(({ order }) => order);
}

/** One step of the move phase: the next robot's order. Null when none is left. */
function moveStep(world) {
  const turn = world.resource('Turn');
  const k = turn.step;
  const order = world.resource('Moves')?.[k];
  if (!order) return null;
  turn.step += 1;
  try {
    return [{ type: 'Step', step: k }, ...execute(world, order)];
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    return [{ type: 'Step', step: k }, { type: 'OrderSkipped', side: order.side, order }];
  }
}

/**
 * The orders the AI gives `side` this round: what nextCommand picks, one after the other, on the
 * side's own plan (projection), until it has nothing worth doing that its robots can do in their turn.
 */
export function aiOrders(world, side) {
  let plan = { orders: [], view: projection(world, side, []) };
  for (let i = 0; i < 64; i++) {
    let more = null;
    nextCommand(plan.view, side, undefined, (cmd) => {
      if (!ORDER_TYPES.includes(cmd.type)) return false;
      try {
        more = withOrder(world, side, plan.orders, cmd);
        return true;
      } catch (e) {
        if (!(e instanceof CommandError)) throw e;
        return false;
      }
    });
    if (!more) break;
    plan = more;
  }
  return plan.orders;
}

/** `view` as `side` knows it: the units hidden from it (vision.js hides) taken off the map. The AI plans on this too. */
export function known(view, side) {
  const units = snapshot(view);
  for (const u of units) if (hides(view, side, u, units)) removeUnit(view, u.entity);
  return view;
}
