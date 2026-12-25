# Pilots and robots: stats, skills and their averages

Written by `web/tools/averages.mjs` from the code as it is: 1200 random robots and pilots at each level. Level 1
are the battles' pools (`sim/roster.js armyPool`); levels 5 and 10 are rolled as the hangar rolls them
(`combat/hangar.js rollRobot`), every level up with its stat gain rolls. Every robot is whole and every pilot unhurt.
For what each figure means and the rules behind it, see [combat-mechanics.md](combat-mechanics.md).

## Stats

Ten stats, all the pilot's: the robot has none. A stat's bonus (−10 to +10, and +2 for a stat the pilot favours) is what
counts in skills. The potential is as high as the stat can grow.

| Stat | What it does | Level 1 | Level 5 | Level 10 | Bonus, level 1 | Potential | Favoured |
|---|---|---:|---:|---:|---:|---:|---:|
| Agility (ag) | Part of every weapon skill, and of running, climbing, gliding and hiding | 62 | 82 | 83 | 1.5 | 83 | 21% |
| Constitution (co) | Most of Body Development, the hull, and part of running | 62 | 82 | 83 | 1.4 | 83 | 21% |
| Memory (me) | Part of Signaling and Foraging | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Reasoning (re) | Part of Observation, of Locate Hidden and of Signaling | 63 | 81 | 83 | 1.5 | 84 | 20% |
| Self discipline (sd) | Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging | 61 | 82 | 83 | 1.4 | 83 | 19% |
| Empathy (em) | The bond with the robot: its bonus counts on every skill | 62 | 82 | 83 | 1.4 | 83 | 20% |
| Intuition (in) | Part of every weapon skill, of noticing, finding and hiding, and of foraging | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Presence (pr) | Part of Stun Removal | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Quickness (qu) | Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away | 62 | 81 | 83 | 1.4 | 83 | 21% |
| Strength (st) | Part of every weapon skill, and of running | 62 | 82 | 83 | 1.5 | 84 | 21% |

## Skills in use

