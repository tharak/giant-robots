# Two stat systems for the robots

`web/stat-lab.html` tries two ways to give the robots stats, on the same six robots, three against
three, with no map. The code is in `web/js/lab/`; the game reads none of it.

## Percentile, after Rolemaster

Ten stats out of 100 (`percentile.js`). An open-ended d100 + offence − defence is read against the
target's armor and gives hits and, past a point, a critical from A to E. A second d100 on the
weapon's critical table (`criticals.js`) picks the part and what happens to it: wounds, stun, a
turn spent defending, a lasting penalty, a leak, a fall, a reactor breach. **The dice pick the part.**

The attack formula and the tables are ours, in Rolemaster's shape, not copies of the book's.

## Rings, after Legend of the Five Rings (4th edition)

Five rings, each the lower of its two traits (`rings.js`). Roll trait + skill dice, keep the trait,
tens explode, against the target's Armor TN. Damage fills Wound Ranks, each a worse penalty. An
attack strikes the torso unless it is aimed, at 5 on the TN for each Raise: a limb 1, a hand or a
foot 2, the head 3, the sensor 4. **The player picks the part.**

Ours, not L5R's: Void has no traits there, so sync and focus were added to make ten; the book leaves
what a struck part suffers to the GM, so the toughness of parts is invented; guns roll Perception;
Intelligence makes aiming cheaper. The defence stance is one simple Guard.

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

1000 fights of each, AI against AI (`measure` in `battle.js`, seeds 1 to 1000):

| | Percentile | Rings |
|---|---:|---:|
| Rounds | 7.1 | 8.3 |
| Attacks that hit | 89% | 73% |
| Parts destroyed in a fight | 2.3 | 7.7 |
| Robots without their main weapon at the end, of 6 | 1.0 | 4.4 |
| Lost to a reactor breach | 11% | 0% |
| Won by the side that lost a robot first | 22% | 27% |
| Won by Blue | 52% | 57% |

These follow from our numbers and our AI as much as from the systems. In mirrored teams, an AI that
aims beat one that only shoots the torso in 46% to 57% of fights: aiming is a choice, not an answer.
