# The two combat systems: every stat, table and rule

What `web/stat-lab.html` plays, as the code has it on 2026-12-21. For where the rules come from,
what is ours and how the fights turn out, see [stat-systems.md](stat-systems.md).

**Percentile** is after Rolemaster (`web/js/lab/percentile.js`), **Rings** after Legend of the Five
Rings (`web/js/lab/rings.js`).

## Side by side

| | Percentile | Rings |
|---|---|---|
| Building a robot | 660 stat points, then development points for skills | 40 experience for traits, Void and skills together |
| Turn order, rolled each round | 2d10 + Quickness bonus | (1 + Reflexes) dice, keep Reflexes |
| To hit | open-ended d100 + OB − DB | trait + skill dice, keep the trait, reach the TN |
| What makes a robot hard to hit | Quickness, a shield, parrying | Reflexes, armor, a shield, full defence |
| What armor does | Heavy is easy to touch and hard to hurt; it eats Quickness | Raises the TN and takes damage off each hit |
| Who picks the part hit | a second d100, on the critical table | the attacker, for 5 more on the TN per Raise |
| How a better attack hurts more | a higher total gives more hits and a worse critical | it does not: damage is its own roll |
| Health | hull: one number, no penalty as it falls | Wound Ranks: the more damage, the higher every TN |
| Ways to lose a robot | hull at 0, torso destroyed, or a reactor breach | damage past 17 × Earth |
| Spending for safety | parry 20 or 40, or full parry (+50) | full defence, no attack |
| Spending for power | none | all-out attack, void points |
| How a fight feels | most hits do little, and a few change everything | steady, and planned part by part |

## What both share

Six robots, three a side, no map: anyone can reach anyone. Each acts once a round. A fight still going
after round 40 is a draw.

**Parts** go from intact through scratched, damaged and critical to destroyed. A blow at a part already
destroyed goes to the torso. Short of destroyed, a part's condition costs the robot nothing. A destroyed arm takes its hand with it, a leg its foot.

| Part destroyed | What it costs the robot | Percentile | Rings |
|---|---|---|---|
| Right arm or hand | Its main weapon: it uses the left hand's, or rams | that weapon's OB | that weapon's skill and damage |
| Left arm or hand | Its shield or spare weapon | −20 DB for a shield | −5 TN for a shield |
| Sensor | Aim: 1 step | −15 OB | +5 to its TNs |
| Head | Aim: 2 steps more | −30 OB | +10 to its TNs |
| A foot | Dodging: 1 step | −8 DB | −4 Armor TN |
| A leg (with its foot) | Dodging: 2 steps | −16 DB | −8 Armor TN |
| Waist | Dodging: 2 steps, 4 at most in all | −16 DB | −8 Armor TN |
| Torso | The robot | out of the fight | only once it is out anyway |

| Weapon | Critical | Percentile: category, hits × | Rings: skill, damage dice |
|---|---|---|---|
| Saber | slash | 1-H Edged, 1 | Kenjutsu, 3k2 + Strength |
| Axe | slash | 1-H Edged, 1.15 | Heavy Weapons, 0k4 + Strength |
| Lance | puncture | Pole Arms, 1 | Spears, 2k2 + Strength |
| Hammer | crush | 2-Handed, 1.3 | Heavy Weapons, 3k3 + Strength |
| Rifle (gun) | puncture | Missile, 1.1 | Kyujutsu, 5k2 |
| Cannon (gun) | crush | Missile Artillery, 1.4 | Kyujutsu, 6k2 |
| Knife | slash | 1-H Edged, 0.7 | Knives, 1k1 + Strength |
| Ramming | crush | Striking, 0.6 | Jiujutsu, 0k1 + Strength |

"+ Strength" adds that many dice rolled, not kept. No more dice are kept than rolled.

# Percentile

## Stats

