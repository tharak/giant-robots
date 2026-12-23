// Hiding, and finding what hides. Every hex is in sight; what can be unseen is a robot, by its pilot's stealth. At
// the end of each round (orders.js step):
//
// - Hiding (stealth): every robot that did not strike rolls to hide, an open-ended d100 + its Hiding, past 100, with
//   COVER more on or beside the asteroids. One that struck is seen.
// - Noticing (notice), after Rolemaster's Awareness maneuvers (docs/rolemaster-sources.md): every robot rolls for each
//   hidden one within AWARE hexes that it has a line of sight to, an open-ended d100 − HIDDEN_WELL + a skill. At SEES
//   its whole side sees the hidden robot for the round to come; at SENSES the pilot only knows someone is there. The skill is
//   Alertness, which works by itself, whatever the robot does; or Observation, which is looking on purpose and takes
//   time: in full for a robot that neither moved nor struck, less if it did one, and not at all if it did both. The
//   better of the two counts.
//
// Between rounds a hidden robot is also found, with no roll, by a unit that comes within 1 hex of it, and as many more
// as its pilot's Locate Hidden finds, with a line of sight (hides). It strikes from hiding with the surprise bonus
// (combat/percentile.js SURPRISE), and is seen again.
//
// Terrain stands at levels (below land -1, land 0, above land 1): a hex higher than the hex a unit stands on blocks its
// line of sight to what lies beyond, and a unit standing high looks over everything lower.

import { within, line, distance } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import * as territory from './territory.js';
import { openEnded, skillNow, isOff } from '../combat/percentile.js';
import { HIDDEN_WELL, SEES, SENSES } from '../combat/skills.js';

/** The terrain level of `h`, or null off the map. */
const level = (world, h) => territory.terrainAt(world, h);

/**
 * Whether a unit on `from` has a line of sight to `to`: no hex strictly between them stands higher
 * than `from`. The hex `to` itself may be higher: you see the wall, not what is behind it.
 */
export function lineOfSight(world, from, to) {
  return line(from, to).slice(1, -1).every((h) => overlooks(world, from, h));
}

/** Whether a unit on `from` sees, and shoots, over the hex `h`: it stands no higher. */
export function overlooks(world, from, h) {
  const l = level(world, h);
  return l === null || l <= (level(world, from) ?? 0);
}

/**
 * Whether `t` (a snapshot) hides from `side`: it is hidden (stealth), no pilot of `side` noticed it (notice), and none
 * of `side`'s units among `units` is within 1 hex of it and as many more as its pilot's Locate Hidden finds, with a
 * line of sight to it.
 */
export function hides(world, side, t, units) {
  if (!t.hidden || t.side === side || t.seenBy.includes(side)) return false;
  return !units.some((u) => u.side === side && !u.off && distance(u.hex, t.hex) <= 1 + u.finds && lineOfSight(world, u.hex, t.hex));
}

/** What the asteroids add to a roll to hide on or beside them: cover. */
export const COVER = 20;

/** Whether `h` is on or beside the asteroids (above land). */
export const inCover = (world, h) => within(h, 1).some((n) => level(world, n) === TERRAIN.ABOVE_LAND);

/**
 * The end of a round's fighting: every robot with a pilot (or a parasite's host) that did not strike in `round` rolls
 * to hide, until it strikes or the next roll fails. One that struck is seen. Units with no robot, towers and
 * parasites never hide.
 */
export function stealth(world, round) {
  const rng = world.resource('Dice');
  for (const id of world.query('Robot', 'HexPos')) {
    const r = world.get(id, 'Robot');
    const can = (r.spec.crew !== false || r.spec.host) && r.struck !== round && !isOff(r);
    r.hidden = can && openEnded(rng) + skillNow(r, 'Hiding') + (inCover(world, world.get(id, 'HexPos').hex) ? COVER : 0) > 100;
    r.seenBy = [];
  }
}

/** How far around it a robot notices things, in hexes: as far as a rifle shoots. */
export const AWARE = 5;

/** What looking on purpose loses to what else the robot did in the round, or null when it had no time to (section 20.0). */
export const watching = (moved, struck) => (moved && struck ? null : moved ? -20 : struck ? -40 : 0);

/** Every robot with a pilot may notice the hidden ones around it (see the top of this file). Returns the events. */
export function notice(world, round) {
  const rng = world.resource('Dice');
  const robots = world.query('Robot', 'HexPos', 'Side').map((id) => ({ id, r: world.get(id, 'Robot'), hex: world.get(id, 'HexPos').hex, side: world.get(id, 'Side').side }));
  const hidden = robots.filter((t) => t.r.hidden);
  const events = [];
  for (const u of robots) {
    if (u.r.spec.crew === false || isOff(u.r)) continue;
    const look = watching(world.get(u.id, 'Acted').acted, u.r.struck === round);
    const skill = Math.max(skillNow(u.r, 'Alertness'), look === null ? -Infinity : skillNow(u.r, 'Observation') + look);
    let sensed = false;
    for (const t of hidden) {
      if (t.side === u.side || t.r.seenBy.includes(u.side) || distance(u.hex, t.hex) > AWARE || !lineOfSight(world, u.hex, t.hex)) continue;
      const total = openEnded(rng) - HIDDEN_WELL + skill;
      if (total >= SEES) {
        t.r.seenBy = [...t.r.seenBy, u.side];
        events.push({ type: 'Noticed', unit: u.id, side: u.side, name: u.r.spec.called, hex: t.hex, what: t.r.spec.called });
      } else if (total >= SENSES) sensed = true;
    }
    if (sensed) events.push({ type: 'Sensed', unit: u.id, side: u.side, name: u.r.spec.called, hex: u.hex });
  }
  return events;
}
