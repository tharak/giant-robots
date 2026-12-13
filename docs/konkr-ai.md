# Konkr's AI, for comparing with ours

Notes on how Konkr's rival AI is built, written in our own words so we can measure
`web/js/sim/ai.js` against it. None of Konkr's code is in this repo. To read the
original, open the local release this repo already imports maps from:

- Release: Konkr 2.38.7 (built 2026-12-08), at
  `/home/tharak/Documents/git/hexmapGame/_site/releases/2.38.7/`
- Code: `index-CLUJ_fmL.js`, one minified bundle. Search it for the names below.
  The byte offsets are where each part starts in that file.

| What | Search for | Byte |
|---|---|---|
| Personality presets | `var wo={` | 140775 |
| Difficulty (normal vs hard) | `function lte(e,t)` | 141140 |
| Diplomacy, how much it values a hex | `aiPersonality.honorable` | 167766 |
| The planning passes | `async explore(` | 173761 |
| The score of a move | `function zs(e)` | 178314 |
| Penalties for idle gold and units | `unusedGoldPenalty` | 180532 |
| The kinds of moves (tactics) | `jc={BasicDefense` | 218580 |

The names (traits, tactics, score terms) are Konkr's own. The bundle is minified, so
how they combine is read from the code and may be slightly off.

## How it plays a turn

1. **Personality.** Each rival has traits from 0 to 1: `combative`, `daring`,
   `honorable`, `thrifty`, `ambitious`, `attackSkill` and `defenseSkill`. There are
   presets. `competitive` is the default: everything at 0.5, combative 0.4, both
   skills 1. `roleplaying` is weaker at attack and defence (0.3) and not ambitious.
   `maniac` is fully daring and ambitious, with combative at 0.75. `neutral` is
   neither ambitious nor honorable. Some characters set their own traits; the
   "Goose" rulers, for example, have almost no skill.
2. **Passes.** A turn is a few passes. Each pass sets a level of daring and allows
   only some kinds of move, then keeps running its best plan until none is worth
   it. The kinds of move:
   - `ObviousMoves`;
   - `BasicDefense`, also in a version that protects the town;
   - `FrontlineDefense`;
   - `BlockTownAccess`, also in a version that uses pikemen at most;
   - `Conquest`, also in a version limited to 5 moves (`LimitedConquest`).

   A cautious pass (low daring) defends first and conquers only a little. A bolder
   pass then conquers more. Planning also tracks how far the region has grown
   against an expansion target.
3. **The score of a move.** Roughly: what it conquers, plus bonuses for joining its
   regions, for the moves it opens up, for reducing threats and for killing pests.
   That sum is multiplied by the economy's health, by a penalty for vulnerability
   and by how well the move fits the pass's focus. It is divided by the strength
   the move spends, and a penalty for diplomacy is added. Gold and units left idle
   at the end of the turn count against it, weighted by `thrifty`.
4. **Diplomacy.** It keeps track of hostility, rivalry, dominance and "credit"
   between factions, and of what happened on each hex. An `honorable` rival avoids
   attacking factions that are not hostile to it, so it picks its target rather
   than attacking whoever is nearest.
5. **Difficulty.** There are two levels, `normal` and `hard`. On `normal` its rivalry
   with the human player is halved and the player's dominance is capped, so the AI
   is less focused on you.

## Konkr's test maps

Konkr ships 38 maps for testing its AI (`assets/test-maps.json`). Each map's name
says what the AI should do. We already import them: they are the "Konkr test maps"
section of the game's menu (`web/js/map/konkr-islands.js`). They are the benchmark
for our AI: play each one and check that our rival does what the name says.

| Map | What the AI should do |
|---|---|
| early-game | Early game |
| expansion | Expansion |
| rational-defense-1 | Green should not leave its town undefended |
| bandits-1 | Gray should defend in a way that gets rid of bandits |
| rational-defense-2 | Red should NOT defend with knight |
| rational-defense-3 | Red should defend with knight and take out bandits |
| rational-defense-4 | Red on the right should defend the front with pikeman |
| desperate-defense-1 | Red should build a knight to defend against the obvious attack, then keep defending |
| optimistic-expansion-1 | Yellow should expand instead of holding back and expecting an attack |
| late-game-allies-1 | Late game with alliances |
| late-game-containment-1 | Red should not be complacent |
| desperate-defense-2 | Red in top left should keep defending with their pikeman |
| 2v2 | 2v2 |
| 1v1-ally | Rival should put up a fight in a 1v1 endgame even though they are friendly |
| trust-ally | Brown should trust the ally and NOT defend his town with a knight |
| do-something | The smaller factions should not hang back passively |
| do-something-2 | Better to get a knight and go into negative gold than wait in a gridlock |
| hold-on | Brown should not attack an ally, even with no other offensive choice |
| rational-defense-5 | Red should not bunch its units in a way that allows an easy cut |
| take-bandit-camp | Red should take the bandit camp on the left |
| agressive-opening | Red should not be afraid to use gold to expand |
| support-ally | Tan should not attack an ally |
| rational-defense-6 | Red should not leave itself open to a cut |
| late-game-battle | Red should make a reasonable attack |
| go-for-the-kill | Red should find the killing move, even if it is bad economically |
| do-something-3 | Red on the left should not shy away from expanding |
| build-tower | Red should build a tower here |
| dont-overcommit | Black should not overcommit with their pikeman |
| desperate-offense | Rivals should try to do something |
| rational-defense-7 | Tan should defend with a pikeman, NOT a knight |
| expand-under-threat | Brown should defend the town with a knight, but otherwise expand aggressively |
| frontline-defense | Black should not fall too far back while defending |
| dont-be-shy | Red should expand, not just defend |
| desperate-offense-2 | Yellow should do something with his knight |
| keep-up | Red must not play too defensively |
| measured-expansion | Brown should expand while securing their units |
| measured-expansion-2 | Red should not overextend |
| transitions-retreat | Tests several retreats in a row |

