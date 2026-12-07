// Units. Every unit is one kind of thing with an attack and a defence: the ladder is
// the same unit with bigger numbers, and two of one merge into the next step up. A
// unit attacks to take ground and defends the tiles beside it. The tower is a fixed
// building: it never moves, merges or attacks, and it defends with 2.
//
// Prices and upkeep are placeholders to tune. The ladder keeps its internal names
// (villager, pikeman, knight, hero), but every one is shown as a Unit with its numbers.

export const TIERS = {
  villager: { name: 'Unit', attack: 1, defense: 1, price: 10, upkeep: 2, next: 'pikeman', fixed: false },
  pikeman: { name: 'Unit', attack: 2, defense: 2, price: 20, upkeep: 6, next: 'knight', fixed: false },
  knight: { name: 'Unit', attack: 3, defense: 3, price: 40, upkeep: 18, next: 'hero', fixed: false },
  hero: { name: 'Unit', attack: 4, defense: 4, price: 80, upkeep: 54, next: null, fixed: false },
  tower: { name: 'Tower', attack: 0, defense: 2, price: 20, upkeep: 2, next: null, fixed: true },
};

/** Every tier, in the order of the buy keys 1 to 5. */
export const ALL_TIERS = ['villager', 'pikeman', 'knight', 'hero', 'tower'];

/** The unit ladder, weakest first. Units merge up this ladder. */
export const LADDER = ['villager', 'pikeman', 'knight', 'hero'];

export const tierName = (t) => TIERS[t].name;
export const attackOf = (t) => TIERS[t].attack;
export const defenseOf = (t) => TIERS[t].defense;
export const priceOf = (t) => TIERS[t].price;
export const upkeepOf = (t) => TIERS[t].upkeep;
export const nextTier = (t) => TIERS[t].next;
export const isFixed = (t) => TIERS[t].fixed;

/** Rebels: a unit that turned against its faction. It attacks for 1, defends for nothing and pays no upkeep. */
export const REBEL = { attack: 1, defense: 0, upkeep: 0 };
/** A rebel base, a 0/1 unit on its hex that defends for 1 and pays no upkeep. */
export const REBEL_BASE = { attack: 0, defense: 1, upkeep: 0 };
