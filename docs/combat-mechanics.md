# The robots' and pilots' stats, skills and combat, after Rolemaster

What `web/stat-lab.html` plays, as the code has it on 2026-12-21 (`web/js/lab/percentile.js`, and
`skills.js` for the map). For where the rules come from, what is ours and how the fights turn out, see
[stat-systems.md](stat-systems.md). None of it is in the game yet.

## Robots and pilots

A robot is the body, a pilot the mind, the hands and the skills. **For now the same test pilot sits in every
robot**, trained the same with whatever weapons it holds, so that only the robots differ.

| | Robot | Pilot |
|---|---|---|
| Stats | Strength, Constitution, Quickness, Sensors: 330 points | The seven others and Quickness: 475 points |
| Also has | Hull, armor, weapons, parts | Ranks in skills, bought with development points |
| Their bond | | Empathy's bonus counts on every skill |
| Hurt | Part by part | By every critical its robot takes: A 1, B 2, C 3, D 4, E 5 wounds. Each is −2 on every skill |
| Out | Hull at 0, torso destroyed or a breach | At 6 + Self discipline's bonus in wounds, it is knocked out, and the robot stops with it |
| When the robot is lost | | Ejects: d100 + 3 × Agility's bonus − 3 a wound − 40 in a breach. 50 is safe, 20 hurt, under it lost |

Rolemaster's 660 points are shared out between the two, with more for Sensors, which is ours, and for the
second Quickness.

## What limits what

Where both have a part, the weaker one holds the other back.

| | The robot has | The pilot has | What counts |
|---|---|---|---|
| Reaction: DB, turn order, climbing, gliding | Quickness: how fast it answers | Quickness: how fast they order | The lower of the two |
| Detection | Sensors: how far it detects | Observation: how far they read the sensors | It sees for sure to the lower of the two |
| Warnings, between what is read and what is detected | A warning lights up | Alertness: an open-ended d100 + the skill past 50 notices it | Rolled each round, on the map |

| Sensors, bonus | under 0 | 0 to +2 | +3 to +5 | +6 and up | sensor destroyed |
|---|---|---|---|---|---|
| Detects to, in hexes | 2 | 3 | 4 | 5 | 1 |

What the pilot's Quickness costs each robot, in fights won over 1000 of each pair, with the same pilot in both:

| Pilot | Atlas | Lancer | Bastion | Cinder | Titan | Vector |
|---|---|---|---|---|---|---|
| Quick and alert: Quickness 92 | 54% | 50% | 50% | 52% | 46% | 49% |
| Slow: Quickness 40 | 66% | 33% | 68% | 31% | 65% | 36% |

## How skills add up

A skill adds its three stats, whoever has them:

| Total | Stats | From |
|---|---|---|
| Melee weapon | St Ag St | the robot twice, the pilot once |
| Hull | Co SD Co | the robot twice, the pilot once |
| Distance Running | Co Ag St | the robot twice, the pilot once |
| Defence and turn order | Qu | the lower of the two |
| Rifle | Ag St Ag | the pilot twice, the robot once |
| Climbing, Flying/Gliding | Ag Qu Ag | the pilot twice, the lower Quickness once |
| Cannon, Observation, Locate Hidden, Hiding, Foraging, Signaling, Alertness, Stun Removal | | the pilot alone |

## The fight and the parts

One robot against another, no map: each can always reach the other, and acts once a round. A fight still going
after round 40 is a draw.

**Parts** go from intact through scratched, damaged and critical to destroyed. A blow at a part already
destroyed goes to the torso. Short of destroyed, a part's condition costs nothing. A destroyed arm takes its hand with it, a leg its foot.

| Part destroyed | What it costs the robot | In a fight | On the map |
|---|---|---|---|
| Right arm or hand | Its main weapon: it uses the left hand's, or rams | that weapon's OB | |
| Left arm or hand | Its shield or spare weapon | −20 DB for a shield | |
| Sensor | Aim and sight: 1 step | −15 OB | It detects to 1 hex; −15 Locate Hidden |
| Head | Aim and sight: 2 steps more | −30 OB | −30 Observation, Alertness and Locate Hidden |
| A foot | Dodging and moving: 1 step | −8 DB | −8 running, climbing and gliding |
| A leg (with its foot) | 2 steps | −16 DB | −16 to the same |
| Waist | 2 steps, 4 at most in all | −16 DB | −16 to the same |
| Torso | The robot | out of the fight | out |

