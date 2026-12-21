// Squads on a map (battle.html): the lab's fight (battle.js, percentile.js) on a piece of the game's own
// random maps (map/mapgen.js), with its terrain, its shadows and its lines of sight (sim/vision.js). On its
// turn a robot walks, then attacks once. What it can walk, see and hide is its pilot's map skills
// (skills.js explore). All is worked out from the seed and the orders, as in the lab.

import { fromOffset, toOffset, key, distance, neighbors } from '../core/hex.js';
import { Mulberry32 } from '../core/rng.js';
import { generate, TERRAIN } from '../map/mapgen.js';
import { COLS, ROWS } from '../sim/constants.js';
import { openWorld } from '../sim/world.js';
import { lineOfSight, shadowHexes } from '../sim/vision.js';
import { createBattle, current, act } from './battle.js';
import { weaponOf, hasShield } from './robots.js';
import { reachOf, mapTotal, openEnded, SHAKES } from './percentile.js';

/** The size of the piece of map a battle is fought on. */
export const FIELD_COLS = 15;
export const FIELD_ROWS = 11;
/** What a shot at an enemy beside the shooter loses, and one at each hex past what is near for the gun. */
export const CLOSE_SHOT = 20;
export const FAR_SHOT = 10;
/** Scrap lying on the map: how many heaps, and what each is worth in the shop (campaign.js). */
export const SCRAP_HEAPS = 5;
export const SCRAP_WORTH = 1;

const maps = new Map();
/**
 * The field of `seed`: the first piece of a random map of the game where most is land and both ends are joined.
 * { tiles, index, world, starts }: `starts` are the hexes of the three robots of each side.
 */
export function fieldMap(seed) {
  if (maps.has(seed)) return maps.get(seed);
  for (let n = 0; ; n++) {
    const from = seed + 100003 * n;
    const map = generate(from, COLS, ROWS);
    for (const [col, row] of [[8, 4], [4, 6], [12, 6], [4, 2], [12, 2]]) {
      const tiles = [];
      for (let r = 0; r < FIELD_ROWS; r++) for (let c = 0; c < FIELD_COLS; c++) {
        tiles.push({ hex: fromOffset(c, r), terrain: map.index.get(key(fromOffset(c + col, r + row))).terrain });
      }
      const starts = startsOn(tiles);
      if (!starts) continue;
      const world = openWorld(tiles, from);
      const field = { tiles, index: new Map(tiles.map((t) => [key(t.hex), t])), world, shadow: shadowHexes(world), starts };
      maps.set(seed, field);
      return field;
    }
  }
}

/** Three hexes at each end, on the largest piece of land; null if the land is too little or does not join the ends. */
function startsOn(tiles) {
  const land = new Map(tiles.filter((t) => t.terrain === TERRAIN.LAND).map((t) => [key(t.hex), t.hex]));
  if (land.size < 0.6 * tiles.length) return null;
  let largest = [];
  const seen = new Set();
  for (const h of land.values()) {
    if (seen.has(key(h))) continue;
    const piece = [h];
    seen.add(key(h));
    for (let i = 0; i < piece.length; i++) for (const n of neighbors(piece[i])) if (land.has(key(n)) && !seen.has(key(n))) { seen.add(key(n)); piece.push(n); }
    if (piece.length > largest.length) largest = piece;
  }
  const taken = new Set();
  const ends = [1, FIELD_COLS - 2].map((col) => [2, 5, 8].map((row) => {
    const at = fromOffset(col, row);
    const h = largest.filter((x) => !taken.has(key(x))).sort((a, b) => distance(a, at) - distance(b, at) || a.q - b.q || a.r - b.r)[0];
    if (h) taken.add(key(h));
    return h && distance(h, at) <= 2 ? h : null;
  }));
  return ends.flat().every(Boolean) ? ends : null;
}

