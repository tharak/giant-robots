// A round, phase by phase (the Turn resource's `phase`):
//
//   1. income   every faction's hexes make minerals and its units collect them (economy.js).
//   2. upkeep   every faction's minerals become energy for its units (energy.js), and those may act again. Then every robot rolls its
//               initiative (initiative.js).
//   3. turns    the units take their turns one at a time, by initiative, whatever their side. In its turn a robot may walk, putting on the parts it stops on (loot.js),
//               then strike; that ends its turn, and so does having nothing left to do. A mothership sends robots of its
//               pool out in its turn. What one does takes effect at once: the next one finds the map as it left it.
//   4. end      the leaks run on (combat.js), a scavenger may come, robots that lie still are taken (salvage.js), and
//               the robots that did not strike hide, or are noticed (vision.js).
//
// A game starts with the turns of round 1, its first income and upkeep already run.
//
// The Turn resource is { round, phase, at, now }: `at` is the place in the order of the next to act, `now` the unit whose turn it is, or
// null: { unit, side, strikes }, `strikes` whether it may strike. A faction's unit waits for its commands: Move, Strike, Deploy, and
// Pass to end the turn (command). Everything else is played by Step commands (step), the turns of the
// parasites and the scavengers too, so the seed and the command list are the whole game.

import { sameHex } from '../core/hex.js';
import { FACTIONS, SCAVENGERS, ZOMBIES } from './constants.js';
import { CommandError } from './errors.js';
import { checkMove, checkDeploy, mayComeOut, canPower, powerNeeded, deploySpots, canStep, comeOut, arrive, takeStep, canMoveAtAll, moveReach, snapshot, standing, unitSnapshot, removeUnit } from './rules.js';
import { openEnded, maneuver } from '../combat/percentile.js';
import * as territory from './territory.js';
import { incomePhase, upkeepPhase } from './economy.js';
import { beginTurn, strike, targetsOf, aimOf, guard, endFighting } from './combat.js';
import { hides, stealth, notice } from './vision.js';
import { zombieActs } from './zombies.js';
import { scavengerActs, scavengerComes } from './scavengers.js';
import { salvage } from './salvage.js';
import { pickUp } from './loot.js';
import { rollInitiative, robotKey } from './initiative.js';
import { reserves, afoot } from './roster.js';
import { nextCommand } from './ai.js';
import { fit } from '../combat/hangar.js';
import { inGame } from './world.js';

/** A fresh round: no one has had their turn. */
export const newRound = (round) => ({ round, phase: 'turns', at: 0, now: null });

/** The unit whose turn it is, { unit, side, strikes }, or null. */
export const turnNow = (world) => world.resource('Turn').now;

/** Whether the unit `id` has had its turn this round. */
export function turnDone(world, id) {
  const { phase, at, now } = world.resource('Turn');
  if (phase !== 'turns') return true;
  const place = world.resource('Initiative')?.order.indexOf(robotKey(world, id)) ?? -1;
  return now?.unit !== id && place < at;
}

/** The factions still in the game, in side order. */
export function factionsPlaying(world) {
  const out = [];
  for (let f = 0; f < FACTIONS; f++) if (inGame(world, f)) out.push(f);
  return out;
}

// ---------------------------------------------------------------- What a side knows, and what a unit can do

/** What taking units off the map does not change, which `known` need not copy. */
const STAYS = ['EventLog', 'TileIndex', 'TileTerrain', 'Initiative'];

/**
 * `world` as `side` knows it: the units hidden from it (vision.js hides) are not on it. The same world when none is hidden, else a
 * copy. Where a unit may go is asked of this one, so that nothing hidden is given away; one in the way is found by walking into it.
 */
export function known(world, side) {
  const units = snapshot(world);
  const hidden = units.filter((u) => hides(world, side, u, units));
  if (!hidden.length) return world;
  const view = world.clone(STAYS);
  for (const u of hidden) removeUnit(view, u.entity);
  return view;
}

/** Whether the mothership `id` can send a robot of its side's pool out. */
function canSendOut(world, id) {
  const { side, hex } = unitSnapshot(world, id);
  const view = known(world, side);
  return [...reserves(world, side), ...afoot(world, side)].some((r) => {
    try {
      return deploySpots(view, side, hex, mayComeOut(world, side, hex, r.id)).length > 0;
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      return false;
    }
  });
}