| Weapon | Critical | Skill category | Hits × |
|---|---|---|---|
| Saber | slash | 1-H Edged | 0.95 |
| Axe | slash | 1-H Edged | 0.9 |
| Lance | puncture | Pole Arms | 1 |
| Hammer | crush | 2-Handed | 1.3 |
| Rifle (gun) | puncture | Missile | 1.8 |
| Cannon (gun) | crush | Missile Artillery | 2.5 |
| Knife | slash | 1-H Edged | 0.7 |
| Ramming | crush | Striking | 0.6 |

## Stats

| Stat | In a fight | On the map | Development points |
|---|---|---|---|
| Strength | Melee weapons (twice), the rifle | Distance Running | |
| Agility | The rifle (twice), melee weapons, the cannon | Climbing and Flying/Gliding (twice), Distance Running, Hiding | yes |
| Quickness | Defence: 3 × its bonus; turn order | Climbing, Flying/Gliding | |
| Sensors | Nothing | How far the robot detects | |
| Constitution | Hull (twice) | Distance Running | |
| Self discipline | Stun Removal (twice), hull, wounds the pilot stands | Observation, Locate Hidden, Hiding, Foraging | yes |
| Reasoning | The cannon | Observation, Locate Hidden, Signaling | yes |
| Intuition | The cannon | Observation, Locate Hidden, Hiding, Foraging | |
| Memory | Nothing | Signaling, Foraging | yes |
| Empathy | Its bonus counts on every skill | The same, and once more in Signaling | |
| Presence | Stun Removal | Nothing | |

Strength, Constitution and Sensors are the robot's, Quickness is in both, the rest are the pilot's.

| Stat value | 31–69 | 70 | 75 | 80 | 85 | 90 | 92 | 94 | 96 | 98 | 100 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bonus | 0 | +1 | +2 | +3 | +4 | +5 | +6 | +7 | +8 | +9 | +10 |
| Points it costs | itself | 70 | 75 | 80 | 85 | 90 | 94 | 106 | 126 | 154 | 190 |

Under 31 the bonus is negative: −1 at 26–30, −2 at 21–25, −3 at 20, the least allowed.

## Skills

**Development points** = the average of the pilot's Agility, Memory, Reasoning and Self discipline (the book
adds Constitution, which is the robot's here). A category or a skill gains 2 ranks at most.

| Skill | Total | Cost of the 1st and 2nd rank | Used for |
|---|---|---|---|
| Weapon | three stat bonuses + 20 + category ranks + skill ranks | 1, 5 in the first category learnt, 2, 5 in the second (for each) | OB |
| Ramming | Strength twice + Agility − 30 | not trained | OB with no weapon |
| Stun Removal | Self discipline twice + Presence + category ranks + skill ranks | 2, 6 (for each) | Shaking off stun |
| Body Development | Constitution twice + Self discipline + 10 + 24 | none: its 4 ranks come with the robot | Hull |

Category ranks give 2 each and skill ranks 3 each; none at all is −15. A pilot starts with 1 rank in its
first weapon and in that weapon's category. A category's ranks serve all its weapons: one trained with an axe
knows something of a saber.

## An attack, step by step

1. **Roll** an open-ended d100: on 96–100 roll again and add, on 1–5 roll again and take away; either goes on while the new roll is 96 or more.
2. **Total** = roll + OB − DB.
   - OB = weapon skill − lasting penalties − lost sensor or head − 2 for each wound of the pilot − what it parries with.
   - DB = 3 × Quickness bonus less what the armor eats + 20 for a shield + parry − lost legs, feet or waist − 25 if knocked down.
3. **Hits**: under the armor's first number, a miss. Else (1 + points past it ÷ the armor's step) × the weapon's hits, off the hull. A total past 175 counts as 175.
4. **Critical**: past the armor's critical number, A; each 12 more is one letter worse, up to E.
5. **Critical roll**: a plain d100 on the weapon type's table, in the letter's column.

| Target's armor | First hit at | One more hit every | Slash critical from | Puncture from | Crush from | Taken off its Quickness (3 × bonus) |
|---|---|---|---|---|---|---|
| Light | 78 | 6 | 91 | 96 | 100 | 0 |
| Medium | 68 | 6 | 101 | 99 | 101 | 10 |
| Heavy | 58 | 12 | 123 | 119 | 111 | 20 |

## What the effects of a critical do

