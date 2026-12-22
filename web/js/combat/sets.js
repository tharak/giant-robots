// The twelve sets of items, one for each sign of the zodiac. A set has seven body parts and a weapon, and each helps a skill
// that suits the set. Enough of them on a robot add a bonus to the set's category of skills.

import { ITEMS, MOUNTS, DESTROYED } from './robots.js';

/**
 * Each set: its `sign` and `theme`; `core`, the category of skills the whole set helps; its `weapon`, an attachment of that
 * `kind` (robots.js ATTACHMENTS) with a `name`; and its body `parts`, by slot (robots.js BODY_SLOTS), each with the skills it `helps`.
 */
export const SETS = Object.freeze({
  Aries: {
    sign: 'the ram', theme: 'Charges, and rams what it reaches', core: 'Athletic • Brawn',
    weapon: { kind: 'lance', name: 'Battering ram' },
    parts: {
      head: { name: 'Ram horns', helps: ['Weight-lifting'] },
      chest: { name: 'Fleece mantle', helps: ['Body Development'] },
      waist: { name: 'Charger waist', helps: ['Jumping'] },
      armR: { name: 'Butting shoulder', helps: ['Lance'] },
      armL: { name: 'Bracing arm', helps: ['Stun Removal'] },
      legR: { name: 'Trampling hoof', helps: ['Sprinting'] },
      legL: { name: 'Driving hoof', helps: ['Distance Running'] },
    },
  },
  Taurus: {
    sign: 'the bull', theme: 'Slow, thick and hard-hitting', core: 'Weapon • 2-Handed',
    weapon: { kind: 'hammer', name: 'Stampede maul' },
    parts: {
      head: { name: 'Bull horns', helps: ['Weight-lifting'] },
      chest: { name: 'Ox chest', helps: ['Body Development'] },
      waist: { name: 'Yoke belt', helps: ['Plate'] },
      armR: { name: 'Goring arm', helps: ['Hammer'] },
      armL: { name: 'Anvil arm', helps: ['Stun Removal'] },
      legR: { name: 'Stamping hoof', helps: ['Distance Running'] },
      legL: { name: 'Plough hoof', helps: ['Foraging'] },
    },
  },
  Gemini: {
    sign: 'the twins', theme: 'Two blades of one skill, and always in touch', core: 'Communications',
    weapon: { kind: 'knife', name: 'Twin daggers' },
    parts: {
      head: { name: 'Twin visor', helps: ['Observation'] },
      chest: { name: 'Mirror chest', helps: ['Swashbuckling'] },
      waist: { name: 'Joined waist', helps: ['Acrobatics'] },
      armR: { name: 'Castor\'s arm', helps: ['Knife'] },
      armL: { name: 'Pollux\'s arm', helps: ['Signaling'] },
      legR: { name: 'Castor\'s stride', helps: ['Sprinting'] },
      legL: { name: 'Pollux\'s stride', helps: ['Tumbling'] },
    },
  },
  Cancer: {
    sign: 'the crab', theme: 'A shell that outlasts the fight', core: 'Body Development',
    weapon: { kind: 'hammer', name: 'Shell crusher' },
    parts: {
      head: { name: 'Stalk eyes', helps: ['Alertness'] },
      chest: { name: 'Carapace', helps: ['Body Development'] },
      waist: { name: 'Shell girdle', helps: ['Chain'] },
      armR: { name: 'Crusher claw', helps: ['Hammer'] },
      armL: { name: 'Cutter claw', helps: ['Swashbuckling'] },
      legR: { name: 'Sidestep leg', helps: ['Tumbling'] },
      legL: { name: 'Tidal leg', helps: ['Swimming'] },
    },
  },
  Leo: {
    sign: 'the lion', theme: 'Leads from the front, blade in hand', core: 'Weapon • 1-H Edged',
    weapon: { kind: 'saber', name: 'King\'s fang' },
    parts: {
      head: { name: 'Mane crest', helps: ['Signaling'] },
      chest: { name: 'Proud chest', helps: ['Stun Removal'] },
      waist: { name: 'Tail guard', helps: ['Swashbuckling'] },
      armR: { name: 'Right paw', helps: ['Saber'] },
      armL: { name: 'Left paw', helps: ['Climbing'] },
      legR: { name: 'Pouncing leg', helps: ['Jumping'] },
      legL: { name: 'Prowling leg', helps: ['Hiding'] },
    },
  },
  Virgo: {
    sign: 'the maiden', theme: 'Reaps the land and lives off it', core: 'Outdoor • Environmental',
    weapon: { kind: 'axe', name: 'Harvest scythe' },
    parts: {
      head: { name: 'Wheat crown', helps: ['Alertness'] },
      chest: { name: 'Harvest robe', helps: ['Survival'] },
      waist: { name: 'Sheaf sash', helps: ['Swashbuckling'] },
      armR: { name: 'Reaping arm', helps: ['Axe'] },
      armL: { name: 'Gathering arm', helps: ['Foraging'] },
      legR: { name: 'Furrow step', helps: ['Distance Running'] },
      legL: { name: 'Orchard step', helps: ['Climbing'] },
    },
  },
  Libra: {
    sign: 'the scales', theme: 'Never off balance, on the ground or over it', core: 'Athletic • Gymnastics',
    weapon: { kind: 'saber', name: 'Blade of justice' },
    parts: {
      head: { name: 'Pointer crest', helps: ['Observation'] },
      chest: { name: 'Fulcrum chest', helps: ['Stun Removal'] },
      waist: { name: 'Beam waist', helps: ['Acrobatics'] },
      armR: { name: 'Right pan', helps: ['Saber'] },
      armL: { name: 'Left pan', helps: ['Swashbuckling'] },
      legR: { name: 'Plumb leg', helps: ['Tumbling'] },
      legL: { name: 'Counterweight leg', helps: ['Flying/Gliding'] },
    },
  },
  Scorpio: {
    sign: 'the scorpion', theme: 'Hides, grips and stings', core: 'Subterfuge • Stealth',
    weapon: { kind: 'knife', name: 'Stinger' },
    parts: {
      head: { name: 'Many-eyed mask', helps: ['Locate Hidden'] },
      chest: { name: 'Chitin plate', helps: ['Body Development'] },
      waist: { name: 'Tail coil', helps: ['Swashbuckling'] },
      armR: { name: 'Pincer arm', helps: ['Scaling'] },
      armL: { name: 'Venom arm', helps: ['Knife'] },
      legR: { name: 'Skittering leg', helps: ['Climbing'] },
      legL: { name: 'Burrowing leg', helps: ['Hiding'] },
    },
  },
  Sagittarius: {
    sign: 'the archer', theme: 'Runs, sees far and shoots', core: 'Weapon • Missile',
    weapon: { kind: 'rifle', name: 'Centaur\'s bow' },
    parts: {
      head: { name: 'Hunter\'s hood', helps: ['Observation'] },
      chest: { name: 'Quiver chest', helps: ['Survival'] },
      waist: { name: 'Centaur waist', helps: ['Jumping'] },
      armR: { name: 'Drawing arm', helps: ['Rifle'] },
      armL: { name: 'Bow arm', helps: ['Locate Hidden'] },
      legR: { name: 'Galloping leg', helps: ['Distance Running'] },
      legL: { name: 'Cantering leg', helps: ['Sprinting'] },
    },
  },
  Capricorn: {
    sign: 'the sea-goat', theme: 'Climbs anything and does not flinch', core: 'Self Control',
    weapon: { kind: 'lance', name: 'Horn pike' },
    parts: {
      head: { name: 'Ibex horns', helps: ['Weight-lifting'] },
      chest: { name: 'Crag chest', helps: ['Plate'] },
      waist: { name: 'Fishtail waist', helps: ['Swimming'] },
      armR: { name: 'Summit arm', helps: ['Scaling'] },
      armL: { name: 'Ledge arm', helps: ['Lance'] },
      legR: { name: 'Cliff hoof', helps: ['Climbing'] },
      legL: { name: 'Scree hoof', helps: ['Jumping'] },
    },
  },
  Aquarius: {
    sign: 'the water-bearer', theme: 'Pours fire from afar behind a shield', core: 'Weapon • Missile Artillery',
    weapon: { kind: 'cannon', name: 'Flood cannon' },
    parts: {
      head: { name: 'Rain visor', helps: ['Locate Hidden'] },
      chest: { name: 'Urn chest', helps: ['Body Development'] },
      waist: { name: 'Spillway waist', helps: ['Diving'] },
      armR: { name: 'Pouring arm', helps: ['Cannon'] },
      armL: { name: 'Vessel arm', helps: ['Foraging'] },
      legR: { name: 'Current leg', helps: ['Swimming'] },
      legL: { name: 'Eddy leg', helps: ['Flying/Gliding'] },
    },
  },
  Pisces: {
    sign: 'the fishes', theme: 'Swims the nebulae unseen', core: 'Athletic • Endurance',
    weapon: { kind: 'lance', name: 'Trident' },
    parts: {
      head: { name: 'Gill mask', helps: ['Swimming'] },
      chest: { name: 'Scale chest', helps: ['Chain'] },
      waist: { name: 'Ribbon waist', helps: ['Diving'] },
      armR: { name: 'Right fin', helps: ['Lance'] },
      armL: { name: 'Left fin', helps: ['Tumbling'] },
      legR: { name: 'Upstream fluke', helps: ['Sprinting'] },
      legL: { name: 'Downstream fluke', helps: ['Hiding'] },
    },
  },
});

/** What the items of one set, its weapon too, add to every skill of its category: [how many, the bonus], the most first. */
export const SET_BONUS = Object.freeze([[8, 10], [3, 5]]);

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
  const count = slots.filter((slot) => (parts[MOUNTS[slot]?.part ?? ITEMS[slot].parts[0]] ?? 0) < DESTROYED).length;
  return { make, count, bonus: SET_BONUS.find(([n]) => count >= n)?.[1] ?? 0, category: SETS[make].core };
}).filter((x) => x.bonus);
/** What the sets on `spec` add to the skills of `category`. */
export const setFor = (spec, category, parts = {}) => setBonuses(spec, parts).reduce((sum, x) => sum + (x.category === category ? x.bonus : 0), 0);
