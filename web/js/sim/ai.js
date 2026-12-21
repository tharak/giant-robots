// The rival AI. Each call looks at the position afresh and returns the one command that scores
// best, or null when nothing is worth doing. The ideas come from how Konkr's AI is built (see
// docs/konkr-ai.md); the code and the weights are ours.
//
// Every candidate gets one score:
//   gain      what it takes: a hex (more for a rival's), a base and its coins, the units destroyed,
//             a pest killed, a rival province cut off from its base,
//             two of our provinces joined;
//   strike    what the unit could strike from there, by how much of it that would take off;
//   defence   how much it lowers our exposure: a hex of ours is exposed when the rivals who can reach
//             it next turn strike harder than the unit covering it stands (sim/robots.js mightOf). An
//             exposed hex counts its worth, a base far more; moving a unit away can expose hexes, and
//             counts against the move;
//   risk      what the rivals' fire there would do to the unit, against what it stands;
//   repair    a badly damaged robot goes back to a mothership;
//   income    the hexes a move or buy brings into a unit's collecting range (or takes out);
//   cost      price and upkeep of what is bought.
// A candidate that leaves its province unable to pay its upkeep is never played. The weights come
// from a personality (daring, thrifty, ambitious). Ties go to the first candidate in a fixed order,
// so the same position always gives the same command (unless the AiNoise resource jitters the
// scores, to vary games for testing: noiseOf).

import { compareHex, distance, key, neighbors, sameHex, within } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { snapshot, checkMove, moveReach, checkBuy, isUndead, isPacifist, unitMight, killWorth, arrival } from './rules.js';
import { newRobot, mightOf, robotPrice, robotUpkeep } from './robots.js';
import { lineOfSight, hides } from './vision.js';
import { weaponOf } from '../combat/robots.js';
import { fit } from '../combat/hangar.js';
import { REPAIR_RANGE } from './economy.js';
import { CommandError } from './errors.js';
import { TIERS, UnitType, priceOf, upkeepOf } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { isRostered, reserves } from './roster.js';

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
  return [...moveCandidates(ctx), ...buyCandidates(ctx)];
}

/**
 * What `side` may buy: the recruits of its pool who can fight (roster.js), or without one each tier of BUYABLE.
 * Each as {tier, recruit, price, upkeep, power, stand, zone, moves}.
 */
function buyOptions(world, side) {
  if (isRostered(world, side)) {
    return reserves(world, side).filter((r) => fit(r.spec.pilot)).map((r) => ({ tier: r.tier, recruit: r.id, price: robotPrice(r.spec), upkeep: robotUpkeep(r.spec), ...soundMight(r.spec), zone: arrival(r.tier, r).zone.range, moves: true }));
  }
  // A robot bought plain is not known until it comes: it counts by its level.
  return BUYABLE.map((tier) => ({ tier, recruit: null, price: priceOf(tier), upkeep: upkeepOf(tier), ...(TIERS[tier].robot ? { power: 1 + 0.12 * (TIERS[tier].robot - 1), stand: 3 + 0.8 * (TIERS[tier].robot - 1) } : { power: 0.7, stand: 6 }), zone: TIERS[tier].zone, moves: TIERS[tier].move.terrains.length > 0 }));
}

/** What a sound robot of `spec` strikes and stands. */
function soundMight(spec) {
  if (!sound.has(spec)) sound.set(spec, mightOf(newRobot(0, spec)));
  return sound.get(spec);
}
const sound = new WeakMap();

