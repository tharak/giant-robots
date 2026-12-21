// Rolemaster's full list of skills (tables T-2.5 and T-2.8), what a Fighter pays for them, and what each
// could do in the game. Nine of them work on the map (MAP_SKILLS): `explore` turns them into how
// far a robot sees, how far it moves and so on, in the game's own units. The lab has no map: these are
// the figures the game would use.

/**
 * How ranks count (table T-2.2): no rank at all, then each rank up to 10, up to 20, up to 30 and past them, for the
 * category, then for the skill. Null: the category has no ranks of its own.
 */
const PROGRESSIONS = Object.freeze({
  standard: { category: [-15, 2, 1, 0.5, 0], skill: [-15, 3, 2, 1, 0.5] },
  combined: { category: null, skill: [-30, 5, 3, 1.5, 0.5] },
  limited: { category: null, skill: [0, 1, 1, 0.5, 0] },
  special: { category: null, skill: [0, 6, 5, 4, 3] },
});

// What a skill is for. A use starts with its kind: `!` in the lab's fights, `+` on the map (worked out by
// explore), `?` could work, by the rule or the perk it names; no use is written as ''.
const KINDS = Object.freeze({ '!': 'fight', '+': 'map', '?': 'could' });

const cat = (stats, costs, skills, progression = 'standard', profession = 0) => ({ stats: stats.split('/'), costs, skills, progression, profession });
const none = (names) => Object.fromEntries(names.split('|').map((n) => [n, '']));

