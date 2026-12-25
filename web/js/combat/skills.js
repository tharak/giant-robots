// Rolemaster's full list of skills (table T-2.5) and what each could do in the game. `explore` turns some of those in use into how far a robot moves, what it crosses and
// so on, in the game's own units; the others are rolled or added where they are used.

/**
 * How ranks count (table T-2.2): no rank at all, then each rank up to 10, up to 20, up to 30 and past them, for the
 * category, then for the skill. Null: the category has no ranks of its own.
 */
const PROGRESSIONS = Object.freeze({
  standard: { category: [-15, 2, 1, 0.5, 0], skill: [-15, 3, 2, 1, 0.5] },
  combined: { category: null, skill: [-30, 5, 3, 1.5, 0.5] },
  limited: { category: null, skill: [0, 1, 1, 0.5, 0] },
  special: { category: null, skill: [0, 6, 5, 4, 3] },
  // Ours: every pilot's weapons have two ranks a level, and rise with defence, so that equals miss as often at any level.
  weapons: { category: null, skill: [-30, 3.5, 2.5, 1.5, 0.5] },
});

// What a skill is for. A use starts with its kind: `!` in use, `?` an idea for what it could do; no use is written as ''.
const KINDS = Object.freeze({ '!': 'used', '?': 'could' });

const cat = (stats, skills, progression = 'standard', profession = 0) => ({ stats: stats.split('/'), skills, progression, profession });
const none = (names) => Object.fromEntries(names.split('|').map((n) => [n, '']));

/** The category of every weapon a robot carries. Every pilot prefers it (hangar.js rollLikes). */
export const WEAPONS_CATEGORY = 'Weapons';

