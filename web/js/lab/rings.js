// The second system of the combat lab: five rings, eight traits and skills, after Legend of the Five Rings
// (4th edition, the rules and costs as tharak/l5r-rules has them). A ring is the lower of its two
// traits; Void has none, and is bought itself.
//
// A robot is a starting character: every trait at 2, one more from its family and one from its
// school, its school's skills at 1, and 40 experience to spend. School techniques are left out.
//
// An attack rolls trait + skill dice and keeps the best `trait` of them, tens exploding, against the
// target's Armor TN (5 + 5 a rank of Reflexes, and its armor). It strikes the torso, unless the
// attacker aims: each Raise adds 5 to the TN, 1 for a limb, 2 for a hand or a foot, 3 for the head, 4
// for the sensor, and no one can make more Raises than its Void. Damage is rolled the same way, less
// the armor's reduction. It fills the robot's Wound Ranks, each a worse penalty, and wears down the
// part it struck: the book leaves what that does to the GM, so the parts' toughness is ours, as is
// the shield.

import { weaponOf, hasShield, blindness, lameness, hurtPart, WEAPONS, PARTS, PART_IDS, DESTROYED } from './robots.js';
import { Mulberry32 } from '../core/rng.js';

/** The rings and their two traits. */
export const RINGS = Object.freeze({
  air: { name: 'Air', traits: ['reflexes', 'awareness'], does: 'Nothing here' },
  earth: { name: 'Earth', traits: ['stamina', 'willpower'], does: 'How much each Wound Rank and each part takes' },
  fire: { name: 'Fire', traits: ['agility', 'intelligence'], does: 'Nothing here' },
  water: { name: 'Water', traits: ['strength', 'perception'], does: 'Movement: nothing here, as the lab has no map' },
  void: { name: 'Void', traits: [], does: 'The most Raises it can make, and its void points: one adds a die, rolled and kept, to an attack' },
});
export const TRAITS = Object.freeze({
  reflexes: 'Armor TN, initiative and guns',
  awareness: 'Nothing in a fight',
  stamina: 'Half of Earth',
  willpower: 'Half of Earth',
  agility: 'Melee attacks',
  intelligence: 'Nothing in a fight',
  strength: 'Melee damage',
  perception: 'Nothing in a fight',
});
const SKILLS = Object.freeze({
  Kenjutsu: 'Sabers. From rank 3, a die more of damage',
  'Heavy Weapons': 'Hammers and axes. From rank 3, armor takes 2 less off the damage',
  Spears: 'Lances. From rank 3, armor takes 3 less off in the first round',
  Kyujutsu: 'Guns',
  Knives: 'Knives',
  Jiujutsu: 'Ramming',
  Defense: 'Full defence, when it guards',
});

/** The experience a new robot spends, and the most any trait or skill may be when it starts. */
export const EXPERIENCE = 40;
export const START_MOST = 4;

/**
 * A robot's build, worked out: its `traits` (Void among them) and `skills`, and the experience `spent`.
 * A trait's new rank costs 4 times that rank, Void's 6 times, a skill's the rank itself.
 */
export function build(spec) {
  const { family, school, traits: bought, skills: learnt } = spec.rings;
  const traits = Object.fromEntries([...Object.keys(TRAITS), 'void'].map((t) => [t, 2 + (t === family ? 1 : 0) + (t === school ? 1 : 0)]));
  // Its school teaches it its weapon and to defend itself; the other five skills have no use here.
  const skills = { [WEAPONS[spec.main].skill]: 1, Defense: 1 };
  let spent = 0;
  const raise = (all, name, to, cost) => {
    for (let rank = (all[name] ?? 0) + 1; rank <= to; rank++) spent += cost * rank;
    all[name] = Math.max(all[name] ?? 0, to);
  };
  for (const [t, to] of Object.entries(bought)) raise(traits, t, to, t === 'void' ? 6 : 4);
  for (const [s, to] of Object.entries(learnt)) raise(skills, s, to, 1);
  return { traits, skills, spent };
}