/** Starts the battle of `specs` (hangar.js squad), three a side, on the field of `mapSeed`. */
export function createField(seed, specs, mapSeed = seed) {
  const battle = createBattle('percentile', seed, specs);
  battle.map = fieldMap(mapSeed);
  const next = [0, 0];
  for (const r of battle.robots) r.hex = battle.map.starts[r.spec.side][next[r.spec.side]++];
  battle.aim = (r, t) => aim(r, t);
  // The dice of the map are its own, so they leave those of the fight as they were.
  battle.mapRng = new Mulberry32(seed + 7);
  battle.gathered = [0, 0];
  battle.scrap = new Map();
  const open = battle.map.tiles.filter((t) => t.terrain === TERRAIN.LAND && toOffset(t.hex).col > 3 && toOffset(t.hex).col < FIELD_COLS - 4);
  while (battle.scrap.size < Math.min(SCRAP_HEAPS, open.length)) battle.scrap.set(key(open[battle.mapRng.range(0, open.length)].hex), SCRAP_WORTH);
  listen(battle);
  return battle;
}

/** Once a round, each pilot listens for the sensor's warnings: an open-ended d100 + Alertness past 50. */
function listen(battle) {
  if (battle.heard === battle.round) return;
  battle.heard = battle.round;
  for (const r of battle.robots) r.alert = openEnded(battle.mapRng) + mapTotal(r, 'Alertness') > 50;
}

/** Whether a gun or a lost weapon leaves `r` something to parry with: a melee weapon, or against shots only a shield. */
const parries = (r, shot) => (shot ? hasShield(r) : !weaponOf(r).ranged || hasShield(r));
/** Whether `r` may parry at all. */
export const canParry = (r) => parries(r, false);

/** What the place of `t` adds to or takes from the attack of `r`. A parry it cannot make is given
 * back: a pilot parries only the enemy it attacks, unless it does nothing else, and shots only with a shield (section 23.2.6). */
function aim(r, t) {
  const w = weaponOf(r);
  const d = distance(r.hex, t.hex);
  const parried = t.parry && t.stun === 0 && (!parries(t, w.ranged) || ![null, r.id].includes(t.parrying ?? null)) ? t.parry : 0;
  if (!w.ranged) return parried;
  return parried - (d <= 1 ? CLOSE_SHOT : FAR_SHOT * Math.max(0, d - w.near));
}

/** Whether `side` sees the robot `t`. In the open it is always seen; in shadow, by whoever has it in sight and near enough. */
export function sees(battle, side, t) {
  if (t.spec.side === side || !battle.map.shadow.has(key(t.hex))) return true;
  const { hidden } = reachOf(t);
  return battle.robots.some((r) => {
    if (r.out || r.spec.side !== side) return false;
    const d = distance(r.hex, t.hex);
    if (d <= 1) return true;
    const eyes = reachOf(r);
    const far = Math.max(0, hidden - eyes.finds);
    if (d > eyes.detects - far || !lineOfSight(battle.map.world, r.hex, t.hex)) return false;
    // Past what the pilot sees alone there is only a warning, which may be missed.
    return d <= eyes.vision - far || r.alert;
  });
}

const STEP = (reach) => ({ [TERRAIN.LAND]: 1, [TERRAIN.ABOVE_LAND]: reach.above, [TERRAIN.BELOW_LAND]: reach.below });

/** The hexes within `most` moves of `from`, for a robot of this reach, as key -> { hex, cost, from }. `blocked(k)`: it cannot pass. */
function walk(battle, from, reach, most, blocked = () => false) {
  const step = STEP(reach);
  const out = new Map([[key(from), { hex: from, cost: 0, from: null }]]);
  // Few steps and small costs: a list by cost does for a queue.
  const at = [[from]];
  for (let c = 0; c < at.length; c++) for (const h of at[c] ?? []) {
    if (out.get(key(h)).cost < c) continue;
    for (const n of neighbors(h)) {
      const tile = battle.map.index.get(key(n));
      const cost = tile && step[tile.terrain];
      if (!cost || c + cost > most || blocked(key(n)) || (out.get(key(n))?.cost ?? Infinity) <= c + cost) continue;
      out.set(key(n), { hex: n, cost: c + cost, from: key(h) });
      (at[c + cost] ??= []).push(n);
    }
  }
  return out;
}

