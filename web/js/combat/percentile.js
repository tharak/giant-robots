// The combat rules of the game: ten stats out of 100, skills and critical tables, after Rolemaster
// (the rules and costs as tharak/rolemaster-fieldbook has them).
//
// Everything a pilot can do is a skill, and every pilot has them all. A skill is its ranks' bonus and its category's, the
// bonuses of the category's three stats and a Fighter's own. Ranks come with the pilot's level (skills.js ranksAt).
//
// An attack is an open-ended d100 + the weapon's skill (OB) − the target's defence (DB). A second d100 says which part
// it goes for, and the total is read against the armor of that part: heavy armor is easy to touch and hard to hurt, light
// armor the other way round. It gives hits, which come off the hull, and past a point a critical, A to E: the second d100
// is then read on the table of the weapon's type (criticals.js) for what happens to the part. No one aims.
//
// The attack formula and the critical tables are ours, in the shape of the book's.

import { ITEMS, CORES, FRAME_USES, ATTACHMENT_USES, BODY_SLOTS, MOUNTS, ATTACHMENTS, bodyFor, attached, armorAt, SLOT_OF, weaponsOn, weaponOf, hasShield, hasWorking, blindness, lameness, legsLost, hurtPart, WEAPONS, PARTS, DESTROYED } from './robots.js';
import { setFor, setBonuses } from './sets.js';
import { CATEGORIES, SKILLS, LEARNT_SKILLS, SEES, SENSES, EASE, ranksAt, skillTotal, explore } from './skills.js';
import { CRITICALS, lookup, describe, SEVERITIES } from './criticals.js';
import { Mulberry32 } from '../core/rng.js';

/** The ten stats, all the pilot's, and what each does here. */
export const STATS = Object.freeze({
  ag: { name: 'Agility', does: 'Part of every weapon skill, and of running, climbing, gliding and hiding' },
  co: { name: 'Constitution', does: 'Most of Body Development, the hull, and part of running' },
  me: { name: 'Memory', does: 'Part of Signaling and Foraging' },
  re: { name: 'Reasoning', does: 'Part of a cannon, of Observation, of Locate Hidden and of Signaling' },
  sd: { name: 'Self discipline', does: 'Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging' },
  em: { name: 'Empathy', does: 'The bond with the robot: its bonus counts on every skill' },
  in: { name: 'Intuition', does: 'Part of a cannon, of noticing, finding and hiding, and of foraging' },
  pr: { name: 'Presence', does: 'Part of Stun Removal' },
  qu: { name: 'Quickness', does: 'Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away' },
  st: { name: 'Strength', does: 'Most of a melee weapon, and part of running' },
});

/** The ranks of Body Development a pilot has before its first level. */
const BODY_BEFORE = 3;

const weaponCategory = (weapon) => `Weapon • ${WEAPONS[weapon].category}`;

/** The bond of pilot and robot: Empathy's bonus counts on every skill. */
export const bond = (spec) => statBonus(spec, 'em');

const CATEGORY_OF = Object.freeze(Object.fromEntries(SKILLS.map((s) => [s.name, s.category])));
/** `f` of a spec and a name, worked out once: a spec never changes in place. */
function once(f) {
  const kept = new WeakMap();
  return (spec, name) => {
    let of = kept.get(spec);
    if (!of) kept.set(spec, of = new Map());
    if (!of.has(name)) of.set(name, f(spec, name));
    return of.get(name);
  };
}
/** The pilot's own total of a skill of `category`, its stats, ranks and bond. `name` is what it goes by among those a pilot prefers; `more`, ranks beyond its level's. */
function ownTotal(spec, category, name, { first = false, more = 0 } = {}) {
  const favourite = liked(spec, name);
  return skillTotal(category, (s) => statBonus(spec, s), more + ranksAt(spec.pilot.level, favourite > 0 || first)) + favourite + bond(spec);
}
/** The pilot's skill with `weapon` in the robot `spec`. The one it knows best rises as fast as what it prefers. */
const weaponSkill = (spec, weapon) => ownTotal(spec, weaponCategory(weapon), WEAPONS[weapon].category, { first: spec.pilot.trained[0] === weapon }) + setFor(spec, weaponCategory(weapon));
/** The skill `name` as it stands in the robot, whole: the pilot's own, and what the body, the sets and the attachments add. */
export const skillOf = (spec, name) => {
  const category = CATEGORY_OF[name];
  return ownTotal(spec, category, name) + bodyFor(spec, category) + setFor(spec, category) + attached(spec, name);
};
/** Ramming is Weight-lifting: what a robot with no weapon attacks with. */
const ramming = (spec) => skillOf(spec, 'Weight-lifting');

