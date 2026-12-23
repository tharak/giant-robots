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
| Agility (ag) | Part of every weapon skill, and of running, climbing, gliding and hiding | 62 | 81 | 83 | 1.5 | 83 | 20% |
| Constitution (co) | Most of Body Development, the hull, and part of running | 61 | 81 | 83 | 1.5 | 82 | 20% |
| Memory (me) | Part of Signaling and Foraging | 62 | 82 | 83 | 1.5 | 83 | 21% |
| Reasoning (re) | Part of a cannon, of Observation, of Locate Hidden and of Signaling | 62 | 82 | 82 | 1.4 | 83 | 20% |
| Self discipline (sd) | Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging | 63 | 82 | 82 | 1.6 | 83 | 20% |
| Empathy (em) | The bond with the robot: its bonus counts on every skill | 62 | 81 | 83 | 1.5 | 83 | 22% |
| Intuition (in) | Part of a cannon, of noticing, finding and hiding, and of foraging | 62 | 82 | 83 | 1.4 | 83 | 19% |
| Presence (pr) | Part of Stun Removal | 62 | 81 | 83 | 1.5 | 83 | 19% |
| Quickness (qu) | Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away | 62 | 82 | 83 | 1.5 | 83 | 19% |
| Strength (st) | Most of a melee weapon, and part of running | 63 | 82 | 82 | 1.5 | 84 | 20% |

## Skills in use

