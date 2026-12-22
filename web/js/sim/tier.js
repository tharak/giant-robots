// Units. Every unit is a row of this table. What fights is a robot with a pilot, or a body with none (a
// tower, a mothership, a zombie), and both fight by combat/percentile.js; sim/robots.js puts them in.
//
//   unitName   the name the player sees.
//   robot      the level of the pilot its robot comes with, when it is not a recruit of a pool (roster.js).
//   body       what a unit with no pilot fights as: its armor, its hull, its defence (`db`), and for
//              one that shoots its `weapon` and attack (`ob`). With neither, nothing strikes it.
//   zone       how far it collects minerals (treasury.js), and what it fences (fence.js). A robot whose
//              pilot forages well reaches further.
//   fenced     it fences its zone.
//   vision, move   as a body sees and moves; a robot does as its pilot's skills say.
//   price, upkeep  in minerals. A recruit has its own (sim/robots.js).
//   rebelsAs   NONE for the base, which needs no supply; any other unit needs supply when its province's minerals run out before it (economy.js).
//   resistances  'zombie' for what no zombie turns or enters (sim/zombies.js).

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
  HOST: 'host',
  GHOST: 'ghost',
  GRAVE: 'grave',
  SPAWNER: 'spawner',
  REFUGE: 'refuge',
});

/** The terrains a unit that walks can move onto: land. */
const WALK = Object.freeze([TERRAIN.LAND]);

const T = UnitType;

