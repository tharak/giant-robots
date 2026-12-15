// The fighting of a round, after every unit has moved (sim/orders.js):
//
// - Attack phase: every faction's unit with an attack shoots once, in the order the units moved
//   (Initiative: the order their moves and buys were carried out), after the units that did not
//   move, which shoot first, in entity order: a unit holding its ground is ready to fire. Each
//   shoots the nearest enemy within its attack range that it has a line of sight to (vision.js:
//   higher ground blocks the shot), preferring one already shot at this phase, so fire gathers. An enemy is any unit of another
//   faction, a rebel or a zombie; nature is never shot at. Nothing is hurt yet: the shots are kept
//   in the Attacks resource.
// - Damage phase: every unit shot at takes the sum of the attacks aimed at it (an attack of a type
//   it is immune to does nothing). It dies when that sum is greater than its defence: its own, or
//   its side's strongest shield over its hex, whichever is more (rules.js shieldOf). The dead are
//   removed together, and then every hex where a faction stands is settled (rules.js settle): a
//   faction alone on it takes it, and sides still sharing it keep it contested.

import { distance } from '../core/hex.js';
import { lineOfSight } from './vision.js';
import { FACTIONS, NATURE } from './constants.js';
import { snapshot, unitSnapshot, shieldOf, removeUnit, settle, zombieFell, isZombie } from './rules.js';
import { unitCost } from './cost.js';
import * as relations from './relations.js';
import * as territory from './territory.js';

/** The order the units shoot in: the units that did not move, by entity, then the ones that did, as they moved. */
function firingOrder(world) {
  const moved = (world.resource('Initiative') ?? []).filter((id) => world.has(id, 'Unit'));
  const seen = new Set(moved);
  const still = world.query('Unit', 'Side', 'Attack').filter((id) => !seen.has(id));
  return [...still, ...new Set(moved)];
}

/** Whether `target` is an enemy `u` shoots at: another faction's unit, a rebel or a zombie. */
const enemyOf = (u, target) => target.side !== u.side && target.side !== NATURE;

/** Every unit with an attack shoots once (see the top of this file). Returns the events. */
export function attackPhase(world) {
  const units = snapshot(world);
  const shot = new Map(); // target entity -> the attackers aimed at it
  const attacks = [];
  const events = [];
  for (const id of firingOrder(world)) {
    const u = unitSnapshot(world, id);
    if (!u || u.side >= FACTIONS || u.attack <= 0) continue;
    const targets = units.filter((t) => enemyOf(u, t) && distance(u.hex, t.hex) <= u.attackRange && lineOfSight(world, u.hex, t.hex));
    if (targets.length === 0) continue;
    targets.sort((a, b) => (shot.has(b.entity) ? 1 : 0) - (shot.has(a.entity) ? 1 : 0) || distance(u.hex, a.hex) - distance(u.hex, b.hex) || a.entity - b.entity);
    const target = targets[0];
    if (!shot.has(target.entity)) shot.set(target.entity, []);
    shot.get(target.entity).push(id);
    attacks.push({ attacker: id, target: target.entity });
    events.push({ type: 'Attacked', unit: id, target: target.entity, from: u.hex, hex: target.hex });
  }
  world.setResource('Attacks', attacks);
  return events;
}

/** The shots of the attack phase land: the units they kill are removed, then hexes are settled. Returns the events. */
export function damagePhase(world) {
  const attacks = world.resource('Attacks') ?? [];
  const byTarget = new Map();
  for (const a of attacks) {
    if (!byTarget.has(a.target)) byTarget.set(a.target, []);
    byTarget.get(a.target).push(a.attacker);
  }
  const events = [];
  const deaths = [];
  for (const [target, attackers] of byTarget) {
    const t = unitSnapshot(world, target);
    if (!t) continue;
    const shooters = attackers.map((id) => unitSnapshot(world, id)).filter(Boolean);
    const damage = shooters.filter((a) => !t.resistances.includes(a.attackType)).reduce((sum, a) => sum + a.attack, 0);
    const defence = shieldOf(world, t, t.hex);
    events.push({ type: 'Damaged', unit: target, hex: t.hex, damage, defence });
    if (damage > defence) deaths.push({ t, killer: shooters[0] });
  }
  for (const { t, killer } of deaths) {
    if (t.side < FACTIONS && killer.side < FACTIONS) relations.penalise(world, t.side, killer.side, unitCost(world, t.entity).price);
    // The dead unit's coins go to the first unit that shot it, if it lives.
    if (!deaths.some((d) => d.t.entity === killer.entity) && world.has(killer.entity, 'Coins')) world.get(killer.entity, 'Coins').coins += t.coins;
    events.push({ type: world.has(t.entity, 'Base') ? 'BaseDestroyed' : 'Defeated', hex: t.hex, coins: t.coins, side: t.side });
    removeUnit(world, t.entity);
    if (isZombie(t)) events.push(...zombieFell(world, t.hex, territory.ownerAt(world, t.hex)));
  }
  world.setResource('Attacks', []);
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** The hexes to settle: where two sides stand, or a faction's unit stands on land it does not hold. */
export function unsettled(world) {
  const found = new Map();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (side >= NATURE) continue;
    const h = world.get(id, 'HexPos').hex;
    const k = `${h.q},${h.r}`;
    const seen = found.get(k);
    if (seen) seen.sides.add(side);
    else found.set(k, { h, sides: new Set([side]) });
  }
  return [...found.values()]
    .filter(({ h, sides }) => sides.size > 1 || ([...sides][0] < FACTIONS && territory.isLand(world, h) && territory.ownerAt(world, h) !== [...sides][0]))
    .map(({ h }) => h)
    .sort((a, b) => a.r - b.r || a.q - b.q);
}
