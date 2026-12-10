// What Konkr does with each pair of units, to compare with this game. Taken from Konkr's own
// rules (release 2.37.9): its pawn table and its conquest and zombie code. Nothing in the game
// reads this; the rules page shows it beside every unit against every unit.
//
// Konkr's rules, as used here:
//   - A unit (villager to hero, the unique hero, the dread knight) takes a hex when its strength
//     ("might") is greater than the hex's defence. A pawn defends with its might, or its defence
//     might when it has one (the heroes: 3).
//   - Zombies don't conquer by might (theirs is 0). A zombie moves onto a hex unless the pawn there
//     resists zombies (the castle, the unique hero, the dread knight, the haunted
//     town, the zombies) or can't be entered (the spawner, the refuge). It can't cross the palisade
//     around a town, a castle or a camp; a ladder zombie can, but only onto an empty hex or a town, which
//     turns into a haunted town. A unit a zombie reaches turns into a zombie: it is not destroyed.
//   - A bunny always flees the hex instead of being destroyed.

import { UnitType } from './tier.js';

const T = UnitType;

/** Each of this game's units as the Konkr pawn it stands for, or null when Konkr has none. */
export const KONKR_PAWN = {
  [T.VILLAGER]: 'villager',
  [T.PIKEMAN]: 'pikeman',
  [T.KNIGHT]: 'knight',
  [T.HERO]: 'hero',
  [T.TOWER]: 'castle',
  [T.ARCHER]: null,
  [T.BASE]: 'town',
  [T.REBEL]: 'bandit',
  [T.REBEL_BASE]: 'camp',
  [T.UNIQUE_HERO]: 'unique-hero',
  [T.DREAD_KNIGHT]: 'dread-knight',
  [T.HAUNTED_BASE]: 'haunted-town',
  [T.BUNNY]: 'bunny',
  [T.CHEST]: 'chest',
  [T.PRESENT]: 'present',
  [T.ZOMBIE]: 'zombie',
  [T.LADDER_ZOMBIE]: 'ladder-zombie',
  [T.GHOST]: 'ghost',
  [T.GRAVE]: 'grave',
  [T.SPAWNER]: 'spawner',
  [T.REFUGE]: 'refuge',
};

/** Konkr's might of each pawn, and its defence where that differs. */
const MIGHT = {
  villager: 1, pikeman: 2, knight: 3, hero: 4, 'unique-hero': 4, 'dread-knight': 3,
  town: 1, camp: 1, castle: 2, 'haunted-town': 1,
  bandit: 0, bunny: 0, chest: 0, present: 0, zombie: 0, 'ladder-zombie': 0, ghost: 0, grave: 0,
  spawner: 99, refuge: 99,
};
const DEFENCE = { hero: 3, 'unique-hero': 3 };

const ZOMBIE_RESISTANT = new Set(['unique-hero', 'castle', 'dread-knight', 'haunted-town', 'zombie', 'ladder-zombie']);
const IMPENETRABLE = new Set(['spawner', 'refuge']);
/** The pawns with a palisade around their hex. */
const WALLED = new Set(['town', 'castle', 'camp']);
const ZOMBIES = new Set(['zombie', 'ladder-zombie']);

/** Konkr's defence of a pawn standing alone on a hex. */
export const konkrDefence = (pawn) => DEFENCE[pawn] ?? MIGHT[pawn];

/**
 * Whether, in Konkr, `attacker` takes the hex where `defender` stands alone: true or false, and
 * `why`, one line. Null when either has no Konkr pawn.
 */
export function konkrTakes(attacker, defender) {
  const a = KONKR_PAWN[attacker];
  const d = KONKR_PAWN[defender];
  if (!a || !d) return null;
  if (ZOMBIES.has(a)) {
    if (ZOMBIE_RESISTANT.has(d)) return { took: false, why: `the ${d} resists zombies` };
    if (IMPENETRABLE.has(d)) return { took: false, why: `nothing enters the ${d}` };
    if (WALLED.has(d)) {
      return a === 'ladder-zombie' && d === 'town'
        ? { took: true, why: 'the ladder zombie climbs the palisade and the town turns into a haunted town' }
        : { took: false, why: `a ${a} can't climb the ${d}'s palisade` };
    }
    const effect = ['villager', 'pikeman', 'knight', 'hero'].includes(d) ? `the ${d} turns into a zombie` : `the ${d} is overrun`;
    return { took: true, why: `zombies ignore might: ${effect}` };
  }
  const took = MIGHT[a] > konkrDefence(d);
  const flee = took && d === 'bunny' ? ' (the bunny flees)' : '';
  return { took, why: `might ${MIGHT[a]} against defence ${konkrDefence(d)}${flee}` };
}
