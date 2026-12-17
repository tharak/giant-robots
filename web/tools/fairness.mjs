// Are a map's starting positions fair? Two kinds of 3-player maps are rated: random ones, each seed
// a map at the average size of our maps (Konkr's islands, less its AI test positions, the tutorial
// and the starter), and the formula maps of the islands page (map/formulas.js). Every start has the
// same land and minerals (map/even-starts.js): only the terrain differs. Each map is rated in two
// layers:
//
// 1. The map, measured before any match (mapMetrics): for each start, the land it can reach before
//    any rival (its territory: land hexes nearer its mothership, walking over land, than any
//    other's), the land and minerals it starts with, how many rivals its territory touches, how far
//    the nearest rival is, and the mines, derelicts and loose minerals in its territory. The map's
//    imbalance is its largest territory over its smallest.
//
// 2. Matches, played by the same AI on every faction, its choices jittered per match (the AiNoise
//    resource, sim/ai.js) so no two are alike. Each match places every start: by the round it was
//    knocked out, the last standing first; starts still in at the round limit by the land they hold.
//    First scores 2, second 1, third 0, so a fair map gives each start 1 on average. The land each
//    holds at rounds 10 and 20 is kept too.
//    The matches stop as soon as the verdict is clear (sequential): after each match from the
//    fifth, a start whose average placement is SIGMA standard errors from 1 makes the seed unfair;
//    from the ninth, all starts within MARGIN of 1 make it fair, and mostly draws a stalemate. At
//    MAX_MATCHES (or out of time) it is leaning when a start is 2 standard errors off, else unclear.
//
// Run: node web/tools/fairness.mjs [minutes = 10] [draw seed = 2026]
// Re-rates the maps of web/data/map-fairness.json not yet rated this way, then the formula maps not
// yet rated, then draws new random seeds until the minutes are up (a seed under way then stops at its next match, rated with what it
// has). The results are added to web/data/map-fairness.json, which web/fairness.html shows. Seeds
// run at once, each in a worker thread of its own.

import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { ISLANDS, islandMap } from '../js/map/islands.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { toOffset, neighbors, key } from '../js/core/hex.js';
import { Mulberry32 } from '../js/core/rng.js';
import { skirmish, formulaGame } from '../js/sim/scenario.js';
import { FORMULAS } from '../js/map/formulas.js';
import { setHumans } from '../js/sim/players.js';
import { applyCommand, outcome, unitsPerFaction } from '../js/sim/world.js';
import { aiOrders, planning, factionsPlaying, isReady } from '../js/sim/orders.js';
import { CommandError } from '../js/sim/errors.js';
import { snapshot } from '../js/sim/rules.js';
import { featureAt, lootAt } from '../js/sim/territory.js';

const MINUTES = Number(process.argv[2] ?? 10);
const DRAW_SEED = Number(process.argv[3] ?? 2026);
const PLAYERS = 3;
/** How far the AI's scores are jittered in each match (sim/ai.js noiseOf). */
const NOISE = 0.3;
/** The rating: its version (results of another are re-rated), and its thresholds. */
/** The map generator: results made with another are left in another file (equal starts came in 2). */
const GENERATOR = 2;
const RATING = { version: 2, minMatches: 5, fairFrom: 9, maxMatches: 15, sigma: 2.7, lean: 2, margin: 0.2, stalemate: 2 / 3 };
/** The spread of one start's placement (0, 1 or 2, each a third of the time) on a fair map. */
const PLACEMENT_SD = Math.sqrt(2 / 3);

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

/** The map a result is for: a random seed's, or a formula's. */
const mapId = (spec) => (spec.formula ? `${spec.formula}:${spec.seed}` : String(spec.seed));

/**
 * The 3-player map of `spec` ({ seed } for a random map at `size`, { formula, seed } for a formula
 * map), or null when the generator cannot seat three.
 */
function makeMap(spec, size) {
  try {
    const w = spec.formula ? formulaGame(spec.formula, spec.seed) : skirmish(spec.seed, size.cols, size.rows);
    const homes = new Set(snapshot(w).filter((u) => w.has(u.entity, 'Base')).map((u) => u.side));
    return homes.size === PLAYERS ? w : null;
  } catch {
    return null;
  }
}

/** The hexes each faction holds. */
function landOf(world) {
  const land = Array(PLAYERS).fill(0);
  for (const id of world.query('HexPos', 'Owner')) {
    const o = world.get(id, 'Owner').owner;
    if (o !== null && o >= 0 && o < PLAYERS) land[o]++;
  }
  return land;
}

