# Skills at the extremes: every bonus against none

Written by `web/tools/skill-extremes.mjs`. Every skill is rolled 4000 times (an open-ended d100 + its total) by four
pairings of pilot and robot, and passes past 100, as a hide (Hiding) does:

- **No bonus**: every stat at 50 (bonus 0), nothing favoured; every part plain.
- **Best pilot**: every stat at 100 (bonus +10) and favoured (+2), every skill favoured (+5); the plain robot.
- **Best robot**: the plain pilot; every part at +25 (the best a part rolls), its core on the skill's category, and an attachment and a whole set that help it, if there are any.
- **Both best**: the best pilot in the best robot.

Every pilot has the same ranks (a level 1 pilot's from adolescence, none learnt) and every robot the same light frame
(no burden), so only the bonuses differ. The best robot wears a body part that helps the skill,
if any set has one; each attachment adds to its own skills, the core to its category.
 The skills with no use (could, none) count the pilot alone, as the game would.
Left out, having no stats to add: Power Point Development (Power Point Development), Spell list (Spells • Own Realm Closed Lists), Spell list (Spells • Own Realm Open Lists), Spell list (Spells • Own Realm Own Base Lists).

| Skill | Category | Use | No bonus: total | Best pilot: total | Best robot: total | Both best: total | No bonus: passes | Best pilot: passes | Best robot: passes | Both best: passes |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Saber | Weapon • 1-H Edged | used | −10 | 38 | 70 | 118 | 5% | 38% | 70% | 96% |
| Axe | Weapon • 1-H Edged | used | −10 | 38 | 70 | 118 | 4% | 38% | 70% | 96% |
| Lance | Weapon • Pole Arms | used | −10 | 38 | 65 | 113 | 5% | 36% | 66% | 96% |
| Hammer | Weapon • 2-Handed | used | 11 | 59 | 91 | 139 | 11% | 59% | 91% | 97% |
| Rifle | Weapon • Missile | used | −10 | 38 | 70 | 118 | 5% | 37% | 69% | 96% |
| Cannon | Weapon • Missile Artillery | used | 40 | 88 | 120 | 168 | 39% | 88% | 96% | 98% |
| Plate | Armor • Heavy | used | −20 | 33 | 30 | 83 | 3% | 33% | 30% | 81% |
| Chain | Armor • Medium | used | −20 | 33 | 30 | 83 | 4% | 32% | 30% | 83% |
| Jumping | Athletic • Brawn | used | −30 | 23 | 50 | 103 | 3% | 23% | 49% | 95% |
| Weight-lifting | Athletic • Brawn | used | −30 | 23 | 25 | 78 | 3% | 23% | 25% | 78% |
| Distance Running | Athletic • Endurance | used | −13 | 40 | 67 | 120 | 4% | 40% | 69% | 96% |
| Scaling | Athletic • Endurance | used | −13 | 40 | 67 | 120 | 5% | 40% | 67% | 97% |
| Sprinting | Athletic • Endurance | used | −13 | 40 | 67 | 120 | 4% | 40% | 67% | 96% |
| Swimming | Athletic • Endurance | used | −13 | 40 | 42 | 95 | 4% | 41% | 43% | 95% |
| Acrobatics | Athletic • Gymnastics | used | −13 | 40 | 67 | 120 | 4% | 41% | 67% | 96% |
| Climbing | Athletic • Gymnastics | used | −13 | 40 | 67 | 120 | 5% | 41% | 66% | 96% |
| Diving | Athletic • Gymnastics | used | −13 | 40 | 42 | 95 | 4% | 40% | 44% | 96% |
| Flying/Gliding | Athletic • Gymnastics | used | −13 | 40 | 67 | 120 | 4% | 41% | 66% | 96% |
| Tumbling | Athletic • Gymnastics | used | −13 | 40 | 67 | 120 | 4% | 39% | 66% | 96% |
| Alertness | Awareness • Perceptions | used | 2 | 55 | 52 | 105 | 4% | 55% | 51% | 96% |
| Locate Hidden | Awareness • Searching | used | −13 | 40 | 62 | 115 | 4% | 40% | 62% | 95% |
| Observation | Awareness • Searching | used | −13 | 40 | 62 | 115 | 4% | 38% | 63% | 95% |
| Body Development | Body Development | used | 28 | 69 | 58 | 99 | 28% | 69% | 58% | 95% |
| Swashbuckling | Combat Maneuvers | used | 15 | 68 | 40 | 93 | 15% | 69% | 40% | 93% |
| Signaling | Communications | used | −13 | 40 | 67 | 120 | 4% | 43% | 67% | 96% |
| Foraging | Outdoor • Environmental | used | −11 | 42 | 69 | 122 | 4% | 42% | 69% | 96% |
| Survival | Outdoor • Environmental | used | −11 | 42 | 69 | 122 | 5% | 41% | 68% | 96% |
| Stun Removal | Self Control | used | −30 | 23 | 0 | 53 | 4% | 23% | 5% | 54% |
| Hiding | Subterfuge • Stealth | used | 5 | 58 | 85 | 138 | 5% | 58% | 86% | 97% |
| Rigid Leather | Armor • Light | could | −20 | 33 | 5 | 58 | 4% | 34% | 5% | 58% |
| Soft Leather | Armor • Light | could | −20 | 33 | 5 | 58 | 4% | 33% | 5% | 58% |
| Sense Ambush | Awareness • Perceptions | could | 0 | 53 | 25 | 78 | 5% | 53% | 25% | 78% |
| Detect Traps | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 40% | 12% | 65% |
| Reading Tracks | Awareness • Searching | could | −13 | 40 | 12 | 65 | 5% | 40% | 13% | 65% |
| Surveillance | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 41% | 12% | 65% |
| Tracking | Awareness • Searching | could | −13 | 40 | 12 | 65 | 4% | 40% | 12% | 65% |
| Sense Awareness | Awareness • Senses | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 50% |
| Situational Awareness | Awareness • Senses | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Quickdraw | Combat Maneuvers | could | −20 | 33 | 5 | 58 | 4% | 34% | 5% | 58% |
| Two-weapon Combat | Combat Maneuvers | could | −20 | 33 | 5 | 58 | 4% | 33% | 5% | 59% |
| Lip Reading | Communications | could | −13 | 40 | 17 | 70 | 5% | 40% | 17% | 71% |
| Metal-crafts | Crafts | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Stone-crafts | Crafts | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Bribery | Influence | could | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Diplomacy | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Duping | Influence | could | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Leadership | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Trading | Influence | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Race Lore | Lore • General | could | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 47% |
| Undead Lore | Lore • Magical | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Tackling | Martial Arts • Striking | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Star-gazing | Outdoor • Environmental | could | −11 | 42 | 19 | 72 | 5% | 42% | 19% | 73% |
| Research | Science/Analytic • Basic | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Frenzy | Self Control | could | −30 | 23 | 0 | 53 | 3% | 23% | 5% | 53% |
| Ambush | Subterfuge • Attack | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Silent Attack | Subterfuge • Attack | could | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 47% |
| Camouflage | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Disarming Traps | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Disguise | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 48% |
| Setting Traps | Subterfuge • Mechanics | could | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Picking Pockets | Subterfuge • Stealth | could | −13 | 40 | 17 | 70 | 4% | 41% | 16% | 70% |
| Stalking | Subterfuge • Stealth | could | −13 | 40 | 17 | 70 | 5% | 40% | 16% | 70% |
| First Aid | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 4% | 22% | 4% | 48% |
| Operating Equipment | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Orienteering | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Sailing | Technical/Trade • General | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Diagnostics | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 47% |
| Engineering | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Mining | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Second Aid | Technical/Trade • Professional | could | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Administration | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Evaluate Armor | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 48% |
| Evaluate Weapon | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 47% |
| Navigation | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 48% |
| Tactics | Technical/Trade • Vocational | could | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Scrounging | Urban | could | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Acting | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 47% |
| Dancing | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 48% |
| Mimery | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Mimicry | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Play Instrument | Artistic • Active | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 48% |
| Poetic Improvisation | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Singing | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Tale Telling | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Ventriloquism | Artistic • Active | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Music | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Painting | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Poetry | Artistic • Passive | none | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 49% |
| Sculpting | Artistic • Passive | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Athletic Games (Brawn) | Athletic • Brawn | none | −30 | 23 | 0 | 53 | 3% | 23% | 5% | 53% |
| Athletic Games (Endurance) | Athletic • Endurance | none | −13 | 40 | 17 | 70 | 5% | 40% | 16% | 70% |
| Rowing | Athletic • Endurance | none | −13 | 40 | 17 | 70 | 4% | 41% | 18% | 69% |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none | −13 | 40 | 17 | 70 | 5% | 40% | 18% | 70% |
| Contortions | Athletic • Gymnastics | none | −13 | 40 | 17 | 70 | 4% | 41% | 18% | 69% |
| Juggling | Athletic • Gymnastics | none | −13 | 40 | 17 | 70 | 4% | 40% | 18% | 70% |
| Lie Perception | Awareness • Searching | none | −13 | 40 | 12 | 65 | 4% | 40% | 12% | 65% |
| Poison Perception | Awareness • Searching | none | −13 | 40 | 12 | 65 | 4% | 40% | 13% | 66% |
| Direction Sense | Awareness • Senses | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Time Sense | Awareness • Senses | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 49% |
| Mounted Combat | Combat Maneuvers | none | −20 | 33 | 5 | 58 | 4% | 34% | 4% | 56% |
| Language (spoken) | Communications | none | −13 | 40 | 17 | 70 | 5% | 39% | 16% | 70% |
| Language (written) | Communications | none | −13 | 40 | 17 | 70 | 4% | 41% | 18% | 70% |
| Cooking | Crafts | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 47% |
| Leather-crafts | Crafts | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Other craft | Crafts | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 49% |
| Rope Mastery | Crafts | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 48% |
| Wood-crafts | Crafts | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Directed attack | Directed Spells | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Interrogation | Influence | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Public Speaking | Influence | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 47% |
| Seduction | Influence | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 47% |
| Fauna Lore | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| Flora Lore | Lore • General | none | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 47% |
| Heraldry | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| History | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Philosophy | Lore • General | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Region Lore | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Religion | Lore • General | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Artifact Lore | Lore • Magical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Spell Lore | Lore • Magical | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Demon/Devil Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Dragon Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Faerie Lore | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 48% |
| Xeno-Lores | Lore • Obscure | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 49% |
| Herb Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Lock Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Metal Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 45% |
| Poison Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Stone Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Trading Lore | Lore • Technical | none | −30 | 23 | −5 | 48 | 3% | 22% | 4% | 48% |
| Boxing | Martial Arts • Striking | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Animal Handling | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 47% |
| Animal Training | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
| Driving | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 4% | 22% | 5% | 48% |
| Riding | Outdoor • Animal | none | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 47% |
| Caving | Outdoor • Environmental | none | −11 | 42 | 19 | 72 | 5% | 42% | 18% | 71% |
| Hunting | Outdoor • Environmental | none | −11 | 42 | 19 | 72 | 5% | 42% | 19% | 71% |
| Weather Watching | Outdoor • Environmental | none | −11 | 42 | 19 | 72 | 4% | 41% | 20% | 71% |
| Attunement | Power Awareness | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 49% |
| Read Runes | Power Awareness | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Basic Math | Science/Analytic • Basic | none | −30 | 23 | −5 | 48 | 4% | 24% | 4% | 47% |
| Advanced Math | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 48% |
| Alchemy | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 22% | 5% | 47% |
| Anthropology | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 47% |
| Other specialized science | Science/Analytic • Specialized | none | −30 | 23 | −5 | 48 | 3% | 24% | 4% | 49% |
| Meditation | Self Control | none | −30 | 23 | 0 | 53 | 4% | 22% | 5% | 50% |
| Mnemonics | Self Control | none | −30 | 23 | 0 | 53 | 3% | 24% | 5% | 53% |
| Picking Locks | Subterfuge • Mechanics | none | −30 | 23 | −5 | 48 | 4% | 23% | 4% | 48% |
| Using/Removing Poison | Subterfuge • Mechanics | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Trickery | Subterfuge • Stealth | none | −13 | 40 | 17 | 70 | 5% | 39% | 17% | 70% |
| Begging | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 4% | 24% | 5% | 48% |
| Gambling | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 4% | 23% | 5% | 49% |
| Mapping | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 5% | 48% |
| Tactical Games | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 23% | 4% | 48% |
| Using Prepared Herbs | Technical/Trade • General | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 49% |
| Mechanition | Technical/Trade • Professional | none | −30 | 23 | −5 | 48 | 3% | 24% | 5% | 48% |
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
| Best pilot | 29 | 80 | 29% |
| Best robot | 10 | 60 | 16% |
| Both best | 63 | 113 | 59% |

What the best pilot adds to a skill: 41 to 53. What the best robot adds: 25 to 80 (nothing to a skill no part serves).
Both: 71 to 133.

