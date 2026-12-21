// The options of a test that plays a whole game between AIs. Those take minutes, so the Pages workflow
// leaves them out (SKIP_AI_GAMES=1); `node --test web/tests/` still runs them.
export const AI_GAME = { skip: process.env.SKIP_AI_GAMES ? 'plays whole AI games' : false };