The skills the game reads. Every pilot has them all. The pilot's total is its three stats' bonuses, its ranks (as many
as its level, twice as many in what it favours), its bond with the robot (Empathy's bonus)
and +5 if it favours the skill. The robot adds what its parts, attachments and sets give, and what it wears takes off its
burden (up to 10 all in medium, 20 all in heavy, less the Chain or Plate total, down to half) from athletics and hiding.

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 | With the robot, level 1 |
|---|---|---|---:|---:|---:|---:|
| Any weapon | Weapons | Attack (OB) with it: every pilot favours weapons, and is as good with each | 51 | 100 | 131 | 56 |
| Body Development | Body Development | Its hull | 39 | 72 | 101 |  |
| Stun Removal | Self Control | Shakes off turns of stun | 12 | 43 | 69 |  |
| Swashbuckling | Combat Maneuvers | Dodging: half of it is defence (DB), the less the heavier the armor | 22 | 52 | 79 |  |
| Chain | Armor • Medium | Takes the burden of medium armor off its maneuvers, down to half | 22 | 53 | 79 | 22 |
| Plate | Armor • Heavy | Takes the burden of heavy armor off its maneuvers, down to half | 22 | 53 | 79 | 22 |
| Jumping | Athletic • Brawn | Leaps over open space, on a roll: the better of it and Flying/Gliding counts | 12 | 43 | 69 | 14 |
| Weight-lifting | Athletic • Brawn | Ramming: what a robot with no weapon attacks with | 12 | 43 | 69 | 17 |
| Distance Running | Athletic • Endurance | Moves: hexes it walks in a round | 12 | 43 | 68 | 14 |
| Scaling | Athletic • Endurance | Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts | 12 | 43 | 68 | 14 |
| Sprinting | Athletic • Endurance | Runs 2 hexes further, on a roll | 12 | 43 | 69 | 14 |
| Swimming | Athletic • Endurance | Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both | 12 | 43 | 69 | 13 |
| Acrobatics | Athletic • Gymnastics | Springs back up when a critical knocks it down: a roll past 100 | 12 | 43 | 69 | 17 |
| Climbing | Athletic • Gymnastics | Climbs onto asteroids and mountains, on a roll, and hides there | 12 | 42 | 69 | 15 |
| Diving | Athletic • Gymnastics | Dives clear: adds to the pilot's roll to eject when the robot is out | 12 | 42 | 69 | 17 |
| Flying/Gliding | Athletic • Gymnastics | Glides over open space and water, on a roll | 12 | 43 | 69 | 14 |
| Tumbling | Athletic • Gymnastics | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 12 | 42 | 69 | 17 |
| Locate Hidden | Awareness • Searching | Finds the hidden robot its Observation only senses, on a roll past 100 | 12 | 43 | 69 | 18 |
| Observation | Awareness • Searching | Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there | 12 | 43 | 69 | 18 |
| Signaling | Communications | A relay it carries sends energy a hex further a step | 12 | 42 | 69 | 14 |
| Metal-crafts | Crafts | Its repair arm gives more of the hull back a round | 12 | 42 | 69 | 13 |
| Foraging | Outdoor • Environmental | Collects minerals from hexes further off | 12 | 43 | 69 | 12 |
| Survival | Outdoor • Environmental | Uses 1 energy a round less a step | 12 | 42 | 69 | 12 |
| Hiding | Subterfuge • Stealth | Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage | 12 | 43 | 69 | 10 |
| Stalking | Subterfuge • Stealth | Goes through a forest as over open land, and hides in it | 12 | 43 | 70 | 12 |

## Every skill

All of Rolemaster's skills, with what each does here: **used** is in use; **could** is an idea, not
in the game; **none** has no use yet. The average is a level 1 pilot's total, as the skills in use count it.

| Skill | Category | Use | What it does | Pilot, level 1 |
|---|---|---|---|---:|
| Plate | Armor • Heavy | used | Takes the burden of heavy armor off its maneuvers, down to half | 22 |
| Chain | Armor • Medium | used | Takes the burden of medium armor off its maneuvers, down to half | 22 |
| Jumping | Athletic • Brawn | used | Leaps over open space, on a roll: the better of it and Flying/Gliding counts | 17 |
| Weight-lifting | Athletic • Brawn | used | Ramming: what a robot with no weapon attacks with | 17 |
| Distance Running | Athletic • Endurance | used | Moves: hexes it walks in a round | 16 |
| Scaling | Athletic • Endurance | used | Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts | 16 |
| Sprinting | Athletic • Endurance | used | Runs 2 hexes further, on a roll | 16 |
| Swimming | Athletic • Endurance | used | Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both | 15 |
| Acrobatics | Athletic • Gymnastics | used | Springs back up when a critical knocks it down: a roll past 100 | 17 |
| Climbing | Athletic • Gymnastics | used | Climbs onto asteroids and mountains, on a roll, and hides there | 18 |
| Diving | Athletic • Gymnastics | used | Dives clear: adds to the pilot's roll to eject when the robot is out | 17 |
| Flying/Gliding | Athletic • Gymnastics | used | Glides over open space and water, on a roll | 17 |
| Tumbling | Athletic • Gymnastics | used | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 17 |
| Locate Hidden | Awareness • Searching | used | Finds the hidden robot its Observation only senses, on a roll past 100 | 18 |
| Observation | Awareness • Searching | used | Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there | 18 |
| Body Development | Body Development | used | Its hull | 39 |
| Swashbuckling | Combat Maneuvers | used | Dodging: half of it is defence (DB), the less the heavier the armor | 22 |
| Signaling | Communications | used | A relay it carries sends energy a hex further a step | 14 |
| Metal-crafts | Crafts | used | Its repair arm gives more of the hull back a round | 13 |
| Foraging | Outdoor • Environmental | used | Collects minerals from hexes further off | 12 |
| Survival | Outdoor • Environmental | used | Uses 1 energy a round less a step | 12 |
| Stun Removal | Self Control | used | Shakes off turns of stun | 12 |
| Hiding | Subterfuge • Stealth | used | Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage | 12 |
| Stalking | Subterfuge • Stealth | used | Goes through a forest as over open land, and hides in it | 12 |
| One skill for each weapon | Weapons | used | Attack (OB) with it | see above |
| Rigid Leather | Armor • Light | could | Light armor slows no one here, so nothing | 21 |
| Soft Leather | Armor • Light | could | Light armor slows no one here, so nothing | 21 |
| Alertness | Awareness • Perceptions | could | Notices one that moves while it hides | 7 |
| Sense Ambush | Awareness • Perceptions | could | A robot that strikes it from hiding gets no bonus for surprise | 7 |
| Detect Traps | Awareness • Searching | could | Sees traps, if the game gets them | 16 |
| Reading Tracks | Awareness • Searching | could | Shows which units crossed a hex last round | 16 |
| Surveillance | Awareness • Searching | could | Notices better the longer it stands still | 16 |
| Tracking | Awareness • Searching | could | Keeps a hidden robot it noticed in sight for a round more | 16 |
| Sense Awareness | Awareness • Senses | could | Notices over higher ground | 11 |
| Situational Awareness | Awareness • Senses | could | Two attackers get no advantage on it | 11 |
| Quickdraw | Combat Maneuvers | could | Acts earlier in the first round | 21 |
| Two-weapon Combat | Combat Maneuvers | could | Attacks with both hands | 21 |
| Lip Reading | Communications | could | Shows an enemy order nearby | 11 |
| Stone-crafts | Crafts | could | Cheaper towers | 11 |
| Bribery | Influence | could | Turns a scavenger for minerals | 11 |
| Diplomacy | Influence | could | Its kills cost less regard | 11 |
| Duping | Influence | could | Shows enemies a false order | 11 |
| Leadership | Influence | could | Robots beside it fight better | 11 |
| Trading | Influence | could | Sells minerals or stats for more | 11 |
| Race Lore | Lore • General | could | Shows a rival robot's stats and skills | 11 |
| Undead Lore | Lore • Magical | could | Fights the parasites better | 11 |
| Tackling | Martial Arts • Striking | could | Knocks down in place of a wound | 11 |
| Star-gazing | Outdoor • Environmental | could | Notices from further on above-land hexes | 11 |
| Research | Science/Analytic • Basic | could | Learns ranks faster | 11 |
| Frenzy | Self Control | could | Attacks better and cannot parry | 11 |
| Ambush | Subterfuge • Attack | could | Strikes harder from hiding, or picks the part it hits | 11 |
| Silent Attack | Subterfuge • Attack | could | Its shots land first | 11 |
| Camouflage | Subterfuge • Mechanics | could | Hides better while it stands still | 11 |
| Disarming Traps | Subterfuge • Mechanics | could | Takes a trap away, if the game gets them | 11 |
| Disguise | Subterfuge • Mechanics | could | Looks like a rival's robot from far | 11 |
| Setting Traps | Subterfuge • Mechanics | could | Leaves a trap on a hex, if the game gets them | 11 |
| Picking Pockets | Subterfuge • Stealth | could | Takes minerals from the hex beside it | 11 |
| First Aid | Technical/Trade • General | could | Stops a leak on an ally beside it | 11 |
| Operating Equipment | Technical/Trade • General | could | A tower fires better with it inside | 11 |
| Orienteering | Technical/Trade • General | could | Plans a walk over two rounds | 11 |
| Sailing | Technical/Trade • General | could | Moves at no loss through space, as a ship | 11 |
| Diagnostics | Technical/Trade • Professional | could | Shows the state of an enemy's parts | 11 |
| Engineering | Technical/Trade • Professional | could | Builds a tower where it stands | 11 |
| Mining | Technical/Trade • Professional | could | Its hex makes one more mineral | 11 |
| Second Aid | Technical/Trade • Professional | could | Repairs a destroyed part | 11 |
| Administration | Technical/Trade • Vocational | could | Its province makes more energy of a mineral | 11 |
| Evaluate Armor | Technical/Trade • Vocational | could | Shows an enemy's weakest armor | 11 |
| Evaluate Weapon | Technical/Trade • Vocational | could | Shows an enemy's attack | 11 |
| Navigation | Technical/Trade • Vocational | could | Runs further inside its own province | 11 |
| Tactics | Technical/Trade • Vocational | could | Its side acts earlier in the round | 11 |
| Scrounging | Urban | could | Gets the minerals of what it helped kill | 11 |
| Acting | Artistic • Active | none |  | 11 |
| Dancing | Artistic • Active | none |  | 11 |
| Mimery | Artistic • Active | none |  | 11 |
| Mimicry | Artistic • Active | none |  | 11 |
| Play Instrument | Artistic • Active | none |  | 11 |
| Poetic Improvisation | Artistic • Active | none |  | 11 |
| Singing | Artistic • Active | none |  | 11 |
| Tale Telling | Artistic • Active | none |  | 11 |
| Ventriloquism | Artistic • Active | none |  | 11 |
| Music | Artistic • Passive | none |  | 11 |
| Painting | Artistic • Passive | none |  | 11 |
| Poetry | Artistic • Passive | none |  | 11 |
| Sculpting | Artistic • Passive | none |  | 11 |
| Athletic Games (Brawn) | Athletic • Brawn | none |  | 16 |
| Athletic Games (Endurance) | Athletic • Endurance | none |  | 15 |
| Rowing | Athletic • Endurance | none |  | 15 |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none |  | 16 |
| Contortions | Athletic • Gymnastics | none |  | 16 |
| Juggling | Athletic • Gymnastics | none |  | 16 |
| Lie Perception | Awareness • Searching | none |  | 16 |
| Poison Perception | Awareness • Searching | none |  | 16 |
| Direction Sense | Awareness • Senses | none |  | 11 |
| Time Sense | Awareness • Senses | none |  | 11 |
| Mounted Combat | Combat Maneuvers | none |  | 21 |
| Language (spoken) | Communications | none |  | 11 |
| Language (written) | Communications | none |  | 11 |
| Cooking | Crafts | none |  | 11 |
| Leather-crafts | Crafts | none |  | 11 |
| Other craft | Crafts | none |  | 11 |
| Rope Mastery | Crafts | none |  | 11 |
| Wood-crafts | Crafts | none |  | 11 |
| Directed attack | Directed Spells | none |  | 11 |
| Interrogation | Influence | none |  | 11 |
| Public Speaking | Influence | none |  | 11 |
| Seduction | Influence | none |  | 11 |
| Fauna Lore | Lore • General | none |  | 11 |
| Flora Lore | Lore • General | none |  | 11 |
| Heraldry | Lore • General | none |  | 11 |
| History | Lore • General | none |  | 11 |
| Philosophy | Lore • General | none |  | 11 |
| Region Lore | Lore • General | none |  | 11 |
| Religion | Lore • General | none |  | 11 |
| Artifact Lore | Lore • Magical | none |  | 11 |
| Spell Lore | Lore • Magical | none |  | 11 |
| Demon/Devil Lore | Lore • Obscure | none |  | 11 |
| Dragon Lore | Lore • Obscure | none |  | 11 |
| Faerie Lore | Lore • Obscure | none |  | 11 |
| Xeno-Lores | Lore • Obscure | none |  | 11 |
| Herb Lore | Lore • Technical | none |  | 11 |
| Lock Lore | Lore • Technical | none |  | 11 |
| Metal Lore | Lore • Technical | none |  | 11 |
| Poison Lore | Lore • Technical | none |  | 11 |
| Stone Lore | Lore • Technical | none |  | 11 |
| Trading Lore | Lore • Technical | none |  | 11 |
| Boxing | Martial Arts • Striking | none |  | 11 |
| Animal Handling | Outdoor • Animal | none |  | 11 |
| Animal Training | Outdoor • Animal | none |  | 11 |
| Driving | Outdoor • Animal | none |  | 11 |
| Riding | Outdoor • Animal | none |  | 11 |
| Caving | Outdoor • Environmental | none |  | 11 |
| Hunting | Outdoor • Environmental | none |  | 11 |
| Weather Watching | Outdoor • Environmental | none |  | 11 |
| Attunement | Power Awareness | none |  | 11 |
| Read Runes | Power Awareness | none |  | 11 |
| Power Point Development | Power Point Development | none |  | NaN |
| Basic Math | Science/Analytic • Basic | none |  | 11 |
| Advanced Math | Science/Analytic • Specialized | none |  | 11 |
| Alchemy | Science/Analytic • Specialized | none |  | 11 |
| Anthropology | Science/Analytic • Specialized | none |  | 11 |
| Other specialized science | Science/Analytic • Specialized | none |  | 11 |
| Meditation | Self Control | none |  | 11 |
| Mnemonics | Self Control | none |  | 11 |
| Spell list | Spells • Own Realm Closed Lists | none |  | NaN |
| Spell list | Spells • Own Realm Open Lists | none |  | NaN |
| Spell list | Spells • Own Realm Own Base Lists | none |  | NaN |
| Picking Locks | Subterfuge • Mechanics | none |  | 11 |
| Using/Removing Poison | Subterfuge • Mechanics | none |  | 11 |
| Trickery | Subterfuge • Stealth | none |  | 11 |
| Begging | Technical/Trade • General | none |  | 11 |
| Gambling | Technical/Trade • General | none |  | 11 |
| Mapping | Technical/Trade • General | none |  | 11 |
| Tactical Games | Technical/Trade • General | none |  | 11 |
| Using Prepared Herbs | Technical/Trade • General | none |  | 11 |
| Mechanition | Technical/Trade • Professional | none |  | 11 |
| Appraisal | Technical/Trade • Vocational | none |  | 11 |
| Boat Pilot | Technical/Trade • Vocational | none |  | 11 |
| Evaluate Metal | Technical/Trade • Vocational | none |  | 11 |
| Evaluate Stone | Technical/Trade • Vocational | none |  | 11 |
| Contacting | Urban | none |  | 11 |
| Mingling | Urban | none |  | 11 |
| Streetwise | Urban | none |  | 11 |

## Robots

- **Set of the chest, which names the robot, level 1:** Sagittarius 9%, Gemini 9%, Scorpio 9%, Leo 9%, Capricorn 8%, Taurus 8%, Libra 8%, Virgo 8%, Pisces 7%, Aries 7%, Aquarius 7%, Cancer 7%, Frame 4%.
- **Armour of the chest:** light 63%, medium 20%, heavy 17%.
- **Main weapon:** cannon 27%, lance 21%, hammer 20%, rifle 16%, drones 7%, axe 6%, saber 3%, gun 1%, knife 0%.
- **Shield, or second weapon:** nothing 45%, saber 20%, shield 11%, knife 9%, gun 7%, hammer 5%, axe 2%, rifle 1%, lance 1%, drones 1%.
- **Core:** light 50%, heavy 28%, medium 23%.

### Parts

A robot's body parts are items: each gives a bonus to every skill of what it helps, rolled from the table (`combat/hangar.js`).

| Part | Helps | Bonus, level 1 | Bonus, level 5 | Bonus, level 10 | Has one, level 1 |
|---|---|---:|---:|---:|---:|
| Head | Awareness • Searching | +5.0 | +4.5 | +4.3 | 52% |
| Chest | Body Development | +5.5 | +4.8 | +4.7 | 58% |
| Waist | Athletic • Gymnastics | +4.8 | +4.2 | +4.3 | 50% |
| Right arm | Athletic • Brawn, half of it | +4.6 | +4.2 | +4.5 | 49% |
| Left arm | Athletic • Brawn, half of it | +4.4 | +4.4 | +4.1 | 47% |
| Right leg | Athletic • Endurance, half of it | +3.4 | +3.5 | +3.6 | 37% |
| Left leg | Athletic • Endurance, half of it | +3.7 | +3.3 | +3.1 | 40% |

Robots with a bonus from a set (three items of it, or all eight): 18% at level 1, 3% at level 5, 3% at level 10.

### Attachments

Fixed on a part of the body that has a mount of their size: head light, right arm medium, left arm medium, chest medium, waist medium, right leg medium, left leg medium, back heavy.

| Attachment | Size | Helps | Has one, level 1 |
|---|---|---|---:|
| Saber | medium | Saber | 27% |
| Axe | heavy | Axe | 8% |
| Lance | heavy | Lance | 21% |
| Hammer | medium | Hammer | 26% |
| Rifle | heavy | Rifle | 17% |
| Cannon | heavy | Cannon | 27% |
| Gun | light | Gun | 9% |
| Drones | heavy | Drones | 8% |
| Knife | light | Knife | 11% |
| Shield | medium | Swashbuckling | 11% |
| Sensor | light | Observation, Locate Hidden | 9% |
| Horn | light | Weight-lifting | 10% |
| Antenna | light | Signaling | 11% |
| Relay | medium | Signaling | 11% |
| Repair arm | medium | Metal-crafts | 11% |
| Camouflage | heavy | Hiding | 4% |
| Propulsor | medium | Distance Running, Sprinting | 11% |
| Grapple | medium | Climbing, Scaling | 12% |
| Gyro | medium | Acrobatics, Tumbling | 10% |
| Jetpack | heavy | Flying/Gliding, Jumping | 4% |
| Plating | heavy | Body Development | 5% |
| Cargo pack | heavy | Foraging, Survival | 4% |

### What they come to

| Figure | Level 1 | Level 5 | Level 10 |
|---|---:|---:|---:|
| OB (attack) | 56 | 104 | 135 |
| DB (defence) | 15 | 36 | 49 |
| Hull | 45 | 77 | 106 |
| What it wears takes off Quickness | 5.2 | 4.7 | 4.7 |
| What it wears takes off maneuvers | 2.6 | 2.4 | 2.4 |
| Energy it uses a round | 7.8 | 5.9 | 4.9 |
| Energy its core stores | 27.8 | 26.6 | 26.8 |
| Moves | 3.43 | 5.09 | 5.95 |
| Finds one that hides, a round | 15% | 54% | 84% |
| Hides, where it can, a round | 39% | 70% | 93% |
| Can hide in forest | 27% | 100% | 100% |
| Can hide in nebula | 38% | 100% | 100% |
| Can hide in water | 38% | 100% | 100% |
| Can hide in asteroids | 66% | 100% | 100% |
| Can hide in mountains | 66% | 100% | 100% |
| Can hide anywhere | 4% | 2% | 2% |
| Rounds a full core lasts | 3.58 | 4.68 | 5.73 |
| Zone (collects), in hexes | 1.26 | 3.08 | 3.99 |
| A climb or a scaling above land comes off | 47% | 79% | 95% |
| A swim comes off | 47% | 78% | 95% |
| A leap over open space comes off | 47% | 79% | 95% |
| A sprint comes off | 43% | 74% | 94% |
| Swims through a nebula, of the heavy ones | 42% | 100% | 100% |
| A relay it carries sends energy, in hexes | 5.42 | 7.08 | 7.93 |
| Its repair arm gives of a hull a round | 22% | 30% | 35% |

Moves, robot by robot: level 1, 3: 59%, 4: 39%, 5: 2%; level 5, 4: 2%, 5: 87%, 6: 11%; level 10, 5: 9%, 6: 86%, 7: 5%. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with a move or none.

