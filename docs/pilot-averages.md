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
| Agility (ag) | Part of every weapon skill, and of running, climbing, gliding and hiding | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Constitution (co) | Most of Body Development, the hull, and part of running | 61 | 82 | 83 | 1.4 | 83 | 21% |
| Memory (me) | Development points, and part of Signaling and Foraging | 61 | 82 | 83 | 1.4 | 83 | 18% |
| Reasoning (re) | Development points, and part of a cannon, of Observation and of Signaling | 62 | 81 | 83 | 1.4 | 83 | 18% |
| Self discipline (sd) | Stun Removal, the wounds the pilot stands, and part of the hull, of Observation, of hiding and of foraging | 63 | 82 | 83 | 1.6 | 83 | 20% |
| Empathy (em) | The bond with the robot: its bonus counts on every skill | 63 | 82 | 83 | 1.7 | 84 | 22% |
| Intuition (in) | Part of a cannon, of finding, of hiding and of foraging | 62 | 82 | 83 | 1.5 | 83 | 20% |
| Presence (pr) | Part of Stun Removal | 62 | 82 | 83 | 1.5 | 84 | 19% |
| Quickness (qu) | Reaction: defence, 3 for each point of bonus, turn order, and part of climbing and gliding. A slow robot takes the defence away | 62 | 81 | 83 | 1.5 | 83 | 20% |
| Strength (st) | Most of a melee weapon, and part of running | 63 | 82 | 83 | 1.5 | 83 | 20% |

## Skills in use