| Effect | What happens | What works with it or against it |
|---|---|---|
| +n hits | Off the hull at once | Constitution |
| Wounds | Steps of the part's colour, 4 destroy it | They add up from critical to critical |
| Any critical | Wounds the pilot too: 1 for an A to 5 for an E | Self discipline |
| Stunned n turns | Loses those turns; no Quickness, parry or shield meanwhile | Stun Removal: each lost turn, d100 + skill past 100 takes off one more |
| Must defend n turns | Full parry (+50 DB) in place of its turn | Comes after any stun |
| −n | Off its OB for the rest of the fight; they add up | Nothing |
| Leaks n a round | n hits at the end of every round; they add up | Nothing |
| Knocked down | −25 DB until its next turn that is not lost to stun | So stun keeps it down |
| Reactor breach | Out of the fight, at once or in n rounds | Nothing |

**Parrying**: 20 or 40 moves from OB to DB until its next turn. Full parry gives +50 DB and no attack.

## The robots

With the test pilot (Agility 75, Self discipline 70, Reasoning 70, Intuition 70, Memory 34, Presence 31, Empathy 31, Quickness 92) in each. That
Quickness is so high to hold no robot back.

| Robot | St | Co | Qu | Sensors | Weapons, armor | OB | DB | Hull | Wins |
|---|---|---|---|---|---|---|---|---|---|
| Atlas | 92 | 85 | 80 | 71 | saber and shield, medium | +49 | 20 | 43 | 54% |
| Lancer | 90 | 75 | 92 | 71 | lance and knife, light | +47 | 18 | 39 | 50% |
| Bastion | 94 | 94 | 31 | 87 | hammer, heavy | +51 | 0 | 49 | 50% |
| Cinder | 92 | 70 | 92 | 72 | axe and knife, light | +49 | 18 | 37 | 52% |
| Titan | 70 | 94 | 60 | 92 | cannon, heavy | +39 | 0 | 49 | 46% |
| Vector | 75 | 85 | 90 | 80 | rifle and knife, light | +41 | 15 | 43 | 49% |

How often the robot of the row beats the one of the column, over 1000 fights of each pair:

| | Atlas | Lancer | Bastion | Cinder | Titan | Vector |
|---|---|---|---|---|---|---|
| Atlas |  | 58% | 44% | 60% | 47% | 59% |
| Lancer | 42% |  | 53% | 44% | 57% | 54% |
| Bastion | 56% | 47% |  | 52% | 49% | 44% |
| Cinder | 40% | 56% | 48% |  | 53% | 61% |
| Titan | 53% | 43% | 51% | 47% |  | 38% |
| Vector | 41% | 46% | 56% | 39% | 62% |  |

Six pilots of their own (Mara, Juno, Oskar, Kestrel, Ines, Wren) wait in `robots.js` until the robots are settled.

## Critical tables

### Crush

| d100 | Part | A | B | C | D | E |
|---|---|---|---|---|---|---|
| 1–10 | Torso | nothing | +1 hits | +2 hits | +3 hits | +4 hits |
| 11–20 | Left arm | +2 hits | +3 hits | 1 wound, +4 hits | 1 wound, +5 hits | 1 wound, +6 hits, must defend 1 turn |
| 21–30 | Right leg | +2 hits, must defend 1 turn | 1 wound, +3 hits | 1 wound, +4 hits, knocked down | 1 wound, +5 hits, knocked down | 2 wounds, +6 hits, knocked down, −10 |
| 31–40 | Waist | +3 hits | 1 wound, +4 hits | 1 wound, +5 hits, must defend 1 turn | 1 wound, +6 hits, −10 | 2 wounds, +8 hits, −10 |
| 41–50 | Right arm | 1 wound, +3 hits | 1 wound, +4 hits, −5 | 1 wound, +5 hits, must defend 1 turn | 2 wounds, +6 hits, −10 | 2 wounds, +8 hits, stunned 1 turn, −10 |
| 51–60 | Torso | 1 wound, +4 hits | 1 wound, +5 hits, must defend 1 turn | 1 wound, +6 hits, stunned 1 turn | 1 wound, +8 hits, stunned 1 turn, −10 | 2 wounds, +10 hits, stunned 1 turn, −15 |
| 61–65 | Left foot | 1 wound, +3 hits | 1 wound, +4 hits, knocked down | 2 wounds, +5 hits, knocked down | 2 wounds, +6 hits, knocked down, −10 | 3 wounds, +8 hits, stunned 1 turn, knocked down |
| 66 | Head | 2 wounds, +5 hits, stunned 2 turns | 2 wounds, +6 hits, stunned 2 turns | 3 wounds, +8 hits, stunned 3 turns | destroyed, +10 hits, stunned 3 turns | destroyed, +10 hits, reactor breach |
| 67–75 | Left leg | 1 wound, +5 hits, knocked down | 2 wounds, +6 hits, knocked down | 2 wounds, +7 hits, knocked down, −15 | 3 wounds, +8 hits, knocked down, −20 | destroyed, +10 hits, stunned 1 turn, knocked down, −25 |
| 76–85 | Head | 1 wound, +5 hits, stunned 1 turn | 1 wound, +6 hits, stunned 1 turn, −10 | 2 wounds, +8 hits, stunned 2 turns | 2 wounds, +9 hits, stunned 2 turns, −15 | 3 wounds, +10 hits, stunned 3 turns, −20 |
| 86–95 | Right hand | 2 wounds, +6 hits | 2 wounds, +7 hits, −10 | 3 wounds, +8 hits, stunned 1 turn | destroyed, +9 hits, stunned 1 turn | destroyed, +12 hits, stunned 2 turns, −20 |
| 96–100 | Torso | 2 wounds, +10 hits, stunned 2 turns | 2 wounds, +12 hits, stunned 3 turns, −20 | 3 wounds, +15 hits, stunned 3 turns, −25 | 3 wounds, +15 hits, reactor breach in 3 rounds | destroyed, +20 hits, reactor breach |