/** Every category: its three stats, a Fighter's cost for each rank of a level, and its skills with their uses. `costs` of a weapon category are the ones the book lists there; a Fighter deals the seven out as it likes. */
const LIST = {
  'Armor • Light': cat('ag/st/ag', [1, 1, 1], { 'Soft Leather': '?Light armor slows no one here, so nothing', 'Rigid Leather': '?Light armor slows no one here, so nothing' }, 'standard', 10),
  'Armor • Medium': cat('st/ag/st', [2, 2, 2], { Chain: '?Takes less off its moves and defence for medium armor' }, 'standard', 10),
  'Armor • Heavy': cat('st/ag/st', [2, 2, 2], { Plate: '?Takes less off its moves and defence for heavy armor' }, 'standard', 10),
  'Artistic • Active': cat('pr/em/ag', [2, 5], none('Acting|Dancing|Mimery|Mimicry|Play Instrument|Poetic Improvisation|Singing|Tale Telling|Ventriloquism')),
  'Artistic • Passive': cat('em/in/pr', [2, 5], none('Music|Painting|Poetry|Sculpting')),
  'Athletic • Brawn': cat('st/co/ag', [2, 5], { ...none('Athletic Games (Brawn)'), Jumping: '?Crosses one hex below land in a leap', 'Weight-lifting': '?Carries minerals home, or a damaged ally' }),
  'Athletic • Endurance': cat('co/ag/st', [2, 6], { ...none('Athletic Games (Endurance)|Rowing'), 'Distance Running': '+Moves: hexes it walks in a round', Scaling: '?Attacks from below at no loss, if height ever counts', Sprinting: '?One long move, then a round without one', Swimming: '?Nothing now: below land is empty space, so Flying/Gliding does it' }),
  'Athletic • Gymnastics': cat('ag/qu/ag', [2, 5], { ...none('Athletic Games (Gymnastics)|Contortions|Juggling'), Acrobatics: '?Walks on past a unit it meets (as the perk Charge, with no kill)', Climbing: '+Walks onto above-land hexes', Diving: '?Steps to a free hex when killed (the perk Evasive)', 'Flying/Gliding': '+Crosses below-land hexes', Tumbling: '?Steps back when it is stopped (the perk Retreat)' }),
  'Awareness • Perceptions': cat('in/sd/in', [2, 9], { Alertness: '+Notices a warning of the sensor, past what the pilot reads alone', 'Sense Ambush': '?The perks Sneak attack and Ambush do not work on it' }, 'limited'),
  'Awareness • Searching': cat('in/re/sd', [2, 5], { 'Detect Traps': '?Sees traps, if the game gets them', 'Lie Perception': '', 'Locate Hidden': '+Sees robots that hide, from further', Observation: '+Vision: how far the pilot sees, and with the sensor\'s bonus, how far the robot detects', 'Poison Perception': '', 'Reading Tracks': '?Shows which units crossed a hex last round', Surveillance: '?Sees better the longer it stands still', Tracking: '?Keeps a unit it has seen in sight for a round more' }),
  'Awareness • Senses': cat('in/sd/in', [2, 6], { 'Direction Sense': '?Moves at no loss in a nebula or out of sight', 'Sense Awareness': '?Sees over higher ground (the perk Sensor array)', 'Situational Awareness': '?In a fight, two attackers get no advantage on it', 'Time Sense': '' }),
  'Body Development': cat('co/sd/co', [2, 5], { 'Body Development': '!Its hull' }, 'special', 10),
  'Combat Maneuvers': cat('ag/qu/sd', [3, 9], { 'Mounted Combat': '', Quickdraw: '?Acts earlier in the first round', Swashbuckling: '?Defends better in light armor', 'Two-weapon Combat': '?Attacks with both hands' }, 'combined', 10),
  Communications: cat('re/me/em', [3, 3, 3], { 'Language (spoken)': '', 'Language (written)': '', 'Lip Reading': '?Shows an enemy order nearby', Signaling: '+Takes orders when cut off from its side' }),
  Crafts: cat('ag/me/sd', [4, 10], { ...none('Cooking|Leather-crafts|Rope Mastery|Wood-crafts|Other craft'), 'Metal-crafts': '?Repairs a part between fights', 'Stone-crafts': '?Cheaper towers' }, 'combined'),
  'Directed Spells': cat('ag/sd/ag', [20], none('Directed attack')),
  Influence: cat('pr/em/in', [2, 7], { ...none('Interrogation|Public Speaking|Seduction'), Bribery: '?Turns a rebel for minerals', Diplomacy: '?Its kills cost less regard (the perk Discreet)', Duping: '?Shows enemies a false order', Leadership: '?Units beside it do not rebel (the perk Loyal, shared)', Trading: '?Sells minerals or stats for more' }),
  'Lore • General': cat('me/re/me', [1, 3], { ...none('Flora Lore|Heraldry|History|Philosophy|Religion'), 'Fauna Lore': '?Knows where a bunny will flee', 'Race Lore': '?Shows a rival robot\'s stats and skills', 'Region Lore': '?Starts knowing the ground around its ship' }),
  'Lore • Magical': cat('me/re/me', [6], { 'Artifact Lore': '?Gets more from a derelict mothership', 'Spell Lore': '', 'Undead Lore': '?Fights zombies better' }),
  'Lore • Obscure': cat('me/re/me', [3, 7], none('Demon/Devil Lore|Dragon Lore|Faerie Lore|Xeno-Lores')),
  'Lore • Technical': cat('me/re/me', [2, 6], { ...none('Herb Lore|Lock Lore|Poison Lore|Trading Lore'), 'Metal Lore': '?Sees what minerals a hex holds in the shadow', 'Stone Lore': '?Sees what minerals a hex holds in the shadow' }),
  'Martial Arts • Striking': cat('st/ag/st', [3, 5], { Boxing: '', Tackling: '?Knocks down in place of a wound' }),
  'Outdoor • Animal': cat('em/ag/em', [1, 4], none('Animal Handling|Animal Training|Driving|Riding')),
  'Outdoor • Environmental': cat('sd/in/me', [2, 5], { ...none('Weather Watching'), Caving: '?Moves at no loss in a nebula', Foraging: '+Collects minerals from hexes further off', Hunting: '?Bunnies and other pests do not get away', 'Star-gazing': '?Sees further from above-land hexes', Survival: '?Costs no upkeep away from its provinces' }),
  'Power Awareness': cat('em/in/pr', [8], none('Attunement|Read Runes')),
  'Power Point Development': cat('realm', [20], none('Power Point Development'), 'special'),
  'Science/Analytic • Basic': cat('re/me/re', [3, 6], { 'Basic Math': '', Research: '?Learns ranks faster' }),
  'Science/Analytic • Specialized': cat('re/me/re', [12], none('Advanced Math|Alchemy|Anthropology|Other specialized science'), 'combined'),
  'Self Control': cat('sd/pr/sd', [2, 6], { ...none('Meditation|Mnemonics'), Frenzy: '?Attacks better and cannot parry', 'Stun Removal': '!Shakes off turns of stun' }),
  'Spells • Own Realm Closed Lists': cat('realm', [40], none('Spell list'), 'limited'),
  'Spells • Own Realm Open Lists': cat('realm', [25], none('Spell list'), 'limited'),
  'Spells • Own Realm Own Base Lists': cat('realm', null, none('Spell list'), 'limited'),
  'Subterfuge • Attack': cat('ag/sd/in', [6, 10], { Ambush: '?Strikes harder from hiding, or picks the part it hits', 'Silent Attack': '?Its shots land first (the perk Sneak attack)' }),
  'Subterfuge • Mechanics': cat('in/ag/re', [3, 8], { ...none('Picking Locks|Using/Removing Poison'), Camouflage: '?Hides out of the shadow too, while it stands still', 'Disarming Traps': '?Takes a trap away, if the game gets them', Disguise: '?Looks like a rival\'s robot from far', 'Setting Traps': '?Leaves a trap on a hex, if the game gets them' }),
  'Subterfuge • Stealth': cat('ag/sd/in', [2, 5], { Hiding: '+In shadow, enemies see it only from nearer', 'Picking Pockets': '?Takes minerals from the hex beside it', Stalking: '?Keeps hidden in a round it moved', Trickery: '' }),
  'Technical/Trade • General': cat('re/me/sd', [3, 7], { ...none('Begging|Gambling|Tactical Games|Using Prepared Herbs'), 'First Aid': '?Stops a leak on an ally beside it', Mapping: '?Hexes it has seen stay known', 'Operating Equipment': '?A tower fires better with it inside', Orienteering: '?Plans a walk over two rounds', Sailing: '?Moves at no loss through space, as a ship' }),
  'Technical/Trade • Professional': cat('re/me/in', [8], { Diagnostics: '?Shows the state of an enemy\'s parts', Engineering: '?Builds a tower where it stands', Mechanition: '?Restores a derelict mothership sooner', Mining: '?Its hex makes one more mineral (the perk Prospector)', 'Second Aid': '?Repairs a destroyed part' }, 'combined'),
  'Technical/Trade • Vocational': cat('me/in/re', [5, 12], { ...none('Appraisal|Evaluate Metal|Evaluate Stone'), Administration: '?Its province pays less upkeep (the perk Frugal, shared)', 'Boat Pilot': '', 'Evaluate Armor': '?Shows an enemy\'s weakest armor', 'Evaluate Weapon': '?Shows an enemy\'s attack', Navigation: '?Jumps to another province of its side', Tactics: '?Its side acts earlier in the round' }, 'combined'),
  Urban: cat('in/pr/re', [2, 4], { ...none('Contacting|Mingling|Streetwise'), Scrounging: '?Gets the minerals of what it helped kill (the perk Salvager)' }),
  ...Object.fromEntries([['1-H Concussion', 'st/ag/st', [1, 5], ''], ['1-H Edged', 'st/ag/st', [2, 5], '!Sabers, axes and knives'], ['2-Handed', 'st/ag/st', [2, 7], '!Hammers'], ['Missile', 'ag/st/ag', [2, 7], '!Rifles'], ['Missile Artillery', 'in/ag/re', [2, 7], '!Cannons'], ['Pole Arms', 'st/ag/st', [5], '!Lances'], ['Thrown', 'ag/st/ag', [5], '']]
    .map(([id, stats, costs, use]) => [`Weapon • ${id}`, cat(stats, costs, { 'One skill for each weapon': use }, 'standard', 20)])),
};
export const CATEGORIES = Object.freeze(LIST);

