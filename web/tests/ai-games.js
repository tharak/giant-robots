// The tests that play whole games between AIs. Those take minutes, so for now they are skipped unless
// RUN_AI_GAMES=1 is set: `RUN_AI_GAMES=1 node --test web/tests/` runs them.
//
// Each has a time limit: the average time a game on a map takes, times the games it plays. A test over it
// fails, so a game that has grown slower than the average shows. The average was measured over the 36
// islands the tests play (islands.test.js), on 21 December 2026: 24 seconds; three took more than a
// minute and count as one. Measure again when the AI or the rules change how long a game takes.
// A game runs without a break, so node's own timeout can't stop it: the test times itself.
import { test } from 'node:test';

export const MAP_GAME_MS = 24_000;

/** A test named `name` that plays `games` whole games in `fn`, and fails if it takes longer than they should. */
export function aiTest(name, games, fn) {
  test(name, { skip: process.env.RUN_AI_GAMES ? false : 'plays whole AI games (RUN_AI_GAMES=1 runs it)' }, async (t) => {
    const start = performance.now();
    await fn(t);
    const took = performance.now() - start;
    const limit = games * MAP_GAME_MS;
    if (took > limit) throw new Error(`took ${(took / 1000).toFixed(1)} s, over the ${limit / 1000} s that ${games} average map game${games > 1 ? 's take' : ' takes'}`);
  });
}
