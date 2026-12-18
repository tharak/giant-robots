// What a unit is worth, worked out from its stats rather than its tier: the price to buy it and
// the upkeep it costs each round.
//
// A unit that moves (a robot) has seven stats, POINTS (melee, ranged, range, armor, HP, move and
// vision), and its free points: points it has not placed yet. Its worth follows the sum, its
// points: BASE_POINTS (each stat at 2) cost 10 minerals and 2 upkeep, and every POINTS_TO_DOUBLE
// points more double the price and triple the upkeep, as Konkr's might table does for each step
// (the ladder's 14, 18, 22 and 26 points cost 10, 20, 40 and 80). Immunities cost extra.
//
// A unit that cannot move (a tower, a base) is priced by its might, the larger of its armor and
// ranged attack, as before: each step of might doubles the price and triples the upkeep, and it
// pays a third of the upkeep and resists zombies for free.
//
// The tier table (tier.js) agrees with this for every unit for sale (see the tests). Buying a free
// point for a unit (rules.js upgrade 'point') charges the difference it makes, never less than
// POINT_FLOOR; placing a point (raise) and taking one off (lower) cost no minerals.

import { unitComponents } from './tier.js';

/** The seven stats a robot's points are spread over, in the order the panel lists them. */
export const POINTS = Object.freeze(['melee', 'ranged', 'range', 'armor', 'hp', 'move', 'vision']);
/** A robot's points at the start: each stat at 2. */
export const BASE_POINTS = POINTS.length * 2;
/** Every this many points beyond BASE_POINTS double the price and triple the upkeep. */
export const POINTS_TO_DOUBLE = 4;
/** The fewest and the most points a stat can hold. */
export const STAT_MIN = Object.freeze({ melee: 1, ranged: 1, range: 1, armor: 1, hp: 1, move: 1, vision: 1 });
export const STAT_MAX = Object.freeze({ melee: 9, ranged: 9, range: 5, armor: 9, hp: 12, move: 4, vision: 6 });
/** The price and upkeep of one immunity to an attack type. */
export const IMMUNITY = Object.freeze({ price: 20, upkeep: 4 });
/** The least a bought point costs, in price and in added upkeep. */
export const POINT_FLOOR = Object.freeze({ price: 10, upkeep: 1 });
/** Defence range (a building's shield) goes up to this, for the sample map's editor. */
export const RANGE_MAX = 3;

/** What the upgrade panel sells for minerals: a free point ('point'), or an immunity ('resist'). */
export const STATS = Object.freeze(['point']);

/** The points of a unit with `stats`: its seven stats and its free points. */
export function pointsOf(stats) {
  return POINTS.reduce((sum, p) => sum + (stats[p] ?? 0), 0) + (stats.free ?? 0);
}

/**
 * The price and upkeep of a unit with `stats` (statsOf): from its points if it moves, from its
 * might if it does not; immunities add to both.
 */
export function costOf(stats) {
  const fixed = (stats.canMove ?? []).length === 0;
  // A unit that cannot move is walled: its immunity to zombies comes free (the tower's does).
  const immunities = (stats.resistances ?? []).filter((r) => !(fixed && r === 'zombie')).length;
  if (fixed) {
    const might = Math.max(stats.ranged ?? 0, stats.armor ?? 0);
    if (might <= 0) return { price: 0, upkeep: 0 };
    const price = 10 * 2 ** (might - 1) + immunities * IMMUNITY.price;
    const upkeep = 2 * 3 ** (might - 1) + immunities * IMMUNITY.upkeep;
    return { price, upkeep: Math.ceil(upkeep / 3) };
  }
  const steps = (pointsOf(stats) - BASE_POINTS) / POINTS_TO_DOUBLE;
  return {
    price: Math.max(1, Math.round(10 * 2 ** steps)) + immunities * IMMUNITY.price,
    upkeep: Math.max(1, Math.round(2 * 3 ** steps)) + immunities * IMMUNITY.upkeep,
  };
}

/** The stats of the unit `id`, read from its components (its perks left out: rules.js unitSnapshot adds them). */
export function statsOf(world, id) {
  const attack = world.get(id, 'Attack');
  const defense = world.get(id, 'Defense');
  const unit = world.get(id, 'Unit');
  const move = world.get(id, 'Move');
  return {
    melee: attack.melee ?? 0,
    ranged: attack.value,
    range: attack.range,
    armor: defense.value,
    hp: world.get(id, 'Health')?.max ?? 1,
    move: move.amount,
    vision: world.get(id, 'Vision')?.range ?? 2,
    free: world.get(id, 'Points')?.free ?? 0,
    defenseRange: defense.range,
    resistances: [...unit.resistances],
    canMove: move.terrains,
  };
}

/** The price and upkeep of the unit `id`, from its stats as they are now. */
export function unitCost(world, id) {
  return costOf(statsOf(world, id));
}

/** `stats` after buying one free point, or the immunity `resist` when `stat` is 'resist'. */
export function upgraded(stats, stat, resist = null) {
  if (stat === 'resist') return { ...stats, resistances: [...stats.resistances, resist] };
  return { ...stats, free: (stats.free ?? 0) + 1 };
}

/** Whether `stats` can take the immunity `resist` (not yet held); a free point can always be bought. */
export function canRaise(stats, stat, resist = null) {
  if (stat === 'resist') return resist !== null && !stats.resistances.includes(resist);
  return stat === 'point';
}

/**
 * What buying a free point (or the immunity `resist`) costs the unit `id`: its price now, and the
 * upkeep it adds each round. Both are what it adds to costOf, but never less than POINT_FLOOR.
 */
export function upgradeCost(world, id, stat, resist = null) {
  const before = statsOf(world, id);
  const now = costOf(before);
  const after = costOf(upgraded(before, stat, resist));
  return {
    price: Math.max(POINT_FLOOR.price, after.price - now.price),
    upkeep: Math.max(POINT_FLOOR.upkeep, after.upkeep - now.upkeep),
  };
}

/** The stats of a unit of `tier` as it is made (tier.js unitComponents), as statsOf gives them. */
export function tierStats(tier) {
  const p = unitComponents(tier);
  return {
    melee: p.Attack.melee,
    ranged: p.Attack.value,
    range: p.Attack.range,
    armor: p.Defense.value,
    hp: p.Health.max,
    move: p.Move.amount,
    vision: p.Vision.range,
    free: 0,
    defenseRange: p.Defense.range,
    resistances: p.Unit.resistances,
    canMove: p.Move.terrains,
  };
}

/** Units are no longer promoted to the next tier: there is never one to buy. */
export function promoteCost() {
  return null;
}
