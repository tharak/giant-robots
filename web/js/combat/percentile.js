// The combat rules of the game: ten stats out of 100, skills and critical tables, after Rolemaster
// (the rules and costs as tharak/rolemaster-fieldbook has them).
//
// A robot is a level 1 Fighter. Its stats are bought from 660 points, and give its development points,
// the average of its first five, which buy ranks in skills. A skill is its ranks' bonus, its
// category's, the bonuses of the category's three stats and the Fighter's own.
//
// An attack is an open-ended d100 + the weapon's skill (OB) − the target's defence (DB). The
// total is read against the target's armor: heavy armor is easy to touch and hard to hurt, light
// armor the other way round. It gives hits, which come off the hull, and past a point a critical,
// A to E. A second d100 is rolled on the table of the weapon's type (criticals.js), which decides
// the part struck and what happens to it. No one aims: the dice pick the part.
//
// The attack formula and the critical tables are ours, in the shape of the book's.

import { ITEMS, MOUNTS, ATTACHMENTS, itemOf, helpsOf, bodyFor, attached, weaponsOn, pointsIn, weaponOf, hasShield, blindness, lameness, legsLost, hurtPart, WEAPONS, PARTS, DESTROYED } from './robots.js';
import { setFor, setBonuses } from './sets.js';
import { CATEGORIES, SKILLS, LEARNT_SKILLS, HIDDEN_WELL, SEES, categoryRanks, skillRanks, skillTotal, costOf, explore } from './skills.js';
import { lookup, describe, SEVERITIES } from './criticals.js';
import { Mulberry32 } from '../core/rng.js';

/** The ten stats, all the pilot's, and what each does here. The first five give the development points. */
export const STATS = Object.freeze({
  ag: { name: 'Agility', does: 'Part of every weapon skill, and of running, climbing, gliding and hiding' },
  co: { name: 'Constitution', does: 'Most of Body Development, the hull, and part of running' },
  me: { name: 'Memory', does: 'Development points, and part of Signaling and Foraging' },
  re: { name: 'Reasoning', does: 'Development points, and part of a cannon, of Observation and of Signaling' },
  sd: { name: 'Self discipline', does: 'Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging' },
  em: { name: 'Empathy', does: 'The bond with the robot: its bonus counts on every skill' },
  in: { name: 'Intuition', does: 'Part of a cannon, of noticing, finding and hiding, and of foraging' },
  pr: { name: 'Presence', does: 'Part of Stun Removal' },
  qu: { name: 'Quickness', does: 'Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away' },
  st: { name: 'Strength', does: 'Most of a melee weapon, and part of running' },
});

/** The points a pilot's stats are bought from, and what a stat costs: above 90, the square of what is above. */
export const STAT_POINTS = 660;
export const statCost = (value) => (value <= 90 ? value : 90 + (value - 90) ** 2);

/** What each rank of a level costs a Fighter in development points: weapon categories, in the order learnt, and Stun Removal. */
export const WEAPON_COSTS = Object.freeze([[1, 5], [2, 5], [2, 7]]);
const STUN_COST = Object.freeze([2, 6]);
const BODY_COST = Object.freeze([2, 5]);
/** Ranks of Body Development from adolescence. */
const BODY_BEFORE = 2;

const weaponCategory = (weapon) => `Weapon • ${WEAPONS[weapon].category}`;

/** The bond of pilot and robot: Empathy's bonus counts on every skill. */
export const bond = (spec) => statBonus(spec, 'em');

/** The pilot's skill with `weapon` in the robot `spec`. Ranks in a category serve all its weapons; its first weapon has a rank of each from adolescence. */
function weaponSkill(spec, weapon) {
  const { weapons } = spec.pilot;
  const category = weaponCategory(weapon);
  const first = Object.keys(weapons)[0];
  const inCategory = Object.entries(weapons).reduce((sum, [w, [n]]) => sum + (weaponCategory(w) === category ? n : 0), 0) + (weaponCategory(first) === category ? 1 : 0);
  const inSkill = (weapons[weapon]?.[1] ?? 0) + (weapon === first ? 1 : 0);
  return statsOf(spec, category) + categoryRanks(category, inCategory) + skillRanks(category, inSkill) + liked(spec, WEAPONS[weapon].category) + bond(spec);
}
const EMPTY = Object.freeze({ categories: {}, skills: {} });
const CATEGORY_OF = Object.freeze(Object.fromEntries(SKILLS.map((s) => [s.name, s.category])));
/** What the robot's core and its sets add to the skills of `category`: the core's bonus, if it was rolled for that category (hangar.js rollPart), and the sets' (sets.js). */
const coreFor = (spec, category) => (spec.core === category ? spec.items.core ?? 0 : 0) + setFor(spec, category);
/** A skill the pilot learns ranks of (skills.js LEARNT_SKILLS) as it stands in the robot: ranks, stats, bond, what it favours, the core, the body and the attachments. */
export const skillOf = (spec, name) => {
  const category = CATEGORY_OF[name];
  return skillTotal(name, (s) => statBonus(spec, s), spec.pilot.learnt ?? EMPTY) + liked(spec, name) + bond(spec) + coreFor(spec, category) + bodyFor(spec, name) + attached(spec, name);
};
/** Ramming is Weight-lifting: what a robot with no weapon attacks with. */
const ramming = (spec) => skillOf(spec, 'Weight-lifting');
const statsOf = (spec, category) => CATEGORIES[category].stats.reduce((sum, s) => sum + statBonus(spec, s), 0) + CATEGORIES[category].profession;