/** The skills of the fight for the pilot in `spec`: weapons (`main`, `ram`, and all it carries in `weapons`, before the bonus of each), `stun`, `dodge` and `body`, the pilot's own hull; and the `hull`, with all the robot adds. */
export function build(spec) {
  // The hull is steel: the bond adds nothing to it.
  const body = ownTotal(spec, 'Body Development', 'Body Development', { more: BODY_BEFORE }) - bond(spec);
  return {
    main: spec.main === 'ram' ? ramming(spec) : weaponSkill(spec, spec.main),
    weapons: Object.fromEntries(weaponsOn(spec).map((w) => [w, weaponSkill(spec, w)])),
    ram: ramming(spec),
    stun: skillOf(spec, 'Stun Removal'),
    // The shield counts apart (defence).
    dodge: ownTotal(spec, 'Combat Maneuvers', 'Swashbuckling') + setFor(spec, 'Combat Maneuvers'),
    body,
    hull: body + bodyFor(spec, 'Body Development') + setFor(spec, 'Body Development') + attached(spec, 'Body Development'),
    // Getting up, rolling with a blow, diving clear.
    acrobatics: skillOf(spec, 'Acrobatics'),
    tumbling: skillOf(spec, 'Tumbling'),
    diving: skillOf(spec, 'Diving'),
  };
}

/** A stat's bonus, −10 to 10 (Rolemaster's basic stat bonus). */
export function bonus(value) {
  if (value >= 100) return 10;
  if (value >= 90) return 5 + Math.floor((value - 90) / 2);
  if (value >= 70) return 1 + Math.floor((value - 70) / 5);
  if (value >= 31) return 0;
  if (value >= 11) return -1 - Math.floor((30 - value) / 5);
  return -5 - Math.floor((10 - value) / 2);
}

/** What a rolled pilot's preferences add: 2 to the bonus of two stats, 5 to two skills (hangar.js rollLikes). */
export const LIKED_STAT = 2;
export const LIKED_SKILL = 5;
/** The bonus of the stat `id` of the pilot in `spec`, with the 2 of a preferred one. */
export const statBonus = (spec, id) => bonus(spec.stats[id]) + (spec.pilot?.likes?.stats.includes(id) ? LIKED_STAT : 0);
const liked = (spec, name) => (spec.pilot?.likes?.skills.includes(name) ? LIKED_SKILL : 0);

/** What a whole suit of each armor takes off the bonus of Quickness and off maneuvers (chain and plate). The book's penalty for archers is left out: a robot's gun is part of it. */
const BURDEN = Object.freeze({ light: 0, medium: 10, heavy: 20 });
/** The skill of maneuvering in each armor that hampers. Light armor hampers nothing, so its skills have nothing to do. */
const ARMOR_SKILL = Object.freeze({ medium: 'Chain', heavy: 'Plate' });
/** What all that `spec` wears weighs: each body part is an eighth of a suit, and so is the core. `of`: what a whole suit of an armor weighs. */
const weigh = (spec, of) => Math.round([...BODY_SLOTS.map((slot) => spec.armor[slot]), spec.core ?? 'light'].reduce((sum, a) => sum + of(a), 0) / (BODY_SLOTS.length + 1));
/** What `spec` wears takes off the bonus of Quickness. */
export const weight = once((spec) => weigh(spec, (armor) => BURDEN[armor]));
/**
 * What it takes off maneuvers (running, climbing, hiding, dodging): the same, less for each piece the total of the skill of
 * its armor, but never less than half (the book's minimum penalty).
 */
export const burden = once((spec) => weigh(spec, (armor) => (ARMOR_SKILL[armor] ? Math.max(BURDEN[armor] / 2, BURDEN[armor] - Math.max(0, skillOf(spec, ARMOR_SKILL[armor]))) : BURDEN[armor])));

