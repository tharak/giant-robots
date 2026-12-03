// Unit tiers. The four robots form a ladder: each is stronger, costs more to buy and
// far more to keep than the one before, and two of one merge into the next. The
// tower is a fixed building: it never moves or merges, and defends like a pikeman.
//
// Prices and upkeep are placeholders to tune. Strength is the number of chevrons a
// unit is drawn with.

export const TIERS = {
  villager: { name: 'Villager', price: 10, upkeep: 2, strength: 1, next: 'pikeman', fixed: false },
  pikeman: { name: 'Pikeman', price: 20, upkeep: 6, strength: 2, next: 'knight', fixed: false },
  knight: { name: 'Knight', price: 40, upkeep: 18, strength: 3, next: 'hero', fixed: false },
  hero: { name: 'Hero', price: 80, upkeep: 54, strength: 4, next: null, fixed: false },
  tower: { name: 'Tower', price: 20, upkeep: 2, strength: 2, next: null, fixed: true },
};

/** Every tier, in the order of the buy keys 1 to 5. */
export const ALL_TIERS = ['villager', 'pikeman', 'knight', 'hero', 'tower'];

/** The robot ladder, weakest first. Units merge up this ladder. */
export const LADDER = ['villager', 'pikeman', 'knight', 'hero'];

export const tierName = (t) => TIERS[t].name;
export const priceOf = (t) => TIERS[t].price;
export const upkeepOf = (t) => TIERS[t].upkeep;
export const strengthOf = (t) => TIERS[t].strength;
export const nextTier = (t) => TIERS[t].next;
export const isFixed = (t) => TIERS[t].fixed;
