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
| Agility (ag) | Part of every weapon skill, and of running, climbing, gliding and hiding | 62 | 81 | 83 | 1.5 | 83 | 22% |
| Constitution (co) | Most of Body Development, the hull, and part of running | 62 | 82 | 83 | 1.6 | 83 | 21% |
| Memory (me) | Development points, and part of Signaling and Foraging | 62 | 82 | 83 | 1.4 | 83 | 19% |
| Reasoning (re) | Development points, and part of a cannon, of Observation and of Signaling | 63 | 81 | 83 | 1.4 | 84 | 19% |
| Self discipline (sd) | Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging | 62 | 82 | 83 | 1.6 | 83 | 22% |
| Empathy (em) | The bond with the robot: its bonus counts on every skill | 62 | 81 | 83 | 1.4 | 83 | 20% |
| Intuition (in) | Part of a cannon, of finding, of hiding and of foraging | 63 | 82 | 83 | 1.5 | 83 | 19% |
| Presence (pr) | Part of Stun Removal | 62 | 82 | 83 | 1.4 | 83 | 19% |
| Quickness (qu) | Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away | 62 | 81 | 83 | 1.4 | 83 | 21% |
| Strength (st) | Most of a melee weapon, and part of running | 62 | 82 | 83 | 1.5 | 83 | 19% |

## Skills in use