/** Whether the rules allow `cmd` now. */
function legal(world, side, cmd) {
  try {
    if (cmd.type === 'Move') checkMove(world, cmd.unit, cmd.to);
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
  const units = snapshot(world).map((u) => ({ ...u, ...unitMight(world, u.entity), price: killWorth(world, u.entity) }));
  const unitAt = new Map(units.map((u) => [key(u.hex), u]));
  const tiles = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex);
  const ownerOf = new Map(tiles.map((h) => [key(h), territory.ownerAt(world, h)]));
  const landOf = new Map(tiles.map((h) => [key(h), territory.isLand(world, h)]));
  // What lies on each hex (a nebula, mine or derelict), what it makes, and the coins loose on it.
  const feature = new Map(tiles.map((h) => [key(h), territory.featureAt(world, h)]));
  const income = new Map(tiles.map((h) => [key(h), territory.tileIncome(world, h)]));
  const loot = new Map(tiles.map((h) => [key(h), territory.lootAt(world, h)]));
  const undead = isUndead(world, side);

  const provinces = territory.provinces(world, side).filter((p) => treasury.isAlive(world, p));
  const provinceOfKey = new Map();
  for (const p of provinces) for (const t of p.tiles) provinceOfKey.set(key(t), p);

  // How hard the rivals can strike a hex next turn (`fire`), and how hard those who can walk onto it do (`threat`).
  const fire = new Map();
  const threat = new Map();
  const add = (map, k, n) => map.set(k, (map.get(k) ?? 0) + n);
  const rivalProvinceOf = new Map();
  for (let f = 0; f < FACTIONS; f++) {
    if (f !== side) for (const p of territory.provinces(world, f)) for (const t of p.tiles) rivalProvinceOf.set(key(t), p);
  }
  for (const u of units) {
    if (u.side >= FACTIONS || u.side === side || !u.armed) continue;
    const walks = u.canMove.length > 0 ? u.moveAmount : 0;
    for (const n of within(u.hex, u.reach + Math.min(walks, 2))) add(fire, key(n), u.power);
    if (walks) for (const n of within(u.hex, walks)) add(threat, key(n), u.power);
  }
  // The rounds the stoutest of our units covering each hex stands.
  const shield = new Map();
  for (const u of units) if (u.side === side) for (const n of within(u.hex, u.zone)) shield.set(key(n), Math.max(shield.get(key(n)) ?? 0, u.stand));
  const foes = units.filter((u) => u.robot && u.side !== side && !hides(world, side, u, units) && !(isPacifist(world, side) && u.side < FACTIONS));
  const bases = units.filter((u) => u.side === side && u.tier === UnitType.BASE);

  const hexes = new Map(tiles.map((h) => [key(h), h]));
  // Each live province's coins, upkeep and collecting, for `affordable`.
  const purse = new Map();
  for (const p of provinces) {
    const inside = new Set(p.tiles.map(key));
    const upkeep = units.filter((u) => u.side === side && inside.has(key(u.hex))).reduce((s, u) => s + u.upkeep, 0);
    purse.set(p, { coins: treasury.treasuryOf(world, p), upkeep, inside });
  }
  const ctx = { world, side, personality, units, unitAt, ownerOf, landOf, feature, income, loot, undead, provinces, provinceOfKey, threat, fire, shield, foes, bases, sights: new Map(), tiles, hexes, borders: new Map(), rivalProvinceOf, purse, cuts: new Map() };
  for (const p of provinces) purse.get(p).collected = covered(ctx, purse.get(p).inside, new Map(), null);
  return ctx;
}

/** What losing the hex `h` of ours would cost: the hex, the unit on it, a base and its coins. */
function worth(ctx, h) {
  const u = ctx.unitAt.get(key(h));
  let w = hexWorth(ctx, key(h));
  if (u && u.side === ctx.side) {
    w += u.price / 10;
    if (u.tier === UnitType.BASE) w += 12 + u.coins * 0.5;
  }
  return w;
}

/**
 * Our exposure over the hexes `keys`, with our units placed as `placed` says: a map from a unit
 * (or 'new') to { hex, stand, range }, or null for a unit taken off the map. `gained` is a hex
 * that becomes ours.
 */
