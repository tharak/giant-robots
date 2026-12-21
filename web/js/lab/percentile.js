// The first system of the combat lab: ten stats out of 100 and critical tables, after Rolemaster.
//
// An attack is an open-ended d100 + the attacker's offence (OB) − the target's defence (DB). The
// total is read against the target's armor: heavy armor is easy to touch and hard to hurt, light
// armor the other way round. It gives hits, which come off the hull, and past a point a critical,
// A to E. A second d100 is rolled on the table of the weapon's type (criticals.js), which decides
// the part struck and what happens to it. No one aims: the dice pick the part.

import { weaponOf, hasShield, blindness, lameness, hurtPart, PARTS, DESTROYED } from './robots.js';
import { lookup, describe, SEVERITIES } from './criticals.js';
import { Mulberry32 } from '../core/rng.js';

/** The ten stats, and what each does here. The last five have no use in Rolemaster's own melee: these uses are ours. */
export const STATS = Object.freeze({
  st: { name: 'Strength', does: 'Offence in melee: 3 for each point of bonus' },
  ag: { name: 'Agility', does: 'Offence with guns: 3 for each point of bonus' },
  qu: { name: 'Quickness', does: 'Defence, 3 for each point of bonus, and initiative' },
  co: { name: 'Constitution', does: 'Hull: 5 hits for each point of bonus' },
  sd: { name: 'Self discipline', does: 'Shaking off a stun early' },
  em: { name: 'Empathy', does: 'Pilot sync: takes 3 a point off its wound penalty' },
  in: { name: 'Intuition', does: 'Rolls with the blow: comes off critical rolls against it' },
  re: { name: 'Reasoning', does: 'Finds the weak spot: added to its critical rolls' },
  me: { name: 'Memory', does: 'Offence against a robot it has attacked before, 2 a point' },
  pr: { name: 'Presence', does: 'Command: added to the offence of each ally' },
});

/** A stat's bonus, −10 to 10 (Rolemaster's basic stat bonus). */
export function bonus(value) {
  if (value >= 100) return 10;
  if (value >= 90) return 5 + Math.floor((value - 90) / 2);
  if (value >= 70) return 1 + Math.floor((value - 70) / 5);
  if (value >= 31) return 0;
  if (value >= 11) return -1 - Math.floor((30 - value) / 5);
  return -5 - Math.floor((10 - value) / 2);
}