/** Every skill as a row: its category, name, kind ('fight', 'map', 'could' or 'none') and what it does. */
export const SKILLS = Object.freeze(Object.entries(CATEGORIES).flatMap(([category, c]) => Object.entries(c.skills)
  .map(([name, use]) => ({ category, name, kind: KINDS[use[0]] ?? 'none', does: use.slice(1) }))));
export const MAP_SKILLS = Object.freeze(SKILLS.filter((s) => s.kind === 'map').map((s) => s.name));
const categoryOf = Object.fromEntries(SKILLS.map((s) => [s.name, s.category]));

/** Ranks from adolescence, a Common Man's (table T-1.6): those of the map's skills and their categories. */
const ADOLESCENCE = Object.freeze({
  categories: { 'Athletic • Endurance': 1, 'Athletic • Gymnastics': 1, 'Awareness • Searching': 1, Communications: 1, 'Outdoor • Environmental': 2, 'Subterfuge • Stealth': 1 },
  skills: { Hiding: 1, Alertness: 2 },
});

const count = ([untrained, ...each], n) => (n === 0 ? untrained : Math.round(each.reduce((sum, worth, i) => sum + worth * Math.max(0, Math.min(n - 10 * i, i === 3 ? Infinity : 10)), 0)));

/**
 * Professions, rolled and not chosen: what each pays for the ranks of a level (`weapons`: of its first category of weapon and
 * of its second), and what it adds (tables T-1.4 and T-2.8). The Scout is ours: the Thief and the Bard in one, with the better of
 * the two in everything. The Fighter's costs and bonuses are those of CATEGORIES.
 */
