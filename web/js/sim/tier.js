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
//   canMerge  two equal units merge into the next step (`next`): only the ladder below the hero.
//   fences    the unit fences the hexes it defends (see territory.markFenced).
//   canMove   the terrains the unit can move onto: land by default; the tower, the base and
//             the rebel base have none, so they never move.
//   rebelsAs  what the unit becomes when it rebels (cut off or unpaid): a rebel, a rebel base
//             (the tower), or null for a unit that never rebels (the bases, and rebels).

import { TERRAIN } from '../map/mapgen.js';

/** The terrains a unit that walks can move onto: land. */
const WALK = Object.freeze([TERRAIN.LAND]);

/** The armor a defence has. A unit with no armor is the default. */
export const ARMOR = Object.freeze(['unarmored', 'light', 'medium', 'heavy', 'fortified']);
/** The kind of blow an attack deals. */
export const ATTACK_TYPES = Object.freeze(['crush', 'slash', 'puncture', 'siege']);

export const TIERS = {
  villager: { name: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 1, attackRange: 1, defense: 1, defenseRange: 1, price: 10, upkeep: 2, next: 'pikeman', canMerge: true, fences: false, canMove: WALK, rebelsAs: 'rebel' },
  pikeman: { name: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 2, attackRange: 1, defense: 2, defenseRange: 1, price: 20, upkeep: 6, next: 'knight', canMerge: true, fences: false, canMove: WALK, rebelsAs: 'rebel' },
  knight: { name: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 3, attackRange: 1, defense: 3, defenseRange: 1, price: 40, upkeep: 18, next: 'hero', canMerge: true, fences: false, canMove: WALK, rebelsAs: 'rebel' },
  hero: { name: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 4, attackRange: 1, defense: 3, defenseRange: 1, price: 80, upkeep: 54, next: null, canMerge: false, fences: false, canMove: WALK, rebelsAs: 'rebel' },
  tower: { name: 'Tower', attack: 0, attackRange: 0, defense: 2, defenseRange: 1, attackType: 'siege', defenseType: 'fortified', price: 20, upkeep: 2, next: null, canMerge: false, fences: true, canMove: [], rebelsAs: 'rebelBase' },
  // A unit with reach: attack 2 at range 3, defence 1 at range 2. It is not bought yet, so it is
  // not in ALL_TIERS, and it has no price. It is placed on the sample map.
  archer: { name: 'Unit', attackType: 'slash', defenseType: 'unarmored', attack: 2, attackRange: 3, defense: 1, defenseRange: 2, price: 0, upkeep: 20, next: null, canMerge: false, fences: false, canMove: WALK, rebelsAs: 'rebel' },
  // The base: a fixed unit that holds its province's coins (a Base component) and defends the
  // tiles beside it. It is not bought, so it is not in ALL_TIERS.
  base: { name: 'Base', attack: 0, attackRange: 0, defense: 1, defenseRange: 1, attackType: 'siege', defenseType: 'fortified', price: 0, upkeep: 0, next: null, canMerge: false, fences: true, canMove: [], rebelsAs: null },
  // The rebel base: a fixed rebel unit that holds the rebels' coins (a RebelBase component). It
  // defends and fences only its own hex (range 0). It is not bought, so it is not in ALL_TIERS.
  // The rebel: what a unit becomes when it rebels. It is never bought.
  rebel: { name: 'Rebel', attackType: 'slash', defenseType: 'unarmored', attack: 1, attackRange: 1, defense: 0, defenseRange: 1, price: 0, upkeep: 0, next: null, canMerge: false, fences: false, canMove: WALK, rebelsAs: null },
  rebelBase: { name: 'Rebel base', attack: 0, attackRange: 0, defense: 2, defenseRange: 0, attackType: 'siege', defenseType: 'fortified', price: 0, upkeep: 0, next: null, canMerge: false, fences: true, canMove: [], rebelsAs: null },
};

/** Every tier, in the order of the buy keys 1 to 5. */
export const ALL_TIERS = ['villager', 'pikeman', 'knight', 'hero', 'tower'];

/** The unit ladder, weakest first. Units merge up this ladder. */
export const LADDER = ['villager', 'pikeman', 'knight', 'hero'];

export const tierName = (t) => TIERS[t].name;
export const attackOf = (t) => TIERS[t].attack;
export const defenseOf = (t) => TIERS[t].defense;
export const attackRangeOf = (t) => TIERS[t].attackRange;
export const defenseRangeOf = (t) => TIERS[t].defenseRange;
export const priceOf = (t) => TIERS[t].price;
export const upkeepOf = (t) => TIERS[t].upkeep;
export const nextTier = (t) => TIERS[t].next;
/** The terrains a unit of tier `t` can move onto: land, or none for the tower, the base and the rebel base. */
export const canMoveTier = (t) => TIERS[t].canMove;
/** What a unit of tier `t` becomes when it rebels, or null if it never rebels. */
export const rebelsAsTier = (t) => TIERS[t].rebelsAs;
/** Whether two units of tier `t` merge into the next step: only the ladder below the hero. */
export const canMergeTier = (t) => TIERS[t].canMerge;
/** Whether a unit of tier `t` fences the hexes it defends: the tower, the base and the rebel base. */
export const fencesTier = (t) => TIERS[t].fences;
export const attackTypeOf = (t) => TIERS[t].attackType;
export const defenseTypeOf = (t) => TIERS[t].defenseType;

/**
 * The components a unit of `tier` carries: its tier, and its stats as data the systems read.
 * The tier table is only the blueprint; once a unit exists, its components are the truth.
 */
export function unitComponents(tier) {
  const t = TIERS[tier];
  const parts = {
    // canMerge lives on the unit, not only on its tier: a unit that turns rebel loses it.
    // fences says the unit fences every hex it defends (its defence range): rebels can't step there.
    // canMove lists the terrains the unit can move onto; rebelsAs, what it becomes when it rebels.
    Unit: { tier, canMerge: t.canMerge, fences: t.fences, canMove: [...t.canMove], rebelsAs: t.rebelsAs },
    Attack: { value: t.attack, range: t.attackRange, type: t.attackType },
    Defense: { value: t.defense, range: t.defenseRange, armor: t.defenseType },
    Upkeep: { coins: t.upkeep },
  };
  return parts;
}