/** Wound Ranks: how many times Earth each holds, and what it adds to every TN. */
export const WOUND_RANKS = Object.freeze([
  { name: 'Healthy', earth: 5, tn: 0 },
  { name: 'Nicked', earth: 2, tn: 3 },
  { name: 'Grazed', earth: 2, tn: 5 },
  { name: 'Hurt', earth: 2, tn: 10 },
  { name: 'Injured', earth: 2, tn: 15 },
  { name: 'Crippled', earth: 2, tn: 20 },
  { name: 'Down', earth: 2, tn: 40 },
  { name: 'Out', earth: 2, tn: 40 },
]);
const OUT_AT = 17; // times Earth: past Down it is out of the fight

/** What the armors add to the TN, take off each hit, and add to the TN of the wearer's own attacks (ashigaru, light and heavy armor). */
export const ARMORS = Object.freeze({ light: { tn: 3, reduction: 1, clumsy: 0 }, medium: { tn: 5, reduction: 3, clumsy: 0 }, heavy: { tn: 10, reduction: 5, clumsy: 5 } });

/** How many times Earth a part takes before it is destroyed, by its Raises. The torso lasts as long as the robot. */
const TOUGHNESS = Object.freeze([OUT_AT, 7, 5, 7, 3]);

/** The ring `ring` of a robot whose traits are `traits`. */
export const ringOf = (traits, ring) => (ring === 'void' ? traits.void : Math.min(...RINGS[ring].traits.map((t) => traits[t])));
const earth = (r) => ringOf(r.build.traits, 'earth');
/** The most Raises `r` can make: which parts it can aim at. */
export const mostRaises = (r) => r.build.traits.void;
export const toughness = (r, part) => TOUGHNESS[PARTS[part].raises] * earth(r);

/** Rolls `rolled` dice and keeps the best `kept`; a ten rolls again and adds. Past ten dice, two rolled make one kept. */
export function rollKeep(rng, rolled, kept) {
  let n = Math.max(1, rolled);
  let k = Math.max(1, Math.min(kept, n));
  while (n > 10) {
    n -= 2;
    if (n < 10) n = 10;
    k = Math.min(10, k + 1);
  }
  const dice = Array.from({ length: n }, () => {
    let sum = 0;
    let die;
    do {
      die = rng.range(1, 11);
      sum += die;
    } while (die === 10);
    return sum;
  });
  return dice.sort((x, y) => y - x).slice(0, k).reduce((a, x) => a + x, 0);
}

// The odds of a pool, counted once on 3000 rolls of it.
const pools = new Map();
function poolRolls(rolled, kept) {
  const key = `${rolled}k${kept}`;
  if (!pools.has(key)) {
    const rng = new Mulberry32(rolled * 1009 + kept * 9176 + 5);
    pools.set(key, Array.from({ length: 3000 }, () => rollKeep(rng, rolled, kept)));
  }
  return pools.get(key);
}

const kept = new Map();
const once = (key, work) => {
  if (!kept.has(key)) kept.set(key, work());
  return kept.get(key);
};
/** The chance that a pool rolls `n` or more. */
const atLeast = (rolled, keep, n) => once(`${rolled}k${keep}>${n}`, () => {
  const all = poolRolls(rolled, keep);
  return all.filter((x) => x >= n).length / all.length;
});
/** What a pool rolls on average with `more` added, never less than 0 a roll. */
const meanOver = (rolled, keep, more) => once(`${rolled}k${keep}+${more}`, () => {
  const all = poolRolls(rolled, keep);
  return all.reduce((a, x) => a + Math.max(0, x + more), 0) / all.length;
});

export function woundRank(r) {
  let top = 0;
  for (const rank of WOUND_RANKS) {
    top += rank.earth * earth(r);
    if (r.taken <= top) return rank;
  }
  return WOUND_RANKS[WOUND_RANKS.length - 1];
}

const trait = (r, name) => r.build.traits[name];
const skill = (r, name) => r.build.skills[name] ?? 0;
const woundTn = (r) => woundRank(r).tn;

function armorTn(r) {
  const stance = r.stance === 'guard' ? r.guarded : r.stance === 'full' ? -10 : 0;
  return Math.max(5, 5 + 5 * trait(r, 'reflexes') + ARMORS[r.spec.armor].tn + (hasShield(r) ? 5 : 0) + stance - 4 * lameness(r));
}

