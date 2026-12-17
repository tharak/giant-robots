// Are a random map's starting positions fair? For each of a number of seeds, makes a 3-player map
// at the average size of our maps (Konkr's islands, less its AI test positions, the tutorial and the
// starter) and plays AI-only matches on it, every faction played by the same AI. Each match varies
// the AI's choices a little (the AiNoise resource, sim/ai.js), so the matches differ. A starting
// position that wins MAJORITY of the MATCHES marks the seed as not fair, and its remaining matches
// are not played; otherwise the seed is fair. Then the next seed.
// The seeds play at once, each in a worker thread of its own.
// Run: node web/tools/fairness.mjs [new seeds = 10] [draw seed = 2026]
// The results go to web/data/map-fairness.json, which web/fairness.html shows. A run adds to it:
// the seeds already tested are kept and not drawn again, so each run tests new seeds. Each seed is
// written as soon as its matches are done.

import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { ISLANDS, islandMap } from '../js/map/islands.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { toOffset } from '../js/core/hex.js';
import { Mulberry32 } from '../js/core/rng.js';
import { skirmish } from '../js/sim/scenario.js';
import { setHumans } from '../js/sim/players.js';
import { playOut, winner } from '../js/sim/world.js';
import { snapshot } from '../js/sim/rules.js';

const SEEDS = Number(process.argv[2] ?? 10);
const DRAW_SEED = Number(process.argv[3] ?? 2026);
const MATCHES = 9;
const MAJORITY = 5;
const PLAYERS = 3;
/** How far the AI's scores are jittered in each match (sim/ai.js noiseOf). */
const NOISE = 0.3;

/** The average width and height, in hexes, of the maps we have, and their average land. */
function averageSize() {
  const maps = ISLANDS.filter((i) => !i.build && !i.starter && i.section !== 'konkr-tests').map((i) => islandMap(i));
  const sizes = maps.map((m) => {
    const off = m.tiles.map((t) => toOffset(t.hex));
    const span = (f) => Math.max(...off.map(f)) - Math.min(...off.map(f)) + 1;
    return { cols: span((o) => o.col), rows: span((o) => o.row), land: m.tiles.filter((t) => t.terrain === TERRAIN.LAND).length };
  });
  const avg = (f) => sizes.reduce((n, x) => n + f(x), 0) / sizes.length;
  return { maps: maps.length, cols: Math.round(avg((x) => x.cols)), rows: Math.round(avg((x) => x.rows)), land: Math.round(avg((x) => x.land)) };
}

/** Each faction's start: its land, minerals and where its home lies. */
function starts(world) {
  return Array.from({ length: PLAYERS }, (_, f) => {
    const tiles = world.query('HexPos', 'Owner').filter((id) => world.get(id, 'Owner').owner === f).length;
    const base = world.query('Base', 'Side').find((id) => world.get(id, 'Side').side === f);
    const hex = base !== undefined ? world.get(base, 'HexPos').hex : null;
    return { faction: f, land: tiles, coins: base !== undefined ? world.get(base, 'Coins').coins : 0, home: hex && toOffset(hex) };
  });
}

/** A 3-player map for `seed` at `size`, or null when the generator cannot seat three. */
function makeMap(seed, size) {
  try {
    const w = skirmish(seed, size.cols, size.rows);
    const homes = new Set(snapshot(w).filter((u) => w.has(u.entity, 'Base')).map((u) => u.side));
    return homes.size === PLAYERS ? w : null;
  } catch {
    return null;
  }
}

/** Plays match `m` on the map of `seed`: every faction an AI, to one faction left or the round limit. */
function playMatch(seed, size, m) {
  const w = makeMap(seed, size);
  // Every faction counts as a person's, so the game goes on until one alone is left.
  setHumans(w, [0, 1, 2]);
  w.setResource('AiNoise', { seed: seed * 100 + m, amount: NOISE });
  const result = playOut(w);
  return { winner: result.outcome === 'won' ? winner(w) : null, outcome: result.outcome, rounds: result.rounds };
}

/** A worker: plays the matches of one seed, stopping once a start has won MAJORITY. */
function testSeed(seed, size) {
  const map = makeMap(seed, size);
  const wins = Array(PLAYERS).fill(0);
  const matches = [];
  let unfair = null;
  const t0 = Date.now();
  for (let m = 0; m < MATCHES; m++) {
    const r = playMatch(seed, size, m);
    matches.push(r);
    if (r.winner !== null) wins[r.winner]++;
    parentPort.postMessage({ progress: r.winner === null ? '=' : String(r.winner) });
    if (wins.some((n) => n >= MAJORITY)) {
      unfair = wins.findIndex((n) => n >= MAJORITY);
      break;
    }
  }
  return {
    seed,
    fair: unfair === null,
    favoured: unfair,
    played: matches.length,
    wins,
    draws: matches.filter((r) => r.winner === null).length,
    averageRounds: Math.round((matches.reduce((n, r) => n + r.rounds, 0) / matches.length) * 10) / 10,
    matches,
    starts: starts(map),
    seconds: Math.round((Date.now() - t0) / 100) / 10,
  };
}