/** Whether `spec` is a heavy robot: what it wears weighs as much as a whole suit of medium armor. */
export const isHeavy = (spec) => weight(spec) >= BURDEN.medium;

/** Where each armor starts to be hit, how many points of total make a hit, and where criticals start. */
export const ARMORS = Object.freeze({
  light: { from: 78, per: 6, critical: 96 },
  medium: { from: 68, per: 6, critical: 101 },
  heavy: { from: 58, per: 12, critical: 117 },
});
const SEVERITY_STEP = 12;
/** A weapon type's shift of the point where criticals start: slash slides off plate, crush does not care. */
const TYPE_SHIFT = Object.freeze({
  slash: { light: -5, medium: 0, heavy: 6 },
  puncture: { light: 0, medium: -2, heavy: 2 },
  crush: { light: 4, medium: 0, heavy: -6 },
});
const MOST = 175;

const d100 = (rng) => rng.range(1, 101);

/** An open-ended d100: 96 and up rolls again and adds, 5 and under rolls again and takes away. */
export function openEnded(rng) {
  const first = d100(rng);
  let total = first;
  if (first >= 96 || first <= 5) {
    let next;
    do {
      next = d100(rng);
      total += first >= 96 ? next : -next;
    } while (next >= 96);
  }
  return total;
}

/** What a `total` does to `armor` with `weapon`: { hits, severity }, severity null for no critical. */
export function attackResult(total, armor, weapon) {
  const a = ARMORS[armor];
  const t = Math.min(MOST, total);
  if (t < a.from) return { hits: 0, severity: null };
  const hits = Math.max(1, Math.round((1 + (t - a.from) / a.per) * weapon.hits));
  const step = Math.floor((t - a.critical - TYPE_SHIFT[weapon.type][armor]) / SEVERITY_STEP);
  return { hits, severity: step < 0 ? null : SEVERITIES[Math.min(4, step)] };
}

// Open-ended rolls, drawn once: the odds shown to the player are counted on them.
let sample = null;
const rolls = () => {
  if (!sample) {
    const rng = new Mulberry32(20261221);
    sample = Array.from({ length: 4000 }, () => openEnded(rng));
  }
  return sample;
};

const oddsKept = new Map();
function oddsOf(shift, armor, weapon) {
  const key = `${shift} ${armor} ${weapon.name}`;
  if (!oddsKept.has(key)) {
    const all = rolls().map((roll) => attackResult(roll + shift, armor, weapon));
    oddsKept.set(key, {
      hit: all.filter((x) => x.hits > 0).length / all.length,
      critical: all.filter((x) => x.severity).length / all.length,
      damage: all.reduce((sum, x) => sum + x.hits, 0) / all.length,
    });
  }
  return oddsKept.get(key);
}

/** The part a blow of `type` goes for, by the d100 of its critical: the share of each. */
const AIMED = Object.freeze(Object.fromEntries(Object.entries(CRITICALS).map(([type, rows]) => {
  const share = {};
  for (const { from, to, part } of rows) share[part] = (share[part] ?? 0) + (to - from + 1) / 100;
  return [type, Object.entries(share)];
})));
/** Where a blow aimed at `part` lands on a robot with `parts`: what is gone lets it through to the chest. */
const landsOn = (parts, part) => ((parts[part] ?? 0) >= DESTROYED ? 'chest' : part);
const LIGHTER = Object.freeze({ heavy: 'medium', medium: 'light', light: 'light' });
/** The armor over `part` of the robot `t` as it is now: every critical on a part opens its armor, a step lighter for the next blow (`pierced`). */
export function armorNow({ spec, pierced = {} }, part) {
  let armor = armorAt(spec, part);
  for (let i = pierced[SLOT_OF[part]] ?? 0; i > 0; i--) armor = LIGHTER[armor];
  return armor;
}
/** The parry of `t` that counts against `r`: on a map not every one does (aim.js). */
const against = (battle, r, t) => (battle.parries?.(r, t) ?? true ? parryOf(t) : 0);
/** What the blow of `r` meets on `part` of `t`: its armor, or, as it parries with a shield, the shield, which is heavy. */
const meets = (t, part, parry) => (parry > 0 && hasShield(t) ? 'heavy' : armorNow(t, part));

