// The rival AI. Each call looks at the position afresh and returns the one command that scores
// best, or null when nothing is worth doing. The ideas come from how Konkr's AI is built (see
// docs/konkr-ai.md); the code and the weights are ours.
//
// Every candidate gets one score:
//   gain      what it takes: a hex (more for a rival's), a base and its coins, the units destroyed,
//             a pest killed, a rival province cut off from its base,
//             two of our provinces joined;
//   defence   how much it lowers our exposure: a hex of ours is exposed when a rival can bring an
//             attack greater than its protection next turn (with its units, a merge of two of
//             them, or a unit it can afford to buy). An exposed hex counts its worth, a base far
//             more; moving a unit away can expose hexes, and counts against the move;
//   income    the hexes a move or buy brings into a unit's collecting range (or takes out);
//   cost      price and upkeep of what is bought, and the upkeep a merge adds.
// A candidate that leaves its province unable to pay its upkeep is never played. The weights come
// from a personality (daring, thrifty, ambitious). Ties go to the first candidate in a fixed order,
// so the same position always gives the same command (unless the AiNoise resource jitters the
// scores, to vary games for testing: noiseOf).

import { compareHex, distance, key, neighbors, sameHex, within } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { snapshot, checkMove, checkBuy, checkUpgrade, isUndead, isPacifist, statOf } from './rules.js';
import { upgradeCost, STAT_MIN, STAT_MAX } from './cost.js';
import { CommandError } from './errors.js';
import { TIERS, UnitType, priceOf, upkeepOf } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { offerOf, perkValue } from './perks.js';
import { isRostered, reserves, recruitPrice, recruitUpkeep, recruitStats } from './roster.js';

/** Personalities: how bold, how careful with coins and how eager to grow a rival is, each 0 to 1. */
export const PERSONALITIES = {
  competitive: { daring: 0.5, thrifty: 0.5, ambitious: 0.5 },
  cautious: { daring: 0.2, thrifty: 0.7, ambitious: 0.3 },
  maniac: { daring: 1, thrifty: 0.2, ambitious: 1 },
};

/** The units a rival may buy, cheapest first. */
const BUYABLE = [UnitType.VILLAGER, UnitType.TOWER, UnitType.PIKEMAN, UnitType.KNIGHT, UnitType.HERO];

/** A candidate must score above this to be played. */
const THRESHOLD = 0.05;

/** The next command for `side`, or null when it has nothing worth doing. */
export function nextCommand(world, side, personality = PERSONALITIES.competitive) {
  // A perk its rank offers a unit is free: it takes the one it values most at once.
  const perk = perkChoice(world, side);
  if (perk) return perk;
  const noise = noiseOf(world, side);
  const peace = isPacifist(world, side);
  const candidates = scoredCandidates(world, side, personality)
    .filter((c) => !peace || peaceful(world, side, c.cmd))
    .map((c) => (noise ? { ...c, score: c.score + noise(c.cmd) } : c))
    .filter((c) => c.score > THRESHOLD);
  // Best first; a stable sort keeps the fixed order of equal scores.
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    if (legal(world, side, c.cmd)) return c.cmd;
  }
  return null;
}

/**
 * With the `AiNoise` resource `{seed, amount}`, each candidate's score is moved by up to `amount`
 * either way, drawn from the seed, the side, the round and the command: games on one map then play
 * out differently (tools/fairness.mjs), while each stays the same for its seed. Without it, null:
 * the AI plays as it always does.
 */