if (!isMainThread) {
  parentPort.postMessage({ result: testSeed(workerData.seed, workerData.size) });
} else {
  const size = averageSize();
  console.log(`Average of our ${size.maps} maps: ${size.cols} x ${size.rows} hexes (${size.land} land). Maps for the test: ${size.cols} x ${size.rows}, ${PLAYERS} players.`);
  console.log(`Each seed: up to ${MATCHES} matches; a start that wins ${MAJORITY} makes it not fair.\n`);
  // The seeds: drawn in turn, a seed the generator cannot seat three players on is passed over.
  // What earlier runs found: kept, when they tested the same way.
  const OUT = new URL('../data/map-fairness.json', import.meta.url);
  const rules = { size, players: PLAYERS, matches: MATCHES, majority: MAJORITY, noise: NOISE };
  const earlier = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  const same = earlier && ['players', 'matches', 'majority', 'noise'].every((k) => earlier[k] === rules[k]) && earlier.size.cols === size.cols && earlier.size.rows === size.rows;
  if (earlier && !same) {
    console.error('web/data/map-fairness.json was made with other settings (map size, players, matches or noise): move it away to start afresh.');
    process.exit(1);
  }
  const kept = earlier?.results ?? [];
  const tested = new Set(kept.map((r) => r.seed));
  if (kept.length) console.log(`${kept.length} seeds already tested: adding ${SEEDS} more.\n`);
  const draw = new Mulberry32(DRAW_SEED);
  const seeds = [];
  let skipped = 0;
  while (seeds.length < SEEDS) {
    const seed = 1 + draw.range(0, 1e6);
    if (tested.has(seed) || seeds.includes(seed)) continue;
    if (makeMap(seed, size)) seeds.push(seed);
    else skipped++;
  }
  const save = () => {
    mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
    const done = [...kept, ...results.sort((a, b) => seeds.indexOf(a.seed) - seeds.indexOf(b.seed))];
    writeFileSync(OUT, `${JSON.stringify({ ...rules, drawSeed: DRAW_SEED, results: done }, null, 2)}\n`);
  };
  const t0 = Date.now();
  const pool = Math.max(1, Math.min(seeds.length, availableParallelism() - 1));
  const results = [];
  const queue = [...seeds];
  const run = () => {
    const seed = queue.shift();
    if (seed === undefined) return Promise.resolve();
    return new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { seed, size } });
      let trail = '';
      worker.on('message', (msg) => {
        if (msg.progress) trail += msg.progress;
        if (!msg.result) return;
        const r = { ...msg.result, tested: new Date().toISOString().slice(0, 10) };
        results.push(r);
        save();
        const verdict = r.fair ? 'FAIR' : `NOT FAIR (start ${r.favoured} won ${r.wins[r.favoured]} of ${r.played})`;
        console.log(`seed ${String(seed).padStart(6)} [${trail.padEnd(MATCHES)}] wins ${r.wins.join('/')}, draws ${r.draws}, ${r.averageRounds} rounds, ${r.seconds}s -> ${verdict}`);
      });
      worker.on('error', fail);
      worker.on('exit', () => done());
    }).then(run);
  };
  await Promise.all(Array.from({ length: pool }, run));
  results.sort((a, b) => seeds.indexOf(a.seed) - seeds.indexOf(b.seed));
  save();
  const fair = results.filter((r) => r.fair).length;
  console.log(`\n${fair} of ${results.length} seeds fair${skipped ? ` (${skipped} seeds passed over: the generator could not seat ${PLAYERS} players)` : ''}. ${Math.round((Date.now() - t0) / 1000)}s in all.`);
  console.log(`Fair: ${results.filter((r) => r.fair).map((r) => r.seed).join(', ') || 'none'}`);
  console.log(`Not fair: ${results.filter((r) => !r.fair).map((r) => `${r.seed} (start ${r.favoured})`).join(', ') || 'none'}`);
  const all = [...kept, ...results];
  console.log(`All seeds tested so far: ${all.filter((r) => r.fair).length} of ${all.length} fair. Written to web/data/map-fairness.json; see web/fairness.html.`);
}
