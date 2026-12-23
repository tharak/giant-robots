// A round, phase by phase (the Turn resource's `phase`):
//
//   1. income   every faction's hexes make minerals and its units collect them (economy.js).
//   2. upkeep   every faction's minerals become energy for its units (energy.js), and those may act again.
//   3. plan     every faction gives its orders at once (Order commands: a Move or a Deploy), each checked against its own plan (projection: the world with its
//               earlier orders played out), then says it is Ready. Nothing moves yet.
//   4. move     the orders play out a step at a time (Step commands): step k carries out every
//               faction's k-th order together, each checked again as its step begins (an order that
//               can no longer be carried out is skipped). They walk at once, a hex at a time (march); a hex
//               holds one unit, and one whose way is blocked stops short. After each step, the hexes they
//               walked through become their side's: the province grows as it does in the faction's plan.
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
import { percentile, openEnded, maneuver } from '../combat/percentile.js';
import * as territory from './territory.js';
import { incomePhase, upkeepPhase } from './economy.js';
import { attackPhase, damageStart, damageNext, damageEnd, striking } from './combat.js';
import { hides, stealth, notice } from './vision.js';
import { zombiesAct } from './zombies.js';
import { scavengersAct } from './scavengers.js';
import { salvage } from './salvage.js';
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

/**
 * The world as `side` plans it: a copy with its orders so far played out by the rules, one after
 * the other, as if no one else moved and every roll came off (the Plan resource). What it may order next is
 * checked here, and the screen shows a player their own plan this way.
 */