/** The odds of a blow with `weapon` and this `shift` on the robot `t` ({ spec, parts, pierced }), parrying with `parry`: over every part it may go for, each with its own armor. */
function oddsOn(shift, t, weapon, parry = 0) {
  const { parts = {} } = t;
  const share = { light: 0, medium: 0, heavy: 0 };
  for (const [part, n] of AIMED[weapon.type]) share[meets(t, landsOn(parts, part), parry)] += n;
  const sum = { hit: 0, critical: 0, damage: 0 };
  for (const [armor, n] of Object.entries(share)) if (n) { const o = oddsOf(shift, armor, weapon); for (const k of Object.keys(sum)) sum[k] += n * o[k]; }
  return sum;
}

/** How hard a critical shakes the pilot, by its severity: wounds, which add up. */
export const SHAKES = Object.freeze({ A: 1, B: 2, C: 3, D: 4, E: 5 });
/** What a critical of each type does to the pilot, as the book's healing table (T-5.4) sorts wounds. On the head or the sensor it is the pilot's head. */
const INJURIES = Object.freeze({ crush: 'Bone', slash: 'Skin/Tissue', puncture: 'Organ' });
/** What a pilot who ejects hurt has, as a critical. */
const EJECTED = 'C';
/** What a wounded pilot loses on every skill: 2 a wound. */
export const injury = (r) => (r.spec?.crew === false ? 0 : 2 * (r.wounds ?? 0));
/** The wounds that knock the pilot out, and so the robot: 10, and Self discipline's bonus. */
export const grit = (spec) => 6 + statBonus(spec, 'sd');

/** Whether the robot's legs carry a skill and armor hampers it: the athletic ones, but those rolled in the thick of a blow and ramming. */
const onLegs = (name) => CATEGORY_OF[name].startsWith('Athletic') && !['Acrobatics', 'Tumbling', 'Diving', 'Weight-lifting'].includes(name);

/**
 * What a useless limb takes off what needs it: −100, as the book has it for an organ or appendage
 * made useless (section 32.2.3.6). A leg counts as lost when it or its foot is destroyed.
 */
export const USELESS = 100;

const ownOf = once((spec, name) => ownTotal(spec, CATEGORY_OF[name], name));
/** The skill `name` of the pilot of `r`, the pilot's alone. */
export const ownSkill = (r, name) => ownOf(r.spec, name) - injury(r);

/** The same as it is now: with what the robot's items add, and less what its armor hampers and its lost parts take away. */
export function skillNow(r, name) {
  const sport = onLegs(name);
  const category = CATEGORY_OF[name];
  const item = bodyFor(r.spec, category, r.parts) + setFor(r.spec, category, r.parts) + attached(r.spec, name, r.parts);
  const eyes = ['Observation', 'Locate Hidden'].includes(name) ? 15 * blindness(r) : 0;
  const body = sport || name === 'Hiding' ? burden(r.spec) : 0;
  // Each leg lost is a useless limb; a destroyed waist hampers them as before.
  const legs = sport ? USELESS * legsLost(r) + (r.parts.waist >= DESTROYED ? 16 : 0) : 0;
  return ownSkill(r, name) + item - eyes - body - legs;
}

/** What `r` can do as it is now (skills.js explore), the energy it uses each round (`uses`) and what its core stores (`store`). */
export function reachOf(r) {
  const reach = explore((name) => skillNow(r, name));
  const uses = FRAME_USES + (r.spec.attachments ?? []).reduce((sum, a) => sum + ATTACHMENT_USES[ATTACHMENTS[a.kind].size], 0);
  // The chance each maneuver comes off (skills.js EASE).
  const odds = Object.fromEntries(Object.entries(reach.maneuvers).map(([k, skill]) => [k, managing(skill)]));
  return { ...reach, odds, uses: Math.max(1, uses - reach.saves), store: CORES[r.spec.core ?? 'light'].store };
}