/** Layer 1: the map measured for each start (see the top of this file). */
function mapMetrics(world) {
  const land = new Set();
  const hexOf = new Map();
  for (const id of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(id, 'HexPos').hex;
    hexOf.set(key(h), h);
    if (world.get(id, 'TileTerrain').terrain === TERRAIN.LAND) land.add(key(h));
  }
  const bases = Array.from({ length: PLAYERS }, (_, f) => {
    const id = world.query('Base', 'Side').find((b) => world.get(b, 'Side').side === f);
    return { hex: world.get(id, 'HexPos').hex, coins: world.get(id, 'Coins').coins };
  });
  // How far each land hex is from each mothership, walking over land.
  const dist = bases.map((b) => {
    const d = new Map([[key(b.hex), 0]]);
    const queue = [b.hex];
    for (let i = 0; i < queue.length; i++) {
      const h = queue[i];
      for (const n of neighbors(h)) {
        const k = key(n);
        if (!land.has(k) || d.has(k)) continue;
        d.set(k, d.get(key(h)) + 1);
        queue.push(n);
      }
    }
    return d;
  });
  // Each land hex goes to the start nearest it; a tie, or land none can reach, to no one.
  const territoryOf = new Map();
  for (const k of land) {
    const ds = dist.map((d) => d.get(k) ?? Infinity);
    const best = Math.min(...ds);
    if (best === Infinity || ds.filter((x) => x === best).length > 1) continue;
    territoryOf.set(k, ds.indexOf(best));
  }
  const startLand = landOf(world);
  const starts = bases.map((b, f) => {
    const mine = [...territoryOf].filter(([, o]) => o === f).map(([k]) => k);
    const rivals = new Set();
    let mines = 0;
    let derelicts = 0;
    let loot = 0;
    for (const k of mine) {
      const h = hexOf.get(k);
      for (const n of neighbors(h)) {
        const o = territoryOf.get(key(n));
        if (o !== undefined && o !== f) rivals.add(o);
      }
      const feature = featureAt(world, h);
      if (feature === 'mine') mines++;
      if (feature === 'derelict') derelicts++;
      loot += lootAt(world, h);
    }
    const reach = bases.filter((_, g) => g !== f).map((o) => dist[f].get(key(o.hex)) ?? Infinity);
    const nearest = Math.min(...reach);
    return {
      faction: f,
      home: toOffset(b.hex),
      territory: mine.length,
      land: startLand[f],
      coins: b.coins,
      exposure: rivals.size,
      nearestRival: nearest === Infinity ? null : nearest,
      mines,
      derelicts,
      loot,
    };
  });
  const t = starts.map((s) => s.territory);
  return {
    starts,
    imbalance: Math.min(...t) > 0 ? Math.round((Math.max(...t) / Math.min(...t)) * 100) / 100 : null,
    biggest: t.indexOf(Math.max(...t)),
    smallest: t.indexOf(Math.min(...t)),
    contested: land.size - territoryOf.size,
  };
}

/**
 * Plays match `m` on the map of `seed`, every faction an AI, to one faction left or the round limit
 * (sim/world.js playOut, watched round by round). Returns each start's placement and the land each
 * held at rounds 10 and 20.
 */
function playMatch(spec, size, m) {
  const w = makeMap(spec, size);
  // Every faction counts as a person's, so the game goes on until one alone is left.
  setHumans(w, [0, 1, 2]);
  const salt = spec.formula ? [...spec.formula].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) : 0;
  w.setResource('AiNoise', { seed: (spec.seed + salt) * 100 + m, amount: NOISE });
  const out = Array(PLAYERS).fill(null);
  const landAt = {};
  let round = 0;
  const watch = () => {
    const r = w.resource('Turn').round;
    if (r === round) return;
    round = r;
    const units = unitsPerFaction(w);
    for (let f = 0; f < PLAYERS; f++) if (units[f] === 0 && out[f] === null) out[f] = r;
    if (r === 10 || r === 20) landAt[r] = landOf(w);
  };
  for (;;) {
    watch();
    if (outcome(w) !== 'ongoing') break;
    if (planning(w)) {
      for (const side of factionsPlaying(w)) {
        if (isReady(w, side)) continue;
        for (const order of aiOrders(w, side)) {
          try {
            applyCommand(w, { type: 'Order', side, order });
          } catch (e) {
            if (!(e instanceof CommandError)) throw e;
          }
        }
        applyCommand(w, { type: 'Ready', side });
      }
    } else {
      applyCommand(w, { type: 'Step' });
    }
  }
  const units = unitsPerFaction(w);
  const end = landOf(w);
  const rounds = w.resource('Turn').round;
  for (let f = 0; f < PLAYERS; f++) if (units[f] === 0 && out[f] === null) out[f] = rounds;
  // Placed: the last standing first; the knocked out by how long they lasted; then by land.
  const order = [0, 1, 2].sort((a, b) => (out[b] ?? Infinity) - (out[a] ?? Infinity) || end[b] - end[a] || a - b);
  const placement = Array(PLAYERS).fill(0);
  order.forEach((f, i) => (placement[f] = PLAYERS - 1 - i));
  const alive = [0, 1, 2].filter((f) => units[f] > 0);
  return { winner: alive.length === 1 ? alive[0] : null, rounds, placement, land10: landAt[10] ?? null, land20: landAt[20] ?? null };
}