export function projection(world, side, orders = ordersOf(world, side)) {
  // The faction plans on what it knows: the units hidden from it are taken off first, so its
  // orders play out on its plan as it would expect, and the plan gives nothing hidden away.
  const view = known(world.clone(), side);
  view.setResource('Plan', true);
  for (const order of orders) {
    try {
      carryOut(view, order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return view;
}

/**
 * Plays `order` (of `order.side`) on `view`, a faction's plan, as the move phase will. Throws a CommandError when the
 * rules refuse it. Returns the order as it is kept, with the way it goes: `path`, how many of its hexes are `sure`, and the
 * `chance` that it gets there. A Deploy notes the entity its unit has in the plan (`makes`), so a later order for that
 * unit finds it in the move phase, where it gets another (unitFor).
 */
function planOrder(view, order) {
  const before = view.nextId;
  const { path, sure, chance, u } = wayOf(view, order);
  order = { ...order, path, sure, chance, ...(u ? { from: u.hex } : {}) };
  carryOut(view, order);
  if (order.type !== 'Deploy') return order;
  const made = view.query('Unit').find((id) => id >= before);
  return made === undefined ? order : { ...order, makes: made };
}

/** `side` gives the order `order` (a Move or Deploy), if the rules allow it in its plan. */
export function giveOrder(world, side, order) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  if (isReady(world, side)) throw new CommandError('Ready');
  if (!ORDER_TYPES.includes(order?.type)) throw new CommandError('NoSuchCommand');
  // Checked against what the faction knows: its plan, less the units hidden from it.
  const mine = planOrder(projection(world, side), { ...order, side });
  world.resource('Orders')[side].push(mine);
  return [{ type: 'Ordered', side, order: mine }];
}

/**
 * The entity `order` acts on in `world`: its unit, or, for a unit deployed this round, the entity
 * that deployment made here (the Deployed resource: `side:planned entity` -> entity).
 */
function unitFor(world, order) {
  return world.resource('Deployed')?.[`${order.side}:${order.unit}`] ?? order.unit;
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
  return execute(world, [{ ...order, path: wayOf(world, order).path }]);
}

/** Carries out `orders`, one of each faction at most, all at once, each along its `path`. One that can no longer be is skipped. Returns the events. */
function execute(world, orders) {
  const events = [];
  const walkers = [];
  for (const order of orders) {
    try {
      walkers.push(...setOut(world, order, events));
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      events.push({ type: 'OrderSkipped', side: order.side, order });
    }
  }
  events.push(...march(world, walkers));
  return [...events, ...takeArrivals(world, events)];
}

/** `order` begins: the unit it moves, as march takes it, or none. A robot deployed comes out of the mothership first, on another hex beside it if the one it was to is taken. */
function setOut(world, order, events) {
  if (order.type === 'Move') {
    const unit = unitFor(world, order);
    if (!world.has(unit, 'Unit') || world.get(unit, 'Side').side !== order.side) throw new CommandError('NoSuchUnit');
    canSetOut(world, unit);
    return [{ unit, side: order.side, path: order.path }];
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
  return path.length ? [{ unit, side: order.side, path }] : [];
}

/**
 * The `walkers` ({ unit, side, path }) walk at once, a hex at a time. What is hard takes a roll (combat/skills.js EASE): a
 * sprint, once, as the unit sets out, or it only runs; a step above or below land, or it stops before it. Of those that
 * step onto one hex together the first by initiative gets it. The others stop short of it, and so does whoever finds a
 * unit in its way that is not leaving, or coming the other way. Returns the events. In a plan every roll comes off.
 */
function march(world, walkers) {
  const dice = world.resource('Dice');
  const planned = world.resource('Plan') === true;
  const comesOff = (w, what) => planned || !w.u.maneuvers || maneuver(openEnded(dice), w.u.maneuvers[what]);
  const costOf = (w, h) => w.u.costs?.[territory.groundAt(world, h).way] ?? 1;
  const all = walkers.map((w) => ({ ...w, u: unitSnapshot(world, w.unit), at: null, walked: [], cost: 0, why: null }));
  for (const w of all) {
    w.at = w.u.hex;
    const sprints = w.path.reduce((sum, h) => sum + costOf(w, h), 0) > w.u.moveAmount;
    w.moves = w.u.moveAmount + (sprints && comesOff(w, 'sprint') ? w.u.sprint : 0);
  }
  for (let i = 0; i < Math.max(0, ...all.map((w) => w.path.length)); i++) {
    const going = new Map();
    for (const w of all) {
      const h = w.path[i];
      if (w.why || !h) continue;
      const { way, rolls } = territory.groundAt(world, h);
      w.cost += costOf(w, h);
      if (w.cost > w.moves) w.why = 'sprint';
      else if (!canStep(world, w.u, h)) w.why = 'blocked';
      else if (rolls && !comesOff(w, way)) w.why = way;
      else going.set(w, h);
    }
    const stop = (w, why) => { w.why = why; going.delete(w); };
    for (const [w, h] of [...going]) {
      if (!going.has(w)) continue;
      const rivals = [...going].filter(([o, to]) => sameHex(to, h)).map(([o]) => ({ o, roll: 0 }));
      if (rivals.length > 1) {
        for (const x of rivals) x.roll = percentile.initiative(world.get(x.o.unit, 'Robot'), dice);
        rivals.sort((a, b) => b.roll - a.roll || a.o.unit - b.o.unit);
        for (const { o } of rivals.slice(1)) stop(o, 'met');
      }
    }
    for (const [w, h] of [...going]) for (const [o, to] of [...going]) if (o !== w && sameHex(to, w.at) && sameHex(h, o.at)) stop(w, 'blocked');
    // Whoever stands in the way, or was to leave and does not.
    const units = standing(world);
    for (let again = true; again;) {
      again = false;
      for (const [w, h] of [...going]) {
        const there = units.find((u) => sameHex(u.hex, h));
        if (there && ![...going.keys()].some((o) => o.unit === there.entity)) {
          stop(w, 'blocked');
          again = true;
        }
      }
    }
    for (const [w, h] of going) {
      arrive(world, w.unit, h);
      w.at = h;
      w.walked.push(h);
    }
  }
  return all.map((w) => {
    // One that got nowhere for a slip has spent its move all the same.
    if (w.why && w.why !== 'blocked') world.get(w.unit, 'Acted').acted = true;
    return { type: w.why ? 'Stopped' : 'Moved', why: w.why, unit: w.unit, name: w.u.name ?? w.u.unitName, side: w.side, from: w.u.hex, to: w.at, path: w.walked, hidden: w.u.hidden };
  });
}

/** The hexes the units in `events` came out onto and walked, taken by their side as the step ends, so no faction's order comes first. */
function takeArrivals(world, events) {
  return events.flatMap((e) => (e.type === 'Deployed' ? [e.hex] : e.type === 'Moved' || e.type === 'Stopped' ? e.path : []).flatMap((h) => takeStep(world, e.side, h)));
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
 * Carries out the next piece of the round: in the move phase one step of the orders (and, with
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
      return events;
    }
    default:
      throw new CommandError('NotResolving');
  }
}

/** One step of the move phase: every faction's next order together. Null when none is left. */
function moveStep(world) {
  const turn = world.resource('Turn');
  const k = turn.step;
  const orders = world.resource('Orders').map((list) => list[k]).filter(Boolean);
  if (orders.length === 0) return null;
  turn.step += 1;
  return [{ type: 'Step', step: k }, ...execute(world, orders)];
}

/**
 * The orders the AI gives `side` this round: what nextCommand picks, one after the other, on the
 * side's own plan (projection), until it has nothing worth doing.
 */
export function aiOrders(world, side) {
  const orders = [];
  const view = projection(world, side);
  for (let i = 0; i < 64; i++) {
    const cmd = nextCommand(view, side);
    if (!cmd || !ORDER_TYPES.includes(cmd.type)) break;
    try {
      orders.push(planOrder(view, { ...cmd, side }));
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      break;
    }
  }
  return orders;
}

/** `view` as `side` knows it: the units hidden from it (vision.js hides) taken off the map. The AI plans on this too. */
export function known(view, side) {
  const units = snapshot(view);
  for (const u of units) if (hides(view, side, u, units)) removeUnit(view, u.entity);
  return view;
}
