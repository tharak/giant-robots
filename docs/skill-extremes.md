# Skills at the extremes: every bonus against none

Written by `web/tools/skill-extremes.mjs`. Every skill is rolled 4000 times (an open-ended d100 + its total) by four
pairings of pilot and robot, and passes past 100, as a hide (Hiding) does:

- **No bonus**: every stat at 50 (bonus 0), nothing favoured; every part plain.
- **Best pilot**: every stat at 100 (bonus +10) and favoured (+2), every skill favoured (+5); the plain robot.
- **Best robot**: the plain pilot; every part at +25 (the best a part rolls), and an attachment and a whole set that help it, if there are any.
- **Both best**: the best pilot in the best robot.

Every pilot is of level 1 (a rank in everything, two in what it favours) and every robot wears light armor (no
burden), so only the bonuses differ. A body part helps a whole category, an attachment its own skills.
The skills with no use (could, none) count as they would if the game used them.
Left out, having no stats to add: Power Point Development (Power Point Development), Spell list (Spells • Own Realm Closed Lists), Spell list (Spells • Own Realm Open Lists), Spell list (Spells • Own Realm Own Base Lists).

| Skill | Category | Use | No bonus: total | Best pilot: total | Best robot: total | Both best: total | No bonus: passes | Best pilot: passes | Best robot: passes | Both best: passes |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Saber | Weapon • 1-H Edged | used | 25 | 73 | 60 | 108 | 25% | 72% | 60% | 95% |
| Axe | Weapon • 1-H Edged | used | 25 | 73 | 60 | 108 | 24% | 72% | 61% | 96% |
| Lance | Weapon • Pole Arms | used | 25 | 73 | 50 | 98 | 25% | 72% | 51% | 95% |
| Hammer | Weapon • 2-Handed | used | 25 | 73 | 60 | 108 | 25% | 73% | 60% | 95% |
| Rifle | Weapon • Missile | used | 25 | 73 | 60 | 108 | 26% | 72% | 60% | 95% |
| Cannon | Weapon • Missile Artillery | used | 25 | 73 | 60 | 108 | 24% | 73% | 59% | 96% |
| Gun | Weapon • Missile | used | 25 | 73 | 60 | 108 | 25% | 73% | 60% | 95% |
| Drones | Weapon • Missile Artillery | used | 25 | 73 | 60 | 108 | 25% | 72% | 62% | 96% |
| Plate | Armor • Heavy | used | 15 | 73 | 15 | 73 | 15% | 74% | 14% | 74% |
| Chain | Armor • Medium | used | 15 | 73 | 15 | 73 | 14% | 74% | 15% | 74% |
| Jumping | Athletic • Brawn | used | 5 | 63 | 65 | 123 | 5% | 63% | 67% | 97% |
| Weight-lifting | Athletic • Brawn | used | 5 | 63 | 65 | 123 | 5% | 63% | 64% | 97% |
| Distance Running | Athletic • Endurance | used | 5 | 63 | 65 | 123 | 5% | 63% | 64% | 96% |
| Scaling | Athletic • Endurance | used | 5 | 63 | 65 | 123 | 5% | 64% | 65% | 97% |
| Sprinting | Athletic • Endurance | used | 5 | 63 | 65 | 123 | 5% | 63% | 65% | 96% |
| Swimming | Athletic • Endurance | used | 5 | 63 | 40 | 98 | 5% | 64% | 39% | 95% |
| Acrobatics | Athletic • Gymnastics | used | 5 | 63 | 65 | 123 | 5% | 63% | 66% | 96% |
| Climbing | Athletic • Gymnastics | used | 5 | 63 | 65 | 123 | 5% | 64% | 64% | 96% |
| Diving | Athletic • Gymnastics | used | 5 | 63 | 40 | 98 | 5% | 62% | 39% | 94% |
| Flying/Gliding | Athletic • Gymnastics | used | 5 | 63 | 65 | 123 | 4% | 63% | 64% | 96% |
| Tumbling | Athletic • Gymnastics | used | 5 | 63 | 65 | 123 | 5% | 63% | 65% | 96% |
| Alertness | Awareness • Perceptions | used | 1 | 55 | 26 | 80 | 5% | 54% | 27% | 79% |
| Locate Hidden | Awareness • Searching | used | 5 | 63 | 55 | 113 | 5% | 63% | 54% | 96% |
| Observation | Awareness • Searching | used | 5 | 63 | 55 | 113 | 5% | 64% | 54% | 96% |
| Body Development | Body Development | used | 34 | 81 | 34 | 81 | 35% | 81% | 34% | 80% |
| Swashbuckling | Combat Maneuvers | used | 15 | 73 | 15 | 73 | 15% | 74% | 15% | 73% |
| Signaling | Communications | used | 5 | 63 | 40 | 98 | 5% | 63% | 39% | 95% |
| Foraging | Outdoor • Environmental | used | 5 | 63 | 40 | 98 | 5% | 63% | 40% | 95% |
| Survival | Outdoor • Environmental | used | 5 | 63 | 40 | 98 | 5% | 63% | 39% | 95% |
| Stun Removal | Self Control | used | 5 | 63 | 15 | 73 | 5% | 64% | 15% | 73% |
| Hiding | Subterfuge • Stealth | used | 5 | 63 | 40 | 98 | 5% | 64% | 41% | 95% |
| Rigid Leather | Armor • Light | could | 15 | 73 | 15 | 73 | 14% | 73% | 15% | 73% |
| Soft Leather | Armor • Light | could | 15 | 73 | 15 | 73 | 15% | 74% | 15% | 73% |
| Sense Ambush | Awareness • Perceptions | could | 1 | 55 | 26 | 80 | 5% | 56% | 26% | 80% |
| Detect Traps | Awareness • Searching | could | 5 | 63 | 30 | 88 | 5% | 64% | 30% | 87% |
| Reading Tracks | Awareness • Searching | could | 5 | 63 | 30 | 88 | 5% | 64% | 30% | 88% |
| Surveillance | Awareness • Searching | could | 5 | 63 | 30 | 88 | 5% | 63% | 30% | 88% |
| Tracking | Awareness • Searching | could | 5 | 63 | 30 | 88 | 5% | 63% | 30% | 89% |
| Sense Awareness | Awareness • Senses | could | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 63% |
| Situational Awareness | Awareness • Senses | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 64% |
| Quickdraw | Combat Maneuvers | could | 15 | 73 | 15 | 73 | 16% | 73% | 16% | 74% |
| Two-weapon Combat | Combat Maneuvers | could | 15 | 73 | 15 | 73 | 14% | 72% | 14% | 72% |
| Lip Reading | Communications | could | 5 | 63 | 15 | 73 | 5% | 63% | 16% | 72% |
| Metal-crafts | Crafts | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Stone-crafts | Crafts | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Bribery | Influence | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Diplomacy | Influence | could | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 63% |
| Duping | Influence | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Leadership | Influence | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Trading | Influence | could | 5 | 63 | 5 | 63 | 5% | 65% | 5% | 63% |
| Race Lore | Lore • General | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Undead Lore | Lore • Magical | could | 5 | 63 | 5 | 63 | 5% | 62% | 6% | 63% |
| Tackling | Martial Arts • Striking | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 62% |
| Star-gazing | Outdoor • Environmental | could | 5 | 63 | 15 | 73 | 5% | 62% | 15% | 73% |
| Research | Science/Analytic • Basic | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Frenzy | Self Control | could | 5 | 63 | 15 | 73 | 5% | 63% | 15% | 74% |
| Ambush | Subterfuge • Attack | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Silent Attack | Subterfuge • Attack | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 62% |
| Camouflage | Subterfuge • Mechanics | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Disarming Traps | Subterfuge • Mechanics | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Disguise | Subterfuge • Mechanics | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Setting Traps | Subterfuge • Mechanics | could | 5 | 63 | 5 | 63 | 6% | 63% | 5% | 62% |
| Picking Pockets | Subterfuge • Stealth | could | 5 | 63 | 15 | 73 | 5% | 63% | 14% | 73% |
| Stalking | Subterfuge • Stealth | could | 5 | 63 | 15 | 73 | 5% | 63% | 15% | 72% |
| First Aid | Technical/Trade • General | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 64% |
| Operating Equipment | Technical/Trade • General | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Orienteering | Technical/Trade • General | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 62% |
| Sailing | Technical/Trade • General | could | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 63% |
| Diagnostics | Technical/Trade • Professional | could | 5 | 63 | 5 | 63 | 6% | 62% | 5% | 64% |
| Engineering | Technical/Trade • Professional | could | 5 | 63 | 5 | 63 | 6% | 64% | 5% | 64% |
| Mining | Technical/Trade • Professional | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Second Aid | Technical/Trade • Professional | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Administration | Technical/Trade • Vocational | could | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Evaluate Armor | Technical/Trade • Vocational | could | 5 | 63 | 5 | 63 | 6% | 63% | 4% | 63% |
| Evaluate Weapon | Technical/Trade • Vocational | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Navigation | Technical/Trade • Vocational | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Tactics | Technical/Trade • Vocational | could | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 62% |
| Scrounging | Urban | could | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Acting | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Dancing | Artistic • Active | none | 5 | 63 | 5 | 63 | 6% | 64% | 6% | 62% |
| Mimery | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 64% |
| Mimicry | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Play Instrument | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Poetic Improvisation | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 65% | 5% | 63% |
| Singing | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Tale Telling | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Ventriloquism | Artistic • Active | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Music | Artistic • Passive | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Painting | Artistic • Passive | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Poetry | Artistic • Passive | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Sculpting | Artistic • Passive | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Athletic Games (Brawn) | Athletic • Brawn | none | 5 | 63 | 40 | 98 | 5% | 62% | 41% | 95% |
| Athletic Games (Endurance) | Athletic • Endurance | none | 5 | 63 | 40 | 98 | 6% | 62% | 40% | 95% |
| Rowing | Athletic • Endurance | none | 5 | 63 | 40 | 98 | 5% | 63% | 40% | 95% |
| Athletic Games (Gymnastics) | Athletic • Gymnastics | none | 5 | 63 | 40 | 98 | 5% | 61% | 42% | 95% |
| Contortions | Athletic • Gymnastics | none | 5 | 63 | 40 | 98 | 5% | 62% | 40% | 95% |
| Juggling | Athletic • Gymnastics | none | 5 | 63 | 40 | 98 | 5% | 63% | 41% | 95% |
| Lie Perception | Awareness • Searching | none | 5 | 63 | 30 | 88 | 5% | 63% | 29% | 89% |
| Poison Perception | Awareness • Searching | none | 5 | 63 | 30 | 88 | 5% | 63% | 29% | 89% |
| Direction Sense | Awareness • Senses | none | 5 | 63 | 5 | 63 | 5% | 63% | 4% | 62% |
| Time Sense | Awareness • Senses | none | 5 | 63 | 5 | 63 | 6% | 62% | 4% | 62% |
| Mounted Combat | Combat Maneuvers | none | 15 | 73 | 15 | 73 | 14% | 74% | 16% | 74% |
| Language (spoken) | Communications | none | 5 | 63 | 15 | 73 | 6% | 64% | 15% | 73% |
| Language (written) | Communications | none | 5 | 63 | 15 | 73 | 5% | 63% | 14% | 73% |
| Cooking | Crafts | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 64% |
| Leather-crafts | Crafts | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Other craft | Crafts | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Rope Mastery | Crafts | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Wood-crafts | Crafts | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 64% |
| Directed attack | Directed Spells | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 61% |
| Interrogation | Influence | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Public Speaking | Influence | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Seduction | Influence | none | 5 | 63 | 5 | 63 | 6% | 64% | 5% | 62% |
| Fauna Lore | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 61% | 5% | 62% |
| Flora Lore | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 64% |
| Heraldry | Lore • General | none | 5 | 63 | 5 | 63 | 6% | 63% | 5% | 63% |
| History | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Philosophy | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 61% |
| Region Lore | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Religion | Lore • General | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Artifact Lore | Lore • Magical | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Spell Lore | Lore • Magical | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 62% |
| Demon/Devil Lore | Lore • Obscure | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Dragon Lore | Lore • Obscure | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Faerie Lore | Lore • Obscure | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 64% |
| Xeno-Lores | Lore • Obscure | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Herb Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 4% | 61% | 5% | 61% |
| Lock Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Metal Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Poison Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 5% | 61% | 5% | 63% |
| Stone Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 6% | 62% | 5% | 64% |
| Trading Lore | Lore • Technical | none | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 62% |
| Boxing | Martial Arts • Striking | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Animal Handling | Outdoor • Animal | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Animal Training | Outdoor • Animal | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Driving | Outdoor • Animal | none | 5 | 63 | 5 | 63 | 5% | 63% | 4% | 63% |
| Riding | Outdoor • Animal | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Caving | Outdoor • Environmental | none | 5 | 63 | 15 | 73 | 4% | 62% | 15% | 72% |
| Hunting | Outdoor • Environmental | none | 5 | 63 | 15 | 73 | 5% | 63% | 15% | 74% |
| Weather Watching | Outdoor • Environmental | none | 5 | 63 | 15 | 73 | 5% | 63% | 15% | 73% |
| Attunement | Power Awareness | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 64% |
| Read Runes | Power Awareness | none | 5 | 63 | 5 | 63 | 6% | 63% | 5% | 63% |
| Basic Math | Science/Analytic • Basic | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Advanced Math | Science/Analytic • Specialized | none | 5 | 63 | 5 | 63 | 5% | 63% | 4% | 63% |
| Alchemy | Science/Analytic • Specialized | none | 5 | 63 | 5 | 63 | 5% | 64% | 4% | 63% |
| Anthropology | Science/Analytic • Specialized | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 61% |
| Other specialized science | Science/Analytic • Specialized | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Meditation | Self Control | none | 5 | 63 | 15 | 73 | 5% | 64% | 14% | 73% |
| Mnemonics | Self Control | none | 5 | 63 | 15 | 73 | 5% | 64% | 14% | 74% |
| Picking Locks | Subterfuge • Mechanics | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Using/Removing Poison | Subterfuge • Mechanics | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Trickery | Subterfuge • Stealth | none | 5 | 63 | 15 | 73 | 5% | 62% | 15% | 74% |
| Begging | Technical/Trade • General | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 64% |
| Gambling | Technical/Trade • General | none | 5 | 63 | 5 | 63 | 4% | 63% | 4% | 64% |
| Mapping | Technical/Trade • General | none | 5 | 63 | 5 | 63 | 5% | 63% | 6% | 64% |
| Tactical Games | Technical/Trade • General | none | 5 | 63 | 5 | 63 | 5% | 62% | 6% | 62% |
| Using Prepared Herbs | Technical/Trade • General | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Mechanition | Technical/Trade • Professional | none | 5 | 63 | 5 | 63 | 5% | 64% | 5% | 63% |
| Appraisal | Technical/Trade • Vocational | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 62% |
| Boat Pilot | Technical/Trade • Vocational | none | 5 | 63 | 5 | 63 | 5% | 63% | 5% | 63% |
| Evaluate Metal | Technical/Trade • Vocational | none | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 64% |
| Evaluate Stone | Technical/Trade • Vocational | none | 5 | 63 | 5 | 63 | 5% | 65% | 6% | 63% |
| Contacting | Urban | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 63% |
| Mingling | Urban | none | 5 | 63 | 5 | 63 | 5% | 62% | 5% | 62% |
| Streetwise | Urban | none | 5 | 63 | 5 | 63 | 4% | 63% | 5% | 63% |

## On average, over every skill

| Pairing | Total | Rolled | Passes |
|---|---:|---:|---:|
| No bonus | 7 | 57 | 7% |
| Best pilot | 64 | 114 | 64% |
| Best robot | 17 | 67 | 17% |
| Both best | 74 | 125 | 72% |

What the best pilot adds to a skill: 47 to 58. What the best robot adds: 0 to 60 (nothing to a skill no part serves).
Both: 47 to 118.

