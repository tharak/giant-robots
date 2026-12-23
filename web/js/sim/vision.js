// Hiding, and finding what hides. Every hex is in sight; what can be unseen is a robot, by its pilot's stealth. At
// the end of each round (orders.js step):
//
// - Hiding (stealth): a robot that did not strike may hide where its ground gives cover and its pilot is at home in it
//   (map/ground.js `cover`), or anywhere in camouflage. It is a maneuver of its Hiding (combat/percentile.js maneuver).
// - Noticing (notice), after Rolemaster's Awareness maneuvers (docs/rolemaster-sources.md): every robot rolls for each
//   hidden one within AWARE hexes that it has a line of sight to, an open-ended d100 + Observation, free, whatever it did
//   in the round. At SEES its whole side sees the hidden robot for the round to come. At SENSES the pilot knows only that
//   someone is there, and tries to find it: an open-ended d100 + Locate Hidden, past 100.
//
// Between rounds a hidden robot is also found, with no roll, by a unit beside it (hides). It strikes from hiding with the
// surprise bonus (combat/percentile.js SURPRISE), and is seen again.
//
// Terrain stands at levels (below land -1, land 0, above land 1), and a forest as high as what is above land: a hex higher
// than the one a unit stands on blocks its line of sight to what lies beyond, and a unit standing high looks over
// everything lower.

import { line, distance } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import * as territory from './territory.js';
import { openEnded, maneuver, canHide, skillNow, isOff } from '../combat/percentile.js';
import { SEES, SENSES } from '../combat/skills.js';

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
  const l = territory.groundAt(world, h)?.tall ? TERRAIN.ABOVE_LAND : level(world, h);
  return l === null || l <= (level(world, from) ?? 0);
}

/**
 * Whether `t` (a snapshot) hides from `side`: it is hidden (stealth), no pilot of `side` noticed it (notice), and none
 * of `side`'s units among `units` is beside it.
 */
export function hides(world, side, t, units) {
  if (!t.hidden || t.side === side || t.seenBy.includes(side)) return false;
  return !units.some((u) => u.side === side && !u.off && distance(u.hex, t.hex) <= 1);
}

/**
 * The end of a round's fighting: every robot with a pilot (or a parasite's host) that did not strike in `round` and can hide
 * where it stands (percentile.js canHide) rolls to, until it strikes or the next roll fails. Units with no robot, towers and
 * parasites never hide.
 */
export function stealth(world, round) {
  const rng = world.resource('Dice');
  for (const id of world.query('Robot', 'HexPos')) {
    const r = world.get(id, 'Robot');
    const can = (r.spec.crew !== false || r.spec.host) && r.struck !== round && !isOff(r) && canHide(r, territory.groundAt(world, world.get(id, 'HexPos').hex));
    r.hidden = can && maneuver(openEnded(rng), skillNow(r, 'Hiding'));
    r.seenBy = [];
  }
}

/** How far around it a robot notices things, in hexes: as far as a rifle shoots. */
export const AWARE = 8;

/** Every robot with a pilot may notice the hidden ones around it (see the top of this file). Returns the events. */
export function notice(world) {
  const rng = world.resource('Dice');
  const robots = world.query('Robot', 'HexPos', 'Side').map((id) => ({ id, r: world.get(id, 'Robot'), hex: world.get(id, 'HexPos').hex, side: world.get(id, 'Side').side }));
  const hidden = robots.filter((t) => t.r.hidden);
  const events = [];
  for (const u of robots) {
    if (u.r.spec.crew === false || isOff(u.r)) continue;
    const [looks, finds] = [skillNow(u.r, 'Observation'), skillNow(u.r, 'Locate Hidden')];
    let sensed = false;
    for (const t of hidden) {
      if (t.side === u.side || t.r.seenBy.includes(u.side) || distance(u.hex, t.hex) > AWARE || !lineOfSight(world, u.hex, t.hex)) continue;
      const total = openEnded(rng) + looks;
      if (total >= SEES || (total >= SENSES && openEnded(rng) + finds > 100)) {
        t.r.seenBy = [...t.r.seenBy, u.side];
        events.push({ type: 'Noticed', unit: u.id, side: u.side, name: u.r.spec.called, hex: t.hex, what: t.r.spec.called });
      } else if (total >= SENSES) sensed = true;
    }
    if (sensed) events.push({ type: 'Sensed', unit: u.id, side: u.side, name: u.r.spec.called, hex: u.hex });
  }
  return events;
}