/** Every category: its three stats, and its skills with their uses. */
const LIST = {
  'Armor • Light': cat('ag/st/ag', { 'Soft Leather': '?Light armor slows no one here, so nothing', 'Rigid Leather': '?Light armor slows no one here, so nothing' }, 'standard', 10),
  'Armor • Medium': cat('st/ag/st', { Chain: '!Takes the burden of medium armor off its maneuvers, down to half' }, 'standard', 10),
  'Armor • Heavy': cat('st/ag/st', { Plate: '!Takes the burden of heavy armor off its maneuvers, down to half' }, 'standard', 10),
  'Artistic • Active': cat('pr/em/ag', none('Acting|Dancing|Mimery|Mimicry|Play Instrument|Poetic Improvisation|Singing|Tale Telling|Ventriloquism')),
  'Artistic • Passive': cat('em/in/pr', none('Music|Painting|Poetry|Sculpting')),
  'Athletic • Brawn': cat('st/co/ag', { ...none('Athletic Games (Brawn)'), Jumping: '!Leaps over open space, on a roll: the better of it and Flying/Gliding counts', 'Weight-lifting': '!Ramming: what a robot with no weapon attacks with' }),
  'Athletic • Endurance': cat('co/ag/st', { ...none('Athletic Games (Endurance)|Rowing'), 'Distance Running': '!Moves: hexes it walks in a round', Scaling: '!Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts', Sprinting: '!Runs 2 hexes further, on a roll', Swimming: '!Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both' }),
  'Athletic • Gymnastics': cat('ag/qu/ag', { ...none('Athletic Games (Gymnastics)|Contortions|Juggling'), Acrobatics: '!Springs back up when a critical knocks it down: a roll past 100', Climbing: '!Climbs onto asteroids and mountains, on a roll, and hides there', Diving: '!Dives clear: adds to the pilot\'s roll to eject when the robot is out', 'Flying/Gliding': '!Glides over open space and water, on a roll', Tumbling: '!Rolls with a blow: a roll past 100 takes a round off a critical\'s stun' }),
  'Awareness • Perceptions': cat('in/sd/in', { Alertness: '?Notices one that moves while it hides', 'Sense Ambush': '?A robot that strikes it from hiding gets no bonus for surprise' }, 'limited'),
  'Awareness • Searching': cat('in/re/sd', { 'Detect Traps': '?Sees traps, if the game gets them', 'Lie Perception': '', 'Locate Hidden': '!Finds the hidden robot its Observation only senses, on a roll past 100', Observation: '!Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there', 'Poison Perception': '', 'Reading Tracks': '?Shows which units crossed a hex last round', Surveillance: '?Notices better the longer it stands still', Tracking: '?Keeps a hidden robot it noticed in sight for a round more' }),
  'Awareness • Senses': cat('in/sd/in', { 'Direction Sense': '', 'Sense Awareness': '?Notices over higher ground', 'Situational Awareness': '?Two attackers get no advantage on it', 'Time Sense': '' }),
  'Body Development': cat('co/sd/co', { 'Body Development': '!Its hull' }, 'special', 10),
  'Combat Maneuvers': cat('ag/qu/sd', { 'Mounted Combat': '', Quickdraw: '?Acts earlier in the first round', Swashbuckling: '!Dodging: all of it is defence (DB), the less the heavier the armor', 'Two-weapon Combat': '?Attacks with both hands' }, 'combined', 10),
  Communications: cat('re/me/em', { 'Language (spoken)': '', 'Language (written)': '', 'Lip Reading': '?Shows an enemy order nearby', Signaling: '!A relay it carries sends energy a hex further a step' }),
  Crafts: cat('ag/me/sd', { ...none('Cooking|Leather-crafts|Rope Mastery|Wood-crafts|Other craft'), 'Metal-crafts': '!Its repair arm gives more of the hull back a round', 'Stone-crafts': '?Cheaper towers' }, 'combined'),
  'Directed Spells': cat('ag/sd/ag', none('Directed attack')),
  Influence: cat('pr/em/in', { ...none('Interrogation|Public Speaking|Seduction'), Bribery: '?Turns a scavenger for minerals', Diplomacy: '?Its kills cost less regard', Duping: '?Shows enemies a false order', Leadership: '?Robots beside it fight better', Trading: '?Sells minerals or stats for more' }),
  'Lore • General': cat('me/re/me', { ...none('Flora Lore|Heraldry|History|Philosophy|Religion'), 'Fauna Lore': '', 'Race Lore': '?Shows a rival robot\'s stats and skills', 'Region Lore': '' }),
  'Lore • Magical': cat('me/re/me', { 'Artifact Lore': '', 'Spell Lore': '', 'Undead Lore': '?Fights the parasites better' }),
  'Lore • Obscure': cat('me/re/me', none('Demon/Devil Lore|Dragon Lore|Faerie Lore|Xeno-Lores')),
  'Lore • Technical': cat('me/re/me', { ...none('Herb Lore|Lock Lore|Poison Lore|Trading Lore'), 'Metal Lore': '', 'Stone Lore': '' }),
  'Martial Arts • Striking': cat('st/ag/st', { Boxing: '', Tackling: '?Knocks down in place of a wound' }),
  'Outdoor • Animal': cat('em/ag/em', none('Animal Handling|Animal Training|Driving|Riding')),
  'Outdoor • Environmental': cat('sd/in/me', { ...none('Weather Watching'), Caving: '', Foraging: '!Collects minerals from hexes further off', Hunting: '', 'Star-gazing': '?Notices from further on above-land hexes', Survival: '!Uses 1 energy a round less a step' }),
  'Power Awareness': cat('em/in/pr', none('Attunement|Read Runes')),
  'Power Point Development': cat('realm', none('Power Point Development'), 'special'),
  'Science/Analytic • Basic': cat('re/me/re', { 'Basic Math': '', Research: '?Learns ranks faster' }),
  'Science/Analytic • Specialized': cat('re/me/re', none('Advanced Math|Alchemy|Anthropology|Other specialized science'), 'combined'),
  'Self Control': cat('sd/pr/sd', { ...none('Meditation|Mnemonics'), Frenzy: '?Attacks better and cannot parry', 'Stun Removal': '!Shakes off turns of stun' }),
  'Spells • Own Realm Closed Lists': cat('realm', none('Spell list'), 'limited'),
  'Spells • Own Realm Open Lists': cat('realm', none('Spell list'), 'limited'),
  'Spells • Own Realm Own Base Lists': cat('realm', none('Spell list'), 'limited'),
  'Subterfuge • Attack': cat('ag/sd/in', { Ambush: '?Strikes harder from hiding, or picks the part it hits', 'Silent Attack': '?Its shots land first' }),
  'Subterfuge • Mechanics': cat('in/ag/re', { ...none('Picking Locks|Using/Removing Poison'), Camouflage: '?Hides better while it stands still', 'Disarming Traps': '?Takes a trap away, if the game gets them', Disguise: '?Looks like a rival\'s robot from far', 'Setting Traps': '?Leaves a trap on a hex, if the game gets them' }),
  'Subterfuge • Stealth': cat('ag/sd/in', { Hiding: '!Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage', 'Picking Pockets': '?Takes minerals from the hex beside it', Stalking: '!Goes through a forest as over open land, and hides in it', Trickery: '' }),
  'Technical/Trade • General': cat('re/me/sd', { ...none('Begging|Gambling|Tactical Games|Using Prepared Herbs'), 'First Aid': '?Stops a leak on an ally beside it', Mapping: '', 'Operating Equipment': '?A tower fires better with it inside', Orienteering: '?Plans a walk over two rounds', Sailing: '?Moves at no loss through space, as a ship' }),
  'Technical/Trade • Professional': cat('re/me/in', { Diagnostics: '?Shows the state of an enemy\'s parts', Engineering: '?Builds a tower where it stands', Mechanition: '', Mining: '?Its hex makes one more mineral', 'Second Aid': '?Repairs a destroyed part' }, 'combined'),
  'Technical/Trade • Vocational': cat('me/in/re', { ...none('Appraisal|Evaluate Metal|Evaluate Stone'), Administration: '?Its province makes more energy of a mineral', 'Boat Pilot': '', 'Evaluate Armor': '?Shows an enemy\'s weakest armor', 'Evaluate Weapon': '?Shows an enemy\'s attack', Navigation: '?Runs further inside its own province', Tactics: '?Its side acts earlier in the round' }, 'combined'),
  Urban: cat('in/pr/re', { ...none('Contacting|Mingling|Streetwise'), Scrounging: '?Gets the minerals of what it helped kill' }),
  // One for all of them, melee and guns alike, in place of the book's seven.
  [WEAPONS_CATEGORY]: cat('st/ag/in', { 'One skill for each weapon': '!Attack (OB) with it' }, 'weapons', 33),
};
export const CATEGORIES = Object.freeze(LIST);