function noiseOf(world, side) {
  const n = world.resource('AiNoise');
  if (!n || !(n.amount > 0)) return null;
  const round = world.resource('Turn')?.round ?? 0;
  return (cmd) => {
    // FNV-1a over the seed, side, round and command, to a number in [-1, 1).
    let h = 0x811c9dc5;
    for (const ch of `${n.seed}|${side}|${round}|${JSON.stringify(cmd)}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
    return (((h >>> 0) / 2 ** 32) * 2 - 1) * n.amount;
  };
}

/**
 * Whether a pacifist (rules.js isPacifist) may give `cmd`: a move or buy whose hex is neither
 * another faction's land nor holds another faction's unit. Rebels' and nature's it may take.
 */
function peaceful(world, side, cmd) {
  const h = cmd.to ?? cmd.at;
  if (!h) return true;
  const owner = territory.ownerAt(world, h);
  if (owner !== null && owner !== side && owner < FACTIONS) return false;
  return !snapshot(world).some((u) => sameHex(u.hex, h) && u.side !== side && u.side < FACTIONS);
}

/** Every candidate for `side`, scored, in a fixed order. For tools that show why the AI chose. */
export function scoredCandidates(world, side, personality = PERSONALITIES.competitive) {
  const ctx = context(world, side, personality);
  return [...moveCandidates(ctx), ...buyCandidates(ctx), ...pointCandidates(ctx)];
}

/** The perk one of `side`'s units takes from what its rank offers (perks.js perkValue), or null. */
function perkChoice(world, side) {
  for (const u of snapshot(world)) {
    if (u.side !== side) continue;
    const offer = offerOf(world, u.entity);
    if (!offer.length) continue;
    const best = [...offer].sort((a, b) => perkValue(b) - perkValue(a) || offer.indexOf(a) - offer.indexOf(b))[0];
    return { type: 'Upgrade', unit: u.entity, stat: 'perk', resist: best };
  }
  return null;
}

/**
 * What `side` may buy: each tier of BUYABLE and, with a roster (roster.js), the recruits of its
 * reserve. Each as {tier, recruit, price, upkeep, attack, defense, defenseRange,
 * attackType, moves}.
 */
function buyOptions(world, side) {
  const plain = (tier) => ({ tier, recruit: null, price: priceOf(tier), upkeep: upkeepOf(tier), attack: TIERS[tier].attack, defense: TIERS[tier].defense, defenseRange: TIERS[tier].defenseRange, attackType: TIERS[tier].attackType, moves: TIERS[tier].move.terrains.length > 0 });
  if (!isRostered(world, side)) return BUYABLE.map(plain);
  const called = reserves(world, side).map((r) => {
    const st = recruitStats(r);
    return { tier: r.tier, recruit: r.id, price: recruitPrice(r), upkeep: recruitUpkeep(r), attack: Math.max(st.ranged, st.melee), defense: st.armor, defenseRange: st.defenseRange, attackType: TIERS[r.tier].attackType, moves: true };
  });
  // A faction with a roster deploys its recruits, and buys nothing else.
  return called;
}

/** Whether the rules allow `cmd` now. */
function legal(world, side, cmd) {
  try {
    if (cmd.type === 'Move') checkMove(world, cmd.unit, cmd.to);
    else if (cmd.type === 'Upgrade') checkUpgrade(world, side, cmd.unit, cmd.stat, cmd.resist ?? null);
    else checkBuy(world, side, cmd.from, cmd.tier, cmd.at, cmd.recruit ?? null);
    return true;
  } catch (e) {
    if (e instanceof CommandError) return false;
    throw e;
  }
}

// ---------------------------------------------------------------- The position

/** Everything the scores read, worked out once per call. */
function context(world, side, personality) {
  const units = snapshot(world);
  const unitAt = new Map(units.map((u) => [key(u.hex), u]));
  const tiles = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex);
  const ownerOf = new Map(tiles.map((h) => [key(h), territory.ownerAt(world, h)]));
  const landOf = new Map(tiles.map((h) => [key(h), territory.isLand(world, h)]));
  // What lies on each hex (a nebula, mine or derelict), what it makes, and the coins loose on it.
  const feature = new Map(tiles.map((h) => [key(h), territory.featureAt(world, h)]));
  const income = new Map(tiles.map((h) => [key(h), territory.tileIncome(world, h)]));
  const loot = new Map(tiles.map((h) => [key(h), territory.lootAt(world, h)]));
  const undead = isUndead(world, side);

  // Protection of every hex, as protectionAt works it out: the owner's units and every pest defend.
  const protection = new Map();
  for (const u of units) {
    for (const n of within(u.hex, u.defenseRange)) {
      const k = key(n);
      const owner = ownerOf.get(k);
      if (owner === undefined) continue;
      // A nebula is outside every fence: motherships, towers and rebel bases don't protect it.
      if (u.fenced && feature.get(k) === 'nebula') continue;
      if (u.side >= FACTIONS || (owner !== null && owner === u.side)) protection.set(k, Math.max(protection.get(k) ?? 0, u.defense));
    }
  }

  const provinces = territory.provinces(world, side).filter((p) => treasury.isAlive(world, p));
  const provinceOfKey = new Map();
  for (const p of provinces) for (const t of p.tiles) provinceOfKey.set(key(t), p);

  // The strongest attack each rival can bring onto each hex next turn.
  const threat = new Map();
  const rivalProvinceOf = new Map();
  for (let f = 0; f < FACTIONS; f++) {
    if (f === side) continue;
    for (const p of territory.provinces(world, f)) {
      for (const t of p.tiles) rivalProvinceOf.set(key(t), p);
      if (!treasury.isAlive(world, p)) continue;
      const inside = new Set(p.tiles.map(key));
      const army = units.filter((u) => u.side === f && inside.has(key(u.hex)) && u.canMove.length > 0);
      let attack = Math.max(0, ...army.map((u) => u.attack));
      // A unit it can buy with its coins (and one turn's income, roughly a coin a hex), or a unit
      // it can upgrade to the next tier for the price of its own.
      const coins = treasury.treasuryOf(world, p) + Math.floor(p.tiles.length * 0.6);
      for (const u of army) {
        const into = TIERS[u.tier]?.mergeInto;
        if (into && into !== UnitType.NONE && priceOf(u.tier) <= coins) attack = Math.max(attack, TIERS[into].attack);
      }
      for (const t of BUYABLE) if (TIERS[t].attack > 0 && priceOf(t) <= coins) attack = Math.max(attack, TIERS[t].attack);
      if (attack === 0) continue;
      const reach = new Set();
      for (const t of p.tiles) for (const n of within(t, 1)) reach.add(key(n));
      for (const k of reach) threat.set(k, Math.max(threat.get(k) ?? 0, attack));
    }
  }

  // The fire every hex is under (sim/combat.js): the sum of the attacks of the rivals' units that
  // could shoot it, and the shield our own units lend it.
  const fire = new Map();
  const shield = new Map();
  for (const u of units) {
    if (u.side < FACTIONS && u.side !== side && u.attack > 0) {
      for (const n of within(u.hex, u.attackRange + (u.canMove.length > 0 ? 1 : 0))) fire.set(key(n), (fire.get(key(n)) ?? 0) + u.attack);
    }
    if (u.side === side) for (const n of within(u.hex, u.defenseRange)) shield.set(key(n), Math.max(shield.get(key(n)) ?? 0, u.defense));
  }

  const hexes = new Map(tiles.map((h) => [key(h), h]));
  // Each live province's coins, upkeep and collecting, for `affordable`.
  const purse = new Map();
  for (const p of provinces) {
    const inside = new Set(p.tiles.map(key));
    const upkeep = units.filter((u) => u.side === side && inside.has(key(u.hex))).reduce((s, u) => s + u.upkeep, 0);
    purse.set(p, { coins: treasury.treasuryOf(world, p), upkeep, inside });
  }
  const ctx = { world, side, personality, units, unitAt, ownerOf, landOf, feature, income, loot, undead, protection, provinces, provinceOfKey, threat, fire, shield, tiles, hexes, borders: new Map(), rivalProvinceOf, purse, cuts: new Map() };
  for (const p of provinces) purse.get(p).collected = covered(ctx, purse.get(p).inside, new Map(), null);
  return ctx;
}

/** What losing the hex `h` of ours would cost: the hex, the unit on it, a base and its coins. */
function worth(ctx, h) {
  const u = ctx.unitAt.get(key(h));
  let w = hexWorth(ctx, key(h));
  if (u && u.side === ctx.side) {
    w += priceOf(u.tier) / 10;
    if (u.tier === UnitType.BASE) w += 12 + u.coins * 0.5;
  }
  return w;
}

/**
 * Our exposure over the hexes `keys`, with our units placed as `placed` says: a map from a unit
 * (or 'new') to { hex, defense, range }, or null for a unit taken off the map. `gained` is a hex
 * that becomes ours.
 */
function exposure(ctx, keys, placed, gained, near = null) {
  const mine = (near ?? ctx.units).filter((u) => u.side === ctx.side && !placed.has(u.entity));
  const defenders = [
    ...mine.map((u) => ({ hex: u.hex, defense: u.defense, range: u.defenseRange })),
    ...[...placed.values()].filter(Boolean),
  ];
  let total = 0;
  for (const k of keys) {
    const owner = gained && key(gained) === k ? ctx.side : ctx.ownerOf.get(k);
    if (owner !== ctx.side) continue;
    const h = hexOfKey(ctx, k);
    let prot = 0;
    for (const d of defenders) if (distance(d.hex, h) <= d.range) prot = Math.max(prot, d.defense);
    // A hex just taken that may be lost again is no loss on the hex itself, only on its unit.
    if ((ctx.threat.get(k) ?? 0) > prot) total += worthAfter(ctx, h, placed) - (gained && key(gained) === k ? 1 : 0);
  }
  return total;
}

/** worth(), with the units moved as `placed` says. */
function worthAfter(ctx, h, placed) {
  let w = hexWorth(ctx, key(h));
  for (const u of ctx.units) {
    if (u.side !== ctx.side) continue;
    const at = placed.has(u.entity) ? placed.get(u.entity)?.hex : u.hex;
    if (!at || !sameHex(at, h)) continue;
    w += priceOf(u.tier) / 10;
    if (u.tier === UnitType.BASE) w += 12 + u.coins * 0.5;
  }
  const fresh = placed.get('new');
  if (fresh && sameHex(fresh.hex, h)) w += fresh.price / 10;
  return w;
}

/** What a hex of ours is worth on its own: a gold mine more, for its 8 coins a turn. */
function hexWorth(ctx, k) {
  return ctx.income.get(k) === territory.MINE_INCOME ? 4 : 1;
}

/** The hex of the key `k`, kept so each is split only once. */
function hexOfKey(ctx, k) {
  let h = ctx.hexes.get(k);
  if (!h) {
    const [q, r] = k.split(',').map(Number);
    h = { q, r };
    ctx.hexes.set(k, h);
  }
  return h;
}

/** The hexes of ours within `range` of any of `hexes` (and the hexes themselves), as keys. */
function around(hexes, range = 1) {
  const keys = new Set();
  for (const h of hexes) if (h) for (const n of within(h, range)) keys.add(key(n));
  return keys;
}

/** The coins our hexes in `keys` make that a unit collects, with our units placed as `placed` says. */
function covered(ctx, keys, placed, gained, near = null) {
  const mine = (near ?? ctx.units).filter((u) => u.side === ctx.side && !placed.has(u.entity));
  const collectors = [...mine.map((u) => ({ hex: u.hex, range: u.defenseRange })), ...[...placed.values()].filter(Boolean)];
  let n = 0;
  for (const k of keys) {
    const owner = gained && key(gained) === k ? ctx.side : ctx.ownerOf.get(k);
    if (owner !== ctx.side) continue;
    const other = ctx.unitAt.get(k);
    if (other && other.side !== ctx.side) continue;
    const h = hexOfKey(ctx, k);
    if (collectors.some((c) => distance(c.hex, h) <= c.range)) n += ctx.income.get(k) ?? 1;
  }
  return n;
}

/** The change a candidate makes to our exposure and collecting: { defence, income }. */
function effect(ctx, placed, touched, gained) {
  const keys = around(touched);
  const none = new Map();
  // The keys are within 1 of a touched hex, so only units within their range + 1 of one matter.
  const near = ctx.units.filter((u) => u.side === ctx.side && touched.some((t) => distance(u.hex, t) <= u.defenseRange + 1));
  return {
    defence: exposure(ctx, keys, none, null, near) - exposure(ctx, keys, placed, gained, near),
    income: covered(ctx, keys, placed, gained, near) - covered(ctx, keys, none, null, near),
  };
}

/** Whether the province `p` can still pay its upkeep next turn after spending `spend` and adding `upkeep`. */
function affordable(ctx, p, spend, upkeep, income = 0) {
  const purse = ctx.purse.get(p);
  // The undead (necromancers) pay no upkeep.
  if (ctx.undead) return purse.coins >= spend;
  const coins = purse.coins - spend;
  const net = purse.collected + income - purse.upkeep - upkeep;
  if (coins < 0) return false;
  // Pays next turn; and when it loses coins each turn, the turn after too.
  return coins + net >= 0 && (net >= 0 || coins + 2 * net >= 0);
}

// ---------------------------------------------------------------- What a hex is worth taking

/** The gain of taking `h` with a unit of `side`. */
function takeGain(ctx, h, from) {
  const k = key(h);
  const owner = ctx.ownerOf.get(k);
  const { ambitious } = ctx.personality;
  let gain = owner === null ? 1 + ambitious * 0.5 : 1.6 + ambitious * 0.5;
  gain += featureGain(ctx, k);
  const u = ctx.unitAt.get(k);
  if (u) {
    if (u.tier === UnitType.BASE) gain += 25 + u.coins * 0.4;
    else if (u.tier === UnitType.REBEL_BASE) gain += 4 + u.coins * 0.4;
    else if (u.side >= FACTIONS) gain += 2 + u.coins * 0.4;
    else gain += priceOf(u.tier) / 8 + u.coins * 0.3;
  }
  if (owner !== null && owner !== ctx.side) gain += cutGain(ctx, h, owner);
  // Joining two of our provinces.
  const fromProvince = ctx.provinceOfKey.get(key(from));
  if (neighbors(h).some((n) => {
    const p = ctx.provinceOfKey.get(key(n));
    return p && p !== fromProvince;
  })) gain += 3;
  return gain;
}

/**
 * What the hex `k` itself adds to taking it: a gold mine its coins, a derelict the mothership it
 * becomes, loose coins themselves; a nebula makes nothing.
 */
function featureGain(ctx, k) {
  let gain = (ctx.loot.get(k) ?? 0) * 0.4;
  const f = ctx.feature.get(k);
  if (f === 'mine') gain += 3.5;
  else if (f === 'nebula') gain -= 0.5;
  else if (f === 'derelict') gain += 10 + (territory.featureCoins(ctx.world, hexOfKey(ctx, k)) ?? 0) * 0.4;
  return gain;
}

/** Whether `h` holds a derelict we captured: it is restored as our mothership once nothing stands on it. */
function ourDerelict(ctx, h) {
  return ctx.feature.get(key(h)) === 'derelict' && ctx.ownerOf.get(key(h)) === ctx.side && territory.isCaptured(ctx.world, h);
}

/** What taking `h` from `owner` cuts off: the rival's units left in a part with no base. */
function cutGain(ctx, h, owner) {
  const k = key(h);
  if (!ctx.cuts.has(k)) ctx.cuts.set(k, cutOff(ctx, h, owner));
  return ctx.cuts.get(k);
}

function cutOff(ctx, h, owner) {
  const p = ctx.rivalProvinceOf.get(key(h));
  if (!p || p.tiles.length < 3) return 0;
  const left = new Set(p.tiles.map(key));
  left.delete(key(h));
  let gain = 0;
  while (left.size) {
    const [start] = left;
    const part = [start];
    left.delete(start);
    for (let i = 0; i < part.length; i++) {
      for (const n of neighbors(hexOfKey(ctx, part[i]))) {
        const nk = key(n);
        if (left.has(nk)) {
          left.delete(nk);
          part.push(nk);
        }
      }
    }
    const inPart = part.map((pk) => ctx.unitAt.get(pk)).filter((u) => u && u.side === owner);
    if (!inPart.some((u) => u.tier === UnitType.BASE)) gain += inPart.reduce((s, u) => s + priceOf(u.tier) / 20, 0);
  }
  return gain;
}

/** The hexes next to our province `p`: where its units and buys can conquer. */
function border(ctx, p) {
  if (!ctx.borders.has(p)) ctx.borders.set(p, borderOf(ctx, p));
  return ctx.borders.get(p);
}

function borderOf(ctx, p) {
  const inside = new Set(p.tiles.map(key));
  const out = new Map();
  for (const t of p.tiles) {
    for (const n of neighbors(t)) {
      const k = key(n);
      if (!inside.has(k) && ctx.landOf.get(k)) out.set(k, n);
    }
  }
  return [...out.values()].sort(compareHex);
}

/** Whether a unit with `attack` (and `attackType`) may take `h` from outside: protection, resistance and owner. */
function canTake(ctx, h, attack, attackType) {
  const k = key(h);
  if (ctx.ownerOf.get(k) === ctx.side) return false;
  const u = ctx.unitAt.get(k);
  if (u && u.resistances.includes(attackType)) return false;
  return attack > (ctx.protection.get(k) ?? 0);
}

/**
 * What standing on `h` risks for a unit of defence `defense` worth `price`: its price, and a little
 * more, when the rivals' fire there beats its defence or our shield there; else nothing.
 */
function danger(ctx, h, defense, price = 10) {
  const k = key(h);
  const guard = Math.max(defense, ctx.shield.get(k) ?? 0);
  return (ctx.fire.get(k) ?? 0) > guard ? 2 + price * 0.12 : 0;
}

/** A bonus for standing next to a rival's ground, ready to act. */
function frontline(ctx, h) {
  return neighbors(h).some((n) => {
    const o = ctx.ownerOf.get(key(n));
    return o !== null && o !== undefined && o !== ctx.side;
  })
    ? 0.15
    : 0;
}

// ---------------------------------------------------------------- Candidates

/** Every move of every ready unit, scored. */
function moveCandidates(ctx) {
  const { daring } = ctx.personality;
  const defenceWeight = 1.5 - daring;
  const out = [];
  const ready = ctx.units.filter((u) => u.side === ctx.side && !u.acted && u.canMove.length > 0).sort((a, b) => compareHex(a.hex, b.hex));
  for (const u of ready) {
    const p = ctx.provinceOfKey.get(key(u.hex));
    if (!p) continue;
    // Conquests.
    for (const h of border(ctx, p)) {
      if (!territory.canEnter(ctx.world, h, u.canMove) || !canTake(ctx, h, u.attack, u.attackType)) continue;
      const placed = new Map([[u.entity, { hex: h, defense: u.defense, range: u.defenseRange }]]);
      const fx = effect(ctx, placed, [u.hex, h], h);
      const risk = danger(ctx, h, u.defense, priceOf(u.tier)) - danger(ctx, u.hex, u.defense, priceOf(u.tier));
      const score = takeGain(ctx, h, u.hex) + defenceWeight * fx.defence + 0.4 * fx.income + frontline(ctx, h) * 0.5 - risk;
      out.push({ score, cmd: { type: 'Move', unit: u.entity, to: h } });
    }
    // Moves inside the province: reposition or kill a pest.
    for (const h of p.tiles) {
      if (sameHex(h, u.hex) || !territory.canEnter(ctx.world, h, u.canMove)) continue;
      const other = ctx.unitAt.get(key(h));
      // Leaving a derelict we captured lets it be restored; standing on one keeps it a wreck.
      const leaving = ourDerelict(ctx, u.hex) ? 8 : 0;
      const looting = (ctx.loot.get(key(h)) ?? 0) * 0.4;

      let gain = leaving + looting - (ourDerelict(ctx, h) ? 8 : 0);
      let defense = u.defense;
      let upkeepAdded = 0;
      if (other) {
        if (other.side >= FACTIONS) {
          if (u.attack <= other.defense) continue;
          gain += 2.5 + other.coins * 0.4;
        } else continue;
      }
      const placed = new Map([[u.entity, { hex: h, defense, range: u.defenseRange }]]);
      const fx = effect(ctx, placed, [u.hex, h], null);
      const risk = danger(ctx, h, defense, priceOf(u.tier)) - danger(ctx, u.hex, u.defense, priceOf(u.tier));
      const score = gain + defenceWeight * fx.defence + 0.4 * fx.income + frontline(ctx, h) - frontline(ctx, u.hex) - risk;
      out.push({ score, cmd: { type: 'Move', unit: u.entity, to: h } });
    }
  }
  return out;
}

/** The stats the AI places its robots' free points on, weakest first: it keeps them even. */
const AI_POINTS = ['armor', 'hp', 'ranged', 'melee'];

/**
 * The AI's points (rules.js upgrade 'point' and 'raise'): a robot with a free point places it on
 * the weakest of AI_POINTS before it moves, when it has a move to spare (placing one takes a move);
 * and a province with minerals to spare buys points for its robots, the most when its pool is out.
 */
function pointCandidates(ctx) {
  const { thrifty } = ctx.personality;
  const out = [];
  const poolLeft = reserves(ctx.world, ctx.side).length;
  // A hit no greater than the armor does nothing: a robot whose ranged attack does not beat the
  // stoutest rival puts its points there first, and frees one from its vision to do it.
  const rivalArmor = Math.max(0, ...ctx.units.filter((x) => x.side !== ctx.side && x.side < FACTIONS && x.canMove.length > 0).map((x) => x.defense));
  for (const u of ctx.units.filter((x) => x.side === ctx.side && x.canMove.length > 0 && !ctx.world.has(x.entity, 'Base'))) {
    const outgunned = statOf(ctx.world, u.entity, 'ranged') <= rivalArmor && statOf(ctx.world, u.entity, 'ranged') < STAT_MAX.ranged;
    if (!u.moved && u.moveAmount >= 2) {
      if (u.free > 0) {
        const stat = outgunned ? 'ranged' : [...AI_POINTS].sort((a, b) => statOf(ctx.world, u.entity, a) - statOf(ctx.world, u.entity, b) || AI_POINTS.indexOf(a) - AI_POINTS.indexOf(b))[0];
        out.push({ score: 3, cmd: { type: 'Upgrade', unit: u.entity, stat: 'raise', resist: stat } });
      } else if (outgunned && statOf(ctx.world, u.entity, 'vision') > STAT_MIN.vision) {
        out.push({ score: 2.9, cmd: { type: 'Upgrade', unit: u.entity, stat: 'lower', resist: 'vision' } });
      }
    }
    const p = ctx.provinceOfKey.get(key(u.hex));
    if (!p) continue;
    const cost = upgradeCost(ctx.world, u.entity, 'point');
    if (!affordable(ctx, p, cost.price, cost.upkeep)) continue;
    // Worth more at the front, and more once there are no recruits left to deploy.
    const score = (poolLeft ? 0.3 : 0.9) + frontline(ctx, u.hex) - cost.price * 0.02 * (0.5 + thrifty) - cost.upkeep * 0.1 * (0.5 + thrifty);
    out.push({ score, cmd: { type: 'Upgrade', unit: u.entity, stat: 'point' } });
  }
  return out;
}

/** Every useful buy in every province that can pay, scored. */
function buyCandidates(ctx) {
  const { daring, thrifty } = ctx.personality;
  const defenceWeight = 1.5 - daring;
  const out = [];
  const options = buyOptions(ctx.world, ctx.side);
  for (const p of ctx.provinces) {
    const coins = ctx.purse.get(p).coins;
    if (coins < Math.min(...options.map((o) => o.price))) continue;
    const from = p.tiles[0];
    const edge = border(ctx, p);
    // Where a bought unit may stand inside: free hexes that are exposed, on the border, or near a base.
    const spots = p.tiles.filter((t) => {
      const k = key(t);
      if (!ctx.landOf.get(k)) return false;
      const other = ctx.unitAt.get(k);
      return !other;
    });
    for (const stats of options) {
      const { tier, price, upkeep } = stats;
      if (price > coins) continue;
      const cost = price * 0.05 * (0.5 + thrifty) + upkeep * 0.15 * (0.5 + thrifty);
      const buy = (at) => ({ type: 'Buy', from, tier, at, ...(stats.recruit ? { recruit: stats.recruit } : {}) });
      // Placed inside the province: for defence and collecting.
      for (const t of spots) {
        if (!affordable(ctx, p, price, upkeep)) continue;
        const placed = new Map([['new', { hex: t, defense: stats.defense, range: stats.defenseRange, price }]]);
        const fx = effect(ctx, placed, [t], null);
        // A unit that can still act this turn is worth the conquests it can then make.
        const reach = stats.moves ? edge.filter((b) => canTake(ctx, b, stats.attack, stats.attackType)).length : 0;
        const score = defenceWeight * fx.defence + 0.4 * fx.income + Math.min(reach, 2) * 0.45 - cost - danger(ctx, t, stats.defense, price);
        out.push({ score, cmd: buy(t) });
      }
      // Placed on a hex outside, which it conquers.
      if (!stats.moves || stats.attack === 0) continue;
      for (const h of edge) {
        if (!canTake(ctx, h, stats.attack, stats.attackType)) continue;
        if (!affordable(ctx, p, price, upkeep, 1)) continue;
        const placed = new Map([['new', { hex: h, defense: stats.defense, range: stats.defenseRange, price }]]);
        const fx = effect(ctx, placed, [h], h);
        const score = takeGain(ctx, h, from) + defenceWeight * fx.defence + 0.4 * fx.income - cost - danger(ctx, h, stats.defense, price);
        out.push({ score, cmd: buy(h) });
      }
    }
  }
  return out;
}
