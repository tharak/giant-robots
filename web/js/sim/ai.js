// The rival AI. Each call looks at the position afresh and returns the one command that scores
// best for the unit whose turn it is (round.js aiCommand): where a robot walks, or whom a mothership sends out and where to. Null when nothing is worth doing.
//
// Every candidate gets one score:
//   gain      what it takes: a hex (more for a rival's), a base and its coins, the units destroyed,
//             a rival province cut off from its base,
//             two of our provinces joined;
//   strike    what the unit could strike from there, by how much of it that would take off;
//   defence   how much it lowers our exposure: a hex of ours is exposed when the rivals who can reach
//             it next turn strike harder than the unit covering it stands (sim/robots.js mightOf). An
//             exposed hex counts its worth, a base far more; moving a unit away can expose hexes, and
//             counts against the move;
//   risk      what the rivals' fire there would do to the unit, against what it stands;
//   repair    a badly damaged robot goes back to a mothership, and one with a repair arm to the damaged and the wrecks;
//   still     it stands beside a robot that lies still, to take a rival's or to guard one of ours;
//   parts     it stops on a rival's wreck with parts it has room for (loot.js);
//   income    the hexes a move or deployment brings into a unit's collecting range (or takes out), less the more minerals it has;
//   march     the way to the mothership of the rival it outnumbers most, for its nearness, relays in front;
//   energy    how long the unit's core lasts where it goes: past the mothership's and the relays' reach it runs dry;
//   cost      the energy a deployed robot uses.
// No robot is deployed that would leave its province out of minerals for its energy too soon (affordable). The weights come
// from a personality (daring, thrifty, ambitious). Ties go to the first candidate in a fixed order,
// so the same position always gives the same command (unless the AiNoise resource jitters the
// scores, to vary games for testing: noiseOf).

import { compareHex, distance, key, line, neighbors, sameHex, within } from '../core/hex.js';
import { FACTIONS } from './constants.js';
import { snapshot, standing, checkMove, moveReach, checkDeploy, canPower, deploySpots, isPacifist, unitMight, killWorth, rebuildPrice } from './rules.js';
import { newRobot, mightOf, mapFigures, robotWorth } from './robots.js';
import { lineOfSight, hides } from './vision.js';
import { weaponOf } from '../combat/robots.js';
import { canHide } from '../combat/percentile.js';
import { fit, WORTH } from '../combat/hangar.js';
import { REPAIR_RANGE, REPAIR_ENERGY } from './economy.js';
import { lies } from './salvage.js';
import { finds } from './loot.js';
import { sources, reaches, provinceUse, PER_MINERAL } from './energy.js';
import { CommandError } from './errors.js';
import { UnitType } from './tier.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { reserves, afoot, reserveRecruit } from './roster.js';

/** Personalities: how bold, how careful with coins and how eager to grow a rival is, each 0 to 1. */
export const PERSONALITIES = {
  competitive: { daring: 0.5, thrifty: 0.5, ambitious: 0.5 },
  cautious: { daring: 0.2, thrifty: 0.7, ambitious: 0.3 },
  maniac: { daring: 1, thrifty: 0.2, ambitious: 1 },
};

/** A candidate must score above this to be played. */
const THRESHOLD = 0.05;

