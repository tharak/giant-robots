// A round, phase by phase (the Turn resource's `phase`):
//
//   1. income   every faction's hexes make minerals and its units collect them (economy.js).
//   2. upkeep   every faction pays its units, or they rebel; its units may act again.
//   3. plan     every faction gives its orders at once (Order commands: a Move, a Buy or an
//               Upgrade), each checked against its own plan (projection: the world with its
//               earlier orders played out), then says it is Ready. Nothing moves yet.
//   4. move     the orders play out a step at a time (Step commands): step k carries out every
//               faction's k-th order together, each checked again as its step begins (an order that
//               can no longer be carried out is skipped). A unit jumps anywhere in its province and
//               walks beyond it, stopping on the first unit it meets (rules.js moveReach, walk).
//               The order units move in is their initiative (the Initiative resource). After
//               each step, a faction alone on a hex its units arrived on takes it: the province
//               grows as it does in the faction's plan. Hexes shared with another side wait for
//               the damage phase.
//   5. attack   every unit with an attack shoots the nearest enemy in range, in initiative order
//               (combat.js).
//   6. damage   the shots land, the dead are removed, and hexes are settled: a faction alone on a hex
//               takes it. Then the rebels, zombies and spawners act, and what each faction sees is
//               worked out for the next round (vision.js refreshSight): the fog lifts only here.
//
// A game starts in the planning of round 1, its first income and upkeep already run. Every phase
// but planning is carried out by Step commands, so the seed and the command list are the whole game.

import { FACTIONS, NATURE } from './constants.js';
import { CommandError } from './errors.js';
import { checkMove, checkBuy, checkUpgrade, moveUnit, buy, upgrade, walk, walkAsFar, settle, takePassed, spawnersAct, snapshot, removeUnit } from './rules.js';
import { incomePhase, upkeepPhase, rebelsAct } from './economy.js';
import { attackPhase, damagePhase } from './combat.js';
import { refreshSight, sightOf } from './vision.js';
import { zombiesAct } from './zombies.js';
import { nextCommand } from './ai.js';
import { applyCommand, inGame } from './world.js';

/** The kinds of command a faction may order. */
const ORDER_TYPES = ['Move', 'Buy', 'Upgrade'];

/** A fresh round's planning: no orders, no one ready. */
export function planningTurn(round) {
  return { side: 0, round, phase: 'plan', ready: [], step: 0 };
}

/** Empty orders for every faction. */
export function noOrders() {
  return Array.from({ length: FACTIONS }, () => []);
}

/** The orders `side` has given this round, in order. */
export function ordersOf(world, side) {
  return world.resource('Orders')?.[side] ?? [];
}

/** The phases of a round, in order (see the top of this file). */
export const PHASES = Object.freeze(['income', 'upkeep', 'plan', 'move', 'attack', 'damage']);

/** The phase the round is in. */
export function phaseOf(world) {
  return world.resource('Turn').phase ?? 'plan';
}

/** Whether the round is being planned (else its orders are playing out). */
export function planning(world) {
  return (world.resource('Turn').phase ?? 'plan') === 'plan';
}

/** Whether `side` has ended its planning this round. */
export function isReady(world, side) {
  return (world.resource('Turn').ready ?? []).includes(side);
}

/**
 * The world as `side` plans it: a copy with its orders so far played out by the rules, one after
 * the other, as if no one else moved. What it may order next is checked here, and the screen
 * shows a player their own plan this way.
 */