### Slash

| d100 | Part | A | B | C | D | E |
|---|---|---|---|---|---|---|
| 1–10 | Torso | nothing | +1 hits | +2 hits | +3 hits | +4 hits |
| 11–20 | Left hand | +1 hits | +2 hits | 1 wound, +3 hits | 1 wound, +3 hits, must defend 1 turn | 2 wounds, +4 hits |
| 21–30 | Left arm | +2 hits | 1 wound, +2 hits | 1 wound, +3 hits, leaks 1 a round | 2 wounds, +3 hits, leaks 1 a round | 2 wounds, +4 hits, stunned 1 turn, leaks 2 a round |
| 31–40 | Right leg | +2 hits | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 1 a round | 2 wounds, +4 hits, leaks 2 a round | 2 wounds, +5 hits, knocked down, −10, leaks 2 a round |
| 41–50 | Torso | 1 wound, +2 hits | 1 wound, +3 hits, leaks 1 a round | 1 wound, +4 hits, leaks 2 a round | 1 wound, +5 hits, must defend 1 turn, leaks 2 a round | 2 wounds, +6 hits, −10, leaks 3 a round |
| 51–60 | Right arm | 1 wound, +2 hits | 1 wound, +3 hits, −5, leaks 1 a round | 2 wounds, +4 hits, −10, leaks 1 a round | 2 wounds, +5 hits, −10, leaks 2 a round | 3 wounds, +6 hits, stunned 1 turn, leaks 3 a round |
| 61–65 | Sensor | 1 wound, +1 hits | 2 wounds, +2 hits | 2 wounds, +2 hits, must defend 1 turn | 3 wounds, +3 hits | destroyed, +4 hits, stunned 1 turn |
| 66 | Head | 2 wounds, +4 hits, stunned 1 turn | 3 wounds, +5 hits, stunned 2 turns | 3 wounds, +6 hits, stunned 2 turns, leaks 2 a round | destroyed, +8 hits, stunned 3 turns | destroyed, +10 hits, reactor breach |
| 67–75 | Waist | 1 wound, +3 hits, leaks 2 a round | 1 wound, +4 hits, −5, leaks 2 a round | 2 wounds, +5 hits, leaks 3 a round | 2 wounds, +6 hits, −15, leaks 3 a round | 3 wounds, +8 hits, knocked down, −20, leaks 4 a round |
| 76–85 | Right hand | 2 wounds, +4 hits | 2 wounds, +5 hits, −10 | 3 wounds, +5 hits, must defend 1 turn | destroyed, +6 hits | destroyed, +8 hits, stunned 1 turn, −15 |
| 86–95 | Left leg | 2 wounds, +5 hits, knocked down, leaks 2 a round | 2 wounds, +6 hits, knocked down, leaks 3 a round | 3 wounds, +7 hits, knocked down, −15, leaks 3 a round | destroyed, +8 hits, knocked down, leaks 4 a round | destroyed, +10 hits, stunned 2 turns, knocked down, −25, leaks 5 a round |
| 96–100 | Right arm | 3 wounds, +6 hits, stunned 1 turn, leaks 3 a round | destroyed, +8 hits, stunned 2 turns, leaks 3 a round | destroyed, +9 hits, stunned 2 turns, leaks 5 a round | destroyed, +10 hits, stunned 3 turns, leaks 6 a round | destroyed, +15 hits, reactor breach |