The skills the game reads. The pilot's total is its three stats' bonuses, its ranks (−15 or −30 with none), its
bond with the robot (Empathy's bonus), +5 if it favours the skill and the core's bonus if it is for the skill's category.
On the map, the robot adds its part's bonus (its legs, head, core and attachments) and its armour takes off its burden
(medium 10, heavy 20, less the Chain or Plate total, down to half) from athletics and hiding. "Ranked" is how many
pilots have a rank in the skill or its category.

### In a fight

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 |
|---|---|---|---:|---:|---:|
| Its own weapon | Weapon | The one it brings and knows best: the one it fights with | 48 | 91 | 119 |
| Saber | Weapon • 1-H Edged | Attack with a saber: most of its OB | 10 | 33 | 43 |
| Axe | Weapon • 1-H Edged | Attack with an axe: most of its OB | 10 | 32 | 41 |
| Lance | Weapon • Pole Arms | Attack with a lance: most of its OB | 9 | 31 | 39 |
| Hammer | Weapon • 2-Handed | Attack with a hammer: most of its OB | 9 | 29 | 43 |
| Rifle | Weapon • Missile | Attack with a rifle: most of its OB | 10 | 30 | 41 |
| Cannon | Weapon • Missile Artillery | Attack with a cannon: most of its OB | 10 | 32 | 39 |
| Body Development | Body Development | Its hull | 37 | 81 | 124 |
| Stun Removal | Self Control | Shakes off turns of stun | −1 | 40 | 64 |
| Swashbuckling | Combat Maneuvers | Dodging: half of it is defence (DB), the less the heavier the armor | 13 | 56 | 84 |
| Chain | Armor • Medium | Takes the burden of medium armor off its maneuvers, down to half | −2 | 35 | 51 |
| Plate | Armor • Heavy | Takes the burden of heavy armor off its maneuvers, down to half | −3 | 34 | 51 |
| Weight-lifting | Athletic • Brawn | Ramming: what a robot with no weapon attacks with | −12 | 24 | 41 |
| Acrobatics | Athletic • Gymnastics | Springs back up when a critical knocks it down: a roll past 100 | 1 | 30 | 45 |
| Diving | Athletic • Gymnastics | Dives clear: adds to the pilot's roll to eject when the robot is out | 0 | 28 | 44 |
| Tumbling | Athletic • Gymnastics | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 2 | 30 | 45 |

### On the map

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 | With the robot, level 1 | Ranked, level 1 |
|---|---|---|---:|---:|---:|---:|---:|
| Jumping | Athletic • Brawn | Leaps over below-land hexes: the better of it and Flying/Gliding counts | −11 | 26 | 44 | −18 | 55% |
| Distance Running | Athletic • Endurance | Moves: hexes it walks in a round | 1 | 32 | 48 | −4 | 63% |
| Scaling | Athletic • Endurance | Scales above-land hexes: the better of it and Climbing counts | 1 | 32 | 48 | −4 | 64% |
| Sprinting | Athletic • Endurance | One more move a step, on a round it walks only on land | 2 | 33 | 48 | −4 | 65% |
| Swimming | Athletic • Endurance | Goes through a nebula, even in heavy armor | 1 | 32 | 48 | −6 | 63% |
| Climbing | Athletic • Gymnastics | Walks onto above-land hexes | 1 | 30 | 46 | −1 | 58% |
| Flying/Gliding | Athletic • Gymnastics | Crosses below-land hexes | 1 | 29 | 46 | −2 | 58% |
| Alertness | Awareness • Perceptions | Notices a warning of the sensor, past what the pilot reads alone | 9 | 20 | 24 | 9 | 36% |
| Locate Hidden | Awareness • Searching | Sees robots that hide, from further | 1 | 30 | 47 | 3 | 59% |
| Observation | Awareness • Searching | Vision: how far the pilot sees, and with the sensor's bonus, how far the robot detects | 1 | 30 | 47 | 3 | 60% |
| Signaling | Communications | Takes orders when cut off from its side | 0 | 30 | 47 | 6 | 54% |
| Foraging | Outdoor • Environmental | Collects minerals from hexes further off | 3 | 32 | 48 | 4 | 61% |
| Survival | Outdoor • Environmental | Rounds it fights on while it needs supply: 1, and 1 more a step | 3 | 32 | 48 | 4 | 61% |
| Hiding | Subterfuge • Stealth | Hides each round it does not strike; found only from near | 14 | 33 | 48 | 11 | 57% |

## Every skill

All of Rolemaster's skills, with what each does here: **fight** and **map** are in use; **could** is an idea, not
in the game; **none** has no use yet. The average is a level 1 pilot's total, as the skills in use count it: pilots
take ranks only in the skills in use, so the others are untrained.

| Skill | Category | Use | What it does | Pilot, level 1 |
|---|---|---|---|---:|
| Plate | Armor • Heavy | fight | Takes the burden of heavy armor off its maneuvers, down to half | −3 |
| Chain | Armor • Medium | fight | Takes the burden of medium armor off its maneuvers, down to half | −2 |
| Weight-lifting | Athletic • Brawn | fight | Ramming: what a robot with no weapon attacks with | −12 |
| Acrobatics | Athletic • Gymnastics | fight | Springs back up when a critical knocks it down: a roll past 100 | 1 |
| Diving | Athletic • Gymnastics | fight | Dives clear: adds to the pilot's roll to eject when the robot is out | 0 |
| Tumbling | Athletic • Gymnastics | fight | Rolls with a blow: a roll past 100 takes a round off a critical's stun | 2 |
| Body Development | Body Development | fight | Its hull | 37 |
| Swashbuckling | Combat Maneuvers | fight | Dodging: half of it is defence (DB), the less the heavier the armor | 13 |
| Stun Removal | Self Control | fight | Shakes off turns of stun | −1 |
| One skill for each weapon | Weapon • 1-H Edged | fight | Sabers, axes and knives | see above |
| One skill for each weapon | Weapon • 2-Handed | fight | Hammers | see above |
| One skill for each weapon | Weapon • Missile | fight | Rifles | see above |
| One skill for each weapon | Weapon • Missile Artillery | fight | Cannons | see above |
| One skill for each weapon | Weapon • Pole Arms | fight | Lances | see above |
| Jumping | Athletic • Brawn | map | Leaps over below-land hexes: the better of it and Flying/Gliding counts | −11 |
| Distance Running | Athletic • Endurance | map | Moves: hexes it walks in a round | 3 |
| Scaling | Athletic • Endurance | map | Scales above-land hexes: the better of it and Climbing counts | 3 |
| Sprinting | Athletic • Endurance | map | One more move a step, on a round it walks only on land | 3 |
| Swimming | Athletic • Endurance | map | Goes through a nebula, even in heavy armor | 1 |
| Climbing | Athletic • Gymnastics | map | Walks onto above-land hexes | 3 |
| Flying/Gliding | Athletic • Gymnastics | map | Crosses below-land hexes | 1 |
| Alertness | Awareness • Perceptions | map | Notices a warning of the sensor, past what the pilot reads alone | 9 |
| Locate Hidden | Awareness • Searching | map | Sees robots that hide, from further | 3 |
| Observation | Awareness • Searching | map | Vision: how far the pilot sees, and with the sensor's bonus, how far the robot detects | 3 |
| Signaling | Communications | map | Takes orders when cut off from its side | 2 |
| Foraging | Outdoor • Environmental | map | Collects minerals from hexes further off | 4 |
| Survival | Outdoor • Environmental | map | Rounds it fights on while it needs supply: 1, and 1 more a step | 4 |
| Hiding | Subterfuge • Stealth | map | Hides each round it does not strike; found only from near | 14 |
| Rigid Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Soft Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Sense Ambush | Awareness • Perceptions | could | The perks Sneak attack and Ambush do not work on it | 6 |
| Detect Traps | Awareness • Searching | could | Sees traps, if the game gets them | −6 |
| Reading Tracks | Awareness • Searching | could | Shows which units crossed a hex last round | −6 |
| Surveillance | Awareness • Searching | could | Sees better the longer it stands still | −6 |
| Tracking | Awareness • Searching | could | Keeps a unit it has seen in sight for a round more | −6 |
| Direction Sense | Awareness • Senses | could | Moves at no loss in a nebula or out of sight | −24 |
| Sense Awareness | Awareness • Senses | could | Sees over higher ground (the perk Sensor array) | −24 |
| Situational Awareness | Awareness • Senses | could | In a fight, two attackers get no advantage on it | −24 |
| Quickdraw | Combat Maneuvers | could | Acts earlier in the first round | −14 |
| Two-weapon Combat | Combat Maneuvers | could | Attacks with both hands | −14 |
| Lip Reading | Communications | could | Shows an enemy order nearby | −6 |
| Metal-crafts | Crafts | could | Repairs a part between fights | −24 |
| Stone-crafts | Crafts | could | Cheaper towers | −24 |
| Bribery | Influence | could | Turns a rebel for minerals | −24 |
| Diplomacy | Influence | could | Its kills cost less regard (the perk Discreet) | −24 |
| Duping | Influence | could | Shows enemies a false order | −24 |
| Leadership | Influence | could | Units beside it do not rebel (the perk Loyal, shared) | −24 |
| Trading | Influence | could | Sells minerals or stats for more | −24 |
| Fauna Lore | Lore • General | could | Knows where a bunny will flee | −24 |
| Race Lore | Lore • General | could | Shows a rival robot's stats and skills | −24 |
| Region Lore | Lore • General | could | Starts knowing the ground around its ship | −24 |
| Artifact Lore | Lore • Magical | could | Gets more from a derelict mothership | −24 |
| Undead Lore | Lore • Magical | could | Fights zombies better | −24 |
| Metal Lore | Lore • Technical | could | Sees what minerals a hex holds in the shadow | −24 |
| Stone Lore | Lore • Technical | could | Sees what minerals a hex holds in the shadow | −24 |
| Tackling | Martial Arts • Striking | could | Knocks down in place of a wound | −24 |
| Caving | Outdoor • Environmental | could | Moves at no loss in a nebula | −4 |
| Hunting | Outdoor • Environmental | could | Bunnies and other pests do not get away | −4 |
| Star-gazing | Outdoor • Environmental | could | Sees further from above-land hexes | −4 |
| Research | Science/Analytic • Basic | could | Learns ranks faster | −24 |
| Frenzy | Self Control | could | Attacks better and cannot parry | −24 |
| Ambush | Subterfuge • Attack | could | Strikes harder from hiding, or picks the part it hits | −24 |
| Silent Attack | Subterfuge • Attack | could | Its shots land first (the perk Sneak attack) | −24 |
| Camouflage | Subterfuge • Mechanics | could | Hides out of the shadow too, while it stands still | −24 |
| Disarming Traps | Subterfuge • Mechanics | could | Takes a trap away, if the game gets them | −24 |
| Disguise | Subterfuge • Mechanics | could | Looks like a rival's robot from far | −24 |
| Setting Traps | Subterfuge • Mechanics | could | Leaves a trap on a hex, if the game gets them | −24 |
| Picking Pockets | Subterfuge • Stealth | could | Takes minerals from the hex beside it | −6 |
| Stalking | Subterfuge • Stealth | could | Keeps hidden in a round it moved | −6 |
| First Aid | Technical/Trade • General | could | Stops a leak on an ally beside it | −24 |
| Mapping | Technical/Trade • General | could | Hexes it has seen stay known | −24 |
| Operating Equipment | Technical/Trade • General | could | A tower fires better with it inside | −24 |
| Orienteering | Technical/Trade • General | could | Plans a walk over two rounds | −24 |
| Sailing | Technical/Trade • General | could | Moves at no loss through space, as a ship | −24 |
| Diagnostics | Technical/Trade • Professional | could | Shows the state of an enemy's parts | −24 |
| Engineering | Technical/Trade • Professional | could | Builds a tower where it stands | −24 |
| Mechanition | Technical/Trade • Professional | could | Restores a derelict mothership sooner | −24 |
| Mining | Technical/Trade • Professional | could | Its hex makes one more mineral (the perk Prospector) | −24 |
| Second Aid | Technical/Trade • Professional | could | Repairs a destroyed part | −24 |
| Administration | Technical/Trade • Vocational | could | Its province pays less upkeep (the perk Frugal, shared) | −24 |
| Evaluate Armor | Technical/Trade • Vocational | could | Shows an enemy's weakest armor | −24 |
| Evaluate Weapon | Technical/Trade • Vocational | could | Shows an enemy's attack | −24 |
| Navigation | Technical/Trade • Vocational | could | Jumps to another province of its side | −24 |
| Tactics | Technical/Trade • Vocational | could | Its side acts earlier in the round | −24 |
| Scrounging | Urban | could | Gets the minerals of what it helped kill (the perk Salvager) | −24 |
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
| Athletic Games (Brawn) | Athletic • Brawn | none |  | −18 |
| Athletic Games (Endurance) | Athletic • Endurance | none |  | −5 |
| Rowing | Athletic • Endurance | none |  | −5 |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none |  | −6 |
| Contortions | Athletic • Gymnastics | none |  | −6 |
| Juggling | Athletic • Gymnastics | none |  | −6 |
| Lie Perception | Awareness • Searching | none |  | −6 |
| Poison Perception | Awareness • Searching | none |  | −6 |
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
| Flora Lore | Lore • General | none |  | −24 |
| Heraldry | Lore • General | none |  | −24 |
| History | Lore • General | none |  | −24 |
| Philosophy | Lore • General | none |  | −24 |
| Religion | Lore • General | none |  | −24 |
| Spell Lore | Lore • Magical | none |  | −24 |
| Demon/Devil Lore | Lore • Obscure | none |  | −24 |
| Dragon Lore | Lore • Obscure | none |  | −24 |
| Faerie Lore | Lore • Obscure | none |  | −24 |
| Xeno-Lores | Lore • Obscure | none |  | −24 |
| Herb Lore | Lore • Technical | none |  | −24 |
| Lock Lore | Lore • Technical | none |  | −24 |
| Poison Lore | Lore • Technical | none |  | −24 |
| Trading Lore | Lore • Technical | none |  | −24 |
| Boxing | Martial Arts • Striking | none |  | −24 |
| Animal Handling | Outdoor • Animal | none |  | −24 |
| Animal Training | Outdoor • Animal | none |  | −24 |
| Driving | Outdoor • Animal | none |  | −24 |
| Riding | Outdoor • Animal | none |  | −24 |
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
| Tactical Games | Technical/Trade • General | none |  | −24 |
| Using Prepared Herbs | Technical/Trade • General | none |  | −24 |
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

- **Frames, level 1:** Cinder 18%, Titan 18%, Vector 17%, Lancer 17%, Bastion 16%, Atlas 14%.
- **Armour:** light 52%, heavy 34%, medium 14%.
- **Main weapon:** cannon 21%, rifle 19%, hammer 18%, lance 17%, saber 13%, axe 12%.
- **Shield, or second weapon:** nothing 54%, shield 14%, hammer 11%, saber 9%, knife 7%, axe 2%, lance 2%, cannon 2%, rifle 1%.
- **Core, the category it adds to:** none 40%, Awareness • Searching 4%, Subterfuge • Stealth 4%, Weapon • Missile 4%, Athletic • Brawn 4%, Armor • Heavy 4%, Self Control 3%, Awareness • Perceptions 3%, Armor • Medium 3%, Weapon • 2-Handed 3%, Weapon • Pole Arms 3%, Athletic • Endurance 3%, Body Development 3%, Athletic • Gymnastics 3%, Communications 3%, Combat Maneuvers 3%, Weapon • 1-H Edged 3%, Outdoor • Environmental 3%, Weapon • Missile Artillery 2%.

### Parts

A robot's parts are items: each gives a bonus to what it helps, rolled from the table (`combat/hangar.js`).

| Part | Helps | Bonus, level 1 | Bonus, level 5 | Bonus, level 10 | Has one, level 1 |
|---|---|---:|---:|---:|---:|
| Core | Powers the frame, which does not work without one. Every skill of one category, rolled with it | +6.0 | +6.0 | +5.9 | 100% |
| Head | Stun Removal and Signaling | +4.1 | +4.2 | +4.1 | 43% |
| Chest | Body Development: the hull | +4.5 | +4.8 | +4.6 | 46% |
| Waist | Swashbuckling: all of its bonus is defence (DB) | +4.4 | +4.4 | +4.1 | 46% |
| Right arm | Every weapon skill (OB): half its bonus, the left arm gives the other half | +4.4 | +4.7 | +4.6 | 46% |
| Left arm | Every weapon skill (OB): half its bonus, the right arm gives the other half | +4.0 | +4.3 | +4.4 | 41% |
| Right leg | Climbing, Flying/Gliding and Hiding: half its bonus, the left leg gives the other half | +3.6 | +3.1 | +3.5 | 36% |
| Left leg | Climbing, Flying/Gliding and Hiding: half its bonus, the right leg gives the other half | +3.4 | +3.3 | +3.1 | 37% |

Robots with a bonus from a set (three body parts of it, or all seven): 2% at level 1, 1% at level 5, 2% at level 10.

### Attachments

Fixed on a part of the body that has a mount of their size: head light, right arm medium, left arm medium, waist medium, right leg medium, left leg medium, back heavy.

| Attachment | Size | Helps | Has one, level 1 |
|---|---|---|---:|
| Saber | medium | Saber | 24% |
| Axe | heavy | Axe | 14% |
| Lance | heavy | Lance | 19% |
| Hammer | medium | Hammer | 31% |
| Rifle | heavy | Rifle | 21% |
| Cannon | heavy | Cannon | 23% |
| Knife | light | Knife | 12% |
| Shield | medium | Swashbuckling | 14% |
| Sensor | light | Observation, Locate Hidden | 13% |
| Antenna | light | Signaling | 11% |
| Camouflage | heavy | Hiding | 4% |
| Propulsor | medium | Distance Running, Sprinting | 13% |
| Grapple | medium | Climbing, Scaling | 14% |
| Gyro | medium | Acrobatics, Tumbling | 14% |
| Jetpack | heavy | Flying/Gliding, Jumping | 3% |
| Plating | heavy | Body Development | 3% |
| Cargo pack | heavy | Foraging, Survival | 4% |

### What they come to

| Figure | Level 1 | Level 5 | Level 10 |
|---|---:|---:|---:|
| OB (attack) | 54 | 98 | 125 |
| DB (defence) | 17 | 41 | 55 |
| Hull | 41 | 86 | 129 |
| Armor's burden on maneuvers (medium and heavy) | 14.9 | 8.5 | 8.4 |
| Price | 13 | 29 | 49 |
| Upkeep | 2 | 6 | 11 |
| Moves | 1.46 | 3.35 | 3.98 |
| Sight, in hexes | 2.56 | 4.39 | 5.07 |
| Detects with the sensor | 2.69 | 4.46 | 5.12 |
| Hears the sensor's warning | 59% | 70% | 74% |
| Hides by, in hexes | NaN | NaN | NaN |
| Finds by, in hexes | 0.20 | 1.50 | 2.12 |
| Zone (collects), in hexes | 1.21 | 2.58 | 3.11 |
| Climbs or scales above land | 60% | 100% | 100% |
| Glides or leaps over below land | 48% | 100% | 100% |
| Sprints: more moves on land | 0.12 | 1.39 | 2.01 |
| Swims through a nebula in heavy armor | 0% | 74% | 98% |
| Keeps in touch cut off | 26% | 94% | 100% |

Moves, robot by robot: level 1, 1: 65%, 2: 26%, 3: 9%, 4: 1%; level 5, 1: 3%, 2: 11%, 3: 40%, 4: 43%, 5: 4%; level 10, 2: 1%, 3: 16%, 4: 68%, 5: 15%, 6: 1%. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with no moves.