export const TIERS = {
  [T.VILLAGER]: { unitName: 'Robot', robot: 1, zone: 1, vision: 2, price: 10, upkeep: 2, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.PIKEMAN]: { unitName: 'Robot', robot: 4, zone: 1, vision: 2, price: 20, upkeep: 6, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.KNIGHT]: { unitName: 'Robot', robot: 8, zone: 1, vision: 2, price: 40, upkeep: 18, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.HERO]: { unitName: 'Robot', robot: 18, zone: 1, vision: 2, price: 80, upkeep: 54, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  [T.TOWER]: { unitName: 'Tower', body: { armor: 'heavy', hull: 100, db: 0, weapon: 'cannon', ob: 60 }, zone: 1, vision: 3, price: 20, upkeep: 2, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.REBEL_BASE, resistances: ['zombie'] },
  // Not for sale. It is placed on the sample map.
  [T.ARCHER]: { unitName: 'Robot', robot: 4, zone: 1, vision: 4, price: 0, upkeep: 20, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: [] },
  // The base: a unit that never moves and never rebels (marked with a Base component). Like every
  // unit it holds coins; it starts with the faction's. It defends the tiles beside it. It is never bought.
  [T.BASE]: { unitName: 'Mothership', body: { armor: 'heavy', hull: 150, db: 0 }, zone: 1, vision: 3, price: 0, upkeep: 0, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // The rebel: what a unit becomes when it rebels. It is never bought.
  [T.REBEL]: { unitName: 'Rebel', robot: 1, zone: 1, vision: 3, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // The rebel base: a rebel unit that never moves and holds the rebels' coins (marked with a
  // RebelBase component). It defends and fences only its own hex (range 0). It is never bought.
  [T.REBEL_BASE]: { unitName: 'Rebel base', body: { armor: 'heavy', hull: 60, db: 0 }, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: true, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },

  // Konkr's other pawns. None is for sale but the present.
  // Loyal: never rebels, so rebelsAs is NONE. Resists zombies.
  [T.UNIQUE_HERO]: { unitName: 'Robot', robot: 18, zone: 1, vision: 2, price: 0, upkeep: 54, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // Undead, heavy, resists zombies.
  [T.DREAD_KNIGHT]: { unitName: 'Robot', robot: 8, zone: 1, vision: 2, price: 0, upkeep: 18, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.REBEL, resistances: ['zombie'] },
  // A base taken by the zombies: it keeps the base's coins (marked with a HauntedBase component) for whoever takes
  // it, turns a hex beside it each round, and resists zombies. Guards only its own hex.
  [T.HAUNTED_BASE]: { unitName: 'Infested mothership', body: { armor: 'heavy', hull: 60, db: 0 }, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // A pest that flees (elusive) and drops 10 coins of loot when caught.
  [T.BUNNY]: { unitName: 'Bunny', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Treasure: holds coins, draws bandits.
  [T.CHEST]: { unitName: 'Big mineral cluster', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Treasure a faction can buy (10) and give to a neighbour: 10 coins of loot, draws bandits.
  [T.PRESENT]: { unitName: 'Small mineral cluster', body: null, zone: 0, vision: 2, price: 10, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Undead, on the zombies' side: its tile earns nothing, and it acts each round (sim/zombies.js),
  // turning the units it reaches into zombies whatever their defence. It never
  // shoots: a zombie enters any hex but those of the units that resist zombies.
  [T.ZOMBIE]: { unitName: 'Parasite', body: { armor: 'light', hull: 15, db: 0 }, zone: 1, vision: 3, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // A zombie that climbs: it crosses one fence, then is a zombie again.
  [T.LADDER_ZOMBIE]: { unitName: 'Climbing parasite', body: { armor: 'light', hull: 15, db: 0 }, zone: 1, vision: 3, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // A robot the alien parasite has taken over (sim/zombies.js zombieEnter): on the parasites' side, it steps as
  // they do, spreading them, and fights in the attack phase as any robot does, with its pilot turned or dead.
  [T.HOST]: { unitName: 'Host', robot: 1, zone: 1, vision: 3, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Pest: its tile earns nothing.
  [T.GHOST]: { unitName: 'Ghost', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: WALK, amount: 2 }, rebelsAs: T.NONE, resistances: [] },
  // Pest that stays put: its tile earns nothing, 5 coins of loot.
  [T.GRAVE]: { unitName: 'Grave', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: [] },
  // Impenetrable (Konkr's might 99): no unit can take its hex, and its tile earns nothing. Spawns pests.
  [T.SPAWNER]: { unitName: 'Spawner', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
  // Impenetrable ground: no unit can take its hex, and its tile earns nothing.
  [T.REFUGE]: { unitName: 'Refuge', body: null, zone: 0, vision: 2, price: 0, upkeep: 0, fenced: false, move: { terrains: [], amount: 0 }, rebelsAs: T.NONE, resistances: ['zombie'] },
};

/** The units added from Konkr's list of pawns, in its order. */
export const KONKR_UNITS = [T.UNIQUE_HERO, T.DREAD_KNIGHT, T.HAUNTED_BASE, T.BUNNY, T.CHEST, T.PRESENT, T.ZOMBIE, T.LADDER_ZOMBIE, T.GHOST, T.GRAVE, T.SPAWNER, T.REFUGE];

/** Every tier, in the order of the buy keys 1 to 5. */
export const ALL_TIERS = [T.VILLAGER, T.PIKEMAN, T.KNIGHT, T.HERO, T.TOWER];

/** The robots a side may buy when it has no pool, weakest first. */
export const LADDER = [T.VILLAGER, T.PIKEMAN, T.KNIGHT, T.HERO];

export const unitNameOf = (t) => TIERS[t].unitName;
export const zoneOf = (t) => TIERS[t].zone;
export const priceOf = (t) => TIERS[t].price;
export const upkeepOf = (t) => TIERS[t].upkeep;
/** The terrains a unit of tier `t` can move onto: land, or none for the tower, the base and the rebel base. */
export const canMoveTier = (t) => TIERS[t].move.terrains;
/** The UnitType a unit of tier `t` becomes when it rebels, or NONE if it never rebels. */
export const rebelsAsTier = (t) => TIERS[t].rebelsAs;
/** Whether a unit of tier `t` fences its zone: the tower, the base and the rebel base. */
export const fencedOf = (t) => TIERS[t].fenced;
export const resistancesOf = (t) => TIERS[t].resistances;

/** The components a unit of `tier` starts with. Its robot, if it has one, comes after (sim/robots.js) and changes some. */
export function unitComponents(tier) {
  const t = TIERS[tier];
  return {
    Unit: { tier, unitName: t.unitName, fenced: t.fenced, rebelsAs: t.rebelsAs, resistances: [...t.resistances] },
    // costs: the moves a hex of a terrain takes, 1 where none is given. heavy: it cannot enter a nebula. relay: it takes orders cut off.
    Move: { terrains: [...t.move.terrains], amount: t.move.amount, costs: {}, heavy: false, relay: false },
    Zone: { range: t.zone },
    // hidden: hexes an enemy's vision is short by when it stands in shadow; finds: how many of them it undoes.
    Vision: { range: t.vision, hidden: 0, finds: 0 },
    Upkeep: { coins: t.upkeep },
  };
}
