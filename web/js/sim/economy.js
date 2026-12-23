// The start of a round for a faction. Each of its hexes makes a mineral, replacing any left on it from
// the last round (a hex with a zombie on it makes none). Its units then collect the minerals
// of the hexes they reach (treasury.js). In the upkeep every core gives the energy its robot used, and each province
// turns minerals into energy for the units its mothership and the relays reach (energy.js). A province
// with none of its owner's units is cut off: no one collects its minerals, and they are gone after the upkeep.

import { compareHex, distance, sameHex } from '../core/hex.js';
import { ZOMBIES } from './constants.js';
import { snapshot, standing } from './rules.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { repair, isHurt, isDamaged, mend, wake, setEnergy } from './robots.js';
import { hasWorking } from '../combat/robots.js';
import { percentile } from '../combat/percentile.js';
import { healReserves, hasRoom } from './roster.js';
import { drain, feed, lasts, PER_MINERAL } from './energy.js';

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
  return snapshot(world).some((u) => u.side === ZOMBIES && !u.wreck && sameHex(u.hex, h));
}

/** Each hex `faction` owns makes its coins (territory.tileIncome); one with a zombie on it makes none. */
function makeCoins(world, faction) {
  for (const id of world.resource('TileIndex').values()) {
    if (world.get(id, 'Owner').owner !== faction) continue;
    const h = world.get(id, 'HexPos').hex;
    treasury.setHexCoins(world, h, zombieOn(world, h) ? 0 : territory.tileIncome(world, h));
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
 * damaged ones repaired a step (mending).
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
  events.push(...mending(world, faction));
  return events;
}

/**
 * The repairs of `faction`, each a step (robots.js mend: some of the hull, and every damaged part a step better), by whoever had a quiet round, neither
 * striking nor struck at:
 *
 * - a mothership mends itself, and with its repair arm every unit beside it, for REPAIR_ENERGY each, made of its province's
 *   minerals. Whoever stands there with nothing to mend has its pilot heal a turn.
 * - a robot with a repair arm mends the worst damaged unit beside it, for REPAIR_ENERGY out of its core. It never spends its last.
 *
 * Then the pilots of the wrecks heal, and get back into those mended enough (robots.js wake), if the map has room for another robot of theirs and no one stands on them; so do those in the pool. Returns the events.
 */
function mending(world, faction) {
  const events = [];
  const round = world.resource('Turn')?.round ?? 0;
  const quiet = (u) => u.robot.fought !== round && u.robot.struck !== round;
  const step = (t, share) => {
    mend(world, t.entity, share);
    events.push({ type: 'Repaired', unit: t.entity, hex: t.hex, side: faction, name: t.name ?? t.unitName, whole: !isDamaged(t.robot), wreck: t.wreck });
  };
  const units = snapshot(world).filter((u) => u.side === faction).sort((a, b) => compareHex(a.hex, b.hex));
  for (const b of units.filter((u) => u.tier === UnitType.BASE && quiet(u))) {
    const works = hasWorking(b.robot, 'repair');
    for (const t of units) {
      if (t !== b && !(works && distance(t.hex, b.hex) <= REPAIR_RANGE)) continue;
      const province = territory.provinceOf(world, b.hex);
      if (isDamaged(t.robot)) {
        if (!province || treasury.treasuryOf(world, province) < REPAIR_ENERGY / PER_MINERAL) continue;
        treasury.spend(world, province, REPAIR_ENERGY / PER_MINERAL, b.hex);
        step(t, BASE_MENDS);
      }
      if (!isDamaged(t.robot) && !t.robot.wreck && isHurt(t.robot)) repair(world, t.entity);
    }
  }
  for (const u of units) {
    const { mends } = world.get(u.entity, 'Energy');
    const r = world.get(u.entity, 'Robot');
    if (!mends || u.off || !quiet(u) || r.energy <= REPAIR_ENERGY) continue;
    const left = (t) => percentile.health(world.get(t.entity, 'Robot')).left / t.maxHull;
    const [t] = units.filter((o) => o !== u && distance(o.hex, u.hex) <= 1 && isDamaged(world.get(o.entity, 'Robot'))).sort((a, b) => left(a) - left(b));
    if (!t) continue;
    setEnergy(world, u.entity, r.energy - REPAIR_ENERGY);
    step({ ...t, robot: world.get(t.entity, 'Robot') }, mends);
  }
  for (const u of units) if (u.wreck && wake(world, u.entity, hasRoom(world, faction) && !standing(world).some((o) => sameHex(o.hex, u.hex)))) events.push({ type: 'Woke', unit: u.entity, hex: u.hex, side: faction, name: u.name });
  healReserves(world, faction);
  return events;
}
/** How far from a mothership it repairs, in hexes. */
export const REPAIR_RANGE = 1;
/** The share of a hull a mothership gives back a round, and the energy each step of repair takes. */
export const BASE_MENDS = 0.25;
export const REPAIR_ENERGY = 4;
