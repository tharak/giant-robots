// The first system of the combat lab: ten stats out of 100, skills and critical tables, after Rolemaster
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

import { ROBOTS, weaponOf, hasShield, blindness, lameness, hurtPart, WEAPONS, PARTS, DESTROYED } from './robots.js';
import { CATEGORIES, SKILLS, categoryRanks, skillRanks, skillTotal, costOf, explore } from './skills.js';
import { lookup, describe, SEVERITIES } from './criticals.js';
import { Mulberry32 } from '../core/rng.js';

/** The ten stats and Sensors, which is ours, and what each does here. The first five give the development points. */
export const STATS = Object.freeze({
  ag: { name: 'Agility', does: 'Part of every weapon skill, and of running, climbing, gliding and hiding' },
  co: { name: 'Constitution', does: 'Most of Body Development, the hull, and part of running' },
  me: { name: 'Memory', does: 'Development points, and part of Signaling and Foraging' },
  re: { name: 'Reasoning', does: 'Development points, and part of a cannon, of Observation and of Signaling' },
  sd: { name: 'Self discipline', does: 'Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging' },
  em: { name: 'Empathy', does: 'The bond with the robot: its bonus counts on every skill' },
  in: { name: 'Intuition', does: 'Part of a cannon, of finding, of hiding and of foraging' },
  pr: { name: 'Presence', does: 'Part of Stun Removal' },
  qu: { name: 'Quickness', does: 'Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. The lower of the robot\'s and the pilot\'s counts' },
  sn: { name: 'Sensors', does: 'How far the robot detects' },
  st: { name: 'Strength', does: 'Most of a melee weapon, and part of running' },
});

/** The stats of the robot, its body, and those of the pilot. Quickness is in both, and the lower one counts (robots.js man). */
export const ROBOT_STATS = Object.freeze(['st', 'co', 'qu', 'sn']);
export const PILOT_STATS = Object.freeze(['qu', 'ag', 'sd', 're', 'in', 'me', 'pr', 'em']);

/** The points the stats are bought from, Rolemaster's 660 shared out and more for Sensors and the second Quickness, and what a stat costs: above 90, the square of what is above. */
export const ROBOT_POINTS = 330;
export const PILOT_POINTS = 475;
export const statCost = (value) => (value <= 90 ? value : 90 + (value - 90) ** 2);

/** What each rank of a level costs a Fighter in development points: weapon categories, in the order learnt, and Stun Removal. */
const WEAPON_COSTS = Object.freeze([[1, 5], [2, 5], [2, 7]]);
const STUN_COST = Object.freeze([2, 6]);
/** Ranks of Body Development, which come with every robot's frame: the pilot does not pay for them. */
const FRAME_RANKS = 4;

const STRIKING = 'Martial Arts • Striking';
const weaponCategory = (weapon) => (weapon === 'ram' ? STRIKING : `Weapon • ${WEAPONS[weapon].category}`);

/** The bond of pilot and robot: Empathy's bonus counts on every skill. */
export const bond = (spec) => bonus(spec.stats.em);

/** The pilot's skill with `weapon` in the robot `spec`. Ranks in a category serve all its weapons; its first weapon has a rank of each from adolescence. */
function weaponSkill(spec, weapon) {
  const { weapons } = spec.pilot;
  const category = weaponCategory(weapon);
  const first = Object.keys(weapons)[0];
  const inCategory = Object.entries(weapons).reduce((sum, [w, [n]]) => sum + (weaponCategory(w) === category ? n : 0), 0) + (weaponCategory(first) === category ? 1 : 0);
  const inSkill = (weapons[weapon]?.[1] ?? 0) + (weapon === first ? 1 : 0);
  return statsOf(spec, category) + categoryRanks(category, inCategory) + skillRanks(category, inSkill) + bond(spec);
}
const statsOf = (spec, category) => CATEGORIES[category].stats.reduce((sum, s) => sum + bonus(spec.stats[s]), 0) + CATEGORIES[category].profession;