### Puncture

| d100 | Part | A | B | C | D | E |
|---|---|---|---|---|---|---|
| 1–10 | Torso | nothing | +1 hits | +1 hits | +2 hits | +3 hits |
| 11–20 | Right foot | +1 hits | 1 wound, +1 hits | 1 wound, +2 hits | 1 wound, +3 hits, must defend 1 turn | 2 wounds, +3 hits, knocked down |
| 21–30 | Waist | +1 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −10, leaks 2 a round |
| 31–40 | Left arm | 1 wound, +1 hits | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 2 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −10, leaks 3 a round |
| 41–50 | Torso | +2 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, must defend 1 turn, leaks 2 a round | 1 wound, +4 hits, leaks 3 a round | 2 wounds, +5 hits, stunned 1 turn, leaks 3 a round |
| 51–60 | Right leg | 1 wound, +2 hits | 1 wound, +2 hits, must defend 1 turn, leaks 1 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, knocked down, leaks 2 a round | 3 wounds, +5 hits, knocked down, −10, leaks 3 a round |
| 61–65 | Sensor | 2 wounds, +1 hits | 2 wounds, +2 hits | 3 wounds, +2 hits | destroyed, +3 hits | destroyed, +4 hits, stunned 2 turns |
| 66 | Torso | 2 wounds, +4 hits, stunned 2 turns | 2 wounds, +5 hits, stunned 3 turns, leaks 3 a round | 3 wounds, +6 hits, stunned 3 turns, −25 | 3 wounds, +8 hits, reactor breach in 3 rounds | destroyed, +10 hits, reactor breach |
| 67–75 | Right arm | 1 wound, +2 hits, leaks 2 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −15, leaks 2 a round | 3 wounds, +5 hits, −15, leaks 3 a round | destroyed, +6 hits, stunned 1 turn, leaks 3 a round |
| 76–85 | Left leg | 1 wound, +3 hits, knocked down, leaks 2 a round | 2 wounds, +3 hits, leaks 3 a round | 2 wounds, +4 hits, −15, leaks 3 a round | 3 wounds, +5 hits, knocked down, leaks 4 a round | destroyed, +6 hits, stunned 1 turn, knocked down, leaks 4 a round |
| 86–95 | Head | 2 wounds, +4 hits, stunned 1 turn | 2 wounds, +5 hits, stunned 2 turns | 3 wounds, +6 hits, stunned 2 turns, −15 | destroyed, +7 hits, stunned 3 turns | destroyed, +9 hits, stunned 3 turns, reactor breach in 6 rounds |
| 96–100 | Torso | 2 wounds, +6 hits, stunned 1 turn, leaks 4 a round | 2 wounds, +7 hits, stunned 2 turns, leaks 5 a round | 3 wounds, +8 hits, leaks 6 a round, reactor breach in 6 rounds | 3 wounds, +10 hits, reactor breach in 3 rounds | destroyed, +12 hits, reactor breach |

# On the map

Nine skills say what a robot could do on the game's map. Eight give fixed numbers, not rolls: a player
has to know what a robot sees and reaches while planning, and orders all play out at once. Alertness is the
one rolled, each round when the game works out what everyone sees.

**Total** = three stat bonuses + 2 a category rank + 3 a skill rank (−15 for none of either) − armor (medium 10,
heavy 20, off running, climbing, gliding and hiding) − lost parts − 2 for each wound of the pilot + Empathy's bonus. Ranks from adolescence count (table T-1.6).

| Skill | Under 0 | 0 to 14 | 15 to 29 | 30 and up | The game today |
|---|---|---|---|---|---|
| Observation: reads the sensors to, in hexes | 2 | 3 | 4 | 5 | 3 for most |
| Distance Running: moves | 1 | 2 | 3 | 4 | 2 |
| Climbing: onto above-land hexes | no | 2 moves a hex | 1 move | 1 move | only with Jetpack |
| Flying/Gliding: across below-land hexes | no | 2 moves a hex | 1 move | 1 move | only with Jetpack |
| Hiding: in shadow, enemy vision is short by | 0 | 0 | 1 | 2 | none |
| Locate Hidden: undoes that much hiding | 0 | 0 | 1 | 2 | none |
| Foraging: collects minerals this many hexes away | 0 | 0 | 1 | 2 | only with Collector |
| Signaling: takes orders when cut off | no | no | yes | yes | only with Relay |