/** Every skill as a row: its category, name, kind ('used', 'could' or 'none') and what it does. */
export const SKILLS = Object.freeze(Object.entries(CATEGORIES).flatMap(([category, c]) => Object.entries(c.skills)
  .map(([name, use]) => ({ category, name, kind: KINDS[use[0]] ?? 'none', does: use.slice(1) }))));
const categoryOf = Object.fromEntries(SKILLS.map((s) => [s.name, s.category]));
/** The categories the fight reads by itself (percentile.js build), not as single skills. */
const BUILT = (category) => [WEAPONS_CATEGORY, 'Self Control', 'Combat Maneuvers', 'Body Development'].includes(category);
/** The other skills in use, by name. */
export const LEARNT_SKILLS = Object.freeze(SKILLS.filter((s) => s.kind === 'used' && !BUILT(s.category)).map((s) => s.name));
/** The categories with a skill in use. */
export const USED_CATEGORIES = Object.freeze([...new Set(SKILLS.filter((s) => s.kind === 'used').map((s) => s.category))]);

/**
 * The ranks a pilot of `level` has. Nobody buys them: every pilot has every skill, and each rises a rank a level with what
 * it goes through in battle. What it prefers rises twice as fast (`liked`), its weapons among them. At level 0, none.
 */
export const ranksAt = (level, liked = false) => (liked ? 2 : 1) * level;