The skills the game reads. The pilot's total is its three stats' bonuses, its ranks (−15 or −30 with none), its
bond with the robot (Empathy's bonus) and +5 if it favours the skill. On the map, the robot adds its part's bonus
and its armour takes off (medium 10, heavy 20, from running, climbing, gliding and hiding). "Ranked" is how many
pilots have a rank in the skill or its category.

### In a fight

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 |
|---|---|---|---:|---:|---:|
| Its own weapon | Weapon | The one it brings and knows best: the one it fights with | 48 | 92 | 120 |
| Saber | Weapon • 1-H Edged | Attack with a saber: most of its OB | 11 | 34 | 45 |
| Axe | Weapon • 1-H Edged | Attack with an axe: most of its OB | 12 | 34 | 43 |
| Lance | Weapon • Pole Arms | Attack with a lance: most of its OB | 10 | 32 | 41 |
| Hammer | Weapon • 2-Handed | Attack with a hammer: most of its OB | 10 | 30 | 45 |
| Rifle | Weapon • Missile | Attack with a rifle: most of its OB | 11 | 31 | 43 |
| Cannon | Weapon • Missile Artillery | Attack with a cannon: most of its OB | 10 | 34 | 41 |
| Body Development | Body Development | Its hull | 37 | 86 | 132 |
| Stun Removal | Self Control | Shakes off turns of stun | 2 | 46 | 74 |
| Swashbuckling | Combat Maneuvers | Dodging: half of it is defence (DB), the less the heavier the armor | 18 | 62 | 92 |

### On the map

| Skill | Category | What it does | Pilot, level 1 | Pilot, level 5 | Pilot, level 10 | With the robot, level 1 | Ranked, level 1 |
|---|---|---|---:|---:|---:|---:|---:|
| Distance Running | Athletic • Endurance | Moves: hexes it walks in a round | 3 | 36 | 56 | −1 | 67% |
| Climbing | Athletic • Gymnastics | Walks onto above-land hexes | 4 | 37 | 57 | 1 | 74% |
| Flying/Gliding | Athletic • Gymnastics | Crosses below-land hexes | 4 | 37 | 57 | 0 | 72% |
| Alertness | Awareness • Perceptions | Notices a warning of the sensor, past what the pilot reads alone | 9 | 22 | 27 | 9 | 48% |
| Locate Hidden | Awareness • Searching | Sees robots that hide, from further | 4 | 37 | 57 | 9 | 71% |
| Observation | Awareness • Searching | Vision: how far the pilot sees, and with the sensor's bonus, how far the robot detects | 4 | 37 | 58 | 9 | 72% |
| Signaling | Communications | Takes orders when cut off from its side | 4 | 38 | 58 | 9 | 67% |
| Foraging | Outdoor • Environmental | Collects minerals from hexes further off | 6 | 38 | 58 | 6 | 70% |
| Hiding | Subterfuge • Stealth | In shadow, enemies see it only from nearer | 15 | 39 | 58 | 11 | 69% |

## Every skill

All of Rolemaster's skills, with what each does here: **fight** and **map** are in use; **could** is an idea, not
in the game; **none** has no use yet. The average is a level 1 pilot's total, as the skills in use count it: pilots
take ranks only in the skills in use, so the others are untrained.

| Skill | Category | Use | What it does | Pilot, level 1 |
|---|---|---|---|---:|
| Body Development | Body Development | fight | Its hull | 37 |
| Swashbuckling | Combat Maneuvers | fight | Dodging: half of it is defence (DB), the less the heavier the armor | 18 |
| Stun Removal | Self Control | fight | Shakes off turns of stun | 2 |
| One skill for each weapon | Weapon • 1-H Edged | fight | Sabers, axes and knives | see above |
| One skill for each weapon | Weapon • 2-Handed | fight | Hammers | see above |
| One skill for each weapon | Weapon • Missile | fight | Rifles | see above |
| One skill for each weapon | Weapon • Missile Artillery | fight | Cannons | see above |
| One skill for each weapon | Weapon • Pole Arms | fight | Lances | see above |
| Distance Running | Athletic • Endurance | map | Moves: hexes it walks in a round | 3 |
| Climbing | Athletic • Gymnastics | map | Walks onto above-land hexes | 4 |
| Flying/Gliding | Athletic • Gymnastics | map | Crosses below-land hexes | 4 |
| Alertness | Awareness • Perceptions | map | Notices a warning of the sensor, past what the pilot reads alone | 9 |
| Locate Hidden | Awareness • Searching | map | Sees robots that hide, from further | 4 |
| Observation | Awareness • Searching | map | Vision: how far the pilot sees, and with the sensor's bonus, how far the robot detects | 4 |
| Signaling | Communications | map | Takes orders when cut off from its side | 4 |
| Foraging | Outdoor • Environmental | map | Collects minerals from hexes further off | 6 |
| Hiding | Subterfuge • Stealth | map | In shadow, enemies see it only from nearer | 15 |
| Plate | Armor • Heavy | could | Takes less off its moves and defence for heavy armor | −14 |
| Rigid Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Soft Leather | Armor • Light | could | Light armor slows no one here, so nothing | −14 |
| Chain | Armor • Medium | could | Takes less off its moves and defence for medium armor | −14 |
| Jumping | Athletic • Brawn | could | Crosses one hex below land in a leap | −24 |
| Weight-lifting | Athletic • Brawn | could | Carries minerals home, or a damaged ally | −24 |
| Scaling | Athletic • Endurance | could | Attacks from below at no loss, if height ever counts | −6 |
| Sprinting | Athletic • Endurance | could | One long move, then a round without one | −6 |
| Swimming | Athletic • Endurance | could | Nothing now: below land is empty space, so Flying/Gliding does it | −6 |
| Acrobatics | Athletic • Gymnastics | could | Walks on past a unit it meets (as the perk Charge, with no kill) | −5 |
| Diving | Athletic • Gymnastics | could | Steps to a free hex when killed (the perk Evasive) | −5 |
| Tumbling | Athletic • Gymnastics | could | Steps back when it is stopped (the perk Retreat) | −5 |
| Sense Ambush | Awareness • Perceptions | could | The perks Sneak attack and Ambush do not work on it | 6 |
| Detect Traps | Awareness • Searching | could | Sees traps, if the game gets them | −5 |
| Reading Tracks | Awareness • Searching | could | Shows which units crossed a hex last round | −5 |
| Surveillance | Awareness • Searching | could | Sees better the longer it stands still | −5 |
| Tracking | Awareness • Searching | could | Keeps a unit it has seen in sight for a round more | −5 |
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
| Survival | Outdoor • Environmental | could | Costs no upkeep away from its provinces | −4 |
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
| Athletic Games (Brawn) | Athletic • Brawn | none |  | −24 |
| Athletic Games (Endurance) | Athletic • Endurance | none |  | −6 |
| Rowing | Athletic • Endurance | none |  | −6 |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none |  | −5 |
| Contortions | Athletic • Gymnastics | none |  | −5 |
| Juggling | Athletic • Gymnastics | none |  | −5 |
| Lie Perception | Awareness • Searching | none |  | −5 |
| Poison Perception | Awareness • Searching | none |  | −5 |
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

- **Frames, level 1:** Atlas 17%, Vector 17%, Titan 17%, Cinder 17%, Lancer 16%, Bastion 16%.
- **Armour:** light 50%, heavy 33%, medium 17%.
- **Main weapon:** cannon 21%, rifle 21%, lance 19%, hammer 19%, axe 12%, saber 10%.
- **Left hand:** nothing 39%, shield 37%, knife 24%.

### Parts

A robot's parts are items: each gives a bonus to what it helps, rolled from the table (`combat/hangar.js`).

| Part | Helps | Bonus, level 1 | Bonus, level 5 | Bonus, level 10 | Has one, level 1 |
|---|---|---:|---:|---:|---:|
| Main weapon | Attacks with it (OB) | +2.0 | +2.0 | +2.0 | 100% |
| Right arm | Attacks with the main weapon (OB) | +5.8 | +6.1 | +5.9 | 58% |
| Left arm | What it holds: defence with a shield, or attacks with the spare weapon | +5.7 | +6.1 | +5.9 | 61% |
| Torso | Body Development: the hull | +5.6 | +5.3 | +5.7 | 56% |
| Waist | Defence (DB) | +5.3 | +5.0 | +5.0 | 53% |
| Head | Stun Removal and Signaling | +5.2 | +5.2 | +5.2 | 53% |
| Sensor | Observation and Locate Hidden | +5.2 | +5.3 | +5.6 | 52% |
| Legs | Distance Running | +4.6 | +4.6 | +4.5 | 47% |
| Feet | Climbing, Flying/Gliding and Hiding | +4.6 | +4.6 | +4.5 | 48% |

### What they come to

| Figure | Level 1 | Level 5 | Level 10 |
|---|---:|---:|---:|
| OB (attack) | 55 | 100 | 128 |
| DB (defence) | 26 | 50 | 65 |
| Hull | 42 | 91 | 138 |
| Price | 13 | 29 | 49 |
| Upkeep | 2 | 6 | 11 |
| Moves | 1.65 | 3.41 | 4.22 |
| Sight, in hexes | 2.76 | 4.78 | 5.38 |
| Detects with the sensor | 3.15 | 4.96 | 5.58 |
| Hears the sensor's warning | 59% | 71% | 76% |
| Hides by, in hexes | 0.46 | 1.60 | 2.29 |
| Finds by, in hexes | 0.43 | 1.95 | 2.57 |
| Zone (collects), in hexes | 1.27 | 2.84 | 3.38 |
| Climbs above land | 50% | 98% | 100% |
| Glides over below land | 50% | 98% | 100% |
| Keeps in touch cut off | 36% | 98% | 100% |

Moves, robot by robot: level 1, 1: 54%, 2: 29%, 3: 15%, 4: 2%; level 5, 1: 2%, 2: 14%, 3: 31%, 4: 45%, 5: 7%; level 10, 2: 1%, 3: 11%, 4: 58%, 5: 26%, 6: 4%. A robot that loses a leg (the leg or its foot destroyed) takes −100 on running, climbing and gliding, and is left with no moves.