| Stat | Goes into |
|---|---|
| Strength | Melee weapons (twice), the rifle (once) |
| Agility | The rifle (twice), melee weapons and the cannon (once) · development points |
| Quickness | Defence: 3 × its bonus · turn order |
| Constitution | Hull (twice) · development points |
| Self discipline | Stun Removal (twice), hull (once) · development points |
| Reasoning | The cannon (once) · development points |
| Intuition | The cannon (once) |
| Presence | Stun Removal (once) |
| Memory | Development points only |
| Empathy | Nothing |

| Stat value | 31–69 | 70 | 75 | 80 | 85 | 90 | 92 | 94 | 96 | 98 | 100 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bonus | 0 | +1 | +2 | +3 | +4 | +5 | +6 | +7 | +8 | +9 | +10 |
| Points it costs | itself | 70 | 75 | 80 | 85 | 90 | 94 | 106 | 126 | 154 | 190 |

Under 31 the bonus is negative: −1 at 26–30, −2 at 21–25, −3 at 20, the least allowed.

## Skills

**Development points** = the average of Agility, Constitution, Memory, Reasoning and Self discipline.
A category or a skill gains 2 ranks at most.

| Skill | Total | Cost of the 1st and 2nd rank | Used for |
|---|---|---|---|
| Main weapon | three stat bonuses + 20 + category ranks + skill ranks | 1, 5 (for each of the two) | OB |
| Spare weapon | the same | 2, 5 (for each) | OB once the main weapon is lost |
| Ramming | Strength twice + Agility − 30 | not trained | OB with no weapon |
| Body Development | Constitution twice + Self discipline + 10 + 6 a rank | 2, 5 | Hull |
| Stun Removal | Self discipline twice + Presence + category ranks + skill ranks | 2, 6 (for each) | Shaking off stun |

Category ranks give 2 each and skill ranks 3 each; none at all is −15. Every robot starts with 1 rank in its
main weapon's category and skill, and 2 in Body Development.

## An attack, step by step

1. **Roll** an open-ended d100: on 96–100 roll again and add, on 1–5 roll again and take away; either goes on while the new roll is 96 or more.
2. **Total** = roll + OB − DB.
   - OB = weapon skill − 10 for a gun fired in medium or heavy armor − lasting penalties − lost sensor or head − what it parries with.
   - DB = 3 × Quickness bonus less what the armor eats + 20 for a shield + parry − lost legs, feet or waist − 25 if knocked down.
3. **Hits**: under the armor's first number, a miss. Else (1 + points past it ÷ the armor's step) × the weapon's hits, off the hull. A total past 175 counts as 175.
4. **Critical**: past the armor's critical number, A; each 12 more is one letter worse, up to E.
5. **Critical roll**: a plain d100 on the weapon type's table, in the letter's column.

| Target's armor | First hit at | One more hit every | Slash critical from | Puncture from | Crush from | Taken off its Quickness (3 × bonus) |
|---|---|---|---|---|---|---|
| Light | 78 | 6 | 91 | 96 | 100 | 0 |
| Medium | 68 | 6 | 101 | 99 | 101 | 10 |
| Heavy | 58 | 7 | 114 | 110 | 102 | 20 |

## What the effects of a critical do

| Effect | What happens | What works with it or against it |
|---|---|---|
| +n hits | Off the hull at once | Constitution |
| Wounds | Steps of the part's colour, 4 destroy it | They add up from critical to critical |
| Stunned n turns | Loses those turns; no Quickness, parry or shield meanwhile | Stun Removal: each lost turn, d100 + skill past 100 takes off one more |
| Must defend n turns | Full parry (+50 DB) in place of its turn | Comes after any stun |
| −n | Off its OB for the rest of the fight; they add up | Nothing |
| Leaks n a round | n hits at the end of every round; they add up | Nothing |
| Knocked down | −25 DB until its next turn that is not lost to stun | So stun keeps it down |
| Reactor breach | Out of the fight, at once or in n rounds | Nothing |

**Parrying**: 20 or 40 moves from OB to DB until its next turn. Full parry gives +50 DB and no attack.

## The robots

