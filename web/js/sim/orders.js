// Every faction plays at once. A round has two phases (the Turn resource's `phase`):
//
// - 'plan': each faction gives its orders (Order commands: a Move, a Buy or an Upgrade), checked
//   against its own view of the round so far (projection: the world with its earlier orders played),
//   then says it is Ready. Orders change nothing on the map; they wait in the Orders resource.
// - 'resolve': once every faction in the game is ready, the orders play out a step at a time (Step
//   commands). Step k plays every faction's k-th order together: each is checked again against
//   the map as it stands (a unit that died or a hex now out of reach skips it), the units arrive,
//   and then every hex where factions meet fights it out (rules.js clash): every unit strikes at
//   once and dies to an attack above its defence; the side left alone takes the hex, and sides that
//   all survive share it, contested. When no faction has an order left, the round ends: the rebels,
//   zombies and spawners act, every faction's economy runs, and a new round's planning begins.
//
// Orders, Ready and Step are plain commands, so the seed and the command list are the whole game.

import { FACTIONS } from './constants.js';
import { CommandError } from './errors.js';
import { checkMove, checkBuy, checkUpgrade, moveUnit, buy, upgrade, arrive, settle, spawnersAct } from './rules.js';
import { beginFaction, rebelsAct } from './economy.js';
import { zombiesAct } from './zombies.js';
import { nextCommand } from './ai.js';
import { applyCommand, inGame } from './world.js';
import * as territory from './territory.js';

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
  const view = world.clone();
  for (const order of ordersOf(world, side)) {
    try {
      applyCommand(view, order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return view;
}

/** `side` gives the order `order` (a Move, Buy or Upgrade), if the rules allow it in its plan. */
export function giveOrder(world, side, order) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  if (isReady(world, side)) throw new CommandError('Ready');
  if (!ORDER_TYPES.includes(order?.type)) throw new CommandError('NoSuchCommand');
  const mine = { ...order, side };
  applyCommand(projection(world, side), mine);
  world.resource('Orders')[side].push(mine);
  return [{ type: 'Ordered', side, order: mine }];
}

/** `side` has given all its orders. When every faction in the game has, they start playing out. */
export function markReady(world, side) {
  if (!planning(world)) throw new CommandError('NotPlanning');
  const turn = world.resource('Turn');
  if (!turn.ready.includes(side)) turn.ready.push(side);
  const events = [{ type: 'Ready', side }];
  if (factionsPlaying(world).every((f) => turn.ready.includes(f))) {
    turn.phase = 'resolve';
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

/** Plays the next step of the round's orders, or ends the round when none is left. */
export function step(world) {
  if (planning(world)) throw new CommandError('NotResolving');
  const turn = world.resource('Turn');
  const k = turn.step;
  const orders = world.resource('Orders').map((list) => list[k]).filter(Boolean);
  if (orders.length === 0) return endRound(world);
  turn.step += 1;
  const events = [{ type: 'Step', step: k }];
  // Every order is checked against the map as the step begins, then they all happen.
  const valid = orders.filter((order) => {
    const ok = allowed(world, order);
    if (!ok) events.push({ type: 'OrderSkipped', side: order.side, order });
    return ok;
  });
  const arrivals = [];
  for (const order of valid) {
    try {
      events.push(...perform(world, order, arrivals));
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      events.push({ type: 'OrderSkipped', side: order.side, order });
    }
  }
  // Then every hex where factions meet, or a faction stands on land not its own, is settled.
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** Whether `order` may be carried out on the map as it stands. */
function allowed(world, order) {
  try {
    if (order.type === 'Move') {
      if (world.get(order.unit, 'Side')?.side !== order.side) return false;
      checkMove(world, order.unit, order.to);
    } else if (order.type === 'Buy') checkBuy(world, order.side, order.from, order.tier, order.at);
    else checkUpgrade(world, order.side, order.unit, order.stat, order.resist ?? null);
    return true;
  } catch (e) {
    if (e instanceof CommandError) return false;
    throw e;
  }
}

/**
 * Carries out `order`. A unit going onto a hex it would take, or where another faction stands,
 * only arrives there (its hex is noted in `arrivals`): the hex is settled once every order of the
 * step has been carried out, so no faction's order comes first.
 */
function perform(world, order, arrivals) {
  if (order.type === 'Upgrade') return upgrade(world, order.unit, order.stat, order.resist ?? null, order.side);
  if (order.type === 'Buy') {
    const events = buy(world, order.from, order.tier, order.at, order.side, true);
    arrivals.push(order.at);
    return events;
  }
  const plan = checkMove(world, order.unit, order.to);
  if (plan.kind === 'conquer' || plan.kind === 'contest') {
    arrive(world, order.unit, order.to);
    arrivals.push(order.to);
    return [{ type: 'Moved', unit: order.unit, to: order.to }];
  }
  return moveUnit(world, order.unit, order.to);
}

/** The hexes to settle: where units of two factions stand, or a faction's unit on land it does not hold. */
function unsettled(world) {
  const found = new Map();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (side >= FACTIONS) continue;
    const h = world.get(id, 'HexPos').hex;
    const k = `${h.q},${h.r}`;
    const seen = found.get(k);
    if (seen) seen.sides.add(side);
    else found.set(k, { h, sides: new Set([side]) });
  }
  return [...found.values()]
    .filter(({ h, sides }) => sides.size > 1 || (territory.isLand(world, h) && territory.ownerAt(world, h) !== [...sides][0]))
    .map(({ h }) => h)
    .sort((a, b) => a.r - b.r || a.q - b.q);
}

/** The round is over: the rebels, zombies and spawners act, every faction's economy runs, and a new round's planning starts. */
function endRound(world) {
  const round = world.resource('Turn').round;
  const events = [{ type: 'RoundEnded', round }];
  events.push(...rebelsAct(world));
  events.push(...zombiesAct(world));
  events.push(...spawnersAct(world));
  for (const f of factionsPlaying(world)) events.push(...beginFaction(world, f));
  world.setResource('Turn', planningTurn(round + 1));
  world.setResource('Orders', noOrders());
  return events;
}

/**
 * The orders the AI gives `side` this round: what nextCommand picks, one after the other, on the
 * side's own plan (projection), until it has nothing worth doing.
 */
export function aiOrders(world, side) {
  const view = projection(world, side);
  const orders = [];
  for (let i = 0; i < 64; i++) {
    const cmd = nextCommand(view, side);
    if (!cmd || !ORDER_TYPES.includes(cmd.type)) break;
    const order = { ...cmd, side };
    try {
      applyCommand(view, order);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      break;
    }
    orders.push(order);
  }
  return orders;
}