## Ours

`web/js/sim/ai.js` (see "Rival AI" in RULES.md) is our own version of these ideas.
Every action open to the rival gets one score (gain + defence + income - cost), and
the best is played. `web/js/sim/ai-greedy.js` keeps the first, greedy AI to compare
with.

| | Konkr | Greedy (first) | Ours now |
|---|---|---|---|
| Personality | Seven traits, presets, characters | None | `daring`, `thrifty`, `ambitious`; presets `competitive`, `cautious`, `maniac` |
| Planning | Passes from cautious to bold, by kind of move | Buy, then take the best hex next to the province | One scored list of every move and buy, best first, looked at afresh after each action |
| Defence | Basic, frontline, blocking the town | None | Exposure: hexes and bases another faction could take next turn, with a unit, a merge or a buy |
| Moves inside its own land | Yes | Never; no merges | Repositions, kills pests, merges, buys onto a twin |
| Score of a move | Gain, joins, follow-up moves, threats, economy, risk, strength spent | Base 30, pest 20, rival 10, neutral 5 | Hex, base and coins, units, hex coins, cut-off units, joined provinces; exposure; collecting range; price and upkeep |
| Idle gold and units | Penalised | Not considered | Not penalised directly; a unit with nothing better stays put |
| Choice of target | Diplomacy: hostility, rivalry, honour | Nearest hex that scores best | Best score; there is no diplomacy, every faction is a rival |
| Difficulty | normal, hard | One level | One level |
| Our coin rule (collect by range) | Not applicable: every tile pays | Buying counted tiles | Buys and merges only when collected income pays the upkeep |

### On the test maps

Run with `node web/tools/ai-test-maps.mjs`. Each map is loaded as a position
(`web/js/game/konkr-position.js`). Both AIs play one turn of the faction each map's name points
to by its colour, each from the saved position afresh. A map that names no colour tests every AI
faction. The saves hold no colours, so they were worked out from the maps:

| Colour | Konkr faction id | How it was found |
|---|---|---|
| red | 4 | The only rival with land in rational-defense-3 ("Red should defend with knight"); the 75 gold in agressive-opening |
| tan | 3 | Alive in both tan maps, and not yellow or brown |
| black | 6 | Alive in both black maps, and not yellow or brown |
| yellow | 2 | Holds the knight in desperate-offense-2 ("yellow should do something with his knight") |
| brown | 5 | Holds the knight in expand-under-threat ("brown should defend town with knight") |
| green, gray | 1? | No id is left but the human player's: unsure |

The faction whose turn the save is in (Konkr id 1, the human player, on every map but
early-game) is not the one the maps test. A first version of the harness played it, and its
results were wrong.

A position is not identical to Konkr's game: prices, upkeep, income and the coin rule are ours, and
every unit starts ready to act. Totals after one turn (as of 2026-12-13):

| | Greedy | Ours |
|---|---|---|
| Turns that did nothing | 3 | 2 |
| Own hexes a rival can take next turn | 181 | 150 |
| Units left idle | 33 | 19 |
| Turns ending with a base open | 2 | 1 |

Things that show in the per-map output:
- agressive-opening: red has 75 gold. Ours buys two pikemen and expands; the greedy AI buys
  nothing, as its old tile count says income can't pay more upkeep.
- support-ally, hold-on, trust-ally: our game has no alliances, so every faction is an enemy
  and the "ally" is attacked like anyone else.
- build-tower, desperate-defense-1: red has 8 and 7 coins, and at our prices a tower costs 20
  and a knight 40, so the defence the map asks for can't be bought. In desperate-defense-1 its
  base is open before and after the turn.
- Ours only counts a defence that stops the strongest attack a rival could bring (its best unit,
  a merge of two, or a buy). A defence that only makes an attack harder gets no credit.
