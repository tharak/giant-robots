// The start of a round for a faction. Each of its hexes makes a mineral, replacing any left on it from
// the last round (a hex with a zombie on it makes none, nor does a contested one). Its units then collect the minerals
// of the hexes they reach (treasury.js). In the upkeep every core gives the energy its robot used, and each province
// turns minerals into energy for the units its mothership and the relays reach (energy.js). A province
// with none of its owner's units is cut off: no one collects its minerals, and they are gone after the upkeep.

import { distance, sameHex } from '../core/hex.js';
import { ZOMBIES } from './constants.js';
import { isContested, snapshot } from './rules.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { repair, isHurt } from './robots.js';
import { healReserves } from './roster.js';
import { drain, feed, lasts } from './energy.js';

/**
 * The coins a province earns each turn: what each of its tiles a unit collects makes (one, none in
 * a nebula: territory.tileIncome), with no zombie on them. A province
 * with none of its owner's units collects nothing.
 */
export function provinceIncome(world, province) {
  if (!treasury.isAlive(world, province)) return 0;
  return treasury.collectedTiles(world, province).filter((t) => !zombieOn(world, t)).reduce((sum, t) => sum + territory.tileIncome(world, t), 0);
}

/** Whether a zombie stands on `h`: its hex makes no coin. */
function zombieOn(world, h) {
  return snapshot(world).some((u) => u.side === ZOMBIES && sameHex(u.hex, h));
}

/** Each hex `faction` owns makes its coins (territory.tileIncome); one with a zombie on it makes none, nor does a contested one. */
function makeCoins(world, faction) {
  for (const id of world.resource('TileIndex').values()) {
    if (world.get(id, 'Owner').owner !== faction) continue;
    const h = world.get(id, 'HexPos').hex;
    treasury.setHexCoins(world, h, zombieOn(world, h) || isContested(world, h) ? 0 : territory.tileIncome(world, h));
  }
}

/** The start of a round for `faction`: its income phase, then its upkeep phase. */
export function beginFaction(world, faction) {
  return [...incomePhase(world, faction), ...upkeepPhase(world, faction)];
}

/** The income phase of `faction`: each hex it holds makes its mineral, and each province's units collect those of the hexes they reach. */
export function incomePhase(world, faction) {
  const events = [];
  makeCoins(world, faction);
  for (const province of territory.provinces(world, faction)) {
    if (!treasury.isAlive(world, province)) continue;
    events.push({ type: 'Income', faction, coins: treasury.collect(world, province) });
  }
  return events;
}

/**
 * The upkeep phase of `faction`: its cores give the energy their robots used, and each province fills them again from its
 * minerals, as far as energy reaches (energy.js); minerals no unit collected are gone; and its units may act again, the
 * robots at its motherships repaired (serviced).
 */
export function upkeepPhase(world, faction) {
  const wasOff = new Set(snapshot(world).filter((u) => u.off).map((u) => u.entity));
  drain(world, faction);
  for (const province of territory.provinces(world, faction)) feed(world, province);
  const events = [];
  for (const u of snapshot(world)) {
    if (u.side !== faction || u.uses === 0) continue;
    const left = lasts(u.energy, u.uses);
    if (u.off !== wasOff.has(u.entity) || (left === 1 && u.energy + u.uses <= u.store)) events.push({ type: 'Energy', unit: u.entity, hex: u.hex, side: faction, name: u.name ?? u.unitName, left, back: wasOff.has(u.entity) && !u.off });
  }

  // The coins no unit collected are gone, so the hexes are empty while the units move.
  for (const id of world.resource('TileIndex').values()) {
    if (world.get(id, 'Owner').owner === faction) treasury.setHexCoins(world, world.get(id, 'HexPos').hex, 0);
  }

  for (const u of snapshot(world)) if (u.side === faction) world.get(u.entity, 'Acted').acted = false;
  events.push(...serviced(world, faction));
  return events;
}

/**
 * The round at the base for `faction`: its robots standing beside one of its motherships, and the mothership and its
 * towers themselves, are whole again if no one fought them this round, and their pilots heal a turn; so do the pilots back
 * in its pool. Returns the events.
 */
function serviced(world, faction) {
  const events = [];
  const round = world.resource('Turn')?.round ?? 0;
  const units = snapshot(world).filter((u) => u.side === faction);
  const bases = units.filter((u) => u.tier === UnitType.BASE);
  for (const u of units) {
    if (u.robot.fought === round || !isHurt(u.robot)) continue;
    if (u.canMove.length > 0 && !bases.some((b) => distance(b.hex, u.hex) <= REPAIR_RANGE)) continue;
    repair(world, u.entity);
    events.push({ type: 'Repaired', unit: u.entity, hex: u.hex, side: faction, name: u.name ?? u.unitName });
  }
  healReserves(world, faction);
  return events;
}
/** How far from a mothership a robot is repaired and its pilot healed. */
export const REPAIR_RANGE = 1;