/** Whether a moving maneuver comes off: `roll` an open-ended d100, `skill` what it is made with. */
export const maneuver = (roll, skill) => roll + skill + EASE > 100;
/** The share of open-ended rolls that `comes off`. */
const chanceOf = (comesOff) => rolls().filter(comesOff).length / rolls().length;
const manageable = new Map();
/** The chance a moving maneuver made with `skill` comes off. */
const managing = (skill) => manageable.get(skill) ?? manageable.set(skill, chanceOf((roll) => maneuver(roll, skill))).get(skill);

/** Whether `r` is off: a robot whose core has run dry (sim/energy.js), or a wreck (sim/robots.js). Nothing on it works. In the lab there is neither. */
export const isOff = (r) => r.energy === 0 || Boolean(r.wreck);

/** The chance, each round, that the pilot of `r` finds a robot hidden around it: sees it by Observation, or senses it and finds it by Locate Hidden (sim/vision.js notice). */
export function noticing(r) {
  const [looks, finds] = [skillNow(r, 'Observation'), skillNow(r, 'Locate Hidden')];
  const [sees, senses] = [SEES, SENSES].map((from) => chanceOf((x) => x + looks >= from));
  return sees + (senses - sees) * chanceOf((x) => x + finds > 100);
}

/** The chance that `r` hides, in a round it rolls to (sim/vision.js stealth). */
export const hiding = (r) => managing(skillNow(r, 'Hiding'));

/** Whether `r` can hide on `ground` (map/ground.js): one of cover, where its pilot is at home, or any for a robot in camouflage. */
export const canHide = (r, ground) => hasWorking(r, 'camouflage') || Boolean(ground?.cover && reachOf(r).covers[ground.cover]);

/** What striking from hiding adds to the attack: the defender is surprised (Arms Law 5.5.2). */
export const SURPRISE = 20;

function offence(r, parry) {
  const w = weaponOf(r);
  // A shield bashes: ramming, and a little more.
  const skill = w === WEAPONS.ram || w === WEAPONS.shield ? r.build.ram + (w.bash ?? 0)
    : r.build.weapons[w.name] + attached(r.spec, ATTACHMENTS[w.name].name, r.parts);
  return skill + (r.hidden ? SURPRISE : 0) - r.penalty - 15 * blindness(r) - injury(r) - parry;
}

/** What is left of the pilot's Quickness in the robot, for defence: 3 for each point of bonus. A slow robot takes it away, as armor does, and never more than there is. */
export function reaction(spec) {
  const quickness = 3 * statBonus(spec, 'qu');
  return quickness > 0 ? Math.max(0, quickness - weight(spec)) : quickness;
}

/** What Swashbuckling adds to defence: half of what is left of it in this armor. */
export const dodging = (spec, skill) => Math.max(0, Math.round((skill - burden(spec)) / 2));

/** What the parry of `r` adds to its defence: all of the attack it gave for it with a shield, half with any other weapon. */
export const parryOf = (r) => (r.stun > 0 || isOff(r) ? 0 : Math.round(r.parry * (hasShield(r) ? 1 : 0.5)));

/** Defence: the pilot's own, and the shield, whose bonus counts in full. */
function defence(r) {
  const still = r.stun > 0 || isOff(r);
  const dodge = still ? 0 : reaction(r.spec) + dodging(r.spec, r.build.dodge) + parryOf(r);
  const shield = hasShield(r) && !still ? 20 + attached(r.spec, 'Swashbuckling', r.parts) : 0;
  return dodge + shield - 8 * lameness(r) - (r.down ? 25 : 0);
}

/** What a robot is called in the log: in the game, after its pilot too. */
const nameOf = (r) => r.spec.called ?? r.spec.name;
/** Whether a pilot is in it: a tower or a zombie has none (sim/robots.js). */
const manned = (r) => r.spec.crew !== false;

