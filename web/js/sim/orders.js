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
import { checkMove, checkBuy, checkUpgrade, moveUnit, buy, upgrade, walk, walkAsFar, settle, takePassed, tickAt, spawnersAct, snapshot, removeUnit, guardSwap } from './rules.js';
import { hasPerk } from './perks.js';
import { distance } from '../core/hex.js';
import { incomePhase, upkeepPhase, rebelsAct } from './economy.js';
import { attackPhase, damagePhase } from './combat.js';
import { refreshSight, sightOf, seenFrom, spotterSight } from './vision.js';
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
/**
 * The faction `side`'s plan as it gives its next order: its projection, its paths keeping clear of
 * the moves it has already ordered (rules.js moveReach). The screen shows a player this.
 */
export function planView(world, side, orders = ordersOf(world, side), given = ordersOf(world, side)) {
  const view = projection(world, side, given);
  view.setResource('PlanAround', { side, orders });
  return view;
}

export function projection(world, side, orders = ordersOf(world, side)) {
  // The faction plans on what it can see: the units the fog hides are taken off first, so its
  // orders play out on its plan as it would expect, and the plan gives nothing hidden away.
  const view = fogged(world.clone(), side, scoutSight(world, side, orders));
  for (const order of playOrder(orders)) {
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
function planOrder(view, order, earlier = []) {
  const before = view.nextId;
  // A walk keeps its path: if the rules refuse it when it plays out (it meets what the fog hid),
  // the unit goes along it as far as it can and stops (walkAsFar).
  if (order.type === 'Move') {
    const plan = checkMove(view, unitFor(view, order), order.to);
    order = { ...order, from: plan.u.hex, path: plan.path, jump: plan.jump };
    // A Nimble unit's move never collides with its faction's (collide).
    if (hasPerk(view, plan.u.entity, 'nimble')) order.nimble = true;
    // Its unit would meet one of its faction's on the way: it will be held back.
    if (earlier.some((e) => collide(e, order))) order = { ...order, crosses: true };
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
  const mine = planOrder(planView(world, side), { ...order, side }, ordersOf(world, side));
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

const sameKey = (a, b) => a.q === b.q && a.r === b.r;

/**
 * Whether the units of two moves of one faction would collide: be on the same hex at the same tick,
 * or swap hexes between two ticks. Following an ally into the hex it has just left is no collision.
 */
export function collide(a, b) {
  if (a.type !== 'Move' || b.type !== 'Move' || !a.from || !b.from || a.unit === b.unit) return false;
  if (a.nimble || b.nimble) return false;
  const ticks = Math.max(a.crosses ? 0 : a.path?.length ?? 0, b.crosses ? 0 : b.path?.length ?? 0);
  for (let t = 1; t <= ticks; t++) {
    if (sameKey(tickAt(a, t), tickAt(b, t))) return true;
    if (sameKey(tickAt(a, t - 1), tickAt(b, t)) && sameKey(tickAt(b, t - 1), tickAt(a, t))) return true;
  }
  return false;
}

/**
 * The order a faction's orders play out in, one after the other: as given, except that a move goes
 * after one whose unit must first leave a hex it enters, and before one whose unit settles on a hex
 * it passes through, so moves that never meet in time (collide) never meet when they play out. A
 * move that starts with a jump, a buy and an upgrade keep their place after the orders given before
 * them: what they may do can rest on the hexes those take. A move waits for a buy or an upgrade
 * given before it only when it is of that unit, or walks onto the hex it is bought on.
 */
export function playOrder(orders) {
  const n = orders.length;
  const moving = (o) => o.type === 'Move' && o.from && !o.crosses && o.path?.length;
  const before = Array.from({ length: n }, () => new Set()); // i -> the orders that must go before it
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [x, y] = [orders[i], orders[j]];
      const enters = (m, h) => m.path.some((e) => sameKey(e, h));
      // A move given after a buy or an upgrade waits for it only when it moves that unit, or walks
      // onto the hex the bought unit stands on; anything else keeps its place after what came first.
      if (!moving(x) && moving(y)) {
        const unit = x.type === 'Buy' ? x.makes : x.unit;
        if (y.unit === unit || (x.type === 'Buy' && enters(y, x.at))) before[j].add(i);
        continue;
      }
      if (!moving(x) || !moving(y)) {
        before[j].add(i);
        continue;
      }
      const passes = (m, h) => m.path.slice(0, -1).some((e) => sameKey(e, h));
      // y jumps: its province may be what x makes it (x takes hexes on its way, and may join two
      // provinces), so x goes first, as it was given.
      const needs = y.jump;
      // y must leave its hex before x enters it, or pass x's end before x settles there: y first.
      if (!needs && (enters(x, y.from) || passes(y, x.path.at(-1)))) before[i].add(j);
      else if (needs || enters(y, x.from) || passes(x, y.path.at(-1))) before[j].add(i);
      // Moves that never meet keep the order they were given in, unless another needs them moved.
    }
  }
  const out = [];
  const done = new Set();
  while (out.length < n) {
    let next = -1;
    for (let i = 0; i < n && next < 0; i++) if (!done.has(i) && [...before[i]].every((k) => done.has(k))) next = i;
    // Moves that wait on each other in a ring: the first given goes first.
    if (next < 0) next = [...Array(n).keys()].find((i) => !done.has(i));
    done.add(next);
    out.push(orders[next]);
  }
  return out;
}

/**
 * When the move `order` would collide with one of its faction's given before it (`crosses`), its
 * unit is held back: it does not move this round. Returns the events, or null when it is not held
 * back.
 */
function holdBack(world, order) {
  if (!order.crosses || !world.has(order.unit, 'Acted')) return null;
  world.get(order.unit, 'Acted').acted = true;
  return [{ type: 'HeldBack', unit: order.unit, side: order.side, hex: world.get(order.unit, 'HexPos').hex }];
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
    // Each faction's moves play out in an order where its units never meet (playOrder).
    const all = world.resource('Orders');
    for (let f = 0; f < all.length; f++) all[f] = playOrder(all[f] ?? []);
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
  // A Spotter shows what it sees as it goes.
  spotterSight(world);
  return events;
}

/** Whether `order` may be carried out on the map as it stands. */
function allowed(world, order, rethrow = false) {
  try {
    if (order.type === 'Move') {
      if (!world.has(order.unit, 'Unit')) throw new CommandError('NoSuchUnit');
      if (world.get(order.unit, 'Side').side !== order.side) throw new CommandError('NotYours');
      checkMove(world, order.unit, order.to);
    } else if (order.type === 'Buy') checkBuy(world, order.side, order.from, order.tier, order.at, order.recruit ?? null);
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
    const events = buy(world, order.from, order.tier, order.at, order.side, true, order.recruit ?? null);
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
  // It takes the path it was given (kept clear of its faction's other moves), else the rules' own.
  const [path, jump] = order.path?.length ? [order.path, Boolean(order.jump)] : [plan.path, plan.jump];
  const at = walk(world, order.unit, path, jump);
  const jumped = jump ? [{ type: 'Jumped', unit: order.unit, from, to: path[0] }] : [];
  return [...jumped, { type: 'Moved', unit: order.unit, from, to: at, path, jump }, ...guardSwap(world, order.unit, from)];
}

/**
 * The orders the AI gives `side` this round: what nextCommand picks, one after the other, on the
 * side's own plan (projection), until it has nothing worth doing.
 */
export function aiOrders(world, side) {
  const orders = [];
  let view = planView(world, side, orders);
  for (let i = 0; i < 64; i++) {
    const cmd = nextCommand(view, side);
    if (!cmd || !ORDER_TYPES.includes(cmd.type)) break;
    try {
      // An order that would be held back (its path crosses an earlier one) is not given: its unit
      // stays where it is, and is done for the round in the plan.
      const order = planOrder(view, { ...cmd, side }, orders);
      // Its later moves keep clear of this one (planView).
      if (!order.crosses) orders.push(order);
      // A walk stopped short in the plan by one of the side's units that has not moved yet goes on
      // when the orders play out (playOrder): the plan is made again in that order.
      // So is a plan whose orders play out in another order than they were given.
      const all = [...ordersOf(world, side), ...orders];
      const now = order.type === 'Move' && view.has(order.unit, 'HexPos') ? view.get(order.unit, 'HexPos').hex : null;
      const short = now && !order.crosses && (now.q !== order.to.q || now.r !== order.to.r);
      if (short || playOrder(all).some((o, k) => o !== all[k])) view = planView(world, side, orders, all);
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
export function fogged(view, side, extra = null) {
  const seen = sightOf(view, [side]);
  for (const k of extra ?? []) seen.add(k);
  const units = snapshot(view);
  const mine = units.filter((u) => u.side === side);
  for (const u of units) {
    if (u.side === side) continue;
    // A Cloaked unit is seen only from beside it (perks.js).
    const cloaked = hasPerk(view, u.entity, 'cloak') && !mine.some((m) => distance(m.hex, u.hex) <= 1);
    if (cloaked || !seen.has(`${u.hex.q},${u.hex.r}`)) removeUnit(view, u.entity);
  }
  return view;
}

/**
 * What `side`'s Scouts see while it plans (perks.js): round the hex each is ordered to, as it would
 * see from there. As keys.
 */
export function scoutSight(world, side, orders = ordersOf(world, side)) {
  const out = new Set();
  for (const o of orders) {
    if (o.type !== 'Move' || !o.to || !world.has(o.unit, 'HexPos') || !hasPerk(world, o.unit, 'scout')) continue;
    for (const k of seenFrom(world, o.unit, o.to)) out.add(k);
  }
  return out;
}