/** What the attacker's skill with `w` takes off the armor's reduction (its rank 3 mastery). */
function piercing(battle, r, w) {
  if (skill(r, w.skill) < 3) return 0;
  return w.skill === 'Heavy Weapons' ? 2 : w.skill === 'Spears' && battle.round === 1 ? 3 : 0;
}

/** The damage dice of `w` in the hands of `r`: a melee weapon adds Strength, and mastery of the sword a die. No more are kept than rolled. */
function damageDice(r, w) {
  const rolled = w.dice[0] + (w.ranged ? 0 : trait(r, 'strength')) + (w.skill === 'Kenjutsu' && skill(r, 'Kenjutsu') >= 3 ? 1 : 0);
  return [rolled, Math.min(rolled, w.dice[1])];
}

/** The dice and the TN of the attack `order` ({ target, part, stance, spend }). */
function plan(battle, r, order) {
  const t = battle.robots[order.target];
  const w = weaponOf(r);
  const part = order.part ?? 'torso';
  const raises = PARTS[part].raises;
  const full = order.stance === 'full' && !w.ranged;
  const spend = order.spend && r.points > 0 ? 1 : 0;
  const dice = trait(r, w.ranged ? 'reflexes' : 'agility');
  return {
    t, w, part, raises, full, spend,
    rolled: dice + skill(r, w.skill) + (full ? 2 : 0) + spend,
    kept: dice + (full ? 1 : 0) + spend,
    tn: armorTn(t) + 5 * raises + woundTn(r) + ARMORS[r.spec.armor].clumsy + 5 * blindness(r),
    damage: damageDice(r, w),
    more: -Math.max(0, ARMORS[t.spec.armor].reduction - piercing(battle, r, w)),
  };
}