const count = ([untrained, ...each], n) => (n === 0 ? untrained : Math.round(each.reduce((sum, worth, i) => sum + worth * Math.max(0, Math.min(n - 10 * i, i === 3 ? Infinity : 10)), 0)));

/** What `ranks` of a category bring to its skills. */
export const categoryRanks = (category, ranks) => { const p = PROGRESSIONS[CATEGORIES[category].progression]; return p.category ? count(p.category, ranks) : 0; };
/** What `ranks` of a skill of `category` bring. */
export const skillRanks = (category, ranks) => count(PROGRESSIONS[CATEGORIES[category].progression].skill, ranks);

/** The total of a skill of `category`, but for its bonuses: `ranks` of the skill and as many of the category, and the three stats, `bonusOf` giving the bonus of each. */
export function skillTotal(category, bonusOf, ranks) {
  const c = CATEGORIES[category];
  return c.stats.reduce((sum, s) => sum + bonusOf(s), 0) + c.profession + categoryRanks(category, ranks) + skillRanks(category, ranks);
}

/**
 * A total as a step: 0 from 0, 1 from 15, 2 from 30, and one more at 60, 100, 150, 210 and so on, each
 * further off. Under 0, −1, and one less for each 50 further down: a lost leg (−100, percentile.js
 * USELESS) takes three.
 */
export function step(total) {
  if (total < 0) return -1 - Math.floor(-total / 50);
  if (total < 30) return total < 15 ? 0 : 1;
  let n = 2;
  for (let at = 60; total >= at; at += 10 * (n + 1)) n++;
  return n;
}

/** The moves of a robot whose pilot has no step of Distance Running: what it runs in a round. */
export const USUAL_MOVES = 3;
/** How many moves more a sprint makes, if it comes off. */
export const SPRINT = 2;
// Maneuvers, after Rolemaster (a "Routine" one): running takes no dice. Sprinting, going above or below land, and hiding
// are an open-ended d100 + the skill + EASE, and come off past 100.
export const EASE = 30;

// Noticing one that hides (sim/vision.js notice), after Rolemaster's Awareness maneuvers (section 21.2, table T-4.8.7):
// an open-ended d100 + Observation sees it from the first of these totals, and from the second only senses that someone
// is there. Then an open-ended d100 + Locate Hidden may find it, past 100.
export const SEES = 111;
export const SENSES = 76;

/**
 * What a robot can do, in the game's units. `total(name)`: its skill's total, less what armor and damage take.
 * No dice here: a player has to know what a robot reaches before it goes.
 */
export function explore(total) {
  const s = (name) => step(total(name));
  // Of two ways across, the better.
  const best = (...names) => Math.max(...names.map(total));
  const maneuvers = { sprint: total('Sprinting'), above: best('Climbing', 'Scaling'), below: best('Flying/Gliding', 'Jumping'), water: best('Swimming', 'Flying/Gliding') };
  const cost = (skill, eased) => (step(skill) < eased ? 2 : 1);
  const covers = { climb: step(maneuvers.above) > 0, swim: s('Swimming') > 0, stalk: s('Stalking') > 0 };
  return {
    moves: USUAL_MOVES + s('Distance Running'),
    // What it rolls with to sprint, and to step onto each kind of hard ground (map/ground.js `way`); and the moves a hex of it costs.
    maneuvers,
    costs: { above: cost(maneuvers.above, 2), below: cost(maneuvers.below, 2), water: cost(maneuvers.water, 2), forest: cost(total('Stalking'), 1) },
    // What it is at home in, a step of the skill: the ground it can hide in (`cover`). One that swims goes through a nebula in heavy armor.
    covers,
    swims: covers.swim,
    // Hexes away it collects minerals from; how much further a relay it carries sends energy.
    collects: Math.max(0, s('Foraging')),
    // The energy it saves each round (sim/energy.js): one that cannot look after itself uses more.
    saves: s('Survival'),
    signals: Math.max(0, s('Signaling')),
    // The share of the hull a repair arm it carries gives a robot back in a round.
    mends: Math.min(1, 0.2 + 0.05 * Math.max(0, s('Metal-crafts'))),
  };
}