/** Layer 2's verdict on `matches` so far, and whether more are needed. */
function verdict(matches, final) {
  const n = matches.length;
  const means = [0, 1, 2].map((f) => matches.reduce((s, m) => s + m.placement[f], 0) / n);
  const z = means.map((x) => (x - 1) / (PLACEMENT_SD / Math.sqrt(n)));
  const top = z.indexOf(Math.max(...z));
  const bottom = z.indexOf(Math.min(...z));
  const draws = matches.filter((m) => m.winner === null).length;
  // Favoured: the start placed best; behind: the one placed worst. `cause` says which one is further
  // from 1, the one the verdict rests on: a start ahead of the others, or one held back.
  const cause = Math.abs(z[bottom]) > Math.abs(z[top]) ? 'behind' : 'ahead';
  const r = { means: means.map((x) => Math.round(x * 100) / 100), z: z.map((x) => Math.round(x * 10) / 10), draws, behind: bottom, cause };
  if (n >= RATING.minMatches && z.some((x) => Math.abs(x) >= RATING.sigma)) return { ...r, verdict: 'unfair', favoured: top, done: true };
  if (n >= RATING.fairFrom && draws / n >= RATING.stalemate) return { ...r, verdict: 'stalemate', favoured: null, done: true };
  if (n >= RATING.fairFrom && means.every((x) => Math.abs(x - 1) <= RATING.margin)) return { ...r, verdict: 'fair', favoured: null, done: true };
  if (n >= RATING.maxMatches || final) {
    if (n >= RATING.minMatches && z.some((x) => Math.abs(x) >= RATING.lean)) return { ...r, verdict: 'leaning', favoured: top, done: true };
    return { ...r, verdict: 'unclear', favoured: null, done: true };
  }
  return { ...r, verdict: null, done: false };
}

/** A worker: rates one seed, its matches stopping once the verdict is clear or the time is up. */
function testSeed(spec, size, deadline) {
  const metrics = mapMetrics(makeMap(spec, size));
  const matches = [];
  const t0 = Date.now();
  let v = null;
  for (let m = 0; m < RATING.maxMatches; m++) {
    if (Date.now() > deadline && matches.length) break;
    const r = playMatch(spec, size, m);
    matches.push(r);
    parentPort.postMessage({ progress: r.winner === null ? '=' : String(r.winner) });
    v = verdict(matches, false);
    if (v.done) break;
  }
  if (!v.done) v = verdict(matches, true);
  const mean = (k) => [0, 1, 2].map((f) => {
    const xs = matches.map((m) => m[k]).filter(Boolean);
    return xs.length ? Math.round(xs.reduce((s, l) => s + l[f], 0) / xs.length) : null;
  });
  return {
    seed: spec.seed,
    ...(spec.formula ? { formula: spec.formula, name: FORMULAS.find((f) => f.id === spec.formula)?.name } : {}),
    id: mapId(spec),
    verdict: v.verdict,
    favoured: v.favoured,
    behind: v.verdict === 'unfair' || v.verdict === 'leaning' ? v.behind : null,
    cause: v.verdict === 'unfair' || v.verdict === 'leaning' ? v.cause : null,
    fair: v.verdict === 'fair',
    played: matches.length,
    wins: [0, 1, 2].map((f) => matches.filter((m) => m.winner === f).length),
    draws: v.draws,
    placement: v.means,
    z: v.z,
    land10: mean('land10'),
    land20: mean('land20'),
    averageRounds: Math.round((matches.reduce((n, r) => n + r.rounds, 0) / matches.length) * 10) / 10,
    map: metrics,
    // Does the map's measure point the same way as the matches: the start held back has the
    // smallest territory, or the one ahead the biggest?
    agrees: v.favoured === null ? null : v.cause === 'behind' ? v.behind === metrics.smallest : v.favoured === metrics.biggest,
    matches: matches.map((m) => ({ winner: m.winner, rounds: m.rounds, placement: m.placement })),
    seconds: Math.round((Date.now() - t0) / 100) / 10,
  };
}

