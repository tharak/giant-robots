// The scavengers: a side of their own (SCAVENGERS), not a faction. They hold no tiles, and each acts in its own turn (round.js).
//
// They come for robots of the factions that lie still (salvage.js lies): while there are more of those than scavengers on
// foot, one more comes at the end of one round of two, on the nearest free land no one holds that is COMES_FROM hexes from the
// robot or more. On foot a scavenger is weak and has no weapon. It walks to the nearest robot that lies still, WALKS hexes a
// round, and takes it if no one guards it. With none left it goes away.
//
// A robot they took walks as far as its moves go, to the next robot that lies still, else to the nearest unit of a faction,
// and then strikes as any robot does. It needs no energy.

import { compareHex, distance, key, neighbors, sameHex } from '../core/hex.js';
import { FACTIONS, SCAVENGERS } from './constants.js';
import { snapshot, standing, unitSnapshot, placeUnit, removeUnit, spawnUnit } from './rules.js';
import { lies } from './salvage.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';

/** How far from the robot it is after a scavenger comes onto the map, and how far it walks a round, in hexes. */
export const COMES_FROM = 4;
export const WALKS = 3;

/** The robots of the factions that lie still. */
const prey = (world) => snapshot(world).filter((u) => u.side < FACTIONS && lies(u));

/** The turn of the unit `id` of theirs, but for its strike. Returns the events. */
export function scavengerActs(world, id) {
  const u = unitSnapshot(world, id);
  const after = prey(world);
  const walks = u.tier === UnitType.SCAVENGER;
  if (walks && !after.length) {
    removeUnit(world, id);
    return [{ type: 'ScavengerLeft', hex: u.hex, side: SCAVENGERS }];
  }
  const goals = after.length ? after : snapshot(world).filter((t) => t.side < FACTIONS);
  const near = after.length || !u.armed ? 1 : u.reach;
  const path = wayTo(world, u.hex, goals.map((t) => t.hex), near).slice(0, walks ? WALKS : u.moveAmount);
  if (!path.length) return [];
  placeUnit(world, id, path.at(-1));
  return [{ type: 'Moved', unit: id, name: u.name ?? u.unitName, side: SCAVENGERS, from: u.hex, to: path.at(-1), path }];
}

/** The end of a round: one more may come (see the top of this file). Returns the events. */
export function scavengerComes(world) {
  const wanted = prey(world);
  const afoot = standing(world).filter((u) => u.tier === UnitType.SCAVENGER).length;
  if (wanted.length <= afoot || world.resource('Rng').range(0, 2) !== 0) return [];
  const h = landing(world, wanted);
  if (!h) return [];
  return [{ type: 'ScavengerCame', unit: spawnUnit(world, SCAVENGERS, h, UnitType.SCAVENGER), hex: h, side: SCAVENGERS }];
}

/** The shortest way over free land from `from` to a hex within `near` of one of `goals`, the first step first; none if it is there, or there is none. */
function wayTo(world, from, goals, near) {
  const there = (h) => goals.some((g) => distance(g, h) <= near);
  if (there(from)) return [];
  const taken = new Set(standing(world).map((u) => key(u.hex)));
  const back = new Map([[key(from), null]]);
  const queue = [from];
  for (const h of queue) {
    if (there(h)) {
      const path = [];
      for (let at = h; !sameHex(at, from); at = back.get(key(at))) path.unshift(at);
      return path;
    }
    for (const n of neighbors(h).sort(compareHex)) {
      if (back.has(key(n)) || taken.has(key(n)) || !territory.isLand(world, n)) continue;
      back.set(key(n), h);
      queue.push(n);
    }
  }
  return [];
}

/** Where a scavenger comes onto the map for one of `prey`, or null. */
function landing(world, prey) {
  const taken = new Set(standing(world).map((u) => key(u.hex)));
  const far = (h) => Math.min(...prey.map((t) => distance(t.hex, h)));
  return [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex)
    .filter((h) => territory.isLand(world, h) && territory.ownerAt(world, h) === null && !taken.has(key(h)) && far(h) >= COMES_FROM)
    .sort((a, b) => far(a) - far(b) || compareHex(a, b))[0] ?? null;
}