/** What a pilot spends, in stat points and in development points, and how many of these it has. */
export function training(pilot) {
  const { stats, weapons, stun, learnt } = pilot;
  const cost = (costs, n) => {
    if (n > costs.length) throw new Error(`${n} ranks in a level`);
    return costs.slice(0, n).reduce((a, x) => a + x, 0);
  };
  const learntCategories = [...new Set(Object.keys(weapons).map(weaponCategory))];
  const spent = costOf(learnt) + cost(STUN_COST, stun[0]) + cost(STUN_COST, stun[1])
    + Object.entries(weapons).reduce((sum, [w, ranks]) => { const costs = WEAPON_COSTS[learntCategories.indexOf(weaponCategory(w))]; return sum + cost(costs, ranks[0]) + cost(costs, ranks[1]); }, 0);
  return { points: pointsOf(stats), development: Math.round((stats.ag + stats.me + stats.re + stats.sd) / 4), spent };
}
/** What `stats` cost in points. */
export const pointsOf = (stats) => Object.values(stats).reduce((sum, v) => sum + statCost(v), 0);

/** A manned robot (robots.js man), worked out: its hull, and the totals of its pilot's skills in it (`main`, `off`, `ram`, `stun`). */
export function build(spec) {
  const control = 'Self Control';
  return {
    main: weaponSkill(spec, spec.main),
    off: spec.off && spec.off !== 'shield' ? weaponSkill(spec, spec.off) : null,
    ram: weaponSkill(spec, 'ram'),
    stun: statsOf(spec, control) + categoryRanks(control, spec.pilot.stun[0]) + skillRanks(control, spec.pilot.stun[1]) + bond(spec),
    hull: statsOf(spec, 'Body Development') + skillRanks('Body Development', FRAME_RANKS),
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

/** What wearing the armor takes off the bonus of Quickness (chain and plate). The book's penalty for archers is left out: a robot's gun is part of it. */
const BURDEN = Object.freeze({ light: 0, medium: 10, heavy: 20 });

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
/** What a wounded pilot loses on every skill: 2 a wound. */
export const injury = (r) => 2 * (r.wounds ?? 0);
/** The wounds that knock the pilot out, and so the robot: 10, and Self discipline's bonus. */
export const grit = (spec) => 6 + bonus(spec.stats.sd);

/** The total of a map skill of `r`, less what its armor and its lost parts take off it. */
export function mapTotal(r, name) {
  const { armor, stats, pilot: { learnt } } = r.spec;
  // A lost sensor cuts what the robot detects (sensorRange), not what the pilot reads.
  const eyes = name === 'Observation' || name === 'Alertness' ? (r.parts.head >= DESTROYED ? 30 : 0) : name === 'Locate Hidden' ? 15 * blindness(r) : 0;
  const body = ['Distance Running', 'Climbing', 'Flying/Gliding', 'Hiding'].includes(name) ? BURDEN[armor] : 0;
  const legs = ['Distance Running', 'Climbing', 'Flying/Gliding'].includes(name) ? 8 * lameness(r) : 0;
  return skillTotal(name, stats, learnt, bonus) + bond(r.spec) - injury(r) - eyes - body - legs;
}

/** What `r` can do on the map as it is now (skills.js explore). */
export const onMap = (r) => ({ ...explore((name) => mapTotal(r, name), sensorRange(r)), notices: notices(r) });

/** How far the robot detects, in hexes: 2 for a bonus under 0, 3 to +2, 4 to +5, 5 from +6; 1 with its sensor destroyed. */
export function sensorRange(r) {
  if (r.parts.sensor >= DESTROYED) return 1;
  const b = bonus(r.spec.stats.sn);
  return b < 0 ? 2 : b < 3 ? 3 : b < 6 ? 4 : 5;
}
/** The chance that the pilot notices a warning: an open-ended d100 + Alertness past 50. */
export const notices = (r) => { const a = mapTotal(r, 'Alertness'); return rolls().filter((x) => x + a > 50).length / rolls().length; };

function offence(r, parry) {
  const w = weaponOf(r);
  const skill = w === WEAPONS.ram ? r.build.ram : w === WEAPONS[r.spec.main] ? r.build.main : r.build.off;
  return skill - r.penalty - 15 * blindness(r) - injury(r) - parry;
}

function defence(r) {
  // Armor takes away what Quickness gives, never more.
  const quickness = 3 * bonus(r.spec.stats.qu);
  const dodge = r.stun > 0 ? 0 : (quickness > 0 ? Math.max(0, quickness - BURDEN[r.spec.armor]) : quickness) + r.parry;
  const shield = hasShield(r) && r.stun === 0 ? 20 : 0;
  return dodge + shield - 8 * lameness(r) - (r.down ? 25 : 0);
}

export const percentile = {
  /** The robot's build, for its card: what it spent, and its stats and skills as [name, value, what it does]. */
  sheet(spec) {
    const b = build(spec);
    const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
    const t = training(spec.pilot);
    const stats = (ids, from) => ids.map((id) => [STATS[id].name, `${from[id]} (${signed(bonus(from[id]))})`, STATS[id].does]);
    const [fast, slow] = [spec.body.qu, spec.pilot.stats.qu];
    return {
      budget: `Robot ${pointsOf(ROBOTS.find((r) => r.name === spec.name).stats)} of ${ROBOT_POINTS} points; pilot ${t.points} of ${PILOT_POINTS}, and ${t.spent} of ${t.development} development points`,
      groups: [
        { name: `Robot: ${spec.name}`, does: 'The body', rows: stats(ROBOT_STATS, spec.body) },
        { name: `Pilot: ${spec.pilot.name}`, does: 'The mind and the hands', rows: stats(PILOT_STATS, spec.pilot.stats) },
        { name: 'Together', does: "The pilot's skills with both their stats", rows: [
          ['Reaction', `${spec.stats.qu} (${signed(bonus(spec.stats.qu))})${fast === slow ? '' : `, held by the ${fast < slow ? 'robot' : 'pilot'}`}`, 'The lower Quickness of the two'],
          [`${WEAPONS[spec.main].category}: ${spec.main}`, signed(b.main), 'Its offence (OB)'],
          ...(b.off === null ? [] : [[`${WEAPONS[spec.off].category}: ${spec.off}`, signed(b.off), 'Its offence once the main weapon is lost']]),
          ['Body Development', signed(b.hull), 'Its hull'],
          ['Stun Removal', signed(b.stun), 'With a d100, past 100 it shakes off a turn of stun'],
        ] },
        { name: 'Map skills', does: 'In its armor, with no damage', rows: SKILLS.filter((s) => s.kind === 'map').map((s) => [s.name, signed(mapTotal({ spec, parts: {} }, s.name)), s.does]) },
      ],
    };
  },

  id: 'percentile',
  name: 'Percentile',
  parts: true,

  create(r) {
    Object.assign(r, { taken: 0, stun: 0, defend: 0, penalty: 0, leak: 0, down: false, breach: null, parry: 0, wounds: 0, fate: null, build: build(r.spec) });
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
      r.wounds ? `pilot ${r.wounds}/${grit(r.spec)} wounds` : '',
      r.leak ? `leaking ${r.leak}` : '',
      r.breach !== null ? `breach in ${r.breach}` : '',
      r.parry ? `parry ${r.parry}` : '',
    ].filter(Boolean);
  },

  /** What the robot fights with now, for its card. */
  figures: (battle, r) => [['OB', offence(r, 0)], ['DB', defence(r)]],

  initiative: (r, rng) => rng.range(1, 11) + rng.range(1, 11) + bonus(r.spec.stats.qu),

  /** Before its turn: a stunned robot loses it, one that must defend parries with all it has. Returns why, or null to act. */
  beforeTurn(battle, r, log) {
    r.parry = 0;
    if (r.stun > 0) {
      r.stun--;
      // Stun Removal: a roll past 100 shakes off one more.
      if (r.stun > 0 && openEnded(battle.rng) + r.build.stun - injury(r) > 100) r.stun--;
      log({ actor: r.id, tone: 'lost', text: `${r.spec.name} is stunned and loses its turn.` });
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
    log({ actor: r.id, tone: 'guard', text: `${r.spec.name} parries with all it has: +50 defence until its next turn.` });
  },

  /** The odds of the attack `order` ({ target, parry }): the chance to hurt it, and of a critical. */
  odds(battle, r, order) {
    const t = battle.robots[order.target];
    const w = weaponOf(r);
    const shift = offence(r, order.parry ?? 0) - defence(t);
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
    const ob = offence(r, parry);
    const db = defence(t);
    const total = roll + ob - db;
    r.parry = parry;
    const { hits, severity } = attackResult(total, t.spec.armor, w);
    const sum = `d100 ${roll} + ${ob} OB ${db < 0 ? '+' : '−'} ${Math.abs(db)} DB = ${total}`;
    if (hits === 0) {
      log({ actor: r.id, target: t.id, tone: 'miss', text: `${r.spec.name}'s ${w.name} misses ${t.spec.name}.`, detail: sum });
      return;
    }
    t.taken += hits;
    if (!severity) {
      log({ actor: r.id, target: t.id, tone: 'hit', hit: true, text: `${r.spec.name}'s ${w.name} hits ${t.spec.name}: ${hits} hits, no critical.`, detail: sum });
    } else {
      const crit = lookup(w.type, severity, d100(rng));
      const { part, broke } = this.applyCritical(t, crit, severity);
      const said = describe(crit.effects);
      log({
        actor: r.id, target: t.id, tone: 'critical', hit: true, critical: crit, part, broke,
        text: `${r.spec.name}'s ${w.name} hits ${t.spec.name}: ${hits} hits and ${severity === 'A' || severity === 'E' ? 'an' : 'a'} ${severity} ${w.type} critical. The ${PARTS[part].name} ${crit.verb}${said.length ? ` (${said.join(', ')})` : ''}.`,
        detail: `${sum}; critical roll ${crit.roll}`,
      });
    }
    this.checkOut(battle, t, log);
  },

  /** Applies a critical. A part already gone lets the blow through to the torso, one step weaker. */
  applyCritical(t, crit, severity) {
    const e = crit.effects;
    let part = crit.part;
    let steps = e.w;
    if (t.parts[part] >= DESTROYED) {
      part = 'torso';
      steps = Math.max(0, steps - 1);
    }
    const broke = hurtPart(t, part, steps);
    t.taken += e.h;
    t.wounds += SHAKES[severity];
    t.stun += e.s;
    t.defend += e.m;
    t.penalty += e.p;
    t.leak += e.l;
    if (e.d) t.down = true;
    if (e.k !== null) t.breach = t.breach === null ? e.k : Math.min(t.breach, e.k);
    return { part, broke };
  },

  checkOut(battle, t, log) {
    const why = t.breach === 0 || t.parts.torso >= DESTROYED ? 'breach' : t.taken >= t.build.hull ? 'hull' : t.wounds >= grit(t.spec) ? 'pilot' : null;
    if (!why || t.out) return;
    t.out = why;
    log({ actor: t.id, tone: 'out', out: why, text: `${t.spec.name}'s ${{ breach: 'reactor blows', hull: 'hull gives out', pilot: 'pilot is knocked out' }[why]}.` });
    if (why === 'pilot') { t.fate = 'hurt'; return; }
    t.fate = this.eject(battle, t, why);
    log({ actor: t.id, tone: t.fate === 'lost' ? 'out' : 'guard', text: `${t.spec.name}'s pilot ${{ safe: 'ejects', hurt: 'ejects, hurt', lost: 'is lost with it' }[t.fate]}.` });
  },

  /** What becomes of the pilot when its robot is out: d100 + 3 × Agility's bonus, −3 for each of its wounds, −40 in a breach. 50 is safe, 20 is hurt. */
  eject(battle, t, why) {
    const total = d100(battle.rng) + 3 * bonus(t.spec.stats.ag) - 3 * t.wounds - (why === 'breach' ? 40 : 0);
    return total >= 50 ? 'safe' : total >= 20 ? 'hurt' : 'lost';
  },

  endRound(battle, r, log) {
    if (r.breach !== null && r.breach > 0) r.breach--;
    if (r.leak > 0) {
      r.taken += r.leak;
      log({ actor: r.id, tone: 'leak', text: `${r.spec.name} leaks ${r.leak} hits.` });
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
