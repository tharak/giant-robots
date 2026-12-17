// Units. Every unit is one kind of thing with an attack and a defence, and each has a range
// for both: how far from its hex the attack reaches and the defence covers. The ladder is the
// same unit with bigger numbers, and two of one merge into the next step up. The tower is a
// building: it never moves, merges or attacks. The base is a unit that never moves and holds its
// province's coins; it is not for sale.
//
// Prices and upkeep are placeholders to tune. The ladder keeps its internal names
// (villager, pikeman, knight, hero), but every one is shown as a Unit with its numbers.
//
// Every attack has a type, and every defence an armor. Units default to slash and unarmored.
//
// Every unit is a row of this table, and units differ only in these parameters:
//   unitName   the name the player sees.
//   mergeInto  the UnitType two equal units merge into, or NONE: only the ladder below the hero.
//   fenced     the unit fences the hexes it defends (see fence.js).
//   move       how the unit moves: `terrains`, the terrains it can move onto (land by default;
//              the tower, the base and the rebel base have none, so they never move), and
//              `amount`, its moves a round: 2 for every unit that moves. A jump anywhere in
//              its own province costs 1, each hex walked 1 (sim/rules.js moveReach).
//   attackRange  how far it shoots in the attack phase (sim/combat.js): every unit with an attack
//              reaches one hex further than Konkr's, so 2 for most.
//   vision       how far it sees (sim/vision.js): 3 for most units, 2 for the rebel base and the
//                pests that guard only their hex, 4 for the archer.
//   defenseRange how far its shield reaches: 1 for every unit but the ones that fence (the
//              mothership, the tower, the rebel base), whose shields guard the units round them.
//   rebelsAs   the UnitType the unit becomes when it rebels (cut off or unpaid): a rebel, a rebel
//              base (the tower), or NONE for a unit that never rebels (the bases, and rebels).
//   resistances  the attack types that can never take the unit's hex, whatever the attack. Only
//              'zombie' is used: the zombies' attack (see sim/zombies.js), resisted by the tower, the
//              unique hero, the dread knight, the haunted base, the spawner and the refuge. The
//              zombies don't resist it: a zombie may step onto another side's zombie and destroy
//              it, but never onto its own side's (sim/zombies.js).

import { TERRAIN } from '../map/mapgen.js';

/** Every kind of unit, and NONE for no unit (a unit that merges into nothing, or never rebels). */
export const UnitType = Object.freeze({
  NONE: 'none',
  VILLAGER: 'villager',
  PIKEMAN: 'pikeman',
  KNIGHT: 'knight',
  HERO: 'hero',
  TOWER: 'tower',
  ARCHER: 'archer',
  BASE: 'base',
  REBEL: 'rebel',
  REBEL_BASE: 'rebelBase',
  // Konkr's other pawns (see KONKR_UNITS).
  UNIQUE_HERO: 'uniqueHero',
  DREAD_KNIGHT: 'dreadKnight',
  HAUNTED_BASE: 'hauntedBase',
  BUNNY: 'bunny',
  CHEST: 'chest',
  PRESENT: 'present',
  ZOMBIE: 'zombie',
  LADDER_ZOMBIE: 'ladderZombie',
  GHOST: 'ghost',
  GRAVE: 'grave',
  SPAWNER: 'spawner',
  REFUGE: 'refuge',
});

/** The terrains a unit that walks can move onto: land. */
const WALK = Object.freeze([TERRAIN.LAND]);

/** The armor a defence has. A unit with no armor is the default. */
export const ARMOR = Object.freeze(['unarmored', 'light', 'medium', 'heavy', 'fortified']);
/** The kind of blow an attack deals. */
export const ATTACK_TYPES = Object.freeze(['crush', 'slash', 'puncture', 'siege', 'zombie']);

const T = UnitType;

