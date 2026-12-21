// The second system of the combat lab: five rings and ten traits, after Legend of the Five Rings (4th
// edition). A ring is the lower of its two traits.
//
// An attack rolls trait + skill dice and keeps the best `trait` of them, tens exploding, against the
// target's Armor TN (5 + 5 a rank of Reflexes, and its armor). It strikes the torso, unless the
// attacker aims: each Raise adds 5 to the TN, 1 for a limb, 2 for a hand or a foot, 3 for the head, 4
// for the sensor. Damage is rolled the same way, less the armor's reduction. It fills the robot's
// Wound Ranks, each a worse penalty, and wears down the part it struck: the book leaves what that
// does to the GM, so the parts' toughness is ours.

import { weaponOf, hasShield, blindness, lameness, hurtPart, PARTS, PART_IDS, DESTROYED } from './robots.js';
import { Mulberry32 } from '../core/rng.js';

/** The rings and their two traits. L5R gives Void no traits: sync and focus are ours. */
export const RINGS = Object.freeze({
  air: { name: 'Air', traits: ['reflexes', 'awareness'], does: 'Added to its TN when it guards' },
  earth: { name: 'Earth', traits: ['stamina', 'willpower'], does: 'How much each Wound Rank and each part takes' },
  fire: { name: 'Fire', traits: ['agility', 'intelligence'], does: 'Added to the roll of an all-out attack' },
  water: { name: 'Water', traits: ['strength', 'perception'], does: 'Movement: nothing here, as the lab has no map' },
  void: { name: 'Void', traits: ['sync', 'focus'], does: 'Void points: one adds a die to an attack, rolled and kept' },
});
export const TRAITS = Object.freeze({
  reflexes: 'Armor TN and initiative',
  awareness: 'Initiative',
  stamina: 'Half of Earth',
  willpower: 'Half of Earth',
  agility: 'Melee attack dice',
  intelligence: 'Takes its rank off the TN of an aimed attack',
  strength: 'Melee damage dice',
  perception: 'Gun attack dice',
  sync: 'Takes its rank off its wound penalty',
  focus: 'Added to the damage of an attack a void point went into',
});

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

/** What the armors add to the TN and take off each hit. */
export const ARMORS = Object.freeze({ light: { tn: 3, reduction: 2 }, medium: { tn: 5, reduction: 3 }, heavy: { tn: 10, reduction: 5 } });

/** How many times Earth a part takes before it is destroyed, by its Raises. The torso lasts as long as the robot. */
const TOUGHNESS = Object.freeze([OUT_AT, 7, 5, 7, 3]);

export const ringOf = (spec, ring) => Math.min(...RINGS[ring].traits.map((t) => spec.rings[t]));
const earth = (r) => ringOf(r.spec, 'earth');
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

const trait = (r, name) => r.spec.rings[name];
const woundTn = (r) => Math.max(0, woundRank(r).tn - trait(r, 'sync'));

function armorTn(r) {
  const stance = r.stance === 'guard' ? 10 + ringOf(r.spec, 'air') : r.stance === 'full' ? -10 : 0;
  return Math.max(5, 5 + 5 * trait(r, 'reflexes') + ARMORS[r.spec.armor].tn + (hasShield(r) ? 5 : 0) + stance - 4 * lameness(r));
}

/** The dice, the bonus and the TN of the attack `order` ({ target, part, stance, spend }). */
function plan(battle, r, order) {
  const t = battle.robots[order.target];
  const w = weaponOf(r);
  const part = order.part ?? 'torso';
  const raises = PARTS[part].raises;
  const full = order.stance === 'full' && !w.ranged;
  const spend = order.spend && r.points > 0 ? 1 : 0;
  const dice = trait(r, w.ranged ? 'perception' : 'agility');
  const aim = raises > 0 ? Math.max(0, 5 * raises - trait(r, 'intelligence')) : 0;
  return {
    t, w, part, raises, full, spend,
    rolled: dice + r.spec.rank + (full ? 2 : 0) + spend,
    kept: dice + (full ? 1 : 0) + spend,
    plus: full ? ringOf(r.spec, 'fire') : 0,
    tn: armorTn(t) + aim + woundTn(r) + 5 * blindness(r),
    damage: [w.dice[0] + (w.ranged ? 0 : trait(r, 'strength')), w.dice[1]],
    more: (spend ? trait(r, 'focus') : 0) - ARMORS[t.spec.armor].reduction,
  };
}

export const rings = {
  id: 'rings',
  name: 'Rings',

  create(r) {
    Object.assign(r, { taken: 0, stance: 'attack', points: ringOf(r.spec, 'void'), wear: Object.fromEntries(PART_IDS.map((p) => [p, 0])) });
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
    const dice = trait(r, w.ranged ? 'perception' : 'agility');
    return [['Attack', `${dice + r.spec.rank}k${dice}`], ['TN', armorTn(r)]];
  },

  initiative: (r, rng) => rollKeep(rng, trait(r, 'awareness') + trait(r, 'reflexes'), trait(r, 'reflexes')),

  beforeTurn(battle, r, log) {
    r.stance = 'attack';
    if (woundRank(r).name === 'Down') {
      // A robot that is Down acts only by spending a void point.
      if (r.points <= 0) {
        log({ actor: r.id, tone: 'lost', text: `${r.spec.name} is down and out of void points: it loses its turn.` });
        return 'down';
      }
      r.points--;
    }
    return null;
  },

  guard(battle, r, log) {
    r.stance = 'guard';
    log({ actor: r.id, tone: 'guard', text: `${r.spec.name} guards: Armor TN ${armorTn(r)} until its next turn.` });
  },

  odds(battle, r, order) {
    const p = plan(battle, r, order);
    const hit = atLeast(p.rolled, p.kept, p.tn - p.plus);
    const mean = meanOver(p.damage[0], p.damage[1], p.more);
    const left = toughness(p.t, p.part) - p.t.wear[p.part];
    const breaks = atLeast(p.damage[0], p.damage[1], left - p.more);
    return {
      hit, damage: hit * mean, breaks: hit * breaks,
      note: `${p.rolled}k${p.kept}${p.plus ? ` + ${p.plus}` : ''} against TN ${p.tn}${p.raises ? `, ${p.raises} Raise${p.raises > 1 ? 's' : ''}` : ''}`,
    };
  },

  attack(battle, r, order, log) {
    const { rng } = battle;
    const p = plan(battle, r, order);
    const { t, w } = p;
    r.points -= p.spend;
    r.stance = p.full ? 'full' : 'attack';
    const roll = rollKeep(rng, p.rolled, p.kept) + p.plus;
    const sum = `${p.rolled}k${p.kept}${p.plus ? ` + ${p.plus}` : ''} = ${roll} against TN ${p.tn}`;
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
      detail: `${sum}; damage ${p.damage[0]}k${p.damage[1]}, less ${ARMORS[t.spec.armor].reduction} for armor`,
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
        if (part !== 'torso' && t.parts[part] >= DESTROYED) continue;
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
