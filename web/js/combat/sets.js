// The twelve sets of parts, one for each sign of the zodiac: the designs of body parts. A part of a set is rolled like any
// other and helps what its slot does; enough parts of one set on a robot add a bonus to the set's category of skills.

import { ITEMS, DESTROYED } from './robots.js';

/**
 * Each set: its `sign`, `theme` and `core`, the category of skills it helps, and the core that suits it; `attachments`, one of each size that
 * go with it, light, medium and heavy; and the name of each of its body `parts`, by slot (robots.js BODY_SLOTS).
 */
export const SETS = Object.freeze({
  Aries: {
    sign: 'the ram', theme: 'Charges and rams, with no weapon at all', core: 'Athletic • Brawn', attachments: ['antenna', 'propulsor', 'plating'],
    parts: { head: 'Ram horns', chest: 'Fleece mantle', waist: 'Charger waist', armR: 'Butting shoulder', armL: 'Bracing arm', legR: 'Trampling hoof', legL: 'Driving hoof' },
  },
  Taurus: {
    sign: 'the bull', theme: 'Slow, thick and hard-hitting', core: 'Weapon • 2-Handed', attachments: ['antenna', 'hammer', 'plating'],
    parts: { head: 'Bull horns', chest: 'Ox chest', waist: 'Yoke belt', armR: 'Goring arm', armL: 'Anvil arm', legR: 'Stamping hoof', legL: 'Plough hoof' },
  },
  Gemini: {
    sign: 'the twins', theme: 'Two blades of one skill, and always in touch', core: 'Communications', attachments: ['antenna', 'saber', 'axe'],
    parts: { head: 'Twin visor', chest: 'Mirror chest', waist: 'Joined waist', armR: 'Castor\'s arm', armL: 'Pollux\'s arm', legR: 'Castor\'s stride', legL: 'Pollux\'s stride' },
  },
  Cancer: {
    sign: 'the crab', theme: 'A shell that outlasts the fight', core: 'Body Development', attachments: ['sensor', 'shield', 'plating'],
    parts: { head: 'Stalk eyes', chest: 'Carapace', waist: 'Shell girdle', armR: 'Crusher claw', armL: 'Cutter claw', legR: 'Sidestep leg', legL: 'Tidal leg' },
  },
  Leo: {
    sign: 'the lion', theme: 'Leads from the front, blade in hand', core: 'Weapon • 1-H Edged', attachments: ['antenna', 'saber', 'axe'],
    parts: { head: 'Mane crest', chest: 'Proud chest', waist: 'Tail guard', armR: 'Right paw', armL: 'Left paw', legR: 'Pouncing leg', legL: 'Prowling leg' },
  },
  Virgo: {
    sign: 'the maiden', theme: 'Reaps the land and lives off it', core: 'Outdoor • Environmental', attachments: ['sensor', 'saber', 'cargo'],
    parts: { head: 'Wheat crown', chest: 'Harvest robe', waist: 'Sheaf sash', armR: 'Reaping arm', armL: 'Gathering arm', legR: 'Furrow step', legL: 'Orchard step' },
  },
  Libra: {
    sign: 'the scales', theme: 'Never off balance, on the ground or over it', core: 'Athletic • Gymnastics', attachments: ['knife', 'gyro', 'jetpack'],
    parts: { head: 'Pointer crest', chest: 'Fulcrum chest', waist: 'Beam waist', armR: 'Right pan', armL: 'Left pan', legR: 'Plumb leg', legL: 'Counterweight leg' },
  },
  Scorpio: {
    sign: 'the scorpion', theme: 'Hides, grips and stings', core: 'Subterfuge • Stealth', attachments: ['knife', 'grapple', 'camouflage'],
    parts: { head: 'Many-eyed mask', chest: 'Chitin plate', waist: 'Tail coil', armR: 'Pincer arm', armL: 'Venom arm', legR: 'Skittering leg', legL: 'Burrowing leg' },
  },
  Sagittarius: {
    sign: 'the archer', theme: 'Runs, sees far and shoots', core: 'Weapon • Missile', attachments: ['sensor', 'propulsor', 'rifle'],
    parts: { head: 'Hunter\'s hood', chest: 'Quiver chest', waist: 'Centaur waist', armR: 'Drawing arm', armL: 'Bow arm', legR: 'Galloping leg', legL: 'Cantering leg' },
  },
  Capricorn: {
    sign: 'the sea-goat', theme: 'Climbs anything and does not flinch', core: 'Self Control', attachments: ['antenna', 'grapple', 'lance'],
    parts: { head: 'Ibex horns', chest: 'Crag chest', waist: 'Fishtail waist', armR: 'Summit arm', armL: 'Ledge arm', legR: 'Cliff hoof', legL: 'Scree hoof' },
  },
  Aquarius: {
    sign: 'the water-bearer', theme: 'Pours fire from afar behind a shield', core: 'Weapon • Missile Artillery', attachments: ['sensor', 'shield', 'cannon'],
    parts: { head: 'Rain visor', chest: 'Urn chest', waist: 'Spillway waist', armR: 'Pouring arm', armL: 'Vessel arm', legR: 'Current leg', legL: 'Eddy leg' },
  },
  Pisces: {
    sign: 'the fishes', theme: 'Swims the nebulae unseen', core: 'Athletic • Endurance', attachments: ['knife', 'propulsor', 'camouflage'],
    parts: { head: 'Gill mask', chest: 'Scale chest', waist: 'Ribbon waist', armR: 'Right fin', armL: 'Left fin', legR: 'Upstream fluke', legL: 'Downstream fluke' },
  },
});

/** What parts of one set add to every skill of its category: [how many, the bonus], the most first. */
export const SET_BONUS = Object.freeze([[7, 10], [3, 5]]);

/** The sets among `equipped` (the part in each slot, or null): { its name: the slots with its parts }. */
export function setsIn(equipped) {
  const sets = {};
  for (const [slot, part] of Object.entries(equipped)) if (part && SETS[part.make]) (sets[part.make] ??= []).push(slot);
  return sets;
}
/** The bonuses of the sets on `spec`: { make, count, bonus, category }. A part destroyed (`parts`, the conditions) no longer counts. */
export const setBonuses = (spec, parts = {}) => Object.entries(spec.sets ?? {}).map(([make, slots]) => {
  const count = slots.filter((slot) => (parts[ITEMS[slot].parts[0]] ?? 0) < DESTROYED).length;
  return { make, count, bonus: SET_BONUS.find(([n]) => count >= n)?.[1] ?? 0, category: SETS[make].core };
}).filter((x) => x.bonus);
/** What the sets on `spec` add to the skills of `category`. */
export const setFor = (spec, category, parts = {}) => setBonuses(spec, parts).reduce((sum, x) => sum + (x.category === category ? x.bonus : 0), 0);
