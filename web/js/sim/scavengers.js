// The scavengers: a side of their own (SCAVENGERS), not a faction. They hold no tiles, give no orders and act once a round,
// after the parasites.
//
// They come for robots of the factions that lie still (salvage.js lies): while there are more of those than scavengers on
// foot, one more comes in one round of two, on the nearest free land no one holds that is COMES_FROM hexes from the
// robot or more. On foot a scavenger is weak and has no weapon. It walks to the nearest robot that lies still, WALKS hexes a
// round, and takes it if no one guards it. With none left it goes away.
//
// A robot they took walks as far as its moves go, to the next robot that lies still, else to the nearest unit of a faction,
// and strikes in the attack phase as any robot does. It needs no energy.

import { compareHex, distance, key, neighbors, sameHex } from '../core/hex.js';
import { FACTIONS, SCAVENGERS } from './constants.js';
import { snapshot, standing, placeUnit, removeUnit, spawnUnit } from './rules.js';
import { lies } from './salvage.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';

/** How far from the robot it is after a scavenger comes onto the map, and how far it walks a round, in hexes. */
export const COMES_FROM = 4;
export const WALKS = 3;

/** The scavengers' turn. Returns the events. */
export function scavengersAct(world) {
  const events = [];
  const prey = () => snapshot(world).filter((u) => u.side < FACTIONS && lies(u));
  const ours = snapshot(world).filter((u) => u.side === SCAVENGERS && !u.off).sort((a, b) => compareHex(a.hex, b.hex));
  for (const u of ours) {
    const after = prey();
    const walks = u.tier === UnitType.SCAVENGER;
    if (walks && !after.length) {
      removeUnit(world, u.entity);
      events.push({ type: 'ScavengerLeft', hex: u.hex, side: SCAVENGERS });
      continue;
    }
    const goals = after.length ? after : snapshot(world).filter((t) => t.side < FACTIONS);
    const near = after.length || !u.armed ? 1 : u.reach;
    const path = wayTo(world, u.hex, goals.map((t) => t.hex), near).slice(0, walks ? WALKS : u.moveAmount);
    if (!path.length) continue;
    placeUnit(world, u.entity, path.at(-1));
    events.push({ type: 'Moved', unit: u.entity, name: u.name ?? u.unitName, side: SCAVENGERS, from: u.hex, to: path.at(-1), path });
  }
  const wanted = prey();
  if (wanted.length > ours.filter((u) => u.tier === UnitType.SCAVENGER && world.has(u.entity, 'Unit')).length && world.resource('Rng').range(0, 2) === 0) {
    const h = landing(world, wanted);
    if (h) {
      const unit = spawnUnit(world, SCAVENGERS, h, UnitType.SCAVENGER);
      events.push({ type: 'ScavengerCame', unit, hex: h, side: SCAVENGERS });
    }
  }
  return events;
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
