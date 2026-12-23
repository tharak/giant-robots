// The twelve sets of items, one for each sign of the zodiac. A set has seven body parts and a weapon, and all
// its parts have its armor. Enough of them on a robot add a bonus to the set's category of skills.

import { ITEMS, MOUNTS, DESTROYED } from './robots.js';

/**
 * Each set: its `sign` and `theme`; the `armor` of its body parts; `core`, the category of skills the whole set helps; its `weapon`,
 * an attachment of that `kind` (robots.js ATTACHMENTS) with a `name`; and the names of its body `parts`, by slot (robots.js
 * BODY_SLOTS). What a part helps goes by its slot (robots.js ITEMS).
 */
export const SETS = Object.freeze({
  Aries: {
    sign: 'the ram', armor: 'medium', theme: 'Charges, and rams what it reaches', core: 'Athletic • Brawn',
    weapon: { kind: 'lance', name: 'Battering ram' },
    parts: {
      head: 'Ram horns',
      chest: 'Fleece mantle',
      waist: 'Charger waist',
      armR: 'Butting shoulder',
      armL: 'Bracing arm',
      legR: 'Trampling hoof',
      legL: 'Driving hoof',
    },
  },
  Taurus: {
    sign: 'the bull', armor: 'heavy', theme: 'Slow, thick and hard-hitting', core: 'Weapon • 2-Handed',
    weapon: { kind: 'hammer', name: 'Stampede maul' },
    parts: {
      head: 'Bull horns',
      chest: 'Ox chest',
      waist: 'Yoke belt',
      armR: 'Goring arm',
      armL: 'Anvil arm',
      legR: 'Stamping hoof',
      legL: 'Plough hoof',
    },
  },
  Gemini: {
    sign: 'the twins', armor: 'light', theme: 'Never fights alone: its drones are always in touch', core: 'Communications',
    weapon: { kind: 'drones', name: 'Castor and Pollux' },
    parts: {
      head: 'Twin visor',
      chest: 'Mirror chest',
      waist: 'Joined waist',
      armR: 'Castor\'s arm',
      armL: 'Pollux\'s arm',
      legR: 'Castor\'s stride',
      legL: 'Pollux\'s stride',
    },
  },
  Cancer: {
    sign: 'the crab', armor: 'heavy', theme: 'A shell that outlasts the fight', core: 'Body Development',
    weapon: { kind: 'hammer', name: 'Shell crusher' },
    parts: {
      head: 'Stalk eyes',
      chest: 'Carapace',
      waist: 'Shell girdle',
      armR: 'Crusher claw',
      armL: 'Cutter claw',
      legR: 'Sidestep leg',
      legL: 'Tidal leg',
    },
  },
  Leo: {
    sign: 'the lion', armor: 'medium', theme: 'Leads from the front, blade in hand', core: 'Weapon • 1-H Edged',
    weapon: { kind: 'saber', name: 'King\'s fang' },
    parts: {
      head: 'Mane crest',
      chest: 'Proud chest',
      waist: 'Tail guard',
      armR: 'Right paw',
      armL: 'Left paw',
      legR: 'Pouncing leg',
      legL: 'Prowling leg',
    },
  },
  Virgo: {
    sign: 'the maiden', armor: 'light', theme: 'Reaps the land and lives off it', core: 'Outdoor • Environmental',
    weapon: { kind: 'axe', name: 'Harvest scythe' },
    parts: {
      head: 'Wheat crown',
      chest: 'Harvest robe',
      waist: 'Sheaf sash',
      armR: 'Reaping arm',
      armL: 'Gathering arm',
      legR: 'Furrow step',
      legL: 'Orchard step',
    },
  },
  Libra: {
    sign: 'the scales', armor: 'medium', theme: 'Never off balance, on the ground or over it', core: 'Athletic • Gymnastics',
    weapon: { kind: 'saber', name: 'Blade of justice' },
    parts: {
      head: 'Pointer crest',
      chest: 'Fulcrum chest',
      waist: 'Beam waist',
      armR: 'Right pan',
      armL: 'Left pan',
      legR: 'Plumb leg',
      legL: 'Counterweight leg',
    },
  },
  Scorpio: {
    sign: 'the scorpion', armor: 'light', theme: 'Hides, grips and stings', core: 'Subterfuge • Stealth',
    weapon: { kind: 'knife', name: 'Stinger' },
    parts: {
      head: 'Many-eyed mask',
      chest: 'Chitin plate',
      waist: 'Tail coil',
      armR: 'Pincer arm',
      armL: 'Venom arm',
      legR: 'Skittering leg',
      legL: 'Burrowing leg',
    },
  },
  Sagittarius: {
    sign: 'the archer', armor: 'light', theme: 'Runs, sees far and shoots', core: 'Weapon • Missile',
    weapon: { kind: 'rifle', name: 'Centaur\'s bow' },
    parts: {
      head: 'Hunter\'s hood',
      chest: 'Quiver chest',
      waist: 'Centaur waist',
      armR: 'Drawing arm',
      armL: 'Bow arm',
      legR: 'Galloping leg',
      legL: 'Cantering leg',
    },
  },
  Capricorn: {
    sign: 'the sea-goat', armor: 'heavy', theme: 'Climbs anything and does not flinch', core: 'Self Control',
    weapon: { kind: 'lance', name: 'Horn pike' },
    parts: {
      head: 'Ibex horns',
      chest: 'Crag chest',
      waist: 'Fishtail waist',
      armR: 'Summit arm',
      armL: 'Ledge arm',
      legR: 'Cliff hoof',
      legL: 'Scree hoof',
    },
  },
  Aquarius: {
    sign: 'the water-bearer', armor: 'heavy', theme: 'Pours fire from afar behind a shield', core: 'Weapon • Missile Artillery',
    weapon: { kind: 'cannon', name: 'Flood cannon' },
    parts: {
      head: 'Rain visor',
      chest: 'Urn chest',
      waist: 'Spillway waist',
      armR: 'Pouring arm',
      armL: 'Vessel arm',
      legR: 'Current leg',
      legL: 'Eddy leg',
    },
  },
  Pisces: {
    sign: 'the fishes', armor: 'medium', theme: 'Swims the nebulae unseen', core: 'Athletic • Endurance',
    weapon: { kind: 'gun', name: 'Harpoon gun' },
    parts: {
      head: 'Gill mask',
      chest: 'Scale chest',
      waist: 'Ribbon waist',
      armR: 'Right fin',
      armL: 'Left fin',
      legR: 'Upstream fluke',
      legL: 'Downstream fluke',
    },
  },
});