function exposure(ctx, keys, placed, gained, near = null) {
  const mine = (near ?? ctx.units).filter((u) => u.side === ctx.side && !placed.has(u.entity));
  const defenders = [
    ...mine.map((u) => ({ hex: u.hex, stand: u.stand, range: u.zone })),
    ...[...placed.values()].filter(Boolean),
  ];
  let total = 0;
  for (const k of keys) {
    const owner = gained && key(gained) === k ? ctx.side : ctx.ownerOf.get(k);
    if (owner !== ctx.side) continue;
    const h = hexOfKey(ctx, k);
    let prot = 0;
    for (const d of defenders) if (distance(d.hex, h) <= d.range) prot = Math.max(prot, d.stand);
    // A hex just taken that may be lost again is no loss on the hex itself, only on its unit.
    if ((ctx.threat.get(k) ?? 0) * HOLD > prot) total += worthAfter(ctx, h, placed) - (gained && key(gained) === k ? 1 : 0);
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
    w += u.price / 10;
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
  const collectors = [...mine.map((u) => ({ hex: u.hex, range: u.zone })), ...[...placed.values()].filter(Boolean)];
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
  const near = ctx.units.filter((u) => u.side === ctx.side && touched.some((t) => distance(u.hex, t) <= u.zone + 1));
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
  // What can be struck has to be put out first (strikeGain); the rest is taken by walking onto it.
  if (u?.robot) return CONTEST;
  if (u) gain += 2 + u.coins * 0.4;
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
    if (!inPart.some((u) => u.tier === UnitType.BASE)) gain += inPart.reduce((s, u) => s + u.price / 20, 0);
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

/** Whether a unit may go and take `h`: not ours yet, and nothing on it that no one can take. */
function canTake(ctx, h) {
  const k = key(h);
  if (ctx.ownerOf.get(k) === ctx.side) return false;
  const u = ctx.unitAt.get(k);
  return !(u && (u.tier === UnitType.SPAWNER || u.tier === UnitType.REFUGE));
}

/** How many rounds of the rivals' strikes a hex should hold out for. */
const HOLD = 2;
/** What it is worth to stand on an enemy's hex: it makes no minerals meanwhile. */
const CONTEST = 0.6;

/** What a unit that stands `stand` rounds, worth `price`, risks on `h`: more the more of it the rivals' fire there would take. */
function danger(ctx, h, stand, price = 10) {
  return Math.min(1, (ctx.fire.get(key(h)) ?? 0) / Math.max(0.5, stand)) * (1 + price * 0.12) * (1.6 - ctx.personality.daring);
}

/** What putting the enemy `t` out is worth: a base above all. */
function prize(t) {
  if (t.tier === UnitType.BASE) return 25 + t.coins * 0.4;
  if (t.tier === UnitType.REBEL_BASE || t.tier === UnitType.HAUNTED_BASE) return 6 + t.coins * 0.4;
  if (t.side >= FACTIONS) return 3 + t.coins * 0.4;
  return 2 + t.price / 4 + t.coins * 0.3;
}

/** What the unit `u` could strike from `h`: the best of the enemies there, by its prize and by how much of it a round would take. */
function strikeGain(ctx, u, h) {
  if (!u.robot || !u.armed) return 0;
  const w = weaponOf(u.robot);
  let best = 0;
  for (const t of ctx.foes) {
    const d = distance(h, t.hex);
    if (d > u.reach || (d > 1 && !clear(ctx, h, t.hex))) continue;
    // A gun is worse from beside its target, and from afar.
    const aim = !w.ranged ? 1 : d <= 1 ? 0.75 : Math.max(0.3, 1 - 0.13 * Math.max(0, d - w.near));
    best = Math.max(best, prize(t) * Math.min(1, 0.15 + (u.power * aim) / Math.max(0.5, t.stand)));
  }
  return best;
}

/** Whether nothing higher stands between the hexes `a` and `b`, kept for the call. */
function clear(ctx, a, b) {
  const k = `${key(a)}|${key(b)}`;
  if (!ctx.sights.has(k)) ctx.sights.set(k, lineOfSight(ctx.world, a, b));
  return ctx.sights.get(k);
}

/** What it is worth for the damaged unit `u` to stand on `h`, where a mothership can repair it: more the worse it is. */
function repairGain(ctx, u, h) {
  if (!u.robot || !ctx.bases.some((b) => distance(b.hex, h) <= REPAIR_RANGE)) return 0;
  const hurt = 1 - u.hull / Math.max(1, u.maxHull) + (u.robot.penalty + 2 * u.robot.wounds) / 40;
  return hurt < 0.4 ? 0 : 5 * Math.min(1.5, hurt);
}

/** How far the unit `u` on `h` is from the nearest enemy worth going for, as a small pull towards it. */
function pull(ctx, h) {
  let near = Infinity;
  for (const t of ctx.foes) if (t.side < FACTIONS) near = Math.min(near, distance(h, t.hex) - (t.tier === UnitType.BASE ? 1 : 0));
  return near === Infinity ? 0 : -0.08 * near * (0.5 + ctx.personality.daring);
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
    const at = (h) => strikeGain(ctx, u, h) + repairGain(ctx, u, h) + pull(ctx, h) - danger(ctx, h, u.stand, u.price);
    const here = at(u.hex);
    // Leaving a derelict we captured lets it be restored; standing on one keeps it a wreck.
    const leaving = ourDerelict(ctx, u.hex) ? 8 : 0;
    const p = ctx.provinceOfKey.get(key(u.hex));
    const own = new Set((p?.tiles ?? []).map(key));
    for (const { hex: h, cost } of moveReach(ctx.world, u).values()) {
      const k = key(h);
      const inside = own.has(k);
      const other = ctx.unitAt.get(k);
      if (other?.side === ctx.side || !ctx.landOf.get(k)) continue;
      if (!inside && !canTake(ctx, h)) continue;
      const placed = new Map([[u.entity, { hex: h, stand: u.stand, range: u.zone }]]);
      const taken = inside ? null : h;
      const fx = effect(ctx, placed, [u.hex, h], taken);
      let gain = leaving + at(h) - here;
      if (inside) gain += (ctx.loot.get(k) ?? 0) * 0.4 - (ourDerelict(ctx, h) ? 8 : 0) + frontline(ctx, h) - frontline(ctx, u.hex);
      else gain += takeGain(ctx, h, u.hex) + frontline(ctx, h) * 0.5;
      const score = gain + defenceWeight * fx.defence + 0.4 * fx.income - 0.01 * cost;
      out.push({ score, cmd: { type: 'Move', unit: u.entity, to: h } });
    }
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
        const placed = new Map([['new', { hex: t, stand: stats.stand, range: stats.zone, price }]]);
        const fx = effect(ctx, placed, [t], null);
        // A unit that can still act this turn is worth the conquests it can then make.
        const reach = stats.moves ? edge.filter((b) => canTake(ctx, b)).length : 0;
        const score = defenceWeight * fx.defence + 0.4 * fx.income + Math.min(reach, 2) * 0.45 - cost - danger(ctx, t, stats.stand, price);
        out.push({ score, cmd: buy(t) });
      }
      // Placed on a hex outside, which it conquers.
      if (!stats.moves) continue;
      for (const h of edge) {
        if (!canTake(ctx, h) || ctx.unitAt.get(key(h))?.robot) continue;
        if (!affordable(ctx, p, price, upkeep, 1)) continue;
        const placed = new Map([['new', { hex: h, stand: stats.stand, range: stats.zone, price }]]);
        const fx = effect(ctx, placed, [h], h);
        const score = takeGain(ctx, h, from) + defenceWeight * fx.defence + 0.4 * fx.income - cost - danger(ctx, h, stats.stand, price);
        out.push({ score, cmd: buy(h) });
      }
    }
  }
  return out;
}