/** The next command for `side` that the rules allow, or null when it has nothing worth doing: of its unit `only`, or, when that is null, of any. */
export function nextCommand(world, side, { personality = PERSONALITIES.competitive, only = null } = {}) {
  const noise = noiseOf(world, side);
  const peace = isPacifist(world, side);
  const candidates = scoredCandidates(world, side, personality, only)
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
 * Whether a pacifist (rules.js isPacifist) may give `cmd`: a move or deployment whose hex is neither
 * another faction's land nor holds another faction's unit.
 */
function peaceful(world, side, cmd) {
  const h = cmd.to ?? cmd.at;
  if (!h) return true;
  const owner = territory.ownerAt(world, h);
  if (owner !== null && owner !== side && owner < FACTIONS) return false;
  return !standing(world).some((u) => sameHex(u.hex, h) && u.side !== side && u.side < FACTIONS);
}

/** Every candidate for `side` (its unit `only`, or any), scored, in a fixed order. For tools that show why the AI chose. */
export function scoredCandidates(world, side, personality = PERSONALITIES.competitive, only = null) {
  const ctx = context(world, side, personality);
  return [...moveCandidates(ctx, only), ...deployCandidates(ctx, only)];
}

/** What `side` may deploy: the recruits of its pool who can fight (roster.js), each as {recruit, price, worth, uses, power, stand, zone}, `uses` and `price`, a new robot's, in minerals. */
const deployOptions = (world, side) => [...reserves(world, side), ...afoot(world, side)].filter((r) => fit(r.spec.pilot))
  .map((r) => ({ recruit: r.id, price: rebuildPrice(r), worth: robotWorth(r.spec), uses: mapFigures(r.spec).energy.uses / PER_MINERAL, zone: mapFigures(r.spec).zone.range, ...soundMight(r.spec) }));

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
    else checkDeploy(world, side, cmd.from, cmd.at, cmd.recruit);
    return true;
  } catch (e) {
    if (e instanceof CommandError) return false;
    throw e;
  }
}

// ---------------------------------------------------------------- The position

/** Everything the scores read, worked out once per call. */
function context(world, side, personality) {
  const all = snapshot(world).map((u) => ({ ...u, ...unitMight(world, u.entity), worth: killWorth(world, u.entity) }));
  // The wrecks stand in the way, but do nothing.
  const units = all.filter((u) => !u.wreck);
  const unitAt = new Map(units.map((u) => [key(u.hex), u]));
  // The robots that lie still, there to be taken, repaired or guarded (salvage.js).
  const still = all.filter(lies);
  const tiles = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex);
  const ownerOf = new Map(tiles.map((h) => [key(h), territory.ownerAt(world, h)]));
  const landOf = new Map(tiles.map((h) => [key(h), territory.isLand(world, h)]));
  const income = new Map(tiles.map((h) => [key(h), territory.tileIncome(world, h)]));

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
    // It strikes from where it stands, or a few hexes on: less surely there.
    const near = u.reach + Math.min(walks, 1);
    for (const n of within(u.hex, near + (walks > 1 ? 2 : 0))) add(fire, key(n), distance(n, u.hex) <= near ? u.power : u.power / 3);
    if (walks) for (const n of within(u.hex, walks)) add(threat, key(n), u.power);
  }
  // The rounds the stoutest of our units covering each hex stands.
  const shield = new Map();
  for (const u of units) if (u.side === side) for (const n of within(u.hex, u.zone)) shield.set(key(n), Math.max(shield.get(key(n)) ?? 0, u.stand));
  const foes = units.filter((u) => u.side !== side && !hides(world, side, u, units) && !(isPacifist(world, side) && u.side < FACTIONS));
  const bases = units.filter((u) => u.side === side && u.tier === UnitType.BASE);

  const hexes = new Map(tiles.map((h) => [key(h), h]));
  // Each live province's coins, the minerals its units' energy takes and its collecting, for `affordable`; and the hexes its energy goes out from.
  const powers = [];
  const purse = new Map();
  for (const p of provinces) {
    const inside = new Set(p.tiles.map(key));
    purse.set(p, { coins: treasury.treasuryOf(world, p), uses: provinceUse(world, p, units), inside });
    powers.push(...sources(p, units));
  }
  const ctx = { world, side, personality, still, units, unitAt, ownerOf, landOf, income, provinces, provinceOfKey, threat, fire, shield, foes, bases, sights: new Map(), covers: new Map(), tiles, hexes, borders: new Map(), rivalProvinceOf, purse, powers, cuts: new Map() };
  ctx.goal = goalOf(ctx);
  ctx.hunger = hungerOf(ctx);
  // How far it has minerals to spare, 0 to 0.9: a robot lost is then soon replaced, so it dares more.
  ctx.spare = 1 - ctx.hunger / HUNGER;
  // The hexes energy would go out from without the relay `u`.
  const without = new Map();
  ctx.powersBut = (u) => {
    if (!without.has(u)) without.set(u, provinces.flatMap((p) => sources(p, units.filter((t) => t !== u))));
    return without.get(u);
  };
  for (const p of provinces) purse.get(p).collected = covered(ctx, purse.get(p).inside, new Map(), null);
  return ctx;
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