export const PROFESSIONS = Object.freeze({
  Fighter: { weapons: [[1, 5], [2, 5]], costs: {}, bonuses: {} },
  Rogue: {
    weapons: [[2, 5], [3, 8]],
    costs: { 'Athletic • Endurance': [2, 5], 'Athletic • Gymnastics': [1, 5], 'Awareness • Perceptions': [2, 6], 'Awareness • Searching': [1, 5], 'Body Development': [3, 9], 'Outdoor • Environmental': [2, 4], 'Subterfuge • Stealth': [1, 3] },
    bonuses: { Weapon: 15, 'Body Development': 5, 'Athletic • Gymnastics': 5, 'Awareness • Perceptions': 5, 'Awareness • Searching': 5, 'Subterfuge • Stealth': 10 },
  },
  Ranger: {
    weapons: [[3, 7], [4]],
    costs: { 'Athletic • Endurance': [1, 5], 'Athletic • Gymnastics': [3, 6], 'Awareness • Perceptions': [3, 12], 'Awareness • Searching': [1, 4], 'Body Development': [4, 12], 'Outdoor • Environmental': [1, 3], 'Self Control': [2, 7], 'Subterfuge • Stealth': [1, 5] },
    bonuses: { Weapon: 5, 'Body Development': 5, 'Athletic • Endurance': 5, 'Athletic • Gymnastics': 5, 'Awareness • Perceptions': 10, 'Awareness • Searching': 10, 'Outdoor • Environmental': 20, 'Subterfuge • Stealth': 5 },
  },
  Scout: {
    weapons: [[2, 7], [3, 8]],
    costs: { 'Athletic • Endurance': [2, 7], 'Athletic • Gymnastics': [1, 3], 'Awareness • Perceptions': [2, 5], 'Awareness • Searching': [1, 3], 'Body Development': [5, 12], Communications: [1, 1, 1], 'Outdoor • Environmental': [2, 6], 'Subterfuge • Stealth': [1, 3] },
    bonuses: { Weapon: 10, 'Body Development': 5, 'Athletic • Gymnastics': 5, 'Awareness • Perceptions': 10, 'Awareness • Searching': 10, Communications: 5, 'Self Control': 5, 'Subterfuge • Stealth': 15 },
  },
});
const isFighter = (pilot) => !pilot?.profession || pilot.profession === 'Fighter';
/** What the pilot's profession adds to the skills of `category`. A pilot with none is a Fighter. */
export const professionBonus = (pilot, category) => (isFighter(pilot) ? CATEGORIES[category].profession
  : PROFESSIONS[pilot.profession].bonuses[category.startsWith('Weapon • ') ? 'Weapon' : category] ?? 0);
