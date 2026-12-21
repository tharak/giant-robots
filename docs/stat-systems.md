# Stat systems for the robots

`web/stat-lab.html` tries giving the robots stats after Rolemaster beside the game's own, on the same six
robots, one against one, with no map. The code is in `web/js/lab/`; the game reads none of it.

Each robot is built by the system's own creation rules, and the tests check that it spends exactly
what they give. Every stat, formula and table is in [combat-mechanics.md](combat-mechanics.md). The rules and costs are those of `rolemaster-fieldbook`.

## Percentile, after Rolemaster

A level 1 Fighter (`percentile.js`). Ten stats from **660 points**, where a stat above 90 costs 90 plus
the square of what is above it (98 costs 154). The first five stats average into **development
points**, which buy ranks in skills, at most two a level in each. A skill adds up its ranks, its
category's ranks, the category's three stats and the Fighter's own bonus: the weapon (OB), Body
Development (the hull) and Stun Removal. The book's level 1 Fighter has 50 in its weapon; ours have 50 to 54.

An open-ended d100 + OB − defence is read against the target's armor and gives hits and, past a
point, a critical from A to E. A second d100 on the weapon's critical table (`criticals.js`) picks
the part and what happens to it. **The dice pick the part.**

Ours, not the book's: the attack formula, the critical tables (in the book's shape), a shield's flat
20, and a first weapon rank from adolescence whatever the weapon.

What it shows: only five or six of the ten stats matter in a fight. Empathy does nothing, Presence
almost nothing, and Intuition and Reasoning only aim a cannon. Fighting skills hardly tell robots apart at
level 1: a Fighter can buy every rank it may and has about half its points left, for the map.

## Robots and pilots

The points are shared out: 330 for the robot's four stats (Strength, Constitution, Quickness, Sensors), 475
for the pilot's eight, who also has all the skills. Quickness is in both and the lower one counts: a slow robot
holds a quick pilot back, and a slow pilot wastes a quick robot. Sensors and Observation do the same for sight. So a skill's three stats say how much of it is the
machine and how much the pilot. Any pilot can take any robot.

What it showed, with six pilots changing seats (commit `6f4a84e`): at level 1 a pilot is worth its weapon. In a
robot whose weapon it never learnt, its attack falls from about 50 to near 0. So the pilots wait: one test pilot
sits in every robot until the robots are balanced.

Ours, not the book's: the split, Sensors, the second Quickness, Empathy's bonus on every skill, criticals wounding the pilot, and ejecting. Presence
still has only Stun Removal: leading the units around it needs a map.

## Balancing the robots

One against one with the same pilot, heavy armor lost: Titan won 15% of its fights and Bastion 42%, the other
four 53% to 65%. Heavy armor is easy to hit and takes Quickness away, and gave too little back. What changed, all of it ours
rather than the book's:

| | Before | Now |
|---|---|---|
| Heavy armor: one more hit every | 7 | 12 |
| Heavy armor: criticals from | 108 | 117 |
| Guns fired in medium or heavy armor | −10 | no loss |
| Cannon, rifle: hits × | 1.4, 1.1 | 2.5, 1.8 |
| Saber, axe: hits × | 1, 1.15 | 0.95, 0.9 |

Now each wins 46% to 54%, and no pair is past 62%. That is with a pilot quick enough for any of
them: with a slow one, the light robots win a third of their fights and the heavy ones two thirds. A gun has no use for its range here: on a map these numbers will need another look.

## On the map

Fights left half of each robot's development points, and several stats, with nothing to do. The map uses
them: nine skills give vision, warnings, moves, climbing, gliding, hiding, finding, collecting and signaling
(`skills.js`, with all of Rolemaster's skills and what each could do). Only the lab works them out: the
game still has every unit at its own vision and moves.

A robot's first rank matters most, as it lifts the −15 for having none: 2 points buy 18 on the total.

## Dropped: Rings, after Legend of the Five Rings

Tried and dropped on 2026-12-21, for Rolemaster's skills. Its code and its rules in full are in the history,
at commit `acb456a`; its results stay in the table below.

## Ours, the game's

The seven stats of the game, 14 points (`game.js`), read from its code (`hitDamage`, `POINTS`), so this
system changes when the game does. No dice, no parts, and a round's damage lands at once, so
two robots always fight the same fight. Heavy armor wins there. Range, move and vision do nothing without a map.

## Which of Rolemaster's critical tables suits robots

Counted on the 95 results of each table in `rolemasterCore` (`data/tactical-v1.json`), by searching
the descriptions for words for body parts, so the first column is approximate:

| Table | Names a body part | Depends on worn equipment | Bleeds | Stuns | Kills |
|-----------|---:|---:|---:|---:|---:|
| Slash     | 78 |  5 | 38 | 47 | 15 |
| Puncture  | 78 | 20 | 39 | 47 | 15 |
| Unbalance | 77 |  9 |  0 | 50 |  3 |
| Krush     | 76 | 13 |  0 | 45 | 14 |
| Cold      | 68 | 13 | 23 | 47 | 10 |
| Heat      | 62 | 16 | 49 | 40 |  8 |

Slash carries over best: it names a part most often, rarely asks what armor covers it, and its
bleeding is a leak. Krush is the best second, being the one that feels most different: no leaks.
Puncture leans most on worn armor pieces. All of them favour the torso (32 to 44 results) and
almost never name the hands or the eyes, so our tables spread the wounds more evenly.

## How they play

AI against AI, on 2026-12-21: 1000 fights, three against three. The page keeps these for every version
(`web/data/lab-history.json`); `node web/tools/lab-history.mjs "what changed"` adds the next.

| | Percentile, by hand | Percentile, by the book | Robots and pilots | Rings, by hand | Rings, by the book | Ours |
|---|---:|---:|---:|---:|---:|---:|
| Rounds | 7.1 | 10.8 | 10.5 | 8.3 | 9.0 | 3.0 |
| Attacks that hit | 89% | 62% | 64% | 73% | 56% | 100% |
| Parts destroyed in a fight | 2.3 | 1.0 | 1.0 | 7.7 | 5.9 | none |
| Robots without their main weapon at the end, of 6 | 1.0 | 0.5 | 0.5 | 4.4 | 3.7 | none |
| Lost to a reactor breach | 11% | 3% | 3% | 0% | 0% | 0% |
| Won by Blue | 52% | 57% | 47% | 57% | 49% | 100% |

"By hand" is the first version, whose stats were set by hand. These numbers follow from our builds and
our AI as much as from the systems.

One against one, 1000 fights of every two robots: 7.2 rounds, 52% of attacks hit, 14% of the robots lost had their pilot
knocked out, 3% went in a breach.