/** Where `r` can end its walk this turn, as key -> { hex, cost, from }. It passes its own side, not the other. */
export function moves(battle, r) {
  const reach = reachOf(r);
  const foes = new Set();
  const all = new Set();
  for (const o of battle.robots) if (!o.out && o !== r) { all.add(key(o.hex)); if (o.spec.side !== r.spec.side) foes.add(key(o.hex)); }
  const out = walk(battle, r.hex, reach, reach.moves, (k) => foes.has(k));
  // The way there stays, for the path; `free` says whether it can stop.
  for (const [k, v] of out) v.free = !all.has(k);
  return out;
}

/** Runs `f` as if `r` stood on `hex`. */
function from(r, hex, f) {
  const was = r.hex;
  r.hex = hex;
  try { return f(); } finally { r.hex = was; }
}

/** The enemies `r` could attack from `hex`: beside it, or for a gun in range, seen and with nothing higher in between. */
export function targets(battle, r, hex = r.hex) {
  const w = weaponOf(r);
  return from(r, hex, () => battle.robots.filter((t) => !t.out && t.spec.side !== r.spec.side
    && distance(hex, t.hex) <= (w.ranged ? w.range : 1)
    && (distance(hex, t.hex) <= 1 || lineOfSight(battle.map.world, hex, t.hex))
    && sees(battle, r.spec.side, t)));
}

/** The odds of the attack `order` ({ to, target, parry }), from where it would be made. */
export const oddsAt = (battle, r, order) => from(r, order.to ?? r.hex, () => battle.system.odds(battle, r, order));

/** Carries out the order of the robot whose turn it is: `to`, the hex it walks to, then { target, parry }, { guard: true } or nothing. */
export function play(battle, order) {
  const r = current(battle);
  if (order.to && key(order.to) !== key(r.hex)) {
    if (!moves(battle, r).get(key(order.to))?.free) throw new Error('It cannot walk there');
    r.hex = order.to;
  }
  const { collects } = reachOf(r);
  let found = 0;
  for (const [k, worth] of battle.scrap) {
    const [q, s] = k.split(',').map(Number);
    if (distance(r.hex, { q, r: s }) <= collects) { battle.scrap.delete(k); found += worth; }
  }
  const at = battle.log.length;
  r.parrying = null;
  if (found) {
    battle.gathered[r.spec.side] += found;
    battle.log.push({ round: battle.round, actor: r.id, tone: 'scrap', text: `${r.spec.name} picks up ${found} scrap.` });
  }
  if (order.target !== undefined) {
    if (!targets(battle, r).some((t) => t.id === order.target)) throw new Error('It cannot attack that');
    if (order.parry && !canParry(r)) throw new Error('It has nothing to parry with');
    r.parrying = order.target;
    act(battle, { target: order.target, parry: order.parry ?? 0 });
  } else act(battle, order.guard ? { guard: true } : { wait: true });
  if (battle.winner === null) listen(battle);
  return battle.log.slice(at);
}

/** How much of the attack a robot may put into parrying, for the page and the AI. */
export const PARRIES = Object.freeze([0, 20, 40, 60, 80]);

/** How much the AI cares for what it takes, against what it does. */
const CARE = 0.4;

/** What an attack with these odds is worth against a robot with `left` hull. */
const worth = (o, left) => Math.min(1, (o.damage + 5 * o.critical) / Math.max(1, left)) + 0.4 * o.critical;
const left = (battle, r) => battle.system.health(r).left;

/**
 * The AI's order. It weighs, for each hex it can walk to, the best attack from there against what the enemies
 * could do to it there next; with nothing to attack it closes in. Then it parries with what it can spare.
 */