/** Where each armor starts to be hit, how many points of total make a hit, and where criticals start. */
export const ARMORS = Object.freeze({
  light: { from: 78, per: 6, critical: 96 },
  medium: { from: 68, per: 6, critical: 101 },
  heavy: { from: 58, per: 7, critical: 108 },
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

const b = (r, stat) => bonus(r.spec.percentile[stat]);
const penalty = (r) => Math.max(0, r.penalty - 3 * Math.max(0, b(r, 'em')));

function offence(battle, r, target, parry) {
  const w = weaponOf(r);
  const presence = Math.max(0, ...battle.robots.filter((o) => o !== r && o.spec.side === r.spec.side && !o.out).map((o) => b(o, 'pr')));
  const known = r.known.includes(target.id) ? 2 * b(r, 'me') : 0;
  return r.spec.skill + w.ob + 3 * b(r, w.ranged ? 'ag' : 'st') + presence + known - penalty(r) - 15 * blindness(r) - parry;
}

function defence(r) {
  const dodge = r.stun > 0 ? 0 : 3 * b(r, 'qu') + r.parry;
  const shield = hasShield(r) && r.stun === 0 ? 20 : 0;
  return dodge + shield - 8 * lameness(r) - (r.down ? 25 : 0);
}

const hullOf = (r) => 50 + 5 * b(r, 'co');

export const percentile = {
  id: 'percentile',
  name: 'Percentile',

  create(r) {
    Object.assign(r, { taken: 0, stun: 0, defend: 0, penalty: 0, leak: 0, down: false, breach: null, parry: 0, known: [] });
  },

  /** The bar under the robot: how much it can still take. */
  health(r) {
    const most = hullOf(r);
    return { left: Math.max(0, most - r.taken), most, label: 'Hull' };
  },

  status(r) {
    return [
      r.stun ? `stunned ${r.stun}` : '',
      r.defend ? `must defend ${r.defend}` : '',
      r.down ? 'down' : '',
      penalty(r) ? `−${penalty(r)}` : '',
      r.leak ? `leaking ${r.leak}` : '',
      r.breach !== null ? `breach in ${r.breach}` : '',
      r.parry ? `parry ${r.parry}` : '',
    ].filter(Boolean);
  },

  /** What the robot fights with now, for its card. */
  figures: (battle, r) => {
    const foe = battle.robots.find((o) => o.spec.side !== r.spec.side && !o.out) ?? r;
    return [['OB', offence(battle, r, foe, 0)], ['DB', defence(r)]];
  },

  initiative: (r, rng) => rng.range(1, 11) + rng.range(1, 11) + b(r, 'qu') - Math.round(penalty(r) / 10),

  /** Before its turn: a stunned robot loses it, one that must defend parries with all it has. Returns why, or null to act. */
  beforeTurn(battle, r, log) {
    r.parry = 0;
    if (r.stun > 0) {
      r.stun--;
      if (r.stun > 0 && d100(battle.rng) + 5 * b(r, 'sd') > 75) r.stun--;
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
    const shift = offence(battle, r, t, order.parry ?? 0) - defence(t);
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
    const ob = offence(battle, r, t, parry);
    const db = defence(t);
    const total = roll + ob - db;
    r.parry = parry;
    if (!r.known.includes(t.id)) r.known.push(t.id);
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
      const crit = lookup(w.type, severity, d100(rng) + Math.max(0, b(r, 're')) - Math.max(0, b(t, 'in')));
      const { part, broke } = this.applyCritical(t, crit);
      const said = describe(crit.effects);
      log({
        actor: r.id, target: t.id, tone: 'critical', hit: true, critical: crit, part, broke,
        text: `${r.spec.name}'s ${w.name} hits ${t.spec.name}: ${hits} hits and ${severity === 'A' || severity === 'E' ? 'an' : 'a'} ${severity} ${w.type} critical. The ${PARTS[part].name} ${crit.verb}${said.length ? ` (${said.join(', ')})` : ''}.`,
        detail: `${sum}; critical roll ${crit.roll}`,
      });
    }
    this.checkOut(t, log);
  },

  /** Applies a critical. A part already gone lets the blow through to the torso, one step weaker. */
  applyCritical(t, crit) {
    const e = crit.effects;
    let part = crit.part;
    let steps = e.w;
    if (t.parts[part] >= DESTROYED) {
      part = 'torso';
      steps = Math.max(0, steps - 1);
    }
    const broke = hurtPart(t, part, steps);
    t.taken += e.h;
    t.stun += e.s;
    t.defend += e.m;
    t.penalty += e.p;
    t.leak += e.l;
    if (e.d) t.down = true;
    if (e.k !== null) t.breach = t.breach === null ? e.k : Math.min(t.breach, e.k);
    return { part, broke };
  },

  checkOut(t, log) {
    const why = t.breach === 0 || t.parts.torso >= DESTROYED ? 'breach' : t.taken >= hullOf(t) ? 'hull' : null;
    if (!why || t.out) return;
    t.out = why;
    log({ actor: t.id, tone: 'out', out: why, text: why === 'breach' ? `${t.spec.name}'s reactor blows.` : `${t.spec.name}'s hull gives out.` });
  },

  endRound(battle, r, log) {
    if (r.breach !== null && r.breach > 0) r.breach--;
    if (r.leak > 0) {
      r.taken += r.leak;
      log({ actor: r.id, tone: 'leak', text: `${r.spec.name} leaks ${r.leak} hits.` });
    }
    this.checkOut(r, log);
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
