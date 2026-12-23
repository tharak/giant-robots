// Robots that lie still, and who takes them. One is off, its core dry (energy.js), or a wreck: put out by the hull or by
// what befell its pilot (combat.js), it lies on its hex, holds nothing and no one shoots at it. Others walk over it and stand on it (rules.js standing):
// they are beside it there too. A reactor's blast leaves none.
//
// A wreck no one mends for WRECK_LASTS rounds (robots.js) falls apart, and leaves its hex. At the end of a round, whoever stands beside one that no working unit of its own side stands beside takes it:
//
// - A faction's robot takes it as it is, a wreck to repair, one that is off to bring energy to. A pilot of its side with no robot
//   gets in, or a new one of level 1. The hex under it becomes its side's.
// - A scavenger (scavengers.js) gets into one that is off, and drives it from then on. A wreck it carries off for parts.
//
// A side with as many robots as the map allows (roster.js hasRoom) takes none, wrecks neither.
//
// Of two sides beside it, the one with more units has it; as many of each, and chance decides. A robot put out this round is
// left where it is for one round, so its side can come for it. Its pilot goes home, with no robot, and may get one its side takes.

import { compareHex, distance } from '../core/hex.js';
import { FACTIONS, SCAVENGERS, ZOMBIES } from './constants.js';
import { snapshot, setSide, removeUnit, isPacifist, killWorth, takeStep } from './rules.js';
import { board, setEnergy, fallsApart } from './robots.js';
import { lose, enlist, newPilot, hasRoom } from './roster.js';
import { UnitType } from './tier.js';
import * as relations from './relations.js';

/** Whether `u` (a snapshot) lies still, there to be taken: a robot of a pilot, off or a wreck. */
export const lies = (u) => u.off && u.tier === UnitType.ROBOT;

/** Whether a working unit of its own side stands beside `t`, among `units`. */
export const guarded = (t, units) => units.some((u) => u.side === t.side && !u.off && distance(u.hex, t.hex) <= 1);

/** The units beside `t` that could take it. */
const takers = (world, t, units) => units.filter((u) => u.side !== t.side && u.side !== ZOMBIES && !u.off && distance(u.hex, t.hex) <= 1
  && (u.tier === UnitType.ROBOT || u.tier === UnitType.SCAVENGER) && (u.side >= FACTIONS || hasRoom(world, u.side)) && !(isPacifist(world, u.side) && t.side < FACTIONS));

/** The end of a round: the robots that lie still are taken (see the top of this file). Returns the events. */
export function salvage(world) {
  const round = world.resource('Turn')?.round ?? 0;
  const events = [];
  for (const t of snapshot(world).filter((u) => u.wreck && fallsApart(u.robot, round))) {
    lose(world, t.entity);
    removeUnit(world, t.entity);
    events.push({ type: 'FellApart', unit: t.entity, hex: t.hex, side: t.side, name: t.name });
  }
  for (const t of snapshot(world).filter(lies).sort((a, b) => compareHex(a.hex, b.hex))) {
    if (t.wreck && t.robot.fell === round) continue;
    const units = snapshot(world);
    if (guarded(t, units)) continue;
    const near = takers(world, t, units);
    if (!near.length) continue;
    const of = (side) => near.filter((u) => u.side === side).length;
    const most = Math.max(...near.map((u) => of(u.side)));
    const sides = [...new Set(near.map((u) => u.side))].filter((side) => of(side) === most).sort((a, b) => a - b);
    const side = sides.length === 1 ? sides[0] : sides[world.resource('Rng').range(0, sides.length)];
    events.push(take(world, t, side, near.find((u) => u.side === side)));
    if (side < FACTIONS) events.push(...takeStep(world, side, t.hex));
  }
  return events;
}

/** `side` takes the robot `t`, by its unit `by`. Returns the event. */
function take(world, t, side, by) {
  const event = { hex: t.hex, unit: t.entity, name: t.name, side: t.side, by: side, wreck: t.wreck };
  if (t.side < FACTIONS && side < FACTIONS) relations.penalise(world, t.side, side, killWorth(world, t.entity));
  lose(world, t.entity);
  if (side === SCAVENGERS && (t.wreck || by.tier !== UnitType.SCAVENGER)) {
    removeUnit(world, t.entity);
    return { type: 'Stripped', ...event };
  }
  if (side === SCAVENGERS) removeUnit(world, by.entity);
  const pilot = side === SCAVENGERS ? newPilot(world, side) : enlist(world, t.entity, side);
  setSide(world, t.entity, side);
  world.get(t.entity, 'Robot').tended = world.resource('Turn')?.round ?? 0;
  board(world, t.entity, pilot);
  if (side < FACTIONS && world.get(t.entity, 'Robot').energy === null) setEnergy(world, t.entity, 0);
  return { type: 'Stolen', ...event, called: world.get(t.entity, 'Robot').spec.called };
}