/** The development points of a level: the average of five stats. */
export const developmentOf = (stats) => Math.round((stats.ag + stats.co + stats.me + stats.re + stats.sd) / 5);

/** What a pilot built by hand, a level 1 Fighter, spends, in stat points and in development points, and how many of these it has. */
export function training(pilot) {
  const { stats, weapons, stun, body, learnt } = pilot;
  const cost = (costs, n) => {
    if (n > costs.length) throw new Error(`${n} ranks in a level`);
    return costs.slice(0, n).reduce((a, x) => a + x, 0);
  };
  const learntCategories = [...new Set(Object.keys(weapons).map(weaponCategory))];
  const spent = costOf(learnt) + cost(STUN_COST, stun[0]) + cost(STUN_COST, stun[1]) + cost(BODY_COST, body)
    + Object.entries(weapons).reduce((sum, [w, ranks]) => { const costs = WEAPON_COSTS[learntCategories.indexOf(weaponCategory(w))]; return sum + cost(costs, ranks[0]) + cost(costs, ranks[1]); }, 0);
  return { points: pointsOf(stats), development: developmentOf(stats), spent };
}
/** What `stats` cost in points. */
export const pointsOf = (stats) => Object.values(stats).reduce((sum, v) => sum + statCost(v), 0);

/** The skills of the pilot in `spec` (robots.js man), before the robot's items: weapons (`main`, `ram`, and all it carries in `weapons`), `stun`, `dodge` and `body`; and the `hull`, with the chest's and its plating's. */
export function build(spec) {
  const control = 'Self Control';
  const body = statsOf(spec, 'Body Development') + skillRanks('Body Development', BODY_BEFORE + spec.pilot.body) + liked(spec, 'Body Development') + coreFor(spec, 'Body Development');
  return {
    main: spec.main === 'ram' ? ramming(spec) : weaponSkill(spec, spec.main) + coreFor(spec, weaponCategory(spec.main)),
    weapons: Object.fromEntries(weaponsOn(spec).map((w) => [w, weaponSkill(spec, w) + coreFor(spec, weaponCategory(w))])),
    ram: ramming(spec),
    stun: statsOf(spec, control) + categoryRanks(control, spec.pilot.stun[0]) + skillRanks(control, spec.pilot.stun[1]) + liked(spec, 'Stun Removal') + bond(spec) + coreFor(spec, control),
    dodge: statsOf(spec, 'Combat Maneuvers') + skillRanks('Combat Maneuvers', spec.pilot.dodge ?? 0) + liked(spec, 'Swashbuckling') + bond(spec) + coreFor(spec, 'Combat Maneuvers'),
    body,
    hull: body + bodyFor(spec, 'Body Development') + attached(spec, 'Body Development'),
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

/** What wearing the armor takes off the bonus of Quickness (chain and plate). The book's penalty for archers is left out: a robot's gun is part of it. */
const BURDEN = Object.freeze({ light: 0, medium: 10, heavy: 20 });
/** The skill of maneuvering in each armor that hampers. Light armor hampers nothing, so its skills have nothing to do. */
const ARMOR_SKILL = Object.freeze({ medium: 'Chain', heavy: 'Plate' });
/**
 * What the armor takes off maneuvers (running, climbing, hiding, dodging): its burden, less its skill's total, but never
 * less than half (the book's minimum penalty). Quickness's bonus loses the whole burden all the same.
 */
export const burden = (spec) => {
  const b = BURDEN[spec.armor];
  const skill = ARMOR_SKILL[spec.armor];
  return skill ? Math.max(b / 2, b - Math.max(0, skillOf(spec, skill))) : b;
};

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

/** A skill the pilot of `r` learns ranks of, the pilot's alone. */
export const ownSkill = (r, name) => skillTotal(name, (s) => statBonus(r.spec, s), r.spec.pilot.learnt ?? EMPTY) + liked(r.spec, name) + bond(r.spec) - injury(r);

/** The same as it is now: with what the robot's items add, and less what its armor hampers and its lost parts take away. */
export function skillNow(r, name) {
  const sport = onLegs(name);
  const category = CATEGORY_OF[name];
  const item = bodyFor(r.spec, name, r.parts) + (r.spec.core === category ? itemOf(r, 'core') : 0) + setFor(r.spec, category, r.parts) + attached(r.spec, name, r.parts);
  const eyes = ['Observation', 'Locate Hidden'].includes(name) ? 15 * blindness(r) : 0;
  const body = sport || name === 'Hiding' ? burden(r.spec) : 0;
  // Each leg lost is a useless limb; a destroyed waist hampers them as before.
  const legs = sport ? USELESS * legsLost(r) + (r.parts.waist >= DESTROYED ? 16 : 0) : 0;
  return ownSkill(r, name) + item - eyes - body - legs;
}

/** What `r` can do as it is now (skills.js explore). */
export const reachOf = (r) => explore((name) => skillNow(r, name));

/** The chance, for each hidden robot around it, that the pilot sees it: `idle` by Alertness, whatever it does; `looking`, in a round it neither moves nor strikes, by the better of that and Observation (sim/vision.js notice). */
export function noticing(r) {
  const chance = (skill) => rolls().filter((x) => x - HIDDEN_WELL + skill >= SEES).length / rolls().length;
  const idle = chance(skillNow(r, 'Alertness'));
  return { idle, looking: Math.max(idle, chance(skillNow(r, 'Observation'))) };
}

/** What striking from hiding adds to the attack: the defender is surprised (Arms Law 5.5.2). */
export const SURPRISE = 20;

function offence(r, parry) {
  const w = weaponOf(r);
  const skill = w === WEAPONS.ram ? r.build.ram
    : r.build.weapons[w.name] + bodyFor(r.spec, ATTACHMENTS[w.name].name, r.parts) + attached(r.spec, ATTACHMENTS[w.name].name, r.parts);
  return skill + (r.hidden ? SURPRISE : 0) - r.penalty - 15 * blindness(r) - injury(r) - parry;
}

/** What is left of the pilot's Quickness in the robot, for defence: 3 for each point of bonus. A slow robot takes it away, as armor does, and never more than there is. */
export function reaction(spec) {
  const quickness = 3 * statBonus(spec, 'qu');
  return quickness > 0 ? Math.max(0, quickness - BURDEN[spec.armor]) : quickness;
}

/** What Swashbuckling adds to defence: half of what is left of it in this armor. With no ranks, nothing. */
export const dodging = (spec, skill) => (spec.pilot.dodge ? Math.max(0, Math.round((skill - burden(spec)) / 2)) : 0);

/** Defence. The robot's bonuses to Swashbuckling, its body's and its shield's, count in full; the pilot's own skill for half (dodging). */
function defence(r) {
  const dodge = r.stun > 0 ? 0 : reaction(r.spec) + dodging(r.spec, r.build.dodge) + bodyFor(r.spec, 'Swashbuckling', r.parts) + r.parry;
  const shield = hasShield(r) && r.stun === 0 ? 20 + attached(r.spec, 'Swashbuckling', r.parts) : 0;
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
    const t = spec.pilot.level ? null : training(spec.pilot);
    const r = { spec, parts: {} };
    // Ranks and stats, then the items, then what they come to.
    const sum = (own, item) => (item ? `${signed(own)} ${signed(item)} = ${signed(own + item)}` : signed(own));
    const quick = 3 * statBonus(spec, 'qu');
    return {
      budget: `Pilot: ${t ? `${t.points} of ${STAT_POINTS} stat points and ${t.spent} of ${t.development} development points` : `level ${spec.pilot.level}`}. Robot: items of ${pointsIn(spec)} in all`,
      groups: [
        { name: `Pilot: ${spec.pilot.name}`, does: 'All the stats and the ranks', rows: Object.keys(STATS).map((id) => [STATS[id].name, `${spec.stats[id]}${spec.pilot.potential ? ` of ${spec.pilot.potential[id]}` : ''} (${signed(statBonus(spec, id))})`, STATS[id].does]) },
        { name: `Robot: ${spec.name}`, does: 'Armor, and items that add to the skills they are used with', rows: [
          ...Object.entries(ITEMS).map(([id, item]) => [item.name, spec.items[id] ? `+${spec.items[id]}` : '–', id === 'core' ? (spec.core ? `Every skill of ${spec.core}` : 'Powers the frame') : helpsOf(spec, id).join(', ')]),
          ...setBonuses(spec).map((x) => [`${x.make} set, ${x.count} items`, `+${x.bonus}`, `Every skill of ${x.category}`]),
          ...(spec.attachments ?? []).map((a) => [ATTACHMENTS[a.kind].name, `+${a.bonus}`, `${MOUNTS[a.on].name}: ${ATTACHMENTS[a.kind].helps.join(', ')}`]),
        ] },
        { name: 'Skills: pilot, robot', does: "The pilot's skill, and what the robot's items add, with no damage. Armor counts as the robot", rows: [
          ...(spec.main === 'ram' ? [['Ramming, with no weapon', signed(b.ram), 'Its offence (OB)']] : []),
          ...Object.entries(b.weapons).map(([w, own], i) => [`${WEAPONS[w].category}: ${w}`, sum(own, bodyFor(spec, ATTACHMENTS[w].name) + attached(spec, ATTACHMENTS[w].name)), i ? 'Its offence once the weapons before it are lost' : 'Its offence (OB)']),
          ['Reaction', reaction(spec) === quick ? signed(quick) : `${signed(quick)} ${signed(reaction(spec) - quick)} = ${signed(reaction(spec))}`, 'Defence from Quickness, less what a slow robot takes away; turn order too'],
          ...(spec.pilot.dodge ? [['Swashbuckling', `${signed(b.dodge)}: ${signed(dodging(spec, b.dodge))}`, 'Dodging: half of it, less the armor, is defence']] : []),
          ['Body Development', sum(b.body, b.hull - b.body), 'Its hull'],
          ['Stun Removal', sum(b.stun, bodyFor(spec, 'Stun Removal')), 'With a d100, past 100 it shakes off a turn of stun'],
          ...SKILLS.filter((s) => LEARNT_SKILLS.includes(s.name)).map((s) => [s.name, sum(ownSkill(r, s.name), skillNow(r, s.name) - ownSkill(r, s.name)), s.does]),
        ] },
      ],
    };
  },

  oddsOf,

  id: 'percentile',
  name: 'Percentile',
  parts: true,

  create(r) {
    Object.assign(r, { taken: 0, stun: 0, defend: 0, penalty: 0, leak: 0, down: false, breach: null, parry: 0, wounds: r.spec.wounds ?? 0, injuries: [], fate: null, build: build(r.spec) });
  },

  /** The bar under the robot: how much it can still take. */
  health(r) {
    const most = r.build.hull;
    return { left: Math.max(0, most - r.taken), most, label: 'Hull' };
  },

  status(r) {
    return [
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
    if (r.stun > 0) {
      r.stun--;
      // Stun Removal: a roll past 100 shakes off one more.
      if (r.stun > 0 && openEnded(battle.rng) + r.build.stun + bodyFor(r.spec, 'Stun Removal', r.parts) - injury(r) > 100) r.stun--;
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
    return {
      ...oddsOf(shift, t.spec.armor, w),
      note: `d100 ${shift >= 0 ? '+' : '−'} ${Math.abs(shift)}, needs ${ARMORS[t.spec.armor].from}`,
    };
  },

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
    const { hits, severity } = attackResult(total, t.spec.armor, w);
    const sum = `d100 ${roll} + ${ob} OB ${db < 0 ? '+' : '−'} ${Math.abs(db)} DB = ${total}`;
    if (hits === 0) {
      log({ actor: r.id, target: t.id, tone: 'miss', text: `${nameOf(r)}'s ${w.name} misses ${nameOf(t)}.`, detail: sum });
      return;
    }
    t.taken += hits;
    if (!severity) {
      log({ actor: r.id, target: t.id, tone: 'hit', hit: true, melee: !w.ranged, hits, text: `${nameOf(r)}'s ${w.name} hits ${nameOf(t)}: ${hits} hits, no critical.`, detail: sum });
    } else {
      const crit = lookup(w.type, severity, d100(rng));
      const { part, broke } = this.applyCritical(t, crit, severity, w.type, rng);
      const said = describe(crit.effects);
      log({
        actor: r.id, target: t.id, tone: 'critical', hit: true, melee: !w.ranged, hits: hits + crit.effects.h, severity, critical: crit, part, broke,
        text: `${nameOf(r)}'s ${w.name} hits ${nameOf(t)}: ${hits} hits and ${severity === 'A' || severity === 'E' ? 'an' : 'a'} ${severity} ${w.type} critical. The ${PARTS[part].name} ${crit.verb}${said.length ? ` (${said.join(', ')})` : ''}.`,
        detail: `${sum}; critical roll ${crit.roll}`,
      });
    }
    this.checkOut(battle, t, log);
  },

  /**
   * Applies a critical. A part already gone lets the blow through to the chest, one step weaker. With
   * `rng`, the pilot's athletics: Tumbling rolls with the blow, a round less stunned, and Acrobatics springs
   * back up, each on an open-ended roll past 100.
   */
  applyCritical(t, crit, severity, type = 'crush', rng = null) {
    const e = crit.effects;
    let part = crit.part;
    let steps = e.w;
    if (t.parts[part] >= DESTROYED) {
      part = 'chest';
      steps = Math.max(0, steps - 1);
    }
    const broke = hurtPart(t, part, steps);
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