The steps, and what each is worth, are ours: Rolemaster rolls these skills against a difficulty.

With the test pilot, who has one rank of each and of three of the categories:

| | Distance Running | Climbing | Flying/Gliding | Alertness | Locate Hidden | Observation | Signaling | Foraging | Hiding |
|---|---|---|---|---|---|---|---|---|---|
| Atlas | +9 | +4 | +4 | +5 | +10 | +10 | +6 | +9 | +2 |
| Lancer | +16 | +17 | +17 | +5 | +10 | +10 | +6 | +9 | +12 |
| Bastion | +3 | −9 | −9 | +5 | +10 | +10 | +6 | +9 | −8 |
| Cinder | +16 | +17 | +17 | +5 | +10 | +10 | +6 | +9 | +12 |
| Titan | −3 | −9 | −9 | +5 | +10 | +10 | +6 | +9 | −8 |
| Vector | +15 | +16 | +16 | +5 | +10 | +10 | +6 | +9 | +12 |

| | Detects | Reads | Sees for sure | Notices a warning | Moves | Above land | Below land | Hides | Finds | Collects | Signals |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlas | 3 | 3 | 3 | none to notice | 2 | 2 a hex | 2 a hex | no | no | no | no |
| Lancer | 3 | 3 | 3 | none to notice | 3 | 1 a hex | 1 a hex | no | no | no | no |
| Bastion | 4 | 3 | 3 | 55%, to 4 | 2 | no | no | no | no | no | no |
| Cinder | 3 | 3 | 3 | none to notice | 3 | 1 a hex | 1 a hex | no | no | no | no |
| Titan | 5 | 3 | 3 | 55%, to 5 | 1 | no | no | no | no | no | no |
| Vector | 4 | 3 | 3 | 55%, to 4 | 3 | 1 a hex | 1 a hex | no | no | no | no |

# Every Rolemaster skill

All 168, by category (tables T-2.5 and T-2.8): 9 worked out on the map, 8 used in fights, 69 that could work and 82 with no use. A skill that stands for several
in the book (a weapon, a language, a lore) is one here. The cost is a Fighter's, for each rank in a level. A plain
description is only an idea: no code does it.