export const percentile = {
  /** The robot's build, for its card: what it spent, and its stats and skills as [name, value, what it does]. */
  sheet(spec) {
    const b = build(spec);
    const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
    const r = { spec, parts: {} };
    // Ranks and stats, then the items, then what they come to.
    const sum = (own, item) => (item ? `${signed(own)} ${signed(item)} = ${signed(own + item)}` : signed(own));
    const quick = 3 * statBonus(spec, 'qu');
    return {
      budget: `Level ${spec.pilot.level}. What it wears takes ${weight(spec)} off Quickness and ${burden(spec)} off maneuvers`,
      groups: [
        { name: `Pilot: ${spec.pilot.name}`, does: 'All the stats and the skills', rows: Object.keys(STATS).map((id) => [STATS[id].name, `${spec.stats[id]}${spec.pilot.potential ? ` of ${spec.pilot.potential[id]}` : ''} (${signed(statBonus(spec, id))})`, STATS[id].does]) },
        { name: `Robot: ${spec.name}`, does: 'Its core, and items that add to the skills they are used with', rows: [
          ['Core', spec.core ?? '–', 'Its energy'],
          ...BODY_SLOTS.map((id) => [ITEMS[id].name, `${spec.armor[id]}${spec.items[id] ? ` +${spec.items[id]}` : ''}`, `Its armor, and what it adds to ${ITEMS[id].helps.join(' and ')}`]),
          ...setBonuses(spec).map((x) => [`${x.make} set, ${x.count} items`, `+${x.bonus}`, `Every skill of ${x.category}`]),
          ...(spec.attachments ?? []).map((a) => [ATTACHMENTS[a.kind].name, `+${a.bonus}`, `${MOUNTS[a.on].name}: ${ATTACHMENTS[a.kind].helps.join(', ')}`]),
        ] },
        { name: 'Skills: pilot, robot', does: "The pilot's skill, and what the robot's items add, with no damage. Armor counts as the robot", rows: [
          ...(spec.main === 'ram' ? [['Ramming, with no weapon', signed(b.ram), 'Its offence (OB)']] : []),
          ...Object.entries(b.weapons).map(([w, own], i) => [`${WEAPONS[w].category}: ${w}`, sum(own, attached(spec, ATTACHMENTS[w].name)), i ? 'Its offence once the weapons before it are lost' : 'Its offence (OB)']),
          ['Reaction', reaction(spec) === quick ? signed(quick) : `${signed(quick)} ${signed(reaction(spec) - quick)} = ${signed(reaction(spec))}`, 'Defence from Quickness, less what a slow robot takes away; turn order too'],
          ['Swashbuckling', `${signed(b.dodge)}: ${signed(dodging(spec, b.dodge))}`, 'Dodging: half of it, less the armor, is defence'],
          ['Body Development', sum(b.body, b.hull - b.body), 'Its hull'],
          ['Stun Removal', signed(b.stun), 'With a d100, past 100 it shakes off a turn of stun'],
          ...SKILLS.filter((s) => LEARNT_SKILLS.includes(s.name)).map((s) => [s.name, sum(ownSkill(r, s.name), skillNow(r, s.name) - ownSkill(r, s.name)), s.does]),
        ] },
      ],
    };
  },

  oddsOn,

  id: 'percentile',
  name: 'Percentile',
  parts: true,

  create(r) {
    Object.assign(r, { taken: 0, stun: 0, defend: 0, penalty: 0, leak: 0, down: false, breach: null, parry: 0, pierced: {}, wounds: r.spec.wounds ?? 0, injuries: [], fate: null, build: build(r.spec) });
  },

  /** The bar under the robot: how much it can still take. */
  health(r) {
    const most = r.build.hull;
    return { left: Math.max(0, most - r.taken), most, label: 'Hull' };
  },

  status(r) {
    return [
      r.wreck ? 'a wreck' : isOff(r) ? 'off: its core is dry' : '',
      r.stun ? `stunned ${r.stun}` : '',
      r.defend ? `must defend ${r.defend}` : '',
      r.down ? 'down' : '',
      r.penalty ? `−${r.penalty}` : '',
      r.wounds && manned(r) ? `pilot ${r.wounds}/${grit(r.spec)} wounds` : '',
      r.leak ? `leaking ${r.leak}` : '',
      r.breach !== null ? `breach in ${r.breach}` : '',
      r.parry ? `parry ${r.parry}` : '',
    ].filter(Boolean);
  },

  /** What the robot fights with now, for its card. */
  figures: (battle, r) => [['OB', offence(r, 0)], ['DB', defence(r)]],

  initiative: (r, rng) => rng.range(1, 11) + rng.range(1, 11) + Math.round(reaction(r.spec) / 3),

  /** Before its turn: a stunned robot loses it, one that must defend parries with all it has. Returns why, or null to act. */
  beforeTurn(battle, r, log) {
    r.parry = 0;
    if (isOff(r)) return 'off';
    if (r.stun > 0) {
      r.stun--;
      // Stun Removal: a roll past 100 shakes off one more.
      if (r.stun > 0 && openEnded(battle.rng) + r.build.stun - injury(r) > 100) r.stun--;
      log({ actor: r.id, tone: 'lost', text: `${nameOf(r)} is stunned and loses its turn.` });
      return 'stunned';
    }
    if (r.down) r.down = false;
    if (r.defend > 0) {
      r.defend--;
      this.guard(battle, r, log);
      return 'defending';
    }
    return null;
  },

  guard(battle, r, log) {
    r.parry = 50;
    log({ actor: r.id, tone: 'guard', text: `${nameOf(r)} parries with all it has: +50 defence until its next turn.` });
  },

  /** The odds of the attack `order` ({ target, parry }): the chance to hurt it, and of a critical. */
  odds(battle, r, order) {
    const t = battle.robots[order.target];
    const w = weaponOf(r);
    const shift = offence(r, order.parry ?? 0) + (battle.aim?.(r, t) ?? 0) - defence(t);
    const parry = against(battle, r, t);
    const from = [...new Set(BODY_SLOTS.map((slot) => ARMORS[meets(t, slot, parry)].from))].sort((a, b) => a - b);
    return {
      ...oddsOn(shift, t, w, parry),
      note: `d100 ${shift >= 0 ? '+' : '−'} ${Math.abs(shift)}, needs ${from.length > 1 ? `${from[0]} to ${from.at(-1)}, by the armor of the part it goes for` : from[0]}`,
    };
  },

  /** `r` strikes as `order` says. Returns what came of it: 'hit', 'parried' (it would have hit, but for the parry) or 'missed'. */
  attack(battle, r, order, log) {
    const { rng } = battle;
    const t = battle.robots[order.target];
    const w = weaponOf(r);
    const parry = order.parry ?? 0;
    const roll = openEnded(rng);
    // On a map, how far the target is counts (field.js aim).
    const ob = offence(r, parry) + (battle.aim?.(r, t) ?? 0);
    const db = defence(t);
    const total = roll + ob - db;
    r.parry = parry;
    // The part first, then what its armor makes of the blow.
    const at = d100(rng);
    const goesFor = landsOn(t.parts, lookup(w.type, 'A', at).part);
    const stopped = against(battle, r, t);
    const armor = meets(t, goesFor, stopped);
    const { hits, severity } = attackResult(total, armor, w);
    const sum = `d100 ${roll} + ${ob} OB ${db < 0 ? '+' : '−'} ${Math.abs(db)} DB = ${total}`;
    if (hits === 0) {
      const parried = stopped > 0 && attackResult(total + stopped, armorNow(t, goesFor), w).hits > 0;
      log({ actor: r.id, target: t.id, tone: 'miss', parried, text: parried ? `${nameOf(t)} parries ${nameOf(r)}'s ${w.name}.` : `${nameOf(r)}'s ${w.name} misses ${nameOf(t)}.`, detail: sum });
      return parried ? 'parried' : 'missed';
    }
    t.taken += hits;
    if (!severity) {
      log({ actor: r.id, target: t.id, tone: 'hit', hit: true, melee: !w.ranged, hits, text: `${nameOf(r)}'s ${w.name} hits ${nameOf(t)}: ${hits} hits, no critical.`, detail: sum });
    } else {
      const crit = lookup(w.type, severity, at);
      const { part, broke } = this.applyCritical(t, crit, severity, w.type, rng);
      const said = describe(crit.effects);
      log({
        actor: r.id, target: t.id, tone: 'critical', hit: true, melee: !w.ranged, hits: hits + crit.effects.h, severity, critical: crit, part, broke,
        text: `${nameOf(r)}'s ${w.name} hits ${nameOf(t)}: ${hits} hits and ${severity === 'A' || severity === 'E' ? 'an' : 'a'} ${severity} ${w.type} critical. The ${PARTS[part].name} ${crit.verb}${said.length ? ` (${said.join(', ')})` : ''}.`,
        detail: `${sum}; critical roll ${crit.roll}`,
      });
    }
    this.checkOut(battle, t, log);
    return 'hit';
  },

  /**
   * Applies a critical, which opens the armor of the part (armorNow). A part already gone lets the blow through to the chest, one step weaker. With
   * `rng`, the pilot's athletics: Tumbling rolls with the blow, a round less stunned, and Acrobatics springs
   * back up, each on an open-ended roll past 100.
   */
  applyCritical(t, crit, severity, type = 'crush', rng = null) {
    const e = crit.effects;
    const part = landsOn(t.parts, crit.part);
    const steps = part === crit.part ? e.w : Math.max(0, e.w - 1);
    const broke = hurtPart(t, part, steps);
    t.pierced = { ...t.pierced, [SLOT_OF[part]]: (t.pierced[SLOT_OF[part]] ?? 0) + 1 };
    t.taken += e.h;
    t.wounds += SHAKES[severity];
    t.injuries.push({ kind: ['head', 'sensor'].includes(part) ? 'Head' : INJURIES[type], grade: severity });
    const athletics = (skill) => rng !== null && manned(t) && openEnded(rng) + t.build[skill] - injury(t) > 100;
    t.stun += e.s > 0 && athletics('tumbling') ? e.s - 1 : e.s;
    t.defend += e.m;
    t.penalty += e.p;
    t.leak += e.l;
    if (e.d && !athletics('acrobatics')) t.down = true;
    if (e.k !== null) t.breach = t.breach === null ? e.k : Math.min(t.breach, e.k);
    return { part, broke };
  },

  checkOut(battle, t, log) {
    const why = t.breach === 0 || t.parts.chest >= DESTROYED ? 'breach' : t.taken >= t.build.hull ? 'hull' : manned(t) && t.wounds >= grit(t.spec) ? 'pilot' : null;
    if (!why || t.out) return;
    t.out = why;
    log({ actor: t.id, tone: 'out', out: why, text: `${nameOf(t)}'s ${{ breach: 'reactor blows', hull: 'hull gives out', pilot: 'pilot is knocked out' }[why]}.` });
    if (!manned(t)) return;
    if (why === 'pilot') { t.fate = 'hurt'; return; }
    t.fate = this.eject(battle, t, why);
    if (t.fate === 'hurt') t.injuries.push({ kind: why === 'breach' ? 'Burn' : 'Bone', grade: EJECTED });
    log({ actor: t.id, tone: t.fate === 'lost' ? 'out' : 'guard', text: `${nameOf(t)}'s pilot ${{ safe: 'ejects', hurt: 'ejects, hurt', lost: 'dies in the blast' }[t.fate]}.` });
  },

  /** What becomes of the pilot when its robot is out: d100 + 3 × Agility's bonus + Diving (if more than 0), −3 for each of its wounds, −40 in a breach. 50 is safe. Under it the pilot is hurt; and only if the reactor blows, under 20, lost for good. */
  eject(battle, t, why) {
    const total = d100(battle.rng) + 3 * statBonus(t.spec, 'ag') + Math.max(0, t.build.diving) - 3 * t.wounds - (why === 'breach' ? 40 : 0);
    return total >= 50 ? 'safe' : total >= 20 || why !== 'breach' ? 'hurt' : 'lost';
  },

  endRound(battle, r, log) {
    if (r.breach !== null && r.breach > 0) r.breach--;
    if (r.leak > 0) {
      r.taken += r.leak;
      log({ actor: r.id, tone: 'leak', text: `${nameOf(r)} leaks ${r.leak} hits.` });
    }
    this.checkOut(battle, r, log);
  },

  /** The AI: the target it is likeliest to finish, parrying some once it is badly hurt. */
  choose(battle, r) {
    const h = this.health(r);
    const parry = h.left / h.most < 0.35 ? 20 : 0;
    const options = battle.robots.filter((t) => !t.out && t.spec.side !== r.spec.side).map((t) => {
      const o = this.odds(battle, r, { target: t.id, parry });
      const left = Math.max(1, this.health(t).left);
      return { order: { target: t.id, parry }, value: Math.min(1, (o.damage + 5 * o.critical) / left) + 0.4 * o.critical };
    });
    options.sort((x, y) => y.value - x.value || x.order.target - y.order.target);
    return options[0].order;
  },
};