export function choose(battle, r = current(battle)) {
  const foes = battle.robots.filter((t) => !t.out && t.spec.side !== r.spec.side);
  const gun = weaponOf(r).ranged;
  const reach = reachOf(r);
  // The way to each enemy, whatever stands in it.
  const ways = foes.map((t) => walk(battle, t.hex, reach, 40));
  const threats = foes.map((t) => {
    const w = weaponOf(t);
    return { t, far: reachOf(t).moves + (w.ranged ? w.near + 1 : 1), worth: worth(battle.system.odds(battle, t, { target: r.id }), left(battle, r)) };
  });
  let best = null;
  for (const [k, { hex, free }] of moves(battle, r)) {
    if (!free) continue;
    let attack = 0;
    let target = null;
    for (const t of targets(battle, r, hex)) {
      const v = worth(oddsAt(battle, r, { to: hex, target: t.id }), left(battle, t));
      if (v > attack || !target) { attack = v; target = t; }
    }
    const danger = threats.reduce((sum, x) => sum + (distance(hex, x.t.hex) <= x.far ? x.worth : 0), 0);
    const way = Math.min(...ways.map((m) => m.get(k)?.cost ?? 60));
    const scrap = [...battle.scrap.keys()].some((s) => { const [q, y] = s.split(',').map(Number); return distance(hex, { q, r: y }) <= reach.collects; });
    const score = attack - (gun ? 0.5 : 0.1) * danger + (scrap ? 0.05 : 0) - (target ? 0.002 : 0.03) * way;
    if (!best || score > best.score + 1e-9) best = { score, order: { to: hex, target: target?.id } };
  }
  const { order } = best;
  if (order.target === undefined) return { to: order.to };
  if (!canParry(r)) return order;
  // Every parry it can afford: what it still does, against what then gets through.
  const foe = threats.find((x) => x.t.id === order.target);
  if (!parries(r, weaponOf(foe.t).ranged)) return order;
  const value = (parry) => {
    const was = r.parry;
    const done = worth(oddsAt(battle, r, { ...order, parry }), left(battle, battle.robots[order.target]));
    r.parry = parry;
    const got = from(r, order.to, () => worth(battle.system.odds(battle, foe.t, { target: r.id }), left(battle, r)));
    r.parry = was;
    return done - CARE * got;
  };
  const ob = battle.system.figures(battle, r)[0][1];
  const parry = PARRIES.filter((p) => p === 0 || p <= ob).reduce((a, b) => (value(b) > value(a) + 1e-9 ? b : a));
  return { ...order, parry };
}
export const playAi = (battle) => play(battle, choose(battle));

/** Experience for a kill, by the levels of the enemy and of the pilot (the book's Kill Points). */
export function killXp(foe, own) {
  const d = foe - own;
  return d >= 0 ? 200 + 50 * d : [150, 130, 110][-d - 1] ?? Math.max(40, 140 + 10 * d);
}
/** All the book's experience counts this many times, for a level every few battles. Ours. */
export const XP_TIMES = 5;

/**
 * What each pilot learnt in the battle (section 31.2.3): 1 for each hit given and taken; for a critical taken 100 a
 * grade, A to E; for one given 5 a grade and level of the enemy, twice in melee; and the kill, less the criticals given before it.
 */
export function experience(battle) {
  const levels = battle.robots.map((r) => r.spec.pilot.level ?? 1);
  const xp = battle.robots.map(() => 0);
  const given = new Map();
  let last = null;
  for (const e of battle.log) {
    if (e.hits) {
      xp[e.actor] += e.hits;
      xp[e.target] += e.hits;
      if (e.severity) {
        const grade = SHAKES[e.severity];
        const pair = `${e.actor} ${e.target}`;
        const most = killXp(levels[e.target], levels[e.actor]);
        const now = Math.min(most - (given.get(pair) ?? 0), 5 * grade * levels[e.target] * (e.melee ? 2 : 1));
        given.set(pair, (given.get(pair) ?? 0) + now);
        xp[e.actor] += now;
        xp[e.target] += 100 * grade;
      }
      last = { ...last, [e.target]: e.actor };
    }
    if (e.out && last?.[e.actor] !== undefined) {
      const by = last[e.actor];
      xp[by] += Math.max(0, killXp(levels[e.actor], levels[by]) - (given.get(`${by} ${e.actor}`) ?? 0));
    }
  }
  return xp.map((x) => Math.round(x * XP_TIMES));
}