/** The news that the mothership `u`, passed over, has too few minerals to power one robot more, if that is why. */
function unpowered(world, { entity: unit, side, hex }) {
  const fits = reserves(world, side).filter((r) => fit(r.spec.pilot));
  if (!fits.length || fits.some((r) => canPower(world, side, hex, r))) return [];
  return [{ type: 'Unpowered', unit, side, needs: Math.min(...fits.map((r) => powerNeeded(world, side, r))) }];
}

/** The enemies the unit whose turn it is could strike, as snapshots; from the hex `from`, by default where it stands. */
export function strikable(world, from) {
  const { now } = world.resource('Turn');
  const u = now?.strikes ? unitSnapshot(world, now.unit) : null;
  return u?.armed ? targetsOf(world, u, standing(world), from ?? u.hex) : [];
}

/** Whether the unit whose turn it is, a faction's, has anything left to do. */
function hasMore(world) {
  const { unit, side } = world.resource('Turn').now;
  if (world.has(unit, 'Base')) return canSendOut(world, unit);
  if (strikable(world).length) return true;
  const u = unitSnapshot(world, unit);
  return !u.acted && canMoveAtAll(u) && moveReach(known(world, side), u).size > 0;
}

// ---------------------------------------------------------------- The commands of a turn

/** Carries out `cmd`, a Move, Strike, Deploy or Pass of `cmd.side` for its unit whose turn it is. Throws a CommandError when the rules refuse it. Returns the events. */
export function command(world, cmd) {
  const turn = world.resource('Turn');
  const { now } = turn;
  if (!now || now.side !== cmd.side) throw new CommandError('NotYourTurn');
  const events = carryTurn(world, now, cmd);
  if (cmd.type === 'Strike' || cmd.type === 'Pass' || !hasMore(world)) endTurn(world, cmd.type === 'Strike');
  return events;
}

function carryTurn(world, now, cmd) {
  if (cmd.type === 'Pass') return [];
  if (cmd.type === 'Deploy') {
    if (!world.has(now.unit, 'Base') || !cmd.from || !sameHex(world.get(now.unit, 'HexPos').hex, cmd.from)) throw new CommandError('NotItsTurn');
    return carryOut(world, cmd);
  }
  if (cmd.unit !== now.unit) throw new CommandError('NotItsTurn');
  if (cmd.type === 'Move') return carryOut(world, cmd);
  if (cmd.type !== 'Strike') throw new CommandError('NoSuchCommand');
  if (!now.strikes) throw new CommandError('MustDefend');
  if (!strikable(world).some((t) => t.entity === cmd.target)) throw new CommandError('NoTarget');
  return strike(world, now.unit, cmd.target);
}

/** The turn under way ends. One that did not strike parries with all it has until its next. */
function endTurn(world, struck) {
  const turn = world.resource('Turn');
  if (!struck && turn.now.strikes) guard(world, turn.now.unit);
  turn.now = null;
}

/** Carries out a Move or a Deploy ({ type, side, ... }) at once, whoever's turn it is. Throws a CommandError when the rules refuse it. Returns the events. */
export function carryOut(world, cmd) {
  const event = cmd.type === 'Deploy' ? sendOut(world, cmd) : walk(world, cmd);
  const walked = event.type === 'Deployed' ? [event.hex] : event.path;
  // Where it stops it puts on what it has room for of the wrecks there.
  return [event, ...(walked.length ? pickUp(world, event.unit) : []), ...walked.flatMap((h) => takeStep(world, cmd.side, h))];
}

/** A robot of the pool comes out of the mothership. Returns the event. */
function sendOut(world, { side, from, at, recruit }) {
  checkDeploy(known(world, side), side, from, at, recruit);
  // Someone it does not know of may stand there.
  const called = checkDeploy(world, side, from, at, recruit);
  const rebuilt = Boolean(called.afoot);
  return { type: 'Deployed', unit: comeOut(world, side, called, from, at), hex: at, side, name: called.spec.called, rebuilt };
}

/**
 * The unit `unit` of `side` walks to `to` (rules.js checkMove), a hex at a time. What is hard takes a roll (combat/skills.js EASE): a
 * sprint, once, as it sets out, or it only runs; a step above or below land, or it stops before it. It stops short of a
 * hidden unit in its way too. Returns the event.
 */
function walk(world, { unit, side, to }) {
  if (!world.has(unit, 'Unit')) throw new CommandError('NoSuchUnit');
  if (world.get(unit, 'Side').side !== side) throw new CommandError('NotYours');
  const { path } = checkMove(known(world, side), unit, to);
  const dice = world.resource('Dice');
  const u = unitSnapshot(world, unit);
  const comesOff = (what) => !u.maneuvers || maneuver(openEnded(dice), u.maneuvers[what]);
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
  // One that got nowhere has spent its move all the same.
  world.get(unit, 'Acted').acted = true;
  return { type: why ? 'Stopped' : 'Moved', why, unit, name: u.name ?? u.unitName, side, from: u.hex, to: walked.at(-1) ?? u.hex, path: walked, hidden: u.hidden };
}