/** What losing the hex `h` of ours would cost, with the units moved as `placed` says: the hex, the unit on it, a base and its coins. */
function worthAfter(ctx, h, placed) {
  let w = 1;
  for (const u of ctx.units) {
    if (u.side !== ctx.side) continue;
    const at = placed.has(u.entity) ? placed.get(u.entity)?.hex : u.hex;
    if (!at || !sameHex(at, h)) continue;
    w += u.worth / 10;
    if (u.tier === UnitType.BASE) w += 12 + Math.min(u.coins, HOARD) * 0.5;
  }
  const fresh = placed.get('new');
  if (fresh && sameHex(fresh.hex, h)) w += fresh.worth / 10;
  return w;
}

/** The most minerals in a mothership that make it worth more to keep: past that it has no use for them. */
const HOARD = 40;

/** What a mineral more a round is worth: less the longer what we hold lasts, and next to nothing with FULL rounds of it. */
function hungerOf(ctx) {
  let coins = 0;
  let uses = 0;
  for (const p of ctx.purse.values()) { coins += p.coins; uses += p.uses; }
  return HUNGER * Math.max(0.1, 1 - coins / (FULL * Math.max(4, uses)));
}
const FULL = 10;
const HUNGER = 0.4;
/** What a robot more on the map is worth to a side with all the minerals it can use. */
const SPARE = 4;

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

/** The rounds ahead a province's minerals must last, for one that deploys: a thrifty rival looks further. */
const AHEAD = 3;

/** Whether the province `p` still has the minerals for its energy some rounds on, with robots that use `uses` more a round and `income` more. */
function affordable(ctx, p, uses, income = 0, price = 0) {
  const purse = ctx.purse.get(p);
  return purse.coins >= price && purse.coins - price + (AHEAD + 4 * ctx.personality.thrifty) * (purse.collected + income - purse.uses - uses) >= 0;
}

// ---------------------------------------------------------------- What a hex is worth taking

/** The gain of taking `h` with a unit of `side`. */
function takeGain(ctx, h, from) {
  const k = key(h);
  const owner = ctx.ownerOf.get(k);
  const { ambitious } = ctx.personality;
  let gain = owner === null ? 1 + ambitious * 0.5 : 1.6 + ambitious * 0.5;
  // A nebula makes nothing.
  if (ctx.income.get(k) === 0) gain -= 0.5;
  if (owner !== null && owner !== ctx.side) gain += cutGain(ctx, h, owner);
  // Joining two of our provinces.
  const fromProvince = ctx.provinceOfKey.get(key(from));
  if (neighbors(h).some((n) => {
    const p = ctx.provinceOfKey.get(key(n));
    return p && p !== fromProvince;
  })) gain += 3;
  return gain;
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
    if (!inPart.some((u) => u.tier === UnitType.BASE)) gain += inPart.reduce((s, u) => s + u.worth / 20, 0);
  }
  return gain;
}

/** The hexes next to our province `p`: where its units and deployments can conquer. */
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

/** Whether a unit may go and take `h`: it is not ours yet. */
const canTake = (ctx, h) => ctx.ownerOf.get(key(h)) !== ctx.side;

/** How many rounds of the rivals' strikes a hex should hold out for. */
const HOLD = 2;

/** What a unit that stands `stand` rounds, worth `worth`, risks on `h`: more the more of it the rivals' fire there would take. */
function danger(ctx, h, stand, worth = 10) {
  return Math.min(1, (ctx.fire.get(key(h)) ?? 0) / Math.max(0.5, stand)) * (1 + worth * 0.12) * (1.6 - ctx.personality.daring) * (1 - CALM * ctx.spare);
}

