# Skills at the extremes: every bonus against none

Written by `web/tools/skill-extremes.mjs`. Every skill is rolled 4000 times (an open-ended d100 + its total) by four
pairings of pilot and robot, and passes past 100, as a hide (Hiding) or the sensor (Alertness) does on the map:

- **No bonus**: every stat at 50 (bonus 0), nothing favoured; every part plain, no core.
- **Best pilot**: every stat at 100 (bonus +10) and favoured (+2), every skill favoured (+5); the plain robot.
- **Best robot**: the plain pilot; every part at +25 (the best a part rolls), its core and, for an athletic skill, its motor on the skill's category.
- **Both best**: the best pilot in the best robot.

Every pilot has the same ranks (a level 1 pilot's from adolescence, none learnt) and every robot the same light frame
(no burden), so only the bonuses differ. A part adds only to the skills it serves: the weapon to its OB, the sensor to
Observation and Locate Hidden, the feet to Climbing, Flying/Gliding and Hiding, the head to Signaling, the motor to
its athletic category, the core to its category. The skills with no use (could, none) count the pilot alone, as the game would.
Left out, having no stats to add: Power Point Development (Power Point Development), Spell list (Spells • Own Realm Closed Lists), Spell list (Spells • Own Realm Open Lists), Spell list (Spells • Own Realm Own Base Lists).

| Skill | Category | Use | No bonus: total | Best pilot: total | Best robot: total | Both best: total | No bonus: passes | Best pilot: passes | Best robot: passes | Both best: passes |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Saber | Weapon • 1-H Edged | fight | −10 | 38 | 15 | 63 | 5% | 38% | 15% | 62% |
| Axe | Weapon • 1-H Edged | fight | −10 | 38 | 15 | 63 | 4% | 38% | 16% | 62% |
| Lance | Weapon • Pole Arms | fight | −10 | 38 | 15 | 63 | 5% | 36% | 17% | 64% |
| Hammer | Weapon • 2-Handed | fight | −10 | 38 | 15 | 63 | 4% | 37% | 15% | 61% |
| Rifle | Weapon • Missile | fight | 25 | 73 | 50 | 98 | 26% | 72% | 50% | 95% |
| Cannon | Weapon • Missile Artillery | fight | 40 | 88 | 65 | 113 | 39% | 88% | 64% | 96% |
| Plate | Armor • Heavy | fight | −20 | 33 | 5 | 58 | 3% | 33% | 5% | 57% |
| Chain | Armor • Medium | fight | −20 | 33 | 5 | 58 | 4% | 32% | 5% | 58% |
| Weight-lifting | Athletic • Brawn | fight | −30 | 23 | 20 | 73 | 3% | 23% | 20% | 74% |
| Acrobatics | Athletic • Gymnastics | fight | −13 | 40 | 37 | 90 | 4% | 39% | 38% | 91% |
| Diving | Athletic • Gymnastics | fight | −13 | 40 | 37 | 90 | 4% | 40% | 39% | 90% |
| Tumbling | Athletic • Gymnastics | fight | −13 | 40 | 37 | 90 | 5% | 40% | 36% | 90% |
| Body Development | Body Development | fight | 34 | 75 | 59 | 100 | 34% | 75% | 58% | 95% |
| Swashbuckling | Combat Maneuvers | fight | 15 | 68 | 40 | 93 | 14% | 69% | 41% | 93% |
| Stun Removal | Self Control | fight | 5 | 58 | 30 | 83 | 5% | 58% | 31% | 83% |
| Jumping | Athletic • Brawn | map | −30 | 23 | 20 | 73 | 4% | 24% | 20% | 73% |
| Distance Running | Athletic • Endurance | map | −13 | 40 | 37 | 90 | 4% | 40% | 39% | 91% |
| Scaling | Athletic • Endurance | map | −13 | 40 | 37 | 90 | 4% | 41% | 36% | 90% |
| Sprinting | Athletic • Endurance | map | −13 | 40 | 37 | 90 | 4% | 39% | 36% | 89% |
| Swimming | Athletic • Endurance | map | −13 | 40 | 37 | 90 | 4% | 39% | 36% | 90% |
| Climbing | Athletic • Gymnastics | map | −13 | 40 | 62 | 115 | 4% | 40% | 62% | 95% |
| Flying/Gliding | Athletic • Gymnastics | map | −13 | 40 | 62 | 115 | 4% | 38% | 63% | 95% |
| Alertness | Awareness • Perceptions | map | 2 | 55 | 27 | 80 | 5% | 56% | 27% | 79% |
| Locate Hidden | Awareness • Searching | map | −13 | 40 | 37 | 90 | 4% | 40% | 37% | 90% |
| Observation | Awareness • Searching | map | −13 | 40 | 37 | 90 | 4% | 43% | 37% | 90% |
| Signaling | Communications | map | −13 | 40 | 37 | 90 | 4% | 40% | 37% | 90% |
| Foraging | Outdoor • Environmental | map | −11 | 42 | 14 | 67 | 5% | 41% | 14% | 66% |
| Hiding | Subterfuge • Stealth | map | 5 | 58 | 55 | 108 | 5% | 58% | 54% | 96% |
| Rigid Leather | Armor • Light | could | −20 | 33 | 5 | 58 | 4% | 32% | 5% | 58% |
| Soft Leather | Armor • Light | could | −20 | 33 | 5 | 58 | 4% | 34% | 5% | 58% |
| Sense Ambush | Awareness • Perceptions | could | 0 | 53 | 25 | 78 | 5% | 54% | 26% | 78% |
| Detect Traps | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 39% | 12% | 65% |
| Reading Tracks | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 40% | 12% | 65% |
| Surveillance | Awareness • Searching | could | −13 | 40 | 12 | 65 | 5% | 40% | 13% | 65% |
| Tracking | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 41% | 12% | 65% |
| Direction Sense | Awareness • Senses | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Sense Awareness | Awareness • Senses | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 50% |
| Situational Awareness | Awareness • Senses | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Quickdraw | Combat Maneuvers | could | −20 | 33 | 5 | 58 | 4% | 34% | 5% | 58% |
| Two-weapon Combat | Combat Maneuvers | could | −20 | 33 | 5 | 58 | 4% | 33% | 5% | 59% |
| Lip Reading | Communications | could | −13 | 40 | 12 | 65 | 5% | 40% | 13% | 66% |
| Metal-crafts | Crafts | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Stone-crafts | Crafts | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Bribery | Influence | could | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Diplomacy | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Duping | Influence | could | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Leadership | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Trading | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Fauna Lore | Lore • General | could | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 47% |
| Race Lore | Lore • General | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Region Lore | Lore • General | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Artifact Lore | Lore • Magical | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Undead Lore | Lore • Magical | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Metal Lore | Lore • Technical | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Stone Lore | Lore • Technical | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Tackling | Martial Arts • Striking | could | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 47% |
| Caving | Outdoor • Environmental | could | −11 | 42 | 14 | 67 | 5% | 43% | 14% | 66% |
| Hunting | Outdoor • Environmental | could | −11 | 42 | 14 | 67 | 4% | 42% | 15% | 66% |
| Star-gazing | Outdoor • Environmental | could | −11 | 42 | 14 | 67 | 4% | 43% | 14% | 67% |
| Survival | Outdoor • Environmental | could | −11 | 42 | 14 | 67 | 4% | 41% | 14% | 67% |
| Research | Science/Analytic • Basic | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Frenzy | Self Control | could | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Ambush | Subterfuge • Attack | could | −30 | 23 | −5 | 48 | 4% | 22% | 4% | 48% |
| Silent Attack | Subterfuge • Attack | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Camouflage | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Disarming Traps | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Disguise | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 47% |
| Setting Traps | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Picking Pockets | Subterfuge • Stealth | could | −13 | 40 | 12 | 65 | 5% | 39% | 11% | 66% |
| Stalking | Subterfuge • Stealth | could | −13 | 40 | 12 | 65 | 5% | 41% | 12% | 66% |
| First Aid | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Mapping | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Operating Equipment | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 47% |
| Orienteering | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 48% |
| Sailing | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Diagnostics | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Engineering | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 47% |
| Mechanition | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 48% |
| Mining | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Second Aid | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Administration | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 48% |
| Evaluate Armor | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Evaluate Weapon | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Navigation | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Tactics | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Scrounging | Urban | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Acting | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Dancing | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 49% |
| Mimery | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Mimicry | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 49% |
| Play Instrument | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Poetic Improvisation | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Singing | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Tale Telling | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Ventriloquism | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Music | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Painting | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Poetry | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Sculpting | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 49% |
| Athletic Games (Brawn) | Athletic • Brawn | none | −30 | 23 | 20 | 73 | 3% | 24% | 20% | 72% |
| Athletic Games (Endurance) | Athletic • Endurance | none | −13 | 40 | 37 | 90 | 5% | 39% | 36% | 90% |
| Rowing | Athletic • Endurance | none | −13 | 40 | 37 | 90 | 4% | 41% | 37% | 91% |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none | −13 | 40 | 37 | 90 | 4% | 41% | 35% | 90% |
| Contortions | Athletic • Gymnastics | none | −13 | 40 | 37 | 90 | 4% | 41% | 37% | 90% |
| Juggling | Athletic • Gymnastics | none | −13 | 40 | 37 | 90 | 4% | 39% | 36% | 91% |
| Lie Perception | Awareness • Searching | none | −13 | 40 | 12 | 65 | 4% | 39% | 12% | 65% |
| Poison Perception | Awareness • Searching | none | −13 | 40 | 12 | 65 | 4% | 40% | 12% | 64% |
| Time Sense | Awareness • Senses | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Mounted Combat | Combat Maneuvers | none | −20 | 33 | 5 | 58 | 4% | 32% | 5% | 59% |
| Language (spoken) | Communications | none | −13 | 40 | 12 | 65 | 4% | 39% | 12% | 64% |
| Language (written) | Communications | none | −13 | 40 | 12 | 65 | 4% | 40% | 13% | 64% |
| Cooking | Crafts | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| Leather-crafts | Crafts | none | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Other craft | Crafts | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| Rope Mastery | Crafts | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Wood-crafts | Crafts | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Directed attack | Directed Spells | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Interrogation | Influence | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Public Speaking | Influence | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Seduction | Influence | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Flora Lore | Lore • General | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Heraldry | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| History | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Philosophy | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 49% |
| Religion | Lore • General | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Spell Lore | Lore • Magical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Demon/Devil Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 45% |
| Dragon Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Faerie Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Xeno-Lores | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| Herb Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Lock Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Poison Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Trading Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 48% |
| Boxing | Martial Arts • Striking | none | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 47% |
| Animal Handling | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Animal Training | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Driving | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Riding | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Weather Watching | Outdoor • Environmental | none | −11 | 42 | 14 | 67 | 5% | 42% | 14% | 68% |
| Attunement | Power Awareness | none | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 47% |
| Read Runes | Power Awareness | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Basic Math | Science/Analytic • Basic | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Advanced Math | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Alchemy | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Anthropology | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 4% | 22% | 4% | 45% |
| Other specialized science | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Meditation | Self Control | none | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 48% |
| Mnemonics | Self Control | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Picking Locks | Subterfuge • Mechanics | none | −30 | 23 | −5 | 48 | 4% | 22% | 4% | 49% |
| Using/Removing Poison | Subterfuge • Mechanics | none | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 48% |
| Trickery | Subterfuge • Stealth | none | −13 | 40 | 12 | 65 | 5% | 39% | 12% | 66% |
| Begging | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Gambling | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Tactical Games | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 49% |
| Using Prepared Herbs | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Appraisal | Technical/Trade • Vocational | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 49% |
| Boat Pilot | Technical/Trade • Vocational | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Evaluate Metal | Technical/Trade • Vocational | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Evaluate Stone | Technical/Trade • Vocational | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Contacting | Urban | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Mingling | Urban | none | −30 | 23 | −5 | 48 | 3% | 24% | 6% | 47% |
| Streetwise | Urban | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |

## On average, over every skill

| Pairing | Total | Rolled | Passes |
|---|---:|---:|---:|
| No bonus | −23 | 27 | 4% |
| Best pilot | 30 | 80 | 30% |
| Best robot | 5 | 56 | 12% |
| Both best | 58 | 109 | 58% |

What the best pilot adds to a skill: 41 to 53. What the best robot adds: 25 to 75 (nothing to a skill no part serves).
Both: 66 to 128.