export function projection(world, side) {
  // The faction plans on what it can see: the units the fog hides are taken off first, so its
  // orders play out on its plan as it would expect, and the plan gives nothing hidden away.
  const view = fogged(world.clone(), side);
  for (const order of ordersOf(world, side)) {
    try {
      carryOut(view, order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return view;
}

/**
 * Plays `order` (of `order.side`) on `view`, a faction's plan, as the move phase will: a unit that
 * walks out alone onto a hex takes it, and the province grows. Throws a CommandError when the rules refuse it. Returns the order as
 * it is kept: a Buy notes the entity its unit has in the plan (`makes`), so a later order for that
 * unit finds it in the move phase, where it gets another (unitFor).
 */
function planOrder(view, order) {
  const before = view.nextId;
  // A walk keeps its path: if the rules refuse it when it plays out (it meets what the fog hid),
  // the unit goes along it as far as it can and stops (walkAsFar).
  if (order.type === 'Move') {
    const plan = checkMove(view, unitFor(view, order), order.to);
    order = { ...order, from: plan.u.hex, path: plan.path, jump: plan.jump };
    // Its path crosses one its faction's units take before it this round: it will be held back.
    if (crosses(view, order)) order = { ...order, crosses: true };
  }
  carryOut(view, order);
  if (order.type !== 'Buy') return order;
  const made = view.query('Unit').find((id) => id >= before);
  return made === undefined ? order : { ...order, makes: made };
}

/** `side` gives the order `order` (a Move, Buy or Upgrade), if the rules allow it in its plan. */
export function giveOrder(world, side, order) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  if (isReady(world, side)) throw new CommandError('Ready');
  if (!ORDER_TYPES.includes(order?.type)) throw new CommandError('NoSuchCommand');
  // Checked against what the faction knows: its plan, less the units the fog hides from it.
  const mine = planOrder(fogged(projection(world, side), side), { ...order, side });
  world.resource('Orders')[side].push(mine);
  return [{ type: 'Ordered', side, order: mine }];
}

/**
 * The entity `order` acts on in `world`: its unit, or, for a unit bought this round, the entity
 * that buy made here (the Bought resource: `side:planned entity` -> entity).
 */
function unitFor(world, order) {
  return world.resource('Bought')?.[`${order.side}:${order.unit}`] ?? order.unit;
}

/** Checks `order` against `world` as it stands and carries it out (perform). Throws a CommandError when refused. */
function carryOut(world, order) {
  const resolved = order.unit === undefined ? order : { ...order, unit: unitFor(world, order) };
  const held = holdBack(world, resolved);
  if (held) return held;
  if (!allowed(world, resolved, true)) throw new CommandError('OrderSkipped');
  const plan = resolved.type === 'Move' ? checkMove(world, resolved.unit, resolved.to) : null;
  const events = perform(world, resolved, plan);
  return [...events, ...takeArrivals(world, events)];
}

/**
 * The paths the faction `order.side`'s units took this round (the Paths resource: side -> list of
 * { start, entered }), as their moves were carried out.
 */
function pathsOf(world, side) {
  if (!world.resource('Paths')) world.setResource('Paths', {});
  const paths = world.resource('Paths');
  paths[side] ??= [];
  return paths[side];
}

const sameKey = (a, b) => a.q === b.q && a.r === b.r;

/**
 * Whether the move `order` (with its planned `path`) crosses the path of a unit of its faction that
 * moved before it this round: it would enter a hex that unit entered, or that unit went through
 * the hex where it stands. Moving into a hex an ally has left is no crossing.
 */
export function crosses(world, order) {
  if (order.type !== 'Move' || !order.path || !world.has(order.unit, 'HexPos')) return false;
  const start = world.get(order.unit, 'HexPos').hex;
  return pathsOf(world, order.side).some((p) => p.unit !== order.unit && p.entered.some((h) => sameKey(h, start) || order.path.some((e) => sameKey(e, h))));
}

/**
 * When the move `order` crosses an earlier one of its faction (crosses), its unit is held back: it
 * does not move this round, so it never collides with its ally. Returns the events, or null when
 * it is not held back.
 */
function holdBack(world, order) {
  if (!crosses(world, order) || !world.has(order.unit, 'Acted')) return null;
  world.get(order.unit, 'Acted').acted = true;
  return [{ type: 'HeldBack', unit: order.unit, side: order.side, hex: world.get(order.unit, 'HexPos').hex }];
}

/** Notes the path the move `order` took, for the moves after it this round (crosses). */
function notePath(world, order, start) {
  if (order.type === 'Move' && order.path) pathsOf(world, order.side).push({ unit: order.unit, start, entered: order.path });
}

/**
 * The hexes units walked or were bought onto, in `events`, taken by the faction that stands alone
 * on each (rules.js settle): the province grows as the units arrive, in the plan as in the move
 * phase. Where another side stands too, the hex stays as it is until the damage phase.
 */
function takeArrivals(world, events) {
  const out = [];
  const seen = new Set();
  for (const e of events) {
    // The hexes a unit walked through are its side's too (rules.js takePassed).
    if ((e.type === 'Moved' || e.type === 'Stopped') && e.path && world.has(e.unit, 'Side')) out.push(...takePassed(world, world.get(e.unit, 'Side').side, e.path, e.to));
    const h = e.type === 'Moved' || e.type === 'Stopped' ? e.to : e.type === 'Bought' ? e.hex : null;
    if (!h || seen.has(`${h.q},${h.r}`)) continue;
    seen.add(`${h.q},${h.r}`);
    const sides = new Set(snapshot(world).filter((u) => u.hex.q === h.q && u.hex.r === h.r && u.side < NATURE).map((u) => u.side));
    if (sides.size === 1 && [...sides][0] < FACTIONS) out.push(...settle(world, h));
  }
  return out;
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
    world.setResource('Initiative', []);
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
      const events = damagePhase(world);
      // The round's last moves: the rebels, the zombies and the spawners.
      events.push(...rebelsAct(world), ...zombiesAct(world), ...spawnersAct(world));
      refreshSight(world);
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
      world.setResource('Bought', {});
      world.setResource('Initiative', []);
      world.setResource('Paths', {});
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
  const orders = world
    .resource('Orders')
    .map((list) => list[k])
    .filter(Boolean)
    .map((order) => (order.unit === undefined ? order : { ...order, unit: unitFor(world, order) }));
  if (orders.length === 0) return null;
  turn.step += 1;
  const events = [{ type: 'Step', step: k }];
  // Every order is checked against the map as the step begins, then they all happen.
  // A move that crosses an earlier one of its faction is held back. A move the rules now refuse
  // goes as far as it can along its path and stops; any other refused order is skipped.
  const valid = orders.filter((order) => {
    const held = holdBack(world, order);
    if (held) {
      events.push(...held);
      return false;
    }
    if (allowed(world, order)) return true;
    const from = order.type === 'Move' && world.has(order.unit, 'HexPos') ? world.get(order.unit, 'HexPos').hex : null;
    const at = order.type === 'Move' ? walkAsFar(world, order.unit, order.side, order.path, order.jump) : null;
    if (at) {
      world.resource('Initiative')?.push(order.unit);
      notePath(world, order, from);
      events.push({ type: 'Stopped', unit: order.unit, from, to: at, side: order.side, path: order.path });
    } else events.push({ type: 'OrderSkipped', side: order.side, order });
    return false;
  });
  const plans = valid.map((order) => ({ order, plan: order.type === 'Move' ? checkMove(world, order.unit, order.to) : null }));
  for (const { order, plan } of plans) {
    try {
      events.push(...perform(world, order, plan));
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      events.push({ type: 'OrderSkipped', side: order.side, order });
    }
  }
  // Every faction's order of the step has happened: a faction alone where its units arrived takes
  // the hex now, so no faction's order comes first, and its province grows for its next orders.
  events.push(...takeArrivals(world, events));
  return events;
}

/** Whether `order` may be carried out on the map as it stands. */
function allowed(world, order, rethrow = false) {
  try {
    if (order.type === 'Move') {
      if (!world.has(order.unit, 'Unit')) throw new CommandError('NoSuchUnit');
      if (world.get(order.unit, 'Side').side !== order.side) throw new CommandError('NotYours');
      checkMove(world, order.unit, order.to);
    } else if (order.type === 'Buy') checkBuy(world, order.side, order.from, order.tier, order.at);
    else checkUpgrade(world, order.side, order.unit, order.stat, order.resist ?? null);
    return true;
  } catch (e) {
    if (e instanceof CommandError && !rethrow) return false;
    throw e;
  }
}

/**
 * Carries out `order`, its move planned as `plan` when the step began. A unit that walks beyond its
 * province stops on the first unit it meets, and takes no hex here: the hexes units arrive on are
 * taken once the whole step has happened (takeArrivals), so no faction's order comes first. Units
 * join the initiative as they move or are bought.
 */
function perform(world, order, plan) {
  if (order.type === 'Upgrade') return upgrade(world, order.unit, order.stat, order.resist ?? null, order.side);
  if (!world.resource('Initiative')) world.setResource('Initiative', []);
  const initiative = world.resource('Initiative');
  if (order.type === 'Buy') {
    const before = new Set(world.query('Unit'));
    const events = buy(world, order.from, order.tier, order.at, order.side, true);
    const made = world.query('Unit').filter((id) => !before.has(id));
    initiative.push(...made);
    if (order.makes !== undefined && made.length) {
      if (!world.resource('Bought')) world.setResource('Bought', {});
      world.resource('Bought')[`${order.side}:${order.makes}`] = made[0];
    }
    return events;
  }
  initiative.push(order.unit);
  const from = world.get(order.unit, 'HexPos').hex;
  notePath(world, order, from);
  if (plan.kind !== 'advance') return moveUnit(world, order.unit, order.to);
  const at = walk(world, order.unit, plan.path, plan.jump);
  const jumped = plan.jump ? [{ type: 'Jumped', unit: order.unit, from, to: plan.path[0] }] : [];
  return [...jumped, { type: 'Moved', unit: order.unit, from, to: at, path: plan.path, jump: plan.jump }];
}

/**
 * The orders the AI gives `side` this round: what nextCommand picks, one after the other, on the
 * side's own plan (projection), until it has nothing worth doing.
 */
export function aiOrders(world, side) {
  const view = fogged(projection(world, side), side);
  const orders = [];
  for (let i = 0; i < 64; i++) {
    const cmd = nextCommand(view, side);
    if (!cmd || !ORDER_TYPES.includes(cmd.type)) break;
    try {
      // An order that would be held back (its path crosses an earlier one) is not given: its unit
      // stays where it is, and is done for the round in the plan.
      const order = planOrder(view, { ...cmd, side });
      if (!order.crosses) orders.push(order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      break;
    }
  }
  return orders;
}

/**
 * `view` as `side` knows it: the units of other sides it cannot see (vision.js sightOf) taken off
 * the map. The AI plans on this, so it respects the fog of war as a player does.
 */
export function fogged(view, side) {
  const seen = sightOf(view, [side]);
  for (const u of snapshot(view)) {
    if (u.side !== side && !seen.has(`${u.hex.q},${u.hex.r}`)) removeUnit(view, u.entity);
  }
  return view;
}