| Category | Stats | Cost | Skill | What it does |
|---|---|---|---|---|
| Armor • Light | Ag/St/Ag | 1, 1, 1 | Soft Leather | Light armor slows no one here, so nothing |
|  |  |  | Rigid Leather | Light armor slows no one here, so nothing |
| Armor • Medium | St/Ag/St | 2, 2, 2 | Chain | Takes less off its moves and defence for medium armor |
| Armor • Heavy | St/Ag/St | 2, 2, 2 | Plate | Takes less off its moves and defence for heavy armor |
| Artistic • Active | Pr/Em/Ag | 2, 5 | Acting, Dancing, Mimery, Mimicry, Play Instrument, Poetic Improvisation, Singing, Tale Telling, Ventriloquism | No use |
| Artistic • Passive | Em/In/Pr | 2, 5 | Music, Painting, Poetry, Sculpting | No use |
| Athletic • Brawn | St/Co/Ag | 2, 5 | Jumping | Crosses one hex below land in a leap |
|  |  |  | Weight-lifting | Carries minerals home, or a damaged ally |
|  |  |  | Athletic Games (Brawn) | No use |
| Athletic • Endurance | Co/Ag/St | 2, 6 | Distance Running | **On the map.** Moves: hexes it walks in a round |
|  |  |  | Scaling | Attacks from below at no loss, if height ever counts |
|  |  |  | Sprinting | One long move, then a round without one |
|  |  |  | Swimming | Nothing now: below land is empty space, so Flying/Gliding does it |
|  |  |  | Athletic Games (Endurance), Rowing | No use |
| Athletic • Gymnastics | Ag/Qu/Ag | 2, 5 | Acrobatics | Walks on past a unit it meets (as the perk Charge, with no kill) |
|  |  |  | Climbing | **On the map.** Walks onto above-land hexes |
|  |  |  | Diving | Steps to a free hex when killed (the perk Evasive) |
|  |  |  | Flying/Gliding | **On the map.** Crosses below-land hexes |
|  |  |  | Tumbling | Steps back when it is stopped (the perk Retreat) |
|  |  |  | Athletic Games (Gymnastics), Contortions, Juggling | No use |
| Awareness • Perceptions | In/Sd/In | 2, 9 | Alertness | **On the map.** Notices a warning of its robot's sensors, past what it reads |
|  |  |  | Sense Ambush | The perks Sneak attack and Ambush do not work on it |
| Awareness • Searching | In/Re/Sd | 2, 5 | Detect Traps | Sees traps, if the game gets them |
|  |  |  | Locate Hidden | **On the map.** Sees robots that hide, from further |
|  |  |  | Observation | **On the map.** Vision: how far the pilot reads its robot's sensors |
|  |  |  | Reading Tracks | Shows which units crossed a hex last round |
|  |  |  | Surveillance | Sees better the longer it stands still |
|  |  |  | Tracking | Keeps a unit it has seen in sight for a round more |
|  |  |  | Lie Perception, Poison Perception | No use |
| Awareness • Senses | In/Sd/In | 2, 6 | Direction Sense | Moves at no loss in a nebula or out of sight |
|  |  |  | Sense Awareness | Sees over higher ground (the perk Sensor array) |
|  |  |  | Situational Awareness | In a fight, two attackers get no advantage on it |
|  |  |  | Time Sense | No use |
| Body Development | Co/Sd/Co | 2, 5 | Body Development | **In fights.** Its hull |
| Combat Maneuvers | Ag/Qu/Sd | 3, 9 | Quickdraw | Acts earlier in the first round |
|  |  |  | Swashbuckling | Defends better in light armor |
|  |  |  | Two-weapon Combat | Attacks with both hands |
|  |  |  | Mounted Combat | No use |
| Communications | Re/Me/Em | 3, 3, 3 | Lip Reading | Shows an enemy order nearby |
|  |  |  | Signaling | **On the map.** Takes orders when cut off from its side |
|  |  |  | Language (spoken), Language (written) | No use |
| Crafts | Ag/Me/Sd | 4, 10 | Metal-crafts | Repairs a part between fights |
|  |  |  | Stone-crafts | Cheaper towers |
|  |  |  | Cooking, Leather-crafts, Rope Mastery, Wood-crafts, Other craft | No use |
| Directed Spells | Ag/Sd/Ag | 20 | Directed attack | No use |
| Influence | Pr/Em/In | 2, 7 | Bribery | Turns a rebel for minerals |
|  |  |  | Diplomacy | Its kills cost less regard (the perk Discreet) |
|  |  |  | Duping | Shows enemies a false order |
|  |  |  | Leadership | Units beside it do not rebel (the perk Loyal, shared) |
|  |  |  | Trading | Sells minerals or stats for more |
|  |  |  | Interrogation, Public Speaking, Seduction | No use |
| Lore • General | Me/Re/Me | 1, 3 | Fauna Lore | Knows where a bunny will flee |
|  |  |  | Race Lore | Shows a rival robot's stats and skills |
|  |  |  | Region Lore | Starts knowing the ground around its ship |
|  |  |  | Flora Lore, Heraldry, History, Philosophy, Religion | No use |
| Lore • Magical | Me/Re/Me | 6 | Artifact Lore | Gets more from a derelict mothership |
|  |  |  | Undead Lore | Fights zombies better |
|  |  |  | Spell Lore | No use |
| Lore • Obscure | Me/Re/Me | 3, 7 | Demon/Devil Lore, Dragon Lore, Faerie Lore, Xeno-Lores | No use |
| Lore • Technical | Me/Re/Me | 2, 6 | Metal Lore | Sees what minerals a hex holds in the shadow |
|  |  |  | Stone Lore | Sees what minerals a hex holds in the shadow |
|  |  |  | Herb Lore, Lock Lore, Poison Lore, Trading Lore | No use |
| Martial Arts • Striking | St/Ag/St | 3, 5 | Boxing | **In fights.** Ramming, once both weapons are lost (no robot has trained it) |
|  |  |  | Tackling | Knocks down in place of a wound |
| Outdoor • Animal | Em/Ag/Em | 1, 4 | Animal Handling, Animal Training, Driving, Riding | No use |
| Outdoor • Environmental | Sd/In/Me | 2, 5 | Caving | Moves at no loss in a nebula |
|  |  |  | Foraging | **On the map.** Collects minerals from hexes further off |
|  |  |  | Hunting | Bunnies and other pests do not get away |
|  |  |  | Star-gazing | Sees further from above-land hexes |
|  |  |  | Survival | Costs no upkeep away from its provinces |
|  |  |  | Weather Watching | No use |
| Power Awareness | Em/In/Pr | 8 | Attunement, Read Runes | No use |
| Power Point Development | Realm | 20 | Power Point Development | No use |
| Science/Analytic • Basic | Re/Me/Re | 3, 6 | Research | Learns ranks faster |
|  |  |  | Basic Math | No use |
| Science/Analytic • Specialized | Re/Me/Re | 12 | Advanced Math, Alchemy, Anthropology, Other specialized science | No use |
| Self Control | Sd/Pr/Sd | 2, 6 | Frenzy | Attacks better and cannot parry |
|  |  |  | Stun Removal | **In fights.** Shakes off turns of stun |
|  |  |  | Meditation, Mnemonics | No use |
| Spells • Own Realm Closed Lists | Realm | 40 | Spell list | No use |
| Spells • Own Realm Open Lists | Realm | 25 | Spell list | No use |
| Spells • Own Realm Own Base Lists | Realm | not for a Fighter | Spell list | No use |
| Subterfuge • Attack | Ag/Sd/In | 6, 10 | Ambush | Strikes harder from hiding, or picks the part it hits |
|  |  |  | Silent Attack | Its shots land first (the perk Sneak attack) |
| Subterfuge • Mechanics | In/Ag/Re | 3, 8 | Camouflage | Hides out of the shadow too, while it stands still |
|  |  |  | Disarming Traps | Takes a trap away, if the game gets them |
|  |  |  | Disguise | Looks like a rival's robot from far |
|  |  |  | Setting Traps | Leaves a trap on a hex, if the game gets them |
|  |  |  | Picking Locks, Using/Removing Poison | No use |
| Subterfuge • Stealth | Ag/Sd/In | 2, 5 | Hiding | **On the map.** In shadow, enemies see it only from nearer |
|  |  |  | Picking Pockets | Takes minerals from the hex beside it |
|  |  |  | Stalking | Keeps hidden in a round it moved |
|  |  |  | Trickery | No use |
| Technical/Trade • General | Re/Me/Sd | 3, 7 | First Aid | Stops a leak on an ally beside it |
|  |  |  | Mapping | Hexes it has seen stay known |
|  |  |  | Operating Equipment | A tower fires better with it inside |
|  |  |  | Orienteering | Plans a walk over two rounds |
|  |  |  | Sailing | Moves at no loss through space, as a ship |
|  |  |  | Begging, Gambling, Tactical Games, Using Prepared Herbs | No use |
| Technical/Trade • Professional | Re/Me/In | 8 | Diagnostics | Shows the state of an enemy's parts |
|  |  |  | Engineering | Builds a tower where it stands |
|  |  |  | Mechanition | Restores a derelict mothership sooner |
|  |  |  | Mining | Its hex makes one more mineral (the perk Prospector) |
|  |  |  | Second Aid | Repairs a destroyed part |
| Technical/Trade • Vocational | Me/In/Re | 5, 12 | Administration | Its province pays less upkeep (the perk Frugal, shared) |
|  |  |  | Evaluate Armor | Shows an enemy's weakest armor |
|  |  |  | Evaluate Weapon | Shows an enemy's attack |
|  |  |  | Navigation | Jumps to another province of its side |
|  |  |  | Tactics | Its side acts earlier in the round |
|  |  |  | Appraisal, Evaluate Metal, Evaluate Stone, Boat Pilot | No use |
| Urban | In/Pr/Re | 2, 4 | Scrounging | Gets the minerals of what it helped kill (the perk Salvager) |
|  |  |  | Contacting, Mingling, Streetwise | No use |
| Weapon • 1-H Concussion | St/Ag/St | 1, 5 | One skill for each weapon | No use |
| Weapon • 1-H Edged | St/Ag/St | 2, 5 | One skill for each weapon | **In fights.** Sabers, axes and knives |
| Weapon • 2-Handed | St/Ag/St | 2, 7 | One skill for each weapon | **In fights.** Hammers |
| Weapon • Missile | Ag/St/Ag | 2, 7 | One skill for each weapon | **In fights.** Rifles |
| Weapon • Missile Artillery | In/Ag/Re | 2, 7 | One skill for each weapon | **In fights.** Cannons |
| Weapon • Pole Arms | St/Ag/St | 5 | One skill for each weapon | **In fights.** Lances |
| Weapon • Thrown | Ag/St/Ag | 5 | One skill for each weapon | No use |