| Robot | Ag | Co | Me | Re | SD | Em | In | Pr | Qu | St | Weapon, armor | OB | DB | Hull | Stun Removal |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlas | 85 | 85 | 68 | 70 | 80 | 31 | 31 | 31 | 85 | 92 | saber, medium | +51 | 22 | 45 | +16 |
| Lancer | 90 | 75 | 66 | 65 | 75 | 31 | 31 | 31 | 94 | 90 | lance, light | +50 | 21 | 40 | +12 |
| Bastion | 75 | 94 | 65 | 60 | 90 | 31 | 31 | 31 | 65 | 94 | hammer, heavy | +51 | 0 | 53 | +20 |
| Cinder | 90 | 80 | 60 | 60 | 65 | 31 | 31 | 31 | 94 | 94 | axe, light | +54 | 21 | 40 | +8 |
| Titan | 92 | 94 | 31 | 90 | 90 | 31 | 90 | 31 | 45 | 52 | cannon, heavy | +41 | 0 | 53 | +20 |
| Vector | 98 | 70 | 60 | 60 | 70 | 31 | 31 | 31 | 88 | 65 | rifle, light | +53 | 12 | 37 | +10 |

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

# Rings

## Rings and traits

Every trait starts at 2; the family raises one, the school another. A ring is the lower of its two traits.

| Ring | What the ring does | Trait | What the trait does |
|---|---|---|---|
| Air | Nothing | Reflexes | Armor TN (5 a rank), gun attacks, turn order, full defence |
| | | Awareness | Nothing |
| Earth | Size of each Wound Rank; toughness of each part | Stamina | Earth, with Willpower |
| | | Willpower | Earth, with Stamina |
| Fire | Nothing | Agility | Melee attacks |
| | | Intelligence | Nothing |
| Water | Nothing (movement, on a map) | Strength | Dice of melee damage |
| | | Perception | Nothing |
| Void | The most Raises in an attack; void points for the fight | none | |

| What to buy | Cost in experience | From 2 to 3 | From 3 to 4 |
|---|---|---|---|
| A trait | 4 × the new rank | 12 | 16 |
| Void | 6 × the new rank | 18 | 24 |
| A skill | the new rank | 3 | 4 |

Nothing starts above 4. The school gives rank 1 in the main weapon's skill and in Defense.

| Skill | Rolled with | Does | At rank 3 |
|---|---|---|---|
| Kenjutsu | Agility | Sabers | One more die of damage |
| Heavy Weapons | Agility | Hammers and axes | Armor takes 2 less off |
| Spears | Agility | Lances | Armor takes 3 less off, in the first round |
| Kyujutsu | Reflexes | Guns | |
| Knives | Agility | Knives | |
| Jiujutsu | Agility | Ramming | |
| Defense | Reflexes | Full defence | |

## An attack, step by step

"7k3" is roll seven d10 and keep the best three. A 10 rolls again and adds. No more than ten are rolled: every two past ten, or a last one alone, become one more kept.

1. **Pick** the target, the part, the stance, and whether to spend a void point.
2. **Roll** (trait + skill) dice and keep the trait: Agility in melee, Reflexes with a gun.
3. **Reach the TN**, the sum of:

| Part of the TN | Amount |
|---|---|
| Base | 5 |
| Target's Reflexes | 5 × rank |
| Target's armor | light 3, medium 5, heavy 10 |
| Target's shield | 5 |
| Target guards | half a roll of Reflexes + Defense dice, keep Reflexes |
| Target attacked all-out | −10 |
| Target's lost legs, feet or waist | −4 a step |
| Aiming | 5 × the part's Raises |
| Attacker's wounds | its Wound Rank |
| Attacker's heavy armor | 5 |
| Attacker's lost sensor or head | 5 a step |

4. **Damage**: roll the weapon's dice, less the target's armor (light 1, medium 3, heavy 5).
5. **It counts twice**: in full on the robot's wounds, and in full on the part.

| Choice | Gain | Price |
|---|---|---|
| All-out attack (melee only) | +2k1 to hit | −10 Armor TN until its next turn |
| Void point | +1k1 to hit | One of its few points; they do not come back |
| Full defence | Half a Defense roll on its Armor TN | No attack |

## Aiming