// ---------------------------------------------------------------- What plays by itself

/**
 * Plays the next piece of the round that waits for no one: in the turns, the next unit's turn begins (a faction's then waits for its commands), or a parasite or a
 * scavenger acts; then the phases, one at a time. Returns the events.
 */
export function step(world) {
  const turn = world.resource('Turn');
  switch (turn.phase) {
    case 'turns':
      if (!turn.now) return nextTurn(world);
      if (turn.now.side < FACTIONS) throw new CommandError('Awaited');
      return strikeAlone(world);
    case 'end':
      turn.phase = 'income';
      return endOfRound(world, turn.round);
    case 'income':
      turn.phase = 'upkeep';
      return factionsPlaying(world).flatMap((f) => incomePhase(world, f));
    case 'upkeep': {
      const events = factionsPlaying(world).flatMap((f) => upkeepPhase(world, f));
      events.push({ type: 'RoundEnded', round: turn.round });
      world.setResource('Turn', newRound(turn.round + 1));
      rollInitiative(world);
      return events;
    }
    default:
      throw new CommandError('NoSuchPhase');
  }
}

/** The next unit in the order with anything to do begins its turn. Those with nothing to do are passed over. With none left the turns are over. */
function nextTurn(world) {
  const turn = world.resource('Turn');
  const { order } = world.resource('Initiative') ?? { order: [] };
  const byKey = new Map(world.query('Robot', 'HexPos', 'Unit').map((id) => [robotKey(world, id), id]));
  while (turn.at < order.length) {
    const unit = byKey.get(order[turn.at]);
    turn.at += 1;
    // Gone, a wreck, or still in the mothership.
    if (unit === undefined || world.get(unit, 'Robot').wreck) continue;
    const events = begin(world, unit);
    if (turn.now || events.length) return events;
  }
  turn.phase = 'end';
  return [{ type: 'Phase', phase: 'end' }];
}

/** The unit `unit` begins its turn (Turn `now`), unless it loses it or has nothing to do. Parasites and scavengers walk at once. Returns the events. */
function begin(world, unit) {
  const turn = world.resource('Turn');
  const { events, why } = beginTurn(world, unit);
  if (why === 'stunned' || why === 'off') return events;
  const u = unitSnapshot(world, unit);
  turn.now = { unit, side: u.side, strikes: why === null && u.armed };
  if (u.side < FACTIONS) {
    if (hasMore(world)) return [...events, { type: 'Turn', unit, side: u.side, name: u.name ?? u.unitName, hidden: u.hidden }];
    if (world.has(unit, 'Base')) events.push(...unpowered(world, u));
    endTurn(world, false);
    return events;
  }
  if (u.side === ZOMBIES) events.push(...zombieActs(world, unit));
  else if (u.side === SCAVENGERS) events.push(...scavengerActs(world, unit));
  if (!world.has(unit, 'Unit')) turn.now = null;
  else if (!strikable(world).length) endTurn(world, false);
  // Its strike is a step of its own, so that both can be seen; with nothing seen yet, it follows at once.
  else if (!events.length) return strikeAlone(world);
  return events;
}

/** The unit whose turn it is strikes whom it does the most to, and its turn ends: a parasite's host, or a robot scavengers drive. */
function strikeAlone(world) {
  const { unit } = turnNow(world);
  const target = aimOf(world, unit);
  const events = target === null ? [] : strike(world, unit, target);
  endTurn(world, target !== null);
  return events;
}

function endOfRound(world, round) {
  const events = [...endFighting(world), ...scavengerComes(world), ...salvage(world)];
  // The robots that did not strike roll to hide, and those around them to notice them.
  stealth(world, round);
  return [...events, ...notice(world)];
}

// ---------------------------------------------------------------- The computer

/** What the computer does with the turn under way, a faction's: the command that is worth the most to its side (ai.js), else a strike, else it ends the turn. */
export function aiCommand(world) {
  const { unit, side, strikes } = turnNow(world);
  const best = nextCommand(known(world, side), side, { only: unit });
  if (best) return { ...best, side };
  const target = strikes ? aimOf(world, unit) : null;
  return target === null ? { type: 'Pass', side, unit } : { type: 'Strike', side, unit, target };
}