export const TIERS = {
  [T.VILLAGER]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 2, melee: 2, attackRange: 2, defense: 2, hp: 2, defenseRange: 1, vision: 2, price: 10, upkeep: 2, mergeInto: T.PIKEMAN, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.PIKEMAN]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 3, melee: 3, attackRange: 2, defense: 3, hp: 3, defenseRange: 1, vision: 2, price: 20, upkeep: 6, mergeInto: T.KNIGHT, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.KNIGHT]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 4, melee: 4, attackRange: 2, defense: 4, hp: 4, defenseRange: 1, vision: 2, price: 40, upkeep: 18, mergeInto: T.HERO, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.HERO]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 5, melee: 5, attackRange: 2, defense: 5, hp: 5, defenseRange: 1, vision: 2, price: 80, upkeep: 54, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.TOWER]: { unitName: 'Tower', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 2, hp: 3, defenseRange: 1, vision: 3, price: 20, upkeep: 2, mergeInto: T.NONE, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.REBEL_BASE, resistances: ['zombie'] },
  // A unit with reach: attack 2 at range 3, defence 1 at range 2. It is not bought yet, so it is
  // not in ALL_TIERS, and it has no price. It is placed on the sample map.
  [T.ARCHER]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 3, melee: 1, attackRange: 4, defense: 1, hp: 2, defenseRange: 1, vision: 4, price: 0, upkeep: 20, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  // The base: a unit that never moves and never rebels (marked with a Base component). Like every
  // unit it holds coins; it starts with the faction's. It defends the tiles beside it. It is never bought.
  [T.BASE]: { unitName: 'Mothership', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 1, hp: 4, defenseRange: 1, vision: 3, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // The rebel: what a unit becomes when it rebels. It is never bought.
  [T.REBEL]: { unitName: 'Rebel', attackType: 'slash', defenseType: 'unarmored', attack: 1, melee: 1, attackRange: 2, defense: 0, hp: 1, defenseRange: 1, vision: 3, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // The rebel base: a rebel unit that never moves and holds the rebels' coins (marked with a
  // RebelBase component). It defends and fences only its own hex (range 0). It is never bought.
  [T.REBEL_BASE]: { unitName: 'Rebel base', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 1, hp: 2, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },

  // Konkr's other pawns, as rows of this table. Konkr gives each one strength ("might"), used for
  // both attack and defence unless a defence is given; a pawn that guards the tiles beside it
  // defends at range 1, any other at range 0. Upkeep follows Konkr's might table (1:2, 2:6, 3:18,
  // 4:54). None is for sale and nothing places them yet. Konkr's special behaviour (the
  // comment on each row) has no rule here yet: only their numbers and these parameters act.
  // Konkr's villager, pikeman, knight, hero, town, castle, camp and bandit are the rows above
  // (villager to hero, base, tower, rebel base, rebel).
  // Loyal: never rebels, so rebelsAs is NONE. Resists zombies.
  [T.UNIQUE_HERO]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 5, melee: 5, attackRange: 2, defense: 5, hp: 5, defenseRange: 1, vision: 2, price: 0, upkeep: 54, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // Undead, heavy, resists zombies.
  [T.DREAD_KNIGHT]: { unitName: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 4, melee: 4, attackRange: 2, defense: 4, hp: 4, defenseRange: 1, vision: 2, price: 0, upkeep: 18, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: ['zombie'] },
  // A base taken by the zombies: it keeps the base's coins (marked with a HauntedBase component) for whoever takes
  // it, turns a hex beside it each round, and resists zombies. Guards only its own hex.
  [T.HAUNTED_BASE]: { unitName: 'Haunted base', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 1, hp: 2, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // A pest that flees (elusive) and drops 10 coins of loot when caught.
  [T.BUNNY]: { unitName: 'Bunny', attackType: 'crush', defenseType: 'unarmored', attack: 0, melee: 0, attackRange: 0, defense: 0, hp: 1, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Treasure: holds coins, draws bandits.
  [T.CHEST]: { unitName: 'Big mineral cluster', attackType: 'crush', defenseType: 'unarmored', attack: 0, melee: 0, attackRange: 0, defense: 0, hp: 1, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Treasure a faction can buy (10) and give to a neighbour: 10 coins of loot, draws bandits.
  [T.PRESENT]: { unitName: 'Small mineral cluster', attackType: 'crush', defenseType: 'unarmored', attack: 0, melee: 0, attackRange: 0, defense: 0, hp: 1, defenseRange: 0, vision: 2, price: 10, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Undead, on the zombies' side: its tile earns nothing, and it acts each round (sim/zombies.js),
  // turning the units it reaches into zombies whatever their defence. Its attack is not used: a
  // zombie enters any hex but those of the units that resist zombies.
  [T.ZOMBIE]: { unitName: 'Zombie', attackType: 'zombie', defenseType: 'unarmored', attack: 4, melee: 0, attackRange: 2, defense: 0, hp: 1, defenseRange: 1, vision: 3, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // A zombie that climbs: it crosses one fence, then is a zombie again.
  [T.LADDER_ZOMBIE]: { unitName: 'Ladder zombie', attackType: 'zombie', defenseType: 'unarmored', attack: 4, melee: 0, attackRange: 2, defense: 0, hp: 1, defenseRange: 1, vision: 3, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Pest: its tile earns nothing.
  [T.GHOST]: { unitName: 'Ghost', attackType: 'crush', defenseType: 'unarmored', attack: 0, melee: 0, attackRange: 0, defense: 0, hp: 1, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Pest that stays put: its tile earns nothing, 5 coins of loot.
  [T.GRAVE]: { unitName: 'Grave', attackType: 'crush', defenseType: 'unarmored', attack: 0, melee: 0, attackRange: 0, defense: 0, hp: 1, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Impenetrable (Konkr's might 99): no unit can take its hex, and its tile earns nothing. Spawns pests.
  [T.SPAWNER]: { unitName: 'Spawner', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 99, hp: 99, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // Impenetrable ground: no unit can take its hex, and its tile earns nothing.
  [T.REFUGE]: { unitName: 'Refuge', attackType: 'siege', defenseType: 'fortified', attack: 0, melee: 0, attackRange: 0, defense: 99, hp: 99, defenseRange: 0, vision: 2, price: 0, upkeep: 0, mergeInto: T.NONE, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
};

/**
 * Whether a unit of tier `t` is heavy, as Konkr's knights are: it can't enter a nebula (Konkr's
 * swamp), nor be bought or merged into one there.
 */
export const isHeavy = (t) => t === T.KNIGHT || t === T.DREAD_KNIGHT;

/** The units added from Konkr's list of pawns, in its order. */
export const KONKR_UNITS = [T.UNIQUE_HERO, T.DREAD_KNIGHT, T.HAUNTED_BASE, T.BUNNY, T.CHEST, T.PRESENT, T.ZOMBIE, T.LADDER_ZOMBIE, T.GHOST, T.GRAVE, T.SPAWNER, T.REFUGE];

/** Every tier, in the order of the buy keys 1 to 5. */
export const ALL_TIERS = [T.VILLAGER, T.PIKEMAN, T.KNIGHT, T.HERO, T.TOWER];

/** The unit ladder, weakest first. Units merge up this ladder. */
export const LADDER = [T.VILLAGER, T.PIKEMAN, T.KNIGHT, T.HERO];

export const unitNameOf = (t) => TIERS[t].unitName;
export const attackOf = (t) => TIERS[t].attack;
export const defenseOf = (t) => TIERS[t].defense;
export const meleeOf = (t) => TIERS[t].melee;
export const hpOf = (t) => TIERS[t].hp;
export const attackRangeOf = (t) => TIERS[t].attackRange;
export const defenseRangeOf = (t) => TIERS[t].defenseRange;
export const visionOf = (t) => TIERS[t].vision;
export const priceOf = (t) => TIERS[t].price;
export const upkeepOf = (t) => TIERS[t].upkeep;
/** The UnitType two units of tier `t` merge into, or NONE. */
export const mergeIntoOf = (t) => TIERS[t].mergeInto;
/** The terrains a unit of tier `t` can move onto: land, or none for the tower, the base and the rebel base. */
export const canMoveTier = (t) => TIERS[t].move.terrains;
/** How many hexes beyond its province a unit of tier `t` can move in a round. */
export const moveAmountOf = (t) => TIERS[t].move.amount;
/** The UnitType a unit of tier `t` becomes when it rebels, or NONE if it never rebels. */
export const rebelsAsTier = (t) => TIERS[t].rebelsAs;
/** Whether a unit of tier `t` fences the hexes it defends: the tower, the base and the rebel base. */
export const fencedOf = (t) => TIERS[t].fenced;
/** The attack types that can never take the hex of a unit of tier `t`. */
export const resistancesOf = (t) => TIERS[t].resistances;
export const attackTypeOf = (t) => TIERS[t].attackType;
export const defenseTypeOf = (t) => TIERS[t].defenseType;

/**
 * The components a unit of `tier` carries: its tier, and its stats as data the systems read.
 * The tier table is only the blueprint; once a unit exists, its components are the truth.
 */
export function unitComponents(tier) {
  const t = TIERS[tier];
  const parts = {
    // The unit's parameters live on the unit, not only on its tier: the components are the truth.
    Unit: { tier, unitName: t.unitName, mergeInto: t.mergeInto, fenced: t.fenced, rebelsAs: t.rebelsAs, resistances: [...t.resistances] },
    Move: { terrains: [...t.move.terrains], amount: t.move.amount },
    // value: its ranged attack (from 1 hex away to range); melee: its attack on its own hex.
    Attack: { value: t.attack, melee: t.melee, range: t.attackRange, type: t.attackType },
    // value: its armor, taken off each hit; range: how far it lends that armor as a shield.
    Defense: { value: t.defense, range: t.defenseRange, armor: t.defenseType },
    Health: { hp: t.hp, max: t.hp },
    Vision: { range: t.vision },
    Upkeep: { coins: t.upkeep },
  };
  return parts;
}