| Part | Raises | TN | Destroyed by damage of |
|---|---|---|---|
| Torso | 0 | +0 | 17 × Earth, when the robot is out anyway |
| Waist, arm, leg | 1 | +5 | 7 × Earth |
| Hand, foot | 2 | +10 | 5 × Earth |
| Head | 3 | +15 | 7 × Earth |
| Sensor | 4 | +20 | 3 × Earth |

An attacker's Void is the most Raises it can make: only Vector (Void 3) can aim at a head, and no robot at
a sensor. A part turns orange at a third of its toughness and red at two thirds.

## Wound Ranks

| Rank | Holds | Up to, at Earth 2 | Up to, at Earth 3 | On its own TNs |
|---|---|---|---|---|
| Healthy | 5 × Earth | 10 | 15 | 0 |
| Nicked | 2 × Earth | 14 | 21 | +3 |
| Grazed | 2 × Earth | 18 | 27 | +5 |
| Hurt | 2 × Earth | 22 | 33 | +10 |
| Injured | 2 × Earth | 26 | 39 | +15 |
| Crippled | 2 × Earth | 30 | 45 | +20 |
| Down | 2 × Earth | 34 | 51 | It cannot act |
| Out | | more | more | Out of the fight |

## The robots

| Robot | Reflexes | Awareness | Stamina | Willpower | Agility | Intelligence | Strength | Perception | Void | Skills | Attack | Armor TN | Damage it takes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlas | 3 | 2 | 3 | 3 | 3 | 2 | 2 | 2 | 2 | Kenjutsu 4, Defense 3, Jiujutsu 1, Knives 1 | 7k3 | 30 | 51 |
| Lancer | 4 | 2 | 2 | 2 | 4 | 2 | 2 | 2 | 2 | Spears 3, Defense 2, Knives 1 | 7k4 | 28 | 34 |
| Bastion | 2 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | 2 | Heavy Weapons 4, Defense 3, Jiujutsu 1, Knives 1 | 7k3 | 25 | 51 |
| Cinder | 3 | 2 | 2 | 2 | 4 | 2 | 3 | 2 | 2 | Heavy Weapons 4, Defense 2, Knives 1 | 8k4 | 23 | 34 |
| Titan | 4 | 2 | 3 | 3 | 2 | 2 | 2 | 2 | 2 | Kyujutsu 4, Defense 2, Jiujutsu 1 | 8k4 | 35 | 51 |
| Vector | 4 | 2 | 3 | 2 | 2 | 2 | 2 | 2 | 3 | Kyujutsu 3, Defense 1, Knives 1 | 7k4 | 28 | 34 |

# The same attack in both

Atlas (saber, medium armor) attacks Cinder (axe and knife, light armor).

| | Percentile | Rings |
|---|---|---|
| Choice | Cinder, no parry | Cinder's right arm, 1 Raise |
| Chance to hit | 53% | 44% (74% at the torso) |
| Roll | 70 + 51 OB − 21 DB = 100 | 7k3 = 31, against 5 + 15 + 3 + 5 = 28 |
| Damage | 100 on light armor: 5 hits and an A slash critical | 6k2 = 18, less 1 for armor: 17 |
| Part | Critical roll 55: the right arm, 1 wound and 2 more hits | The right arm takes 17 of the 14 it can: destroyed |
| Cinder after | 33 of 40 hull, a scratched arm, fights on as before | Grazed (+5 to its TNs), its axe gone: it fights on with a knife, 5k4 for 8k4 |

# What pulls against what

| If you raise | Percentile | Rings |
|---|---|---|
| Attack | More hits and worse criticals, so more of everything | Hits more often, which pays for more Raises |
| Defence | Fewer hits, and milder ones | Fewer hits, as hard as ever |
| Toughness | Lasts longer, but a breach ignores it | Lasts longer, keeps its aim longer, and its parts hold |
| Heavier armor | Fewer criticals; no use for Quickness, worse guns | Harder to hit and to hurt; its own attacks at +5 |
| Being hurt | No worse until a critical says so | Each Wound Rank makes the next attack harder: losing feeds itself |
