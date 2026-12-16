// What a unit is worth, worked out from its stats rather than its tier: the price to buy it and
// the upkeep it costs each turn. Konkr's might table is the core: a unit's might is the larger of
// its attack and defence, and each step of might doubles the price and triples the upkeep. Range
// beyond 1 and immunities cost extra, and a unit that cannot move pays a third of the upkeep and
// resists zombies for free.
// The tier table (tier.js) agrees with this for every unit for sale (see the tests); buying
// stats for a unit (rules.js upgrade) charges the difference this makes.

import { UnitType, unitComponents, priceOf, upkeepOf } from './tier.js';

/** The attack range that costs nothing: every unit that attacks reaches this far (tier.js). */
export const FREE_ATTACK_RANGE = 2;
/** The price and upkeep of one range point beyond the free one (FREE_ATTACK_RANGE for attack, 1 for defence). */
export const RANGE = Object.freeze({ price: 10, upkeep: 2 });
/** The price and upkeep of one immunity to an attack type. */
export const IMMUNITY = Object.freeze({ price: 20, upkeep: 4 });
/**
 * The least a bought point costs, in price and in added upkeep. Without it, raising the lesser of
 * attack and defence would be free, since might follows the larger.
 */
export const POINT_FLOOR = Object.freeze({ price: 10, upkeep: 2 });
/** Attack and defence can be bought up to this. */
export const STAT_MAX = 6;
/** Defence range can be bought up to this, and attack range one further. */
export const RANGE_MAX = 3;

/** The stats that can be bought one point at a time; an immunity is bought as 'resist'. */
export const STATS = Object.freeze(['attack', 'defense', 'attackRange', 'defenseRange']);

/**
 * The price and upkeep of a unit with `stats`: {attack, defense, attackRange, defenseRange,
 * resistances, canMove}.
 */
export function costOf(stats) {
  const might = Math.max(stats.attack, stats.defense);
  if (might <= 0) return { price: 0, upkeep: 0 };
  const extraRange = Math.max(0, stats.attackRange - FREE_ATTACK_RANGE) + Math.max(0, stats.defenseRange - 1);
  // A unit that cannot move is walled: its immunity to zombies comes free (the tower's does).
  const fixed = (stats.canMove ?? stats.move?.terrains ?? []).length === 0;
  const immunities = stats.resistances.filter((r) => !(fixed && r === 'zombie')).length;
  const price = 10 * 2 ** (might - 1) + extraRange * RANGE.price + immunities * IMMUNITY.price;
  const upkeep = 2 * 3 ** (might - 1) + extraRange * RANGE.upkeep + immunities * IMMUNITY.upkeep;
  return { price, upkeep: fixed ? Math.ceil(upkeep / 3) : upkeep };
}

/** The stats of the unit `id`, read from its components. */
export function statsOf(world, id) {
  const attack = world.get(id, 'Attack');
  const defense = world.get(id, 'Defense');
  const unit = world.get(id, 'Unit');
  return {
    attack: attack.value,
    defense: defense.value,
    attackRange: attack.range,
    defenseRange: defense.range,
    resistances: [...unit.resistances],
    canMove: world.get(id, 'Move').terrains,
  };
}

/** The price and upkeep of the unit `id`, from its stats as they are now. */
export function unitCost(world, id) {
  return costOf(statsOf(world, id));
}

/** `stats` after buying one point of `stat` (one of STATS), or the immunity `resist` when `stat` is 'resist'. */
export function upgraded(stats, stat, resist = null) {
  if (stat === 'resist') return { ...stats, resistances: [...stats.resistances, resist] };
  return { ...stats, [stat]: stats[stat] + 1 };
}

/** Whether `stats` can take one more point of `stat` (or the immunity `resist`): below its cap, or not yet held. */
export function canRaise(stats, stat, resist = null) {
  if (stat === 'resist') return resist !== null && !stats.resistances.includes(resist);
  if (stat === 'attack' || stat === 'defense') return stats[stat] < STAT_MAX;
  if (stat === 'attackRange') return stats[stat] < RANGE_MAX + 1;
  if (stat === 'defenseRange') return stats[stat] < RANGE_MAX;
  return false;
}

/**
 * What upgrading the unit `id` to the next tier (its mergeInto) costs, worked out from merging, which
 * it replaces: two units of a tier made one of the next, so the price is a second unit of its tier,
 * and the upkeep it adds is the new tier's, less the old, keeping the stats it bought. Null when it
 * has no next tier.
 */
export function promoteCost(world, id) {
  const unit = world.get(id, 'Unit');
  if (!unit.mergeInto || unit.mergeInto === UnitType.NONE) return null;
  const base = (tier) => {
    const p = unitComponents(tier);
    return { attack: p.Attack.value, defense: p.Defense.value, attackRange: p.Attack.range, defenseRange: p.Defense.range, resistances: p.Unit.resistances, canMove: p.Move.terrains };
  };
  const now = statsOf(world, id);
  const plain = base(unit.mergeInto);
  const after = {
    ...plain,
    attack: Math.max(plain.attack, now.attack),
    defense: Math.max(plain.defense, now.defense),
    attackRange: Math.max(plain.attackRange, now.attackRange),
    defenseRange: Math.max(plain.defenseRange, now.defenseRange),
    resistances: [...new Set([...plain.resistances, ...now.resistances])],
  };
  const upkeep = upkeepOf(unit.mergeInto) + Math.max(0, costOf(after).upkeep - costOf(plain).upkeep);
  return { price: priceOf(unit.tier), upkeep: upkeep - world.get(id, 'Upkeep').coins, tier: unit.mergeInto };
}

/**
 * What buying `stat` (or the immunity `resist`) costs the unit `id`: its price now, and the upkeep
 * it adds each turn. Both are what the stats add to costOf, but never less than POINT_FLOOR.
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
