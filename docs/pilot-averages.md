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
| Agility (ag) | Part of every weapon skill, and of running, climbing, gliding and hiding | 62 | 82 | 83 | 1.5 | 83 | 22% |
| Constitution (co) | Most of Body Development, the hull, and part of running | 62 | 82 | 83 | 1.4 | 83 | 19% |
| Memory (me) | Development points, and part of Signaling and Foraging | 62 | 82 | 83 | 1.4 | 83 | 18% |
| Reasoning (re) | Development points, and part of a cannon, of Observation and of Signaling | 63 | 81 | 83 | 1.6 | 83 | 21% |
| Self discipline (sd) | Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Empathy (em) | The bond with the robot: its bonus counts on every skill | 63 | 82 | 83 | 1.5 | 84 | 19% |
| Intuition (in) | Part of a cannon, of noticing, finding and hiding, and of foraging | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Presence (pr) | Part of Stun Removal | 61 | 82 | 83 | 1.4 | 83 | 21% |
| Quickness (qu) | Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away | 62 | 81 | 83 | 1.4 | 83 | 19% |
| Strength (st) | Most of a melee weapon, and part of running | 63 | 82 | 83 | 1.5 | 84 | 21% |

## Skills in use

The skills the game reads. The pilot's total is its three stats' bonuses, its ranks (−15 or −30 with none), its
bond with the robot (Empathy's bonus), +5 if it favours the skill and the core's bonus if it is for the skill's category.
The robot adds what its parts, attachments, core and sets give, and its armour takes off its burden
(medium 10, heavy 20, less the Chain or Plate total, down to half) from athletics and hiding. "Ranked" is how many
pilots have a rank in the skill or its category.

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 | With the robot, level 1 | Ranked, level 1 |
|---|---|---|---:|---:|---:|---:|---:|
| Its own weapon | Weapon | The one it brings and knows best: the one it fights with | 45 | 88 | 115 | 48 | 100% |
| Saber | Weapon • 1-H Edged | Attack with a saber: most of its OB | 11 | 34 | 44 |  | 27% |
| Axe | Weapon • 1-H Edged | Attack with an axe: most of its OB | 11 | 34 | 42 |  | 24% |
| Lance | Weapon • Pole Arms | Attack with a lance: most of its OB | 8 | 28 | 38 |  | 32% |
| Hammer | Weapon • 2-Handed | Attack with a hammer: most of its OB | 8 | 31 | 39 |  | 30% |
| Rifle | Weapon • Missile | Attack with a rifle: most of its OB | 9 | 30 | 38 |  | 32% |
| Cannon | Weapon • Missile Artillery | Attack with a cannon: most of its OB | 10 | 29 | 41 |  | 33% |
| Body Development | Body Development | Its hull | 35 | 80 | 122 |  |  |
| Stun Removal | Self Control | Shakes off turns of stun | −3 | 38 | 61 |  |  |
| Swashbuckling | Combat Maneuvers | Dodging: half of it is defence (DB), the less the heavier the armor | 13 | 55 | 81 |  |  |
| Chain | Armor • Medium | Takes the burden of medium armor off its maneuvers, down to half | −1 | 37 | 54 | 0 | 52% |
| Plate | Armor • Heavy | Takes the burden of heavy armor off its maneuvers, down to half | −1 | 36 | 55 | 0 | 55% |
| Jumping | Athletic • Brawn | Leaps over below-land hexes: the better of it and Flying/Gliding counts | −10 | 27 | 44 | −15 | 58% |
| Weight-lifting | Athletic • Brawn | Ramming: what a robot with no weapon attacks with | −10 | 26 | 44 | −9 | 57% |
| Distance Running | Athletic • Endurance | Moves: hexes it walks in a round | 1 | 31 | 48 | −3 | 62% |
| Scaling | Athletic • Endurance | Scales above-land hexes: the better of it and Climbing counts | 1 | 32 | 49 | −3 | 61% |
| Sprinting | Athletic • Endurance | One more move a step, on a round it walks only on land | 1 | 31 | 49 | −3 | 64% |
| Swimming | Athletic • Endurance | Goes through a nebula, even in heavy armor | 1 | 31 | 48 | −4 | 61% |
| Acrobatics | Athletic • Gymnastics | Springs back up when a critical knocks it down: a roll past 100 | 1 | 32 | 49 | 3 | 64% |
| Climbing | Athletic • Gymnastics | Walks onto above-land hexes | 1 | 32 | 48 | −3 | 64% |
| Diving | Athletic • Gymnastics | Dives clear: adds to the pilot's roll to eject when the robot is out | 1 | 32 | 48 | 2 | 65% |
| Flying/Gliding | Athletic • Gymnastics | Crosses below-land hexes | 1 | 32 | 49 | −4 | 66% |
| Tumbling | Athletic • Gymnastics | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 1 | 32 | 49 | 4 | 65% |
| Alertness | Awareness • Perceptions | Notices hidden robots around it, whatever it is doing | 9 | 20 | 24 | 10 | 36% |
| Locate Hidden | Awareness • Searching | Finds a hidden robot with no roll from further than the hex beside it: a hex more a step | 1 | 30 | 46 | 4 | 58% |
| Observation | Awareness • Searching | Looks for hidden robots around it: best in a round it neither moves nor strikes, and it cannot do all three | 1 | 30 | 45 | 4 | 57% |
| Signaling | Communications | Takes orders when cut off from its side | 1 | 30 | 45 | 4 | 55% |
| Foraging | Outdoor • Environmental | Collects minerals from hexes further off | 2 | 32 | 47 | 4 | 57% |
| Survival | Outdoor • Environmental | Rounds it fights on while it needs supply: 1, and 1 more a step | 3 | 32 | 48 | 4 | 58% |
| Hiding | Subterfuge • Stealth | Hides each round it does not strike; seen only by who notices it or comes near | 13 | 33 | 48 | 8 | 52% |

## Every skill

All of Rolemaster's skills, with what each does here: **used** is in use; **could** is an idea, not
in the game; **none** has no use yet. The average is a level 1 pilot's total, as the skills in use count it: pilots
take ranks only in the skills in use, so the others are untrained.

| Skill | Category | Use | What it does | Pilot, level 1 |
|---|---|---|---|---:|
| Plate | Armor • Heavy | used | Takes the burden of heavy armor off its maneuvers, down to half | 0 |
| Chain | Armor • Medium | used | Takes the burden of medium armor off its maneuvers, down to half | 0 |
| Jumping | Athletic • Brawn | used | Leaps over below-land hexes: the better of it and Flying/Gliding counts | −9 |
| Weight-lifting | Athletic • Brawn | used | Ramming: what a robot with no weapon attacks with | −9 |
| Distance Running | Athletic • Endurance | used | Moves: hexes it walks in a round | 4 |
| Scaling | Athletic • Endurance | used | Scales above-land hexes: the better of it and Climbing counts | 4 |
| Sprinting | Athletic • Endurance | used | One more move a step, on a round it walks only on land | 4 |
| Swimming | Athletic • Endurance | used | Goes through a nebula, even in heavy armor | 2 |
| Acrobatics | Athletic • Gymnastics | used | Springs back up when a critical knocks it down: a roll past 100 | 3 |
| Climbing | Athletic • Gymnastics | used | Walks onto above-land hexes | 4 |
| Diving | Athletic • Gymnastics | used | Dives clear: adds to the pilot's roll to eject when the robot is out | 2 |
| Flying/Gliding | Athletic • Gymnastics | used | Crosses below-land hexes | 3 |
| Tumbling | Athletic • Gymnastics | used | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 4 |
| Alertness | Awareness • Perceptions | used | Notices hidden robots around it, whatever it is doing | 10 |
| Locate Hidden | Awareness • Searching | used | Finds a hidden robot with no roll from further than the hex beside it: a hex more a step | 4 |
| Observation | Awareness • Searching | used | Looks for hidden robots around it: best in a round it neither moves nor strikes, and it cannot do all three | 4 |
| Body Development | Body Development | used | Its hull | 35 |
| Swashbuckling | Combat Maneuvers | used | Dodging: half of it is defence (DB), the less the heavier the armor | 13 |
| Signaling | Communications | used | Takes orders when cut off from its side | 4 |
| Foraging | Outdoor • Environmental | used | Collects minerals from hexes further off | 4 |
| Survival | Outdoor • Environmental | used | Rounds it fights on while it needs supply: 1, and 1 more a step | 4 |
| Stun Removal | Self Control | used | Shakes off turns of stun | −3 |
| Hiding | Subterfuge • Stealth | used | Hides each round it does not strike; seen only by who notices it or comes near | 15 |
| One skill for each weapon | Weapon • 1-H Edged | used | Sabers, axes and knives | see above |
| One skill for each weapon | Weapon • 2-Handed | used | Hammers | see above |
| One skill for each weapon | Weapon • Missile | used | Rifles | see above |
| One skill for each weapon | Weapon • Missile Artillery | used | Cannons | see above |
| One skill for each weapon | Weapon • Pole Arms | used | Lances | see above |
| Rigid Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Soft Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Sense Ambush | Awareness • Perceptions | could | A robot that strikes it from hiding gets no bonus for surprise | 6 |
| Detect Traps | Awareness • Searching | could | Sees traps, if the game gets them | −6 |
| Reading Tracks | Awareness • Searching | could | Shows which units crossed a hex last round | −6 |
| Surveillance | Awareness • Searching | could | Notices better the longer it stands still | −6 |
| Tracking | Awareness • Searching | could | Keeps a hidden robot it noticed in sight for a round more | −6 |
| Sense Awareness | Awareness • Senses | could | Notices over higher ground | −24 |
| Situational Awareness | Awareness • Senses | could | Two attackers get no advantage on it | −24 |
| Quickdraw | Combat Maneuvers | could | Acts earlier in the first round | −14 |
| Two-weapon Combat | Combat Maneuvers | could | Attacks with both hands | −14 |
| Lip Reading | Communications | could | Shows an enemy order nearby | −6 |
| Metal-crafts | Crafts | could | Repairs a part between fights | −24 |
| Stone-crafts | Crafts | could | Cheaper towers | −24 |
| Bribery | Influence | could | Turns a scavenger for minerals | −24 |
| Diplomacy | Influence | could | Its kills cost less regard | −24 |
| Duping | Influence | could | Shows enemies a false order | −24 |
| Leadership | Influence | could | Robots beside it fight better | −24 |
| Trading | Influence | could | Sells minerals or stats for more | −24 |
| Race Lore | Lore • General | could | Shows a rival robot's stats and skills | −24 |
| Undead Lore | Lore • Magical | could | Fights the parasites better | −24 |
| Tackling | Martial Arts • Striking | could | Knocks down in place of a wound | −24 |
| Star-gazing | Outdoor • Environmental | could | Notices from further on above-land hexes | −4 |
| Research | Science/Analytic • Basic | could | Learns ranks faster | −24 |
| Frenzy | Self Control | could | Attacks better and cannot parry | −24 |
| Ambush | Subterfuge • Attack | could | Strikes harder from hiding, or picks the part it hits | −24 |
| Silent Attack | Subterfuge • Attack | could | Its shots land first | −24 |
| Camouflage | Subterfuge • Mechanics | could | Hides better while it stands still | −24 |
| Disarming Traps | Subterfuge • Mechanics | could | Takes a trap away, if the game gets them | −24 |
| Disguise | Subterfuge • Mechanics | could | Looks like a rival's robot from far | −24 |
| Setting Traps | Subterfuge • Mechanics | could | Leaves a trap on a hex, if the game gets them | −24 |
| Picking Pockets | Subterfuge • Stealth | could | Takes minerals from the hex beside it | −6 |
| Stalking | Subterfuge • Stealth | could | Keeps hidden in a round it moved | −6 |
| First Aid | Technical/Trade • General | could | Stops a leak on an ally beside it | −24 |
| Operating Equipment | Technical/Trade • General | could | A tower fires better with it inside | −24 |
| Orienteering | Technical/Trade • General | could | Plans a walk over two rounds | −24 |
| Sailing | Technical/Trade • General | could | Moves at no loss through space, as a ship | −24 |
| Diagnostics | Technical/Trade • Professional | could | Shows the state of an enemy's parts | −24 |
| Engineering | Technical/Trade • Professional | could | Builds a tower where it stands | −24 |
| Mining | Technical/Trade • Professional | could | Its hex makes one more mineral | −24 |
| Second Aid | Technical/Trade • Professional | could | Repairs a destroyed part | −24 |
| Administration | Technical/Trade • Vocational | could | Its province pays less upkeep | −24 |
| Evaluate Armor | Technical/Trade • Vocational | could | Shows an enemy's weakest armor | −24 |
| Evaluate Weapon | Technical/Trade • Vocational | could | Shows an enemy's attack | −24 |
| Navigation | Technical/Trade • Vocational | could | Jumps to another province of its side | −24 |
| Tactics | Technical/Trade • Vocational | could | Its side acts earlier in the round | −24 |
| Scrounging | Urban | could | Gets the minerals of what it helped kill | −24 |
| Acting | Artistic • Active | none |  | −24 |
| Dancing | Artistic • Active | none |  | −24 |
| Mimery | Artistic • Active | none |  | −24 |
| Mimicry | Artistic • Active | none |  | −24 |
| Play Instrument | Artistic • Active | none |  | −24 |
| Poetic Improvisation | Artistic • Active | none |  | −24 |
| Singing | Artistic • Active | none |  | −24 |
| Tale Telling | Artistic • Active | none |  | −24 |
| Ventriloquism | Artistic • Active | none |  | −24 |
| Music | Artistic • Passive | none |  | −24 |
| Painting | Artistic • Passive | none |  | −24 |
| Poetry | Artistic • Passive | none |  | −24 |
| Sculpting | Artistic • Passive | none |  | −24 |
| Athletic Games (Brawn) | Athletic • Brawn | none |  | −17 |
| Athletic Games (Endurance) | Athletic • Endurance | none |  | −5 |
| Rowing | Athletic • Endurance | none |  | −5 |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none |  | −5 |
| Contortions | Athletic • Gymnastics | none |  | −5 |
| Juggling | Athletic • Gymnastics | none |  | −5 |
| Lie Perception | Awareness • Searching | none |  | −6 |
| Poison Perception | Awareness • Searching | none |  | −6 |
| Direction Sense | Awareness • Senses | none |  | −24 |
| Time Sense | Awareness • Senses | none |  | −24 |
| Mounted Combat | Combat Maneuvers | none |  | −14 |
| Language (spoken) | Communications | none |  | −6 |
| Language (written) | Communications | none |  | −6 |
| Cooking | Crafts | none |  | −24 |
| Leather-crafts | Crafts | none |  | −24 |
| Other craft | Crafts | none |  | −24 |
| Rope Mastery | Crafts | none |  | −24 |
| Wood-crafts | Crafts | none |  | −24 |
| Directed attack | Directed Spells | none |  | −24 |
| Interrogation | Influence | none |  | −24 |
| Public Speaking | Influence | none |  | −24 |
| Seduction | Influence | none |  | −24 |
| Fauna Lore | Lore • General | none |  | −24 |
| Flora Lore | Lore • General | none |  | −24 |
| Heraldry | Lore • General | none |  | −24 |
| History | Lore • General | none |  | −24 |
| Philosophy | Lore • General | none |  | −24 |
| Region Lore | Lore • General | none |  | −24 |
| Religion | Lore • General | none |  | −24 |
| Artifact Lore | Lore • Magical | none |  | −24 |
| Spell Lore | Lore • Magical | none |  | −24 |
| Demon/Devil Lore | Lore • Obscure | none |  | −24 |
| Dragon Lore | Lore • Obscure | none |  | −24 |
| Faerie Lore | Lore • Obscure | none |  | −24 |
| Xeno-Lores | Lore • Obscure | none |  | −24 |
| Herb Lore | Lore • Technical | none |  | −24 |
| Lock Lore | Lore • Technical | none |  | −24 |
| Metal Lore | Lore • Technical | none |  | −24 |
| Poison Lore | Lore • Technical | none |  | −24 |
| Stone Lore | Lore • Technical | none |  | −24 |
| Trading Lore | Lore • Technical | none |  | −24 |
| Boxing | Martial Arts • Striking | none |  | −24 |
| Animal Handling | Outdoor • Animal | none |  | −24 |
| Animal Training | Outdoor • Animal | none |  | −24 |
| Driving | Outdoor • Animal | none |  | −24 |
| Riding | Outdoor • Animal | none |  | −24 |
| Caving | Outdoor • Environmental | none |  | −4 |
| Hunting | Outdoor • Environmental | none |  | −4 |
| Weather Watching | Outdoor • Environmental | none |  | −4 |
| Attunement | Power Awareness | none |  | −24 |
| Read Runes | Power Awareness | none |  | −24 |
| Power Point Development | Power Point Development | none |  | NaN |
| Basic Math | Science/Analytic • Basic | none |  | −24 |
| Advanced Math | Science/Analytic • Specialized | none |  | −24 |
| Alchemy | Science/Analytic • Specialized | none |  | −24 |
| Anthropology | Science/Analytic • Specialized | none |  | −24 |
| Other specialized science | Science/Analytic • Specialized | none |  | −24 |
| Meditation | Self Control | none |  | −24 |
| Mnemonics | Self Control | none |  | −24 |
| Spell list | Spells • Own Realm Closed Lists | none |  | NaN |
| Spell list | Spells • Own Realm Open Lists | none |  | NaN |
| Spell list | Spells • Own Realm Own Base Lists | none |  | NaN |
| Picking Locks | Subterfuge • Mechanics | none |  | −24 |
| Using/Removing Poison | Subterfuge • Mechanics | none |  | −24 |
| Trickery | Subterfuge • Stealth | none |  | −6 |
| Begging | Technical/Trade • General | none |  | −24 |
| Gambling | Technical/Trade • General | none |  | −24 |
| Mapping | Technical/Trade • General | none |  | −24 |
| Tactical Games | Technical/Trade • General | none |  | −24 |
| Using Prepared Herbs | Technical/Trade • General | none |  | −24 |
| Mechanition | Technical/Trade • Professional | none |  | −24 |
| Appraisal | Technical/Trade • Vocational | none |  | −24 |
| Boat Pilot | Technical/Trade • Vocational | none |  | −24 |
| Evaluate Metal | Technical/Trade • Vocational | none |  | −24 |
| Evaluate Stone | Technical/Trade • Vocational | none |  | −24 |
| Contacting | Urban | none |  | −24 |
| Mingling | Urban | none |  | −24 |
| Streetwise | Urban | none |  | −24 |
| One skill for each weapon | Weapon • 1-H Concussion | none |  | see above |
| One skill for each weapon | Weapon • Thrown | none |  | see above |

## Robots

- **Frames, level 1:** Cinder 18%, Vector 18%, Titan 17%, Bastion 16%, Lancer 16%, Atlas 16%.
- **Armour:** light 51%, heavy 33%, medium 16%.
- **Main weapon:** cannon 22%, rifle 18%, lance 17%, hammer 17%, saber 13%, axe 13%.
- **Shield, or second weapon:** nothing 52%, shield 14%, saber 12%, hammer 10%, knife 7%, axe 2%, rifle 2%, cannon 1%, lance 1%.
- **Core, the category it adds to:** none 40%, Weapon • Missile 4%, Communications 4%, Awareness • Perceptions 4%, Subterfuge • Stealth 4%, Armor • Heavy 4%, Outdoor • Environmental 4%, Awareness • Searching 3%, Armor • Medium 3%, Weapon • Missile Artillery 3%, Athletic • Endurance 3%, Combat Maneuvers 3%, Weapon • 2-Handed 3%, Weapon • 1-H Edged 3%, Body Development 3%, Athletic • Gymnastics 3%, Athletic • Brawn 3%, Weapon • Pole Arms 3%, Self Control 2%.

### Parts

A robot's parts are items: each gives a bonus to what it helps, rolled from the table (`combat/hangar.js`).

| Part | Helps | Bonus, level 1 | Bonus, level 5 | Bonus, level 10 | Has one, level 1 |
|---|---|---:|---:|---:|---:|
| Core | Every skill of its category | +5.7 | +5.9 | +6.1 | 100% |
| Head | The skill its set says (`combat/sets.js`) | +4.0 | +4.3 | +4.2 | 44% |
| Chest | The skill its set says (`combat/sets.js`) | +4.9 | +4.7 | +4.6 | 49% |
| Waist | The skill its set says (`combat/sets.js`) | +4.1 | +4.4 | +4.4 | 44% |
| Right arm | The skill its set says (`combat/sets.js`) | +4.0 | +4.0 | +4.3 | 43% |
| Left arm | The skill its set says (`combat/sets.js`) | +4.1 | +4.1 | +4.0 | 43% |
| Right leg | The skill its set says (`combat/sets.js`) | +3.3 | +3.1 | +3.2 | 35% |
| Left leg | The skill its set says (`combat/sets.js`) | +3.8 | +3.4 | +3.3 | 38% |

Robots with a bonus from a set (three items of it, or all eight): 2% at level 1, 3% at level 5, 3% at level 10.

### Attachments

Fixed on a part of the body that has a mount of their size: head light, right arm medium, left arm medium, waist medium, right leg medium, left leg medium, back heavy.

| Attachment | Size | Helps | Has one, level 1 |
|---|---|---|---:|
| Saber | medium | Saber | 28% |
| Axe | heavy | Axe | 15% |
| Lance | heavy | Lance | 19% |
| Hammer | medium | Hammer | 29% |
| Rifle | heavy | Rifle | 20% |
| Cannon | heavy | Cannon | 24% |
| Knife | light | Knife | 11% |
| Shield | medium | Swashbuckling | 14% |
| Sensor | light | Observation, Locate Hidden | 12% |
| Antenna | light | Signaling | 14% |
| Camouflage | heavy | Hiding | 4% |
| Propulsor | medium | Distance Running, Sprinting | 14% |
| Grapple | medium | Climbing, Scaling | 13% |
| Gyro | medium | Acrobatics, Tumbling | 14% |
| Jetpack | heavy | Flying/Gliding, Jumping | 3% |
| Plating | heavy | Body Development | 4% |
| Cargo pack | heavy | Foraging, Survival | 3% |

### What they come to

| Figure | Level 1 | Level 5 | Level 10 |
|---|---:|---:|---:|
| OB (attack) | 48 | 90 | 118 |
| DB (defence) | 15 | 38 | 52 |
| Hull | 38 | 83 | 124 |
| Armor's burden on maneuvers (medium and heavy) | 14.1 | 8.5 | 8.4 |
| Price | 13 | 29 | 49 |
| Upkeep | 2 | 6 | 11 |
| Moves | 1.51 | 3.35 | 4.05 |
| Notices one that hides, a round, moving and striking | 3% | 4% | 4% |
| Notices one that hides, a round, standing still | 3% | 6% | 12% |
| Finds one that hides from, in hexes | 1.23 | 2.52 | 3.11 |
| Rounds it fights on without supply | 1.23 | 2.58 | 3.14 |
| Zone (collects), in hexes | 1.22 | 2.59 | 3.12 |
| Climbs or scales above land | 61% | 100% | 100% |
| Glides or leaps over below land | 47% | 100% | 100% |
| Sprints: more moves on land | 0.13 | 1.35 | 2.06 |
| Swims through a nebula in heavy armor | 2% | 71% | 98% |
| Keeps in touch cut off | 22% | 91% | 99% |

Moves, robot by robot: level 1, 1: 62%, 2: 26%, 3: 11%, 4: 1%; level 5, 1: 3%, 2: 12%, 3: 39%, 4: 43%, 5: 4%; level 10, 2: 1%, 3: 13%, 4: 68%, 5: 17%, 6: 1%. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with no moves.

