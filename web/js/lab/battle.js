// A fight in the combat lab: one robot against another, no map (more to a side work too). Each round the
// robots act once, in the order of their initiative. The system (percentile.js or game.js) does
// the rest, so all play the same fight. The seed and the orders are the whole fight.

import { Mulberry32 } from '../core/rng.js';
import { ROBOTS, duel, PART_IDS, weaponOf } from './robots.js';
import { percentile } from './percentile.js';
import { game } from './game.js';

export const SYSTEMS = Object.freeze({ percentile, game });
/** A fight still going after this many rounds is a draw. */
export const MOST_ROUNDS = 40;

export function createBattle(systemId, seed, specs = duel(0, 3)) {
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

/** Carries out the acting robot's order: `{ guard: true }`, `{ wait: true }`, or an attack `{ target, ... }`. Returns the new log entries. */
export function act(battle, order) {
  const r = current(battle);
  if (!r) throw new Error('The fight is over');
  const from = battle.log.length;
  const log = logger(battle);
  if (order.wait) {
    r.parry = 0;
  } else if (order.guard) {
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

/** Every two robots, by number. */
export const PAIRS = Object.freeze(ROBOTS.flatMap((_, i) => ROBOTS.slice(i + 1).map((__, k) => [i, i + 1 + k])));

/**
 * Plays `each` fights between AIs of every two robots, from `seed` on, changing sides every fight, and
 * measures them. `wins[i][k]`: the share robot `i` wins against `k` (a draw is half a win each);
 * `robots`: the share each wins in all; `pilot`: the one in every robot; `fresh`: the share put out by one attack while unhurt.
 */
export function measure(systemId, each, seed = 1, pilot = undefined) {
  const count = PAIRS.length * each;
  const sum = { rounds: 0, attacks: 0, hits: 0, broken: 0, torsoHits: 0, partHits: 0, outs: 0, saved: 0, breaches: 0, knockouts: 0, fresh: 0, lost: 0, disarmed: 0, draws: 0 };
  const wins = ROBOTS.map(() => ROBOTS.map(() => null));
  for (const pair of PAIRS) {
    let won = 0;
    for (let i = 0; i < each; i++) {
      const [blue, red] = i % 2 ? [pair[1], pair[0]] : pair;
      const battle = createBattle(systemId, seed + i, duel(blue, red, pilot));
      while (battle.winner === null) {
        const before = battle.robots.map((r) => battle.system.health(r).left === battle.system.health(r).most);
        for (const e of actAi(battle)) {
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
            if (e.out === 'pilot') sum.knockouts++;
            if (before[e.actor]) sum.fresh++;
          }
        }
      }
      sum.rounds += Math.min(battle.round, MOST_ROUNDS);
      sum.disarmed += battle.robots.filter((r) => weaponOf(r).name !== r.spec.main).length;
      sum.saved += battle.robots.filter((r) => r.out && r.fate !== 'lost').length;
      if (battle.winner === 'draw') { sum.draws++; won += 0.5; } else if (battle.robots[battle.winner].spec.name === ROBOTS[pair[0]].name) won++;
    }
    wins[pair[0]][pair[1]] = won / each;
    wins[pair[1]][pair[0]] = 1 - won / each;
  }
  const robots = wins.map((row) => row.reduce((a, x) => a + (x ?? 0), 0) / (ROBOTS.length - 1));
  const { parts } = SYSTEMS[systemId];
  const pilots = systemId === 'percentile';
  const outs = Math.max(1, sum.outs);
  // Null where the system has no parts to strike, or no pilots.
  return {
    rounds: sum.rounds / count,
    hitRate: sum.hits / sum.attacks,
    offTorso: parts ? sum.partHits / Math.max(1, sum.partHits + sum.torsoHits) : null,
    broken: parts ? sum.broken / count : null,
    disarmed: parts ? sum.disarmed / count / 2 : null,
    pilots: pilots ? sum.saved / outs : null,
    knockouts: pilots ? sum.knockouts / outs : null,
    breaches: sum.breaches / outs,
    fresh: sum.fresh / outs,
    lost: sum.lost / count,
    draws: sum.draws / count,
    best: Math.max(...robots),
    worst: Math.min(...robots),
    robots,
    wins,
  };
}