The skills the game reads. Every pilot has them all. The pilot's total is its three stats' bonuses, its ranks (as many
as its level, twice as many in what it favours and the weapon it knows best), its bond with the robot (Empathy's bonus)
and +5 if it favours the skill. The robot adds what its parts, attachments and sets give, and what it wears takes off its
burden (up to 10 all in medium, 20 all in heavy, less the Chain or Plate total, down to half) from athletics and hiding.

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 | With the robot, level 1 |
|---|---|---|---:|---:|---:|---:|
| Its own weapon | Weapon | The one it brings and knows best: the one it fights with | 36 | 83 | 114 | 40 |
| Saber | Weapon • 1-H Edged | Attack with a saber: most of its OB | 33 | 65 | 92 |  |
| Axe | Weapon • 1-H Edged | Attack with an axe: most of its OB | 33 | 66 | 92 |  |
| Lance | Weapon • Pole Arms | Attack with a lance: most of its OB | 32 | 65 | 92 |  |
| Hammer | Weapon • 2-Handed | Attack with a hammer: most of its OB | 33 | 65 | 93 |  |
| Rifle | Weapon • Missile | Attack with a rifle: most of its OB | 33 | 65 | 92 |  |
| Cannon | Weapon • Missile Artillery | Attack with a cannon: most of its OB | 33 | 65 | 93 |  |
| Drones | Weapon • Missile Artillery | Attack with a drones: most of its OB | 32 | 62 | 90 |  |
| Gun | Weapon • Missile | Attack with a gun: most of its OB | 32 | 63 | 89 |  |
| Knife | Weapon • 1-H Edged | Attack with a knife: most of its OB | 32 | 62 | 89 |  |
| Body Development | Body Development | Its hull | 39 | 72 | 100 |  |
| Stun Removal | Self Control | Shakes off turns of stun | 12 | 42 | 69 |  |
| Swashbuckling | Combat Maneuvers | Dodging: half of it is defence (DB), the less the heavier the armor | 22 | 52 | 79 |  |
| Chain | Armor • Medium | Takes the burden of medium armor off its maneuvers, down to half | 22 | 52 | 78 | 22 |
| Plate | Armor • Heavy | Takes the burden of heavy armor off its maneuvers, down to half | 22 | 52 | 78 | 22 |
| Jumping | Athletic • Brawn | Leaps over open space, on a roll: the better of it and Flying/Gliding counts | 12 | 42 | 68 | 11 |
| Weight-lifting | Athletic • Brawn | Ramming: what a robot with no weapon attacks with | 12 | 42 | 68 | 17 |
| Distance Running | Athletic • Endurance | Moves: hexes it walks in a round | 12 | 42 | 68 | 10 |
| Scaling | Athletic • Endurance | Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts | 12 | 42 | 68 | 10 |
| Sprinting | Athletic • Endurance | Runs 2 hexes further, on a roll | 12 | 42 | 68 | 10 |
| Swimming | Athletic • Endurance | Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both | 12 | 42 | 68 | 9 |
| Acrobatics | Athletic • Gymnastics | Springs back up when a critical knocks it down: a roll past 100 | 12 | 42 | 69 | 17 |
| Climbing | Athletic • Gymnastics | Climbs onto asteroids and mountains, on a roll, and hides there | 12 | 42 | 69 | 12 |
| Diving | Athletic • Gymnastics | Dives clear: adds to the pilot's roll to eject when the robot is out | 12 | 42 | 68 | 16 |
| Flying/Gliding | Athletic • Gymnastics | Glides over open space and water, on a roll | 12 | 42 | 68 | 11 |
| Tumbling | Athletic • Gymnastics | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 12 | 42 | 69 | 17 |
| Locate Hidden | Awareness • Searching | Finds the hidden robot its Observation only senses, on a roll past 100 | 12 | 42 | 69 | 17 |
| Observation | Awareness • Searching | Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there | 12 | 43 | 68 | 17 |
| Signaling | Communications | A relay it carries sends energy a hex further a step | 12 | 42 | 68 | 14 |
| Metal-crafts | Crafts | Its repair arm gives more of the hull back a round | 12 | 42 | 68 | 13 |
| Foraging | Outdoor • Environmental | Collects minerals from hexes further off | 12 | 42 | 68 | 12 |
| Survival | Outdoor • Environmental | Uses 1 energy a round less a step | 12 | 43 | 68 | 12 |
| Hiding | Subterfuge • Stealth | Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage | 12 | 42 | 69 | 7 |
| Stalking | Subterfuge • Stealth | Goes through a forest as over open land, and hides in it | 12 | 42 | 69 | 12 |

## Every skill

All of Rolemaster's skills, with what each does here: **used** is in use; **could** is an idea, not
in the game; **none** has no use yet. The average is a level 1 pilot's total, as the skills in use count it.

| Skill | Category | Use | What it does | Pilot, level 1 |
|---|---|---|---|---:|
| Plate | Armor • Heavy | used | Takes the burden of heavy armor off its maneuvers, down to half | 22 |
| Chain | Armor • Medium | used | Takes the burden of medium armor off its maneuvers, down to half | 22 |
| Jumping | Athletic • Brawn | used | Leaps over open space, on a roll: the better of it and Flying/Gliding counts | 16 |
| Weight-lifting | Athletic • Brawn | used | Ramming: what a robot with no weapon attacks with | 17 |
| Distance Running | Athletic • Endurance | used | Moves: hexes it walks in a round | 15 |
| Scaling | Athletic • Endurance | used | Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts | 15 |
| Sprinting | Athletic • Endurance | used | Runs 2 hexes further, on a roll | 15 |
| Swimming | Athletic • Endurance | used | Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both | 14 |
| Acrobatics | Athletic • Gymnastics | used | Springs back up when a critical knocks it down: a roll past 100 | 17 |
| Climbing | Athletic • Gymnastics | used | Climbs onto asteroids and mountains, on a roll, and hides there | 17 |
| Diving | Athletic • Gymnastics | used | Dives clear: adds to the pilot's roll to eject when the robot is out | 16 |
| Flying/Gliding | Athletic • Gymnastics | used | Glides over open space and water, on a roll | 16 |
| Tumbling | Athletic • Gymnastics | used | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 17 |
| Locate Hidden | Awareness • Searching | used | Finds the hidden robot its Observation only senses, on a roll past 100 | 17 |
| Observation | Awareness • Searching | used | Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there | 17 |
| Body Development | Body Development | used | Its hull | 39 |
| Swashbuckling | Combat Maneuvers | used | Dodging: half of it is defence (DB), the less the heavier the armor | 22 |
| Signaling | Communications | used | A relay it carries sends energy a hex further a step | 14 |
| Metal-crafts | Crafts | used | Its repair arm gives more of the hull back a round | 13 |
| Foraging | Outdoor • Environmental | used | Collects minerals from hexes further off | 12 |
| Survival | Outdoor • Environmental | used | Uses 1 energy a round less a step | 12 |
| Stun Removal | Self Control | used | Shakes off turns of stun | 12 |
| Hiding | Subterfuge • Stealth | used | Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage | 12 |
| Stalking | Subterfuge • Stealth | used | Goes through a forest as over open land, and hides in it | 12 |
| One skill for each weapon | Weapon • 1-H Edged | used | Sabers, axes and knives | see above |
| One skill for each weapon | Weapon • 2-Handed | used | Hammers | see above |
| One skill for each weapon | Weapon • Missile | used | Rifles and small guns | see above |
| One skill for each weapon | Weapon • Missile Artillery | used | Cannons and drones | see above |
| One skill for each weapon | Weapon • Pole Arms | used | Lances | see above |
| Rigid Leather | Armor • Light | could | Light armor slows no one here, so nothing | 21 |
| Soft Leather | Armor • Light | could | Light armor slows no one here, so nothing | 21 |
| Alertness | Awareness • Perceptions | could | Notices one that moves while it hides | 7 |
| Sense Ambush | Awareness • Perceptions | could | A robot that strikes it from hiding gets no bonus for surprise | 7 |
| Detect Traps | Awareness • Searching | could | Sees traps, if the game gets them | 15 |
| Reading Tracks | Awareness • Searching | could | Shows which units crossed a hex last round | 15 |
| Surveillance | Awareness • Searching | could | Notices better the longer it stands still | 15 |
| Tracking | Awareness • Searching | could | Keeps a hidden robot it noticed in sight for a round more | 15 |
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
| Frenzy | Self Control | could | Attacks better and cannot parry | 12 |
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
| Athletic Games (Brawn) | Athletic • Brawn | none |  | 15 |
| Athletic Games (Endurance) | Athletic • Endurance | none |  | 13 |
| Rowing | Athletic • Endurance | none |  | 13 |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none |  | 15 |
| Contortions | Athletic • Gymnastics | none |  | 15 |
| Juggling | Athletic • Gymnastics | none |  | 15 |
| Lie Perception | Awareness • Searching | none |  | 15 |
| Poison Perception | Awareness • Searching | none |  | 15 |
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
| Meditation | Self Control | none |  | 12 |
| Mnemonics | Self Control | none |  | 12 |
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
| One skill for each weapon | Weapon • 1-H Concussion | none |  | see above |
| One skill for each weapon | Weapon • Thrown | none |  | see above |

## Robots

- **Set of the chest, which names the robot, level 1:** Leo 9%, Virgo 9%, Scorpio 9%, Capricorn 9%, Aquarius 9%, Libra 9%, Gemini 9%, Sagittarius 8%, Aries 8%, Cancer 8%, Taurus 7%, Pisces 7%.
- **Armour of the chest:** light 35%, medium 33%, heavy 32%.
- **Main weapon:** cannon 27%, hammer 18%, lance 18%, rifle 15%, axe 10%, saber 6%, drones 5%, gun 1%.
- **Shield, or second weapon:** nothing 55%, saber 12%, shield 11%, hammer 7%, gun 5%, knife 5%, axe 2%, rifle 1%, lance 1%, drones 1%, cannon 0%.
- **Core:** light 56%, heavy 24%, medium 20%.

### Parts

A robot's body parts are items: each gives a bonus to every skill of what it helps, rolled from the table (`combat/hangar.js`).

| Part | Helps | Bonus, level 1 | Bonus, level 5 | Bonus, level 10 | Has one, level 1 |
|---|---|---:|---:|---:|---:|
| Head | Awareness • Searching | +4.1 | +4.3 | +4.1 | 100% |
| Chest | Body Development | +4.9 | +4.5 | +4.7 | 100% |
| Waist | Athletic • Gymnastics | +3.9 | +3.9 | +4.3 | 100% |
| Right arm | Athletic • Brawn, half of it | +3.9 | +3.8 | +3.9 | 100% |
| Left arm | Athletic • Brawn, half of it | +3.7 | +3.5 | +3.3 | 100% |
| Right leg | Athletic • Endurance, half of it | +2.2 | +2.3 | +2.4 | 100% |
| Left leg | Athletic • Endurance, half of it | +1.9 | +1.6 | +1.6 | 100% |

Robots with a bonus from a set (three items of it, or all eight): 98% at level 1, 98% at level 5, 98% at level 10.

### Attachments

Fixed on a part of the body that has a mount of their size: head light, right arm medium, left arm medium, chest medium, waist medium, right leg medium, left leg medium, back heavy.

| Attachment | Size | Helps | Has one, level 1 |
|---|---|---|---:|
| Saber | medium | Saber | 22% |
| Axe | heavy | Axe | 12% |
| Lance | heavy | Lance | 19% |
| Hammer | medium | Hammer | 27% |
| Rifle | heavy | Rifle | 17% |
| Cannon | heavy | Cannon | 27% |
| Gun | light | Gun | 8% |
| Drones | heavy | Drones | 6% |
| Knife | light | Knife | 8% |
| Shield | medium | Swashbuckling | 11% |
| Sensor | light | Observation, Locate Hidden | 10% |
| Horn | light | Weight-lifting | 9% |
| Antenna | light | Signaling | 9% |
| Relay | medium | Signaling | 12% |
| Repair arm | medium | Metal-crafts | 33% |
| Camouflage | heavy | Hiding | 2% |
| Propulsor | medium | Distance Running, Sprinting | 11% |
| Grapple | medium | Climbing, Scaling | 11% |
| Gyro | medium | Acrobatics, Tumbling | 11% |
| Jetpack | heavy | Flying/Gliding, Jumping | 2% |
| Plating | heavy | Body Development | 3% |
| Cargo pack | heavy | Foraging, Survival | 2% |

### What they come to

| Figure | Level 1 | Level 5 | Level 10 |
|---|---:|---:|---:|
| OB (attack) | 40 | 86 | 116 |
| DB (defence) | 13 | 32 | 45 |
| Hull | 45 | 77 | 105 |
| What it wears takes off Quickness | 9.7 | 9.5 | 9.6 |
| What it wears takes off maneuvers | 4.9 | 4.7 | 4.8 |
| Energy it uses a round | 6.9 | 4.9 | 4.0 |
| Energy its core stores | 21.5 | 21.5 | 21.5 |
| Moves | 3.23 | 4.99 | 5.79 |
| Finds one that hides, a round | 14% | 54% | 84% |
| Hides, where it can, a round | 37% | 67% | 91% |
| Can hide in forest | 26% | 100% | 100% |
| Can hide in nebula | 23% | 100% | 100% |
| Can hide in water | 23% | 100% | 100% |
| Can hide in asteroids | 49% | 100% | 100% |
| Can hide in mountains | 49% | 100% | 100% |
| Can hide anywhere | 2% | 2% | 2% |
| Rounds a full core lasts | 3.24 | 4.63 | 5.88 |
| Zone (collects), in hexes | 1.28 | 3.06 | 3.97 |
| A climb or a scaling above land comes off | 44% | 75% | 94% |
| A swim comes off | 44% | 74% | 94% |
| A leap over open space comes off | 45% | 75% | 94% |
| A sprint comes off | 40% | 70% | 92% |
| Swims through a nebula, of the heavy ones | 12% | 100% | 100% |
| A relay it carries sends energy, in hexes | 5.43 | 7.06 | 7.95 |
| Its repair arm gives of a hull a round | 21% | 30% | 35% |

Moves, robot by robot: level 1, 2: 5%, 3: 68%, 4: 25%, 5: 1%; level 5, 4: 9%, 5: 83%, 6: 8%; level 10, 5: 24%, 6: 73%, 7: 3%. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with a move or none.