/** What putting the enemy `t` out is worth: a base above all. */
function prize(t) {
  if (t.tier === UnitType.BASE) return 25 + t.coins * 0.4;
  if (t.tier === UnitType.HAUNTED_BASE) return 6 + t.coins * 0.4;
  if (t.side >= FACTIONS) return 3 + t.coins * 0.4;
  return 2 + t.worth / 4 + t.coins * 0.3;
}

/** What the unit `u` could strike from `h`: the best of the enemies there, by its prize and by how much of it a round would take. */
function strikeGain(ctx, u, h) {
  if (!u.armed) return 0;
  const w = weaponOf(u.robot);
  let best = 0;
  for (const t of ctx.foes) {
    const d = distance(h, t.hex);
    if (d > u.reach || (d > 1 && !w.flies && !clear(ctx, u, h, t.hex))) continue;
    // A gun is worse from beside its target, and from afar.
    const aim = !w.ranged ? 1 : d <= 1 ? 0.75 : Math.max(0.3, 1 - 0.13 * Math.max(0, d - w.near));
    best = Math.max(best, prize(t) * Math.min(1, 0.15 + (u.power * aim) / Math.max(0.5, t.stand)));
  }
  return best;
}

/** Whether nothing higher and no one but `u` stands between the hexes `a` and `b`. The sights are kept for the call. */
function clear(ctx, u, a, b) {
  const k = `${key(a)}|${key(b)}`;
  if (!ctx.sights.has(k)) ctx.sights.set(k, lineOfSight(ctx.world, a, b) ? line(a, b).slice(1, -1).map((h) => ctx.unitAt.get(key(h))).filter(Boolean) : null);
  return ctx.sights.get(k)?.every((o) => o.entity === u.entity) ?? false;
}

/** What it is worth for the damaged unit `u` to stand on `h`, where a mothership can repair it: more the worse it is. */
function repairGain(ctx, u, h) {
  if (!ctx.bases.some((b) => distance(b.hex, h) <= REPAIR_RANGE)) return 0;
  const hurt = 1 - u.hull / Math.max(1, u.maxHull) + (u.robot.penalty + 2 * u.robot.wounds) / 40;
  return hurt < 0.4 ? 0 : 5 * Math.min(1.5, hurt);
}

/** What it is worth for the unit `u` to stand on `h` for the damaged units of its side beside it, if it can repair them. */
function mendGain(ctx, u, h) {
  if (!u.mends || u.energy <= REPAIR_ENERGY) return 0;
  const near = [...ctx.units, ...ctx.still.filter((t) => t.wreck)].filter((t) => t.side === ctx.side && t.entity !== u.entity && distance(t.hex, h) <= 1);
  return Math.max(0, ...near.map((t) => (t.wreck ? 2 + t.worth * 0.2 : 3 * Math.max(0, 0.8 - t.hull / Math.max(1, t.maxHull)))));
}

/** What it is worth for the unit `u` to stand on `h` for the robots that lie still beside it: to take another side's, or to keep one of ours from being taken. */
function stillGain(ctx, u, h) {
  if (u.tier !== UnitType.ROBOT || u.off) return 0;
  let gain = 0;
  for (const t of ctx.still) {
    if (distance(t.hex, h) > 1) continue;
    const beside = (side) => ctx.units.some((o) => o.side === side && o.entity !== u.entity && !o.off && distance(o.hex, t.hex) <= 1);
    if (t.side !== ctx.side) {
      if (!beside(t.side) && !(isPacifist(ctx.world, ctx.side) && t.side < FACTIONS)) gain += t.worth * (t.wreck ? 0.25 : 0.35);
    } else if (!beside(ctx.side) && ctx.foes.some((o) => distance(o.hex, t.hex) <= 5)) gain += t.worth * 0.12;
  }
  return gain;
}

/** What it is worth for the unit `u` to stop on `h` for the parts it finds there (loot.js), but for those of a wreck of its own side, which is to be repaired. */
function findGain(ctx, u, h) {
  const lying = ctx.still.filter((t) => t.wreck && sameHex(t.hex, h));
  if (!lying.length || lying.some((t) => t.side === ctx.side) || sameHex(u.hex, h)) return 0;
  return finds(ctx.world, u.entity, h).reduce((sum, p) => sum + 0.4 + WORTH[p.bonus] / 5, 0);
}

