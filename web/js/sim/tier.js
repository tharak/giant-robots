// The kinds of unit. What fights is a robot with a pilot, or a body with none (a tower, a mothership, a parasite),
// and both fight by combat/percentile.js; sim/robots.js puts them in. There is one kind of robot: what sets two of
// them apart is the pilot, its level, the frame and the parts.
//
//   unitName   the name the player sees.
//   robot      it is a robot with a pilot.
//   body       what a unit with no pilot fights as: its armor, its hull, its defence (`db`), and for
//              one that shoots its `weapon` and attack (`ob`).
//   zone       how far it collects minerals (treasury.js), and what it fences (fence.js). A robot whose
//              pilot forages well reaches further.
//   fenced     it fences its zone.
//   move       as a body moves; a robot does as its pilot's skills say.
//   price, upkeep  in minerals, of a body. A robot's come from its pilot and its parts (sim/robots.js).
//   immune     no parasite enters its hex or takes it (sim/zombies.js).

import { TERRAIN } from '../map/mapgen.js';

/** Every kind of unit. */
export const UnitType = Object.freeze({
  ROBOT: 'robot',
  TOWER: 'tower',
  BASE: 'base',
  REBEL: 'rebel',
  REBEL_BASE: 'rebelBase',
  ZOMBIE: 'zombie',
  LADDER_ZOMBIE: 'ladderZombie',
  HOST: 'host',
  HAUNTED_BASE: 'hauntedBase',
});

const T = UnitType;
/** A unit that walks: on land, 2 moves. */
const WALKS = Object.freeze({ terrains: Object.freeze([TERRAIN.LAND]), amount: 2 });
const STAYS = Object.freeze({ terrains: Object.freeze([]), amount: 0 });

export const TIERS = Object.freeze({
  [T.ROBOT]: { unitName: 'Robot', robot: true, zone: 1, price: 0, upkeep: 0, fenced: false, move: WALKS, immune: false },
  [T.TOWER]: { unitName: 'Tower', body: { armor: 'heavy', hull: 100, db: 0, weapon: 'cannon', ob: 60 }, zone: 1, price: 20, upkeep: 2, fenced: true, move: STAYS, immune: true },
  // The mothership (marked with a Base component). Like every unit it holds minerals; it starts with the faction's.
  [T.BASE]: { unitName: 'Mothership', body: { armor: 'heavy', hull: 150, db: 0 }, zone: 1, price: 0, upkeep: 0, fenced: true, move: STAYS, immune: false },
  [T.REBEL]: { unitName: 'Rebel', robot: true, zone: 1, price: 0, upkeep: 0, fenced: false, move: WALKS, immune: false },
  // Holds the rebels' minerals (marked with a RebelBase component). It fences only its own hex.
  [T.REBEL_BASE]: { unitName: 'Rebel base', body: { armor: 'heavy', hull: 60, db: 0 }, zone: 0, price: 0, upkeep: 0, fenced: true, move: STAYS, immune: false },
  // The alien parasite: it acts each round (sim/zombies.js), taking over the robots it reaches, and never shoots.
  // The hex under it makes nothing.
  [T.ZOMBIE]: { unitName: 'Parasite', body: { armor: 'light', hull: 15, db: 0 }, zone: 1, price: 0, upkeep: 0, fenced: false, move: WALKS, immune: false },
  // One that climbs: it crosses one fence, then is a parasite again.
  [T.LADDER_ZOMBIE]: { unitName: 'Climbing parasite', body: { armor: 'light', hull: 15, db: 0 }, zone: 1, price: 0, upkeep: 0, fenced: false, move: WALKS, immune: false },
  // A robot the parasite has taken over (sim/zombies.js zombieEnter): it steps as they do, spreading them, and
  // fights in the attack phase as any robot does, with its pilot turned or dead.
  [T.HOST]: { unitName: 'Host', robot: true, zone: 1, price: 0, upkeep: 0, fenced: false, move: WALKS, immune: false },
  // A mothership the parasites took: it keeps its minerals (marked with a HauntedBase component) for whoever takes
  // it, and turns a hex beside it each round.
  [T.HAUNTED_BASE]: { unitName: 'Infested mothership', body: { armor: 'heavy', hull: 60, db: 0 }, zone: 0, price: 0, upkeep: 0, fenced: false, move: STAYS, immune: true },
});

/** The components a unit of `tier` starts with. Its robot, if it has one, comes after (sim/robots.js) and changes some. */
export function unitComponents(tier) {
  const t = TIERS[tier];
  return {
    Unit: { tier, unitName: t.unitName, fenced: t.fenced, immune: t.immune },
    // costs: the moves a hex of a terrain takes, 1 where none is given. heavy: it cannot enter a nebula. relay: it takes orders cut off.
    Move: { terrains: [...t.move.terrains], amount: t.move.amount, costs: {}, heavy: false, relay: false },
    Zone: { range: t.zone },
    // How many hexes further than the one beside it a unit finds a hidden robot (vision.js hides).
    Finds: { range: 0 },
    Upkeep: { coins: t.upkeep },
  };
}