if (!isMainThread) {
  parentPort.postMessage({ result: testSeed(workerData.spec, workerData.size, workerData.deadline) });
} else {
  const t0 = Date.now();
  const deadline = t0 + MINUTES * 60_000;
  const size = averageSize();
  console.log(`Average of our ${size.maps} maps: ${size.cols} x ${size.rows} hexes (${size.land} land). Maps for the test: ${size.cols} x ${size.rows}, ${PLAYERS} players.`);
  console.log(`Rating v${RATING.version}: up to ${RATING.maxMatches} matches a seed, stopping when clear; ${MINUTES} minutes.\n`);
  const OUT = new URL('../data/map-fairness.json', import.meta.url);
  const earlier = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  if (earlier && (earlier.size.cols !== size.cols || earlier.size.rows !== size.rows || earlier.players !== PLAYERS || (earlier.generator ?? 1) !== GENERATOR)) {
    console.error('web/data/map-fairness.json was made with another map generator, size or player count: move it away to start afresh.');
    process.exit(1);
  }
  // Seeds rated this way are kept; the others are rated again first.
  const specOf = (r) => (r.formula ? { formula: r.formula, seed: r.seed } : { seed: r.seed });
  const kept = (earlier?.results ?? []).filter((r) => r.rating === RATING.version);
  const again = (earlier?.results ?? []).filter((r) => r.rating !== RATING.version).map(specOf);
  // The formula maps of the islands page not rated yet: before any new random seed.
  const rated = new Set([...kept, ...(earlier?.results ?? [])].map((r) => r.id ?? String(r.seed)));
  for (const f of FORMULAS) if (!rated.has(mapId({ formula: f.id, seed: 1 }))) again.push({ formula: f.id, seed: 1 });
  if (kept.length) console.log(`${kept.length} maps already rated: kept.`);
  if (again.length) console.log(`${again.length} maps to rate first (rated the old way, or formula maps not rated yet).\n`);
  const draw = new Mulberry32(DRAW_SEED);
  const taken = new Set([...kept, ...(earlier?.results ?? [])].filter((r) => !r.formula).map((r) => r.seed));
  let skipped = 0;
  /** The next map to rate: those first, then random seeds drawn while there is time. */
  const nextSeed = () => {
    if (again.length) return again.shift();
    if (Date.now() > deadline) return null;
    for (;;) {
      const seed = 1 + draw.range(0, 1e6);
      if (taken.has(seed)) continue;
      taken.add(seed);
      if (makeMap({ seed }, size)) return { seed };
      skipped++;
    }
  };
  const results = [];
  const save = () => {
    mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
    writeFileSync(OUT, `${JSON.stringify({ generator: GENERATOR, size, players: PLAYERS, noise: NOISE, rating: RATING, drawSeed: DRAW_SEED, results: [...kept, ...results] }, null, 2)}\n`);
  };
  const run = () => {
    const spec = nextSeed();
    if (spec === null) return Promise.resolve();
    return new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { spec, size, deadline } });
      let trail = '';
      worker.on('message', (msg) => {
        if (msg.progress) trail += msg.progress;
        if (!msg.result) return;
        const r = { ...msg.result, rating: RATING.version, tested: new Date().toISOString().slice(0, 10) };
        results.push(r);
        save();
        const fav = r.favoured === null ? '' : r.cause === 'behind' ? ` start ${r.behind} behind` : ` start ${r.favoured} ahead`;
        const elapsed = Math.round((Date.now() - t0) / 1000);
        console.log(`${String(elapsed).padStart(4)}s ${(r.name ?? `seed ${r.seed}`).padEnd(19)} [${trail.padEnd(RATING.maxMatches)}] placement ${r.placement.join('/')}, territory ${r.map.starts.map((s) => s.territory).join('/')} (x${r.map.imbalance}) -> ${r.verdict.toUpperCase()}${fav}`);
      });
      worker.on('error', fail);
      worker.on('exit', () => done());
    }).then(run);
  };
  const pool = Math.max(1, availableParallelism() - 1);
  await Promise.all(Array.from({ length: pool }, run));
  save();
  const all = [...kept, ...results];
  const count = (v) => all.filter((r) => r.verdict === v).length;
  console.log(`\n${results.length} maps rated in ${Math.round((Date.now() - t0) / 1000)}s${skipped ? ` (${skipped} passed over: the generator could not seat ${PLAYERS} players)` : ''}.`);
  for (const kind of ['formula', 'random']) {
    const some = all.filter((r) => (kind === 'formula') === Boolean(r.formula));
    if (some.length) console.log(`${kind === 'formula' ? 'Formula' : 'Random'} maps, ${some.length}: ${['fair', 'leaning', 'unfair', 'stalemate', 'unclear'].map((v) => `${some.filter((r) => r.verdict === v).length} ${v}`).join(', ')}.`);
  }
  console.log(`All ${all.length}: ${['fair', 'leaning', 'unfair', 'stalemate', 'unclear'].map((v) => `${count(v)} ${v}`).join(', ')}.`);
  const decided = all.filter((r) => r.agrees !== null);
  console.log(`The map's territories point the same way as the matches in ${decided.filter((r) => r.agrees).length} of ${decided.length} leaning or unfair seeds.`);
  console.log('Written to web/data/map-fairness.json; see web/fairness.html.');
}