/**
 * The rival mothership to march on: { hex, press }, the nearest for how badly its side is outnumbered, or null. `press`: how many working robots
 * we have for each of its, at most MOST_PRESS.
 */
function goalOf(ctx) {
  const robots = (side) => ctx.units.filter((u) => u.side === side && u.tier === UnitType.ROBOT && !u.off).length;
  const [home] = ctx.bases;
  let best = null;
  for (const t of ctx.foes) {
    if (t.tier !== UnitType.BASE) continue;
    const press = Math.min(MOST_PRESS, robots(ctx.side) / (robots(t.side) + 1));
    const far = distance(t.hex, home?.hex ?? t.hex) / (0.5 + press);
    if (!best || far < best.far) best = { hex: t.hex, press, far };
  }
  return best;
}
const MOST_PRESS = 4;
/** How much harder a side with minerals to spare marches. */
const BOLD = 2;
/** The part of the danger it no longer minds, with all it can use. */
const CALM = 0.5;

/** How far the unit `u` on `h` is from the nearest enemy worth going for, as a small pull towards it, and from the mothership to march on, harder the more we outnumber its side. */
function pull(ctx, h) {
  let near = Infinity;
  for (const t of ctx.foes) if (t.side < FACTIONS) near = Math.min(near, distance(h, t.hex) - (t.tier === UnitType.BASE ? 1 : 0));
  const march = ctx.goal ? 0.07 * ctx.goal.press * (1 + BOLD * ctx.spare) * distance(h, ctx.goal.hex) : 0;
  return near === Infinity ? 0 : -(0.08 * near + march) * (0.5 + ctx.personality.daring);
}

/**
 * What it costs the unit `u` to end on `h` for its energy: nothing where energy reaches it, else more the fewer rounds its core
 * has to spare after this one, on the way back to where it does. Off, a robot is as good as lost.
 */
function running(ctx, u, h) {
  if (reaches(ctx.powers, h)) return 0;
  const lost = 6 + u.worth * 0.4;
  if (!ctx.powers.length) return lost;
  const back = Math.min(...ctx.powers.map((s) => distance(s.hex, h) - s.reach));
  const spare = Math.floor((u.energy - u.uses - 1) / u.uses) - Math.ceil(back / Math.max(1, u.moveAmount));
  return spare < 0 ? lost : spare < 1 ? 1 : 0.3;
}

