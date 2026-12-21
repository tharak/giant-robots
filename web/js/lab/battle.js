// A fight in the combat lab: three robots against three, no map, everyone in reach. Each round the
// robots act once, in the order of their initiative. The system (percentile.js or game.js) does
// the rest, so all play the same fight. The seed and the orders are the whole fight.

import { Mulberry32 } from '../core/rng.js';
import { manned, PART_IDS, weaponOf } from './robots.js';
import { percentile } from './percentile.js';
import { game } from './game.js';

export const SYSTEMS = Object.freeze({ percentile, game });
/** A fight still going after this many rounds is a draw. */
export const MOST_ROUNDS = 40;

export function createBattle(systemId, seed, specs = manned()) {
  const battle = { system: SYSTEMS[systemId], seed, rng: new Mulberry32(seed), round: 0, order: [], turn: 0, winner: null, log: [], robots: [] };
  battle.robots = specs.map((spec, id) => {
    const r = { id, spec, parts: Object.fromEntries(PART_IDS.map((p) => [p, 0])), out: null };
    battle.system.create(r);
    return r;
  });
  startRound(battle);
  settle(battle);
  return battle;
}

const logger = (battle) => (entry) => battle.log.push({ round: battle.round, ...entry });

function startRound(battle) {
  battle.round++;
  const rolls = battle.robots.filter((r) => !r.out).map((r) => ({ id: r.id, roll: battle.system.initiative(r, battle.rng) }));
  battle.order = rolls.sort((a, b) => b.roll - a.roll || a.id - b.id).map((x) => x.id);
  battle.turn = 0;
}

function checkWinner(battle) {
  const standing = [0, 1].filter((side) => battle.robots.some((r) => r.spec.side === side && !r.out));
  if (standing.length === 1) battle.winner = standing[0];
  else if (standing.length === 0 || battle.round > MOST_ROUNDS) battle.winner = 'draw';
  return battle.winner !== null;
}

/** Goes on to the next robot that can act: past the ones out or stunned, and into new rounds. */
function settle(battle) {
  const log = logger(battle);
  while (!checkWinner(battle)) {
    if (battle.turn >= battle.order.length) {
      for (const r of battle.robots) if (!r.out) battle.system.endRound(battle, r, log);
      if (checkWinner(battle)) return;
      startRound(battle);
      continue;
    }
    const r = battle.robots[battle.order[battle.turn]];
    if (!r.out && battle.system.beforeTurn(battle, r, log) === null) return;
    battle.turn++;
  }
}

/** The robot whose turn it is, or null when the fight is over. */
export const current = (battle) => (battle.winner === null ? battle.robots[battle.order[battle.turn]] : null);

/** Carries out the acting robot's order: `{ guard: true }`, or an attack `{ target, ... }`. Returns the new log entries. */
export function act(battle, order) {
  const r = current(battle);
  if (!r) throw new Error('The fight is over');
  const from = battle.log.length;
  const log = logger(battle);
  if (order.guard) {
    if (!battle.system.guard) throw new Error('No guarding in this system');
    battle.system.guard(battle, r, log);
  } else {
    const t = battle.robots[order.target];
    if (!t || t.out || t.spec.side === r.spec.side) throw new Error('No such target');
    battle.system.attack(battle, r, order, log);
  }
  battle.turn++;
  settle(battle);
  return battle.log.slice(from);
}

/** Lets the AI play the turn. */
export const actAi = (battle) => act(battle, battle.system.choose(battle, current(battle)));

/**
 * Plays `count` fights between AIs, from `seed` on, and measures them. `comebacks`: the share won by the
 * side that lost a robot first; `fresh`: the share of robots put out by one attack while unhurt.
 */
export function measure(systemId, count, seed = 1, specs = manned()) {
  const sum = { fights: count, saved: 0, rounds: 0, attacks: 0, hits: 0, broken: 0, torsoHits: 0, partHits: 0, outs: 0, breaches: 0, fresh: 0, lost: 0, disarmed: 0, blue: 0, draws: 0, firstBlood: 0, firstLosses: 0 };
  for (let i = 0; i < count; i++) {
    const battle = createBattle(systemId, seed + i, specs);
    let first = null;
    while (battle.winner === null) {
      const before = battle.robots.map((r) => battle.system.health(r).left === battle.system.health(r).most);
      const events = actAi(battle);
      // The side that lost a robot first, unless both did at once.
      const losers = new Set(events.filter((e) => e.out).map((e) => battle.robots[e.actor].spec.side));
      if (first === null && losers.size) first = losers.size === 1 ? [...losers][0] : 'both';
      for (const e of events) {
        if (e.target !== undefined) {
          sum.attacks++;
          if (e.hit) sum.hits++;
          if (e.part) sum[e.part === 'torso' ? 'torsoHits' : 'partHits']++;
          if (e.broke && e.part !== 'torso') sum.broken++;
        }
        if (e.tone === 'lost') sum.lost++;
        if (e.out) {
          sum.outs++;
          if (e.out === 'breach') sum.breaches++;
          if (before[e.actor]) sum.fresh++;
        }
      }
    }
    sum.rounds += Math.min(battle.round, MOST_ROUNDS);
    sum.disarmed += battle.robots.filter((r) => weaponOf(r).name !== r.spec.main).length;
    sum.saved += battle.robots.filter((r) => r.out && r.fate !== 'lost').length;
    if (battle.winner === 'draw') sum.draws++;
    else {
      if (battle.winner === 0) sum.blue++;
      if (first !== 'both') sum.firstLosses++;
      if (first === 1 - battle.winner) sum.firstBlood++;
    }
  }
  const per = (n) => n / count;
  const { parts } = SYSTEMS[systemId];
  return {
    rounds: per(sum.rounds),
    hitRate: sum.hits / sum.attacks,
    // Null where the system has no parts to strike.
    offTorso: parts ? sum.partHits / Math.max(1, sum.partHits + sum.torsoHits) : null,
    broken: parts ? per(sum.broken) : null,
    disarmed: parts ? per(sum.disarmed) : null,
    // Null where there are no pilots.
    pilots: systemId === 'percentile' ? sum.saved / Math.max(1, sum.outs) : null,
    breaches: sum.breaches / Math.max(1, sum.outs),
    fresh: sum.fresh / Math.max(1, sum.outs),
    lost: per(sum.lost),
    blue: per(sum.blue),
    draws: per(sum.draws),
    comebacks: sum.firstLosses ? 1 - sum.firstBlood / sum.firstLosses : null,
  };
}