/** What the ranks of a level in `category`, no weapon's, cost the pilot. */
export const costsFor = (pilot, category) => (isFighter(pilot) ? null : PROFESSIONS[pilot.profession].costs[category]) ?? CATEGORIES[category].costs;

/** What `ranks` of a category bring to its skills. */
export const categoryRanks = (category, ranks) => { const p = PROGRESSIONS[CATEGORIES[category].progression]; return p.category ? count(p.category, ranks) : 0; };
/** What `ranks` of a skill of `category` bring. */
export const skillRanks = (category, ranks) => count(PROGRESSIONS[CATEGORIES[category].progression].skill, ranks);

/** What the ranks in `learnt` ({ categories, skills }) cost in development points. */
export function costOf(learnt) {
  const pay = (category, n) => {
    const { costs } = CATEGORIES[category];
    if (n > costs.length) throw new Error(`${n} ranks of ${category} in a level`);
    return costs.slice(0, n).reduce((a, x) => a + x, 0);
  };
  return Object.entries(learnt.categories).reduce((sum, [c, n]) => sum + pay(c, n), 0)
    + Object.entries(learnt.skills).reduce((sum, [s, n]) => sum + pay(categoryOf[s], n), 0);
}

/** The total of the map skill `name`: ranks and the three stats, `bonusOf` giving the bonus of each. */
export function skillTotal(name, bonusOf, pilot) {
  const { learnt } = pilot;
  const category = categoryOf[name];
  const c = CATEGORIES[category];
  return c.stats.reduce((sum, s) => sum + bonusOf(s), 0) + professionBonus(pilot, category)
    + categoryRanks(category, (ADOLESCENCE.categories[category] ?? 0) + (learnt.categories[category] ?? 0))
    + skillRanks(category, (ADOLESCENCE.skills[name] ?? 0) + (learnt.skills[name] ?? 0));
}

/** A total as a step: −1 under 0, 0 from 0, 1 from 15, 2 from 30. */
export const step = (total) => (total < 0 ? -1 : total < 15 ? 0 : total < 30 ? 1 : 2);

/** What every robot of the game does today: the steps are counted from it. */
export const USUAL = Object.freeze({ vision: 3, moves: 2 });

/**
 * What a robot can do on the map. `total(name)`: its skill's total, less what armor and damage take.
 * `own`: its pilot's Observation without the sensor. The sensor's bonus lets
 * the robot detect further than the pilot reads alone: there it only gives a warning, which the pilot may
 * miss (percentile.js notices).
 * But for that no dice: a player has to know what a robot sees and reaches while planning.
 */
export function explore(total, own) {
  const s = (name) => step(total(name));
  const detects = USUAL.vision + s('Observation');
  const vision = Math.min(detects, USUAL.vision + step(own));
  const cross = (name) => [null, 2, 1, 1][s(name) + 1];
  return {
    vision,
    detects,
    moves: USUAL.moves + s('Distance Running'),
    // Moves a hex of that terrain costs, or null: it cannot go there.
    above: cross('Climbing'),
    below: cross('Flying/Gliding'),
    // Hexes an enemy's vision is short by, when the robot stands in shadow; and how many of them it undoes.
    hidden: Math.max(0, s('Hiding')),
    finds: Math.max(0, s('Locate Hidden')),
    // Hexes away it collects minerals from; whether it takes orders cut off.
    collects: Math.max(0, s('Foraging')),
    relay: s('Signaling') > 0,
  };
}