/** What it is worth for a relay to stand on `h`: every robot of ours that only it feeds from there. */
function relayGain(ctx, u, h) {
  if (!u.sendsOn || !reaches(ctx.powersBut(u), h)) return 0;
  const far = ctx.units.filter((t) => t.side === ctx.side && t.uses > 0 && t !== u && !reaches(ctx.powersBut(u), t.hex));
  // As far on the way to the mothership we march on as energy reaches, for the others to follow.
  const ahead = ctx.goal ? -distance(h, ctx.goal.hex) : distance(h, ctx.bases[0]?.hex ?? h);
  return 0.4 * ahead + 1.5 * far.filter((t) => distance(t.hex, h) <= u.sendsOn).length;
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

/** What it is worth to end a round where the robot can hide. */
const COVERED = 0.25;
/** Whether the unit `u` could hide on `h` (percentile.js canHide): 1 or 0. */
function inCover(ctx, u, h) {
  const ground = territory.groundAt(ctx.world, h);
  const k = `${u.entity}|${ground.name}`;
  if (!ctx.covers.has(k)) ctx.covers.set(k, canHide(u.robot, ground) ? 1 : 0);
  return ctx.covers.get(k);
}

/** The least chance of getting there (rules.js moveReach) worth setting out for. */
const LIKELY = 0.3;

/** What the hexes a unit walks through on `path` are worth, less the one it ends on: they become ours too. */
const passed = (ctx, path) => 0.6 * path.slice(0, -1).filter((h) => ctx.landOf.get(key(h)) && canTake(ctx, h)).length;

/** Every move of the unit `only`, or of every ready one, scored. */
function moveCandidates(ctx, only) {
  const { daring } = ctx.personality;
  const defenceWeight = 1.5 - daring;
  const out = [];
  const ready = ctx.units.filter((u) => u.side === ctx.side && !u.acted && u.canMove.length > 0 && (only === null || u.entity === only)).sort((a, b) => compareHex(a.hex, b.hex));
  for (const u of ready) {
    const at = (h) => strikeGain(ctx, u, h) + repairGain(ctx, u, h) + mendGain(ctx, u, h) + stillGain(ctx, u, h) + findGain(ctx, u, h) + pull(ctx, h) - danger(ctx, h, u.stand, u.worth) - running(ctx, u, h) + relayGain(ctx, u, h);
    const here = at(u.hex);
    const p = ctx.provinceOfKey.get(key(u.hex));
    const own = new Set((p?.tiles ?? []).map(key));
    for (const { hex: h, cost, path, chance } of moveReach(ctx.world, u).values()) {
      if (chance < LIKELY) continue;
      const k = key(h);
      const inside = own.has(k);
      const land = ctx.landOf.get(k);
      if (!inside && !canTake(ctx, h)) continue;
      const placed = new Map([[u.entity, { hex: h, stand: u.stand, range: u.zone }]]);
      const taken = inside || !land ? null : h;
      const fx = effect(ctx, placed, [u.hex, h], taken);
      let gain = at(h) - here;
      if (inside) gain += frontline(ctx, h) - frontline(ctx, u.hex);
      // On water or up a mountain it takes nothing: it is only on its way.
      else if (land) gain += takeGain(ctx, h, u.hex) + frontline(ctx, h) * 0.5;
      gain += (inCover(ctx, u, h) - inCover(ctx, u, u.hex)) * COVERED;
      const score = chance * (gain + passed(ctx, path) + defenceWeight * fx.defence + ctx.hunger * fx.income) - 0.01 * cost;
      out.push({ score, cmd: { type: 'Move', unit: u.entity, to: h } });
    }
  }
  return out;
}

/** Every useful deployment from the mothership `only`, or from every one, whose province can keep the robot going, scored. */
function deployCandidates(ctx, only) {
  const { daring, thrifty } = ctx.personality;
  const defenceWeight = 1.5 - daring;
  const out = [];
  const bases = ctx.bases.filter((b) => only === null || b.entity === only);
  const options = bases.length ? deployOptions(ctx.world, ctx.side) : [];
  for (const { hex: from } of bases) {
    const p = ctx.provinceOfKey.get(key(from));
    if (!p) continue;
    const edge = border(ctx, p);
    for (const { recruit, price, worth, uses, stand, zone } of options) {
      if (!canPower(ctx.world, ctx.side, from, reserveRecruit(ctx.world, ctx.side, recruit))) continue;
      // With minerals to spare, one robot more is worth having wherever it stands.
      const cost = (uses * 0.3 + price * ctx.hunger * 0.3) * (0.5 + thrifty) - SPARE * ctx.spare;
      for (const h of deploySpots(ctx.world, ctx.side, from, reserveRecruit(ctx.world, ctx.side, recruit))) {
        const inside = !canTake(ctx, h);
        if (!affordable(ctx, p, uses, inside ? 0 : 1, price)) continue;
        const placed = new Map([['new', { hex: h, stand, range: zone, worth }]]);
        const fx = effect(ctx, placed, [h], inside ? null : h);
        // It has its own turn yet, and is worth the conquests it can then make.
        const gain = (inside ? 0 : takeGain(ctx, h, from)) + Math.min(edge.length, 2) * 0.45;
        const score = gain + defenceWeight * fx.defence + ctx.hunger * fx.income - cost - danger(ctx, h, stand, worth);
        out.push({ score, cmd: { type: 'Deploy', from, at: h, recruit } });
      }
    }
  }
  return out;
}