/** What the items of one set, its weapon too, add to every skill of its category: [how many, the bonus], the most first. */
export const SET_BONUS = Object.freeze([[8, 10], [3, 5]]);
const FEWEST = Math.min(...SET_BONUS.map(([n]) => n));

/** The sets among `equipped` (the part in each slot, or null): { its name: the slots with its items }. Of two of its weapons one counts. */
export function setsIn(equipped) {
  const sets = {};
  for (const [slot, part] of Object.entries(equipped)) {
    if (!part || !SETS[part.make]) continue;
    const own = sets[part.make] ??= [];
    if (!MOUNTS[slot] || !own.some((x) => MOUNTS[x])) own.push(slot);
  }
  return sets;
}
/** The bonuses of the sets on `spec`: { make, count, bonus, category }. A part destroyed (`parts`, the conditions) no longer counts. */
export const setBonuses = (spec, parts = {}) => Object.entries(spec.sets ?? {}).map(([make, slots]) => {
  if (slots.length < FEWEST) return { bonus: 0 };
  const count = slots.filter((slot) => (parts[MOUNTS[slot]?.part ?? ITEMS[slot].parts[0]] ?? 0) < DESTROYED).length;
  return { make, count, bonus: SET_BONUS.find(([n]) => count >= n)?.[1] ?? 0, category: SETS[make].core };
}).filter((x) => x.bonus);
/** What the sets on `spec` add to the skills of `category`. */
export const setFor = (spec, category, parts = {}) => (Object.keys(spec.sets ?? {}).some((make) => SETS[make].core === category)
  ? setBonuses(spec, parts).reduce((sum, x) => sum + (x.category === category ? x.bonus : 0), 0) : 0);