export const rings = {
  /** The robot's build, for its card (as percentile.js has it). */
  sheet(spec) {
    const { traits, skills, spent } = build(spec);
    return {
      budget: `${spent} of ${EXPERIENCE} experience; ${spec.rings.family} from its family, ${spec.rings.school} from its school`,
      groups: [
        ...Object.entries(RINGS).map(([id, ring]) => ({ name: `${ring.name} ${ringOf(traits, id)}`, does: ring.does, rows: ring.traits.map((t) => [t[0].toUpperCase() + t.slice(1), traits[t], TRAITS[t]]) })),
        { name: 'Skills', rows: Object.entries(skills).map(([s, rank]) => [s, rank, SKILLS[s]]) },
      ],
    };
  },

  id: 'rings',
  name: 'Rings',
  parts: true,

  create(r) {
    const b = build(r.spec);
    Object.assign(r, { taken: 0, stance: 'attack', guarded: 0, build: b, points: b.traits.void, wear: Object.fromEntries(PART_IDS.map((p) => [p, 0])) });
  },

  health(r) {
    const most = OUT_AT * earth(r);
    return { left: Math.max(0, most - r.taken), most, label: woundRank(r).name };
  },

  status(r) {
    return [
      woundTn(r) ? `TN +${woundTn(r)}` : '',
      r.stance === 'full' ? 'all-out' : r.stance === 'guard' ? 'guarding' : '',
      `void ${r.points}`,
    ].filter(Boolean);
  },

  figures: (battle, r) => {
    const w = weaponOf(r);
    const dice = trait(r, w.ranged ? 'reflexes' : 'agility');
    return [['Attack', `${dice + skill(r, w.skill)}k${dice}`], ['TN', armorTn(r)]];
  },

  initiative: (r, rng) => rollKeep(rng, 1 + trait(r, 'reflexes'), trait(r, 'reflexes')),

  beforeTurn(battle, r, log) {
    r.stance = 'attack';
    if (woundRank(r).name === 'Down') {
      log({ actor: r.id, tone: 'lost', text: `${r.spec.name} is down, too badly hurt to act.` });
      return 'down';
    }
    return null;
  },

  guard(battle, r, log) {
    r.stance = 'guard';
    // Full defence: half a roll of Defense, on top of the TN.
    r.guarded = Math.ceil(rollKeep(battle.rng, trait(r, 'reflexes') + skill(r, 'Defense'), trait(r, 'reflexes')) / 2);
    log({ actor: r.id, tone: 'guard', text: `${r.spec.name} guards: Armor TN ${armorTn(r)} until its next turn.` });
  },

  odds(battle, r, order) {
    const p = plan(battle, r, order);
    const hit = atLeast(p.rolled, p.kept, p.tn);
    const mean = meanOver(p.damage[0], p.damage[1], p.more);
    const left = toughness(p.t, p.part) - p.t.wear[p.part];
    const breaks = atLeast(p.damage[0], p.damage[1], left - p.more);
    return {
      hit, damage: hit * mean, breaks: hit * breaks,
      note: `${p.rolled}k${p.kept} against TN ${p.tn}${p.raises ? `, ${p.raises} Raise${p.raises > 1 ? 's' : ''}` : ''}`,
    };
  },

  attack(battle, r, order, log) {
    const { rng } = battle;
    const p = plan(battle, r, order);
    const { t, w } = p;
    if (p.raises > mostRaises(r)) throw new Error('More Raises than its Void');
    r.points -= p.spend;
    r.stance = p.full ? 'full' : 'attack';
    const roll = rollKeep(rng, p.rolled, p.kept);
    const sum = `${p.rolled}k${p.kept} = ${roll} against TN ${p.tn}`;
    const at = p.raises ? `${t.spec.name}'s ${PARTS[p.part].name}` : t.spec.name;
    if (roll < p.tn) {
      log({ actor: r.id, target: t.id, tone: 'miss', aimed: p.raises > 0, text: `${r.spec.name}'s ${w.name} misses ${at}.`, detail: sum });
      return;
    }
    const damage = Math.max(0, rollKeep(rng, p.damage[0], p.damage[1]) + p.more);
    // A part already gone lets the blow through to the torso.
    const part = t.parts[p.part] >= DESTROYED ? 'torso' : p.part;
    const broke = this.wound(t, part, damage);
    log({
      actor: r.id, target: t.id, tone: broke ? 'critical' : 'hit', hit: true, aimed: p.raises > 0, part, broke,
      text: `${r.spec.name}'s ${w.name} hits ${at} for ${damage}${broke && part !== 'torso' ? `: the ${PARTS[part].name} is destroyed` : ''}. ${t.spec.name} is ${woundRank(t).name}.`,
      detail: `${sum}; damage ${p.damage[0]}k${p.damage[1]}, less ${-p.more} for armor`,
    });
    if (t.taken > OUT_AT * earth(t) && !t.out) {
      t.out = 'hull';
      log({ actor: t.id, tone: 'out', out: 'hull', text: `${t.spec.name} is out of the fight.` });
    }
  },

  /** Puts `damage` on the robot and on `part`. Returns whether it destroyed the part. */
  wound(t, part, damage) {
    t.taken += damage;
    t.wear[part] += damage;
    const before = t.parts[part];
    const share = t.wear[part] / toughness(t, part);
    const now = share >= 1 ? DESTROYED : share >= 0.66 ? 3 : share >= 0.33 ? 2 : share > 0 ? 1 : 0;
    return hurtPart(t, part, Math.max(0, now - before));
  },

  endRound() {},

  /** The AI: weighs every part of every enemy by its odds, what the damage is worth and what losing the part would cost. */
  choose(battle, r) {
    let best = null;
    for (const t of battle.robots) {
      if (t.out || t.spec.side === r.spec.side) continue;
      const left = Math.max(1, OUT_AT * earth(t) - t.taken + 1);
      const armed = weaponOf(t).name === t.spec.main;
      const worth = { sensor: 0.12, head: 0.25, torso: 0, waist: 0.12, armR: armed ? 0.2 : 0, handR: armed ? 0.2 : 0, armL: hasShield(t) ? 0.15 : 0.05, handL: hasShield(t) ? 0.15 : 0.05, legR: 0.12, legL: 0.12, footR: 0.06, footL: 0.06 };
      for (const part of PART_IDS) {
        if (PARTS[part].raises > mostRaises(r) || (part !== 'torso' && t.parts[part] >= DESTROYED)) continue;
        for (const stance of weaponOf(r).ranged ? ['attack'] : ['attack', 'full']) {
          const order = { target: t.id, part, stance, spend: r.points > 0 };
          const o = this.odds(battle, r, order);
          const value = Math.min(1, o.damage / left) + o.breaks * worth[part] - (stance === 'full' ? 0.06 : 0);
          if (!best || value > best.value) best = { order, value };
        }
      }
    }
    return best.order;
  },
};
