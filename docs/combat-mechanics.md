# The robots' and pilots' stats, skills and combat, after Rolemaster

What `web/stat-lab.html` and `web/hangar.html` play, as the code has it on 2026-12-21 (`web/js/combat/percentile.js`, and
`skills.js` for the map). For where the rules come from, what is ours and how the fights turn out, see
[stat-systems.md](stat-systems.md). The main game (`web/game.html`) plays it too, on its map: see [On the map](#on-the-map) and `RULES.md`.

## Robots and pilots

**A pilot is a whole Rolemaster character. A robot is what they wear: armor, and parts that are items.** Every
total is the pilot's skill plus the robot's bonus:

> ranks (pilot) + stats (pilot) + the Fighter's bonus (pilot) + **item bonus (robot)** − what armor, damage and wounds take

| | Pilot | Robot |
|---|---|---|
| Has | Ten stats, ranks in categories and skills | An armor type, weapons, and items from +5 to +25 |
| Bought with | 660 stat points, then development points | 60 points of items |
| Gets better by | Experience: new ranks each level | Better parts |
| Hurt | By every critical its robot takes: A 1, B 2, C 3, D 4, E 5 wounds. Each is −2 on every skill | Part by part: each step of damage takes a quarter of the item's bonus |
| Out | At 6 + Self discipline's bonus in wounds, it is knocked out, and the robot stops with it | Hull at 0, chest destroyed or a breach |
| When the robot is lost | Ejects: d100 + 3 × Agility's bonus − 3 a wound − 40 in a breach. 50 is safe, under it hurt; **only in a breach, under 20 is death** | |

Empathy's bonus is the bond with the robot: it counts on every skill. **For now the same test pilot sits in every
robot**, trained the same with whatever weapons it holds, so that only the robots differ.

## What each part helps

As the book has it, a "+10 item" adds 10 to any skill it is used with (table T-1.5).

**A frame with a core in it is a working robot, naked.** The frame gives the armor. Every other part only adds bonuses, each to skills.

| Slot | Made of | Helps |
|---|---|---|
| Core | chest, where the reactor is | Every skill of one category, rolled with it: a weapon's, an athletic one, Body Development, an armor's and so on. Each frame comes with a plain one, which helps nothing |
| Head, chest, waist, arms, legs | the part of that name; a leg has its foot too | The skill its set says: see the sets |

**The twelve sets** (`web/js/combat/sets.js`), one for each sign of the zodiac. A set has seven body parts and a weapon, and each
helps a skill that suits the set. **There are no other body parts.** Any fits any frame. Of two body parts that help the same skill the
better counts; a body part and an attachment that help the same skill both count. A bonus fades as its part is damaged.

**Three items of one set, its weapon too, add 5 to every skill of the set's category; all eight add 10.** A destroyed part no longer
counts, nor what is on it. Two sets of three count both. The plain weapon a pilot brings is of no set.

| Set | Theme | Set bonus |
|---|---|---|
| Aries, the ram | Charges, and rams what it reaches | Athletic • Brawn |
| Taurus, the bull | Slow, thick and hard-hitting | Weapon • 2-Handed |
| Gemini, the twins | Two blades of one skill, and always in touch | Communications |
| Cancer, the crab | A shell that outlasts the fight | Body Development |
| Leo, the lion | Leads from the front, blade in hand | Weapon • 1-H Edged |
| Virgo, the maiden | Reaps the land and lives off it | Outdoor • Environmental |
| Libra, the scales | Never off balance, on the ground or over it | Athletic • Gymnastics |
| Scorpio, the scorpion | Hides, grips and stings | Subterfuge • Stealth |
| Sagittarius, the archer | Runs, sees far and shoots | Weapon • Missile |
| Capricorn, the sea-goat | Climbs anything and does not flinch | Self Control |
| Aquarius, the water-bearer | Pours fire from afar behind a shield | Weapon • Missile Artillery |
| Pisces, the fishes | Swims the nebulae unseen | Athletic • Endurance |

| Set | Head | Chest | Waist | Right arm | Left arm | Right leg | Left leg | Weapon |
|---|---|---|---|---|---|---|---|---|
| Aries | Ram horns: Weight-lifting | Fleece mantle: Body Development | Charger waist: Jumping | Butting shoulder: Lance | Bracing arm: Stun Removal | Trampling hoof: Sprinting | Driving hoof: Distance Running | Battering ram: Lance |
| Taurus | Bull horns: Weight-lifting | Ox chest: Body Development | Yoke belt: Plate | Goring arm: Hammer | Anvil arm: Stun Removal | Stamping hoof: Distance Running | Plough hoof: Foraging | Stampede maul: Hammer |
| Gemini | Twin visor: Observation | Mirror chest: Swashbuckling | Joined waist: Acrobatics | Castor's arm: Knife | Pollux's arm: Signaling | Castor's stride: Sprinting | Pollux's stride: Tumbling | Twin daggers: Knife |
| Cancer | Stalk eyes: Alertness | Carapace: Body Development | Shell girdle: Chain | Crusher claw: Hammer | Cutter claw: Swashbuckling | Sidestep leg: Tumbling | Tidal leg: Swimming | Shell crusher: Hammer |
| Leo | Mane crest: Signaling | Proud chest: Stun Removal | Tail guard: Swashbuckling | Right paw: Saber | Left paw: Climbing | Pouncing leg: Jumping | Prowling leg: Hiding | King's fang: Saber |
| Virgo | Wheat crown: Alertness | Harvest robe: Survival | Sheaf sash: Swashbuckling | Reaping arm: Axe | Gathering arm: Foraging | Furrow step: Distance Running | Orchard step: Climbing | Harvest scythe: Axe |
| Libra | Pointer crest: Observation | Fulcrum chest: Stun Removal | Beam waist: Acrobatics | Right pan: Saber | Left pan: Swashbuckling | Plumb leg: Tumbling | Counterweight leg: Flying/Gliding | Blade of justice: Saber |
| Scorpio | Many-eyed mask: Locate Hidden | Chitin plate: Body Development | Tail coil: Swashbuckling | Pincer arm: Scaling | Venom arm: Knife | Skittering leg: Climbing | Burrowing leg: Hiding | Stinger: Knife |
| Sagittarius | Hunter's hood: Observation | Quiver chest: Survival | Centaur waist: Jumping | Drawing arm: Rifle | Bow arm: Locate Hidden | Galloping leg: Distance Running | Cantering leg: Sprinting | Centaur's bow: Rifle |
| Capricorn | Ibex horns: Weight-lifting | Crag chest: Plate | Fishtail waist: Swimming | Summit arm: Scaling | Ledge arm: Lance | Cliff hoof: Climbing | Scree hoof: Jumping | Horn pike: Lance |
| Aquarius | Rain visor: Locate Hidden | Urn chest: Body Development | Spillway waist: Diving | Pouring arm: Cannon | Vessel arm: Foraging | Current leg: Swimming | Eddy leg: Flying/Gliding | Flood cannon: Cannon |
| Pisces | Gill mask: Swimming | Scale chest: Chain | Ribbon waist: Diving | Right fin: Lance | Left fin: Tumbling | Upstream fluke: Sprinting | Downstream fluke: Hiding | Trident: Lance |

**Attachments** are no part of the body, but are fixed on one, on a mount of their own size: the head's is light, those of arms,
waist and legs medium, the back's heavy. The back belongs to the chest, and is damaged with it. Each place takes one. Its bonus fades with the part it is on, and of two
that help the same skill the better counts.

| Attachment | Size | Helps |
|---|---|---|
| Sensor | light | Observation, Locate Hidden |
| Antenna | light | Signaling |
| Camouflage | heavy | Hiding |
| Propulsor | medium | Distance Running, Sprinting |
| Grapple | medium | Climbing, Scaling |
| Gyro | medium | Acrobatics, Tumbling |
| Jetpack | heavy | Flying/Gliding, Jumping |
| Plating | heavy | Body Development: the hull |
| Cargo pack | heavy | Foraging, Survival |
| Knife | light | Knife |
| Saber, Hammer | medium | The skill of the same name |
| Axe, Lance, Rifle, Cannon | heavy | The skill of the same name |
| Shield | medium | Swashbuckling, all of it defence (DB), and 20 more |

**A weapon is an attachment** like the others. A robot may carry several, and fights with the one that is best in its pilot's hands
(its attack, and how hard it hits) of those that still work: one is lost when the part it is on is destroyed, or for an arm its hand.
With none left, it rams. A heavy weapon goes on the back, so it is never lost before the robot, but takes the place of a jetpack,
plating, camouflage or cargo pack.

The lab's six robots, whose cores help one athletic category and whose sensors are on the head:

| Robot | Core | Head | Chest | Waist | Each arm | Each leg | Weapon | Second | Sensor |
|---|---|---|---|---|---|---|---|---|---|
| Atlas | +10 Brawn | +10 | +10 |  | +5 | +5 | Saber +5 | Shield +5 | +10 |
| Lancer | +15 Endurance | +5 | +5 | +10 | +5 | +15 | Lance +5 | Knife |  |
| Bastion | +10 Endurance | +10 | +15 |  | +5 |  | Hammer +10 |  | +10 |
| Cinder | +10 Gymnastics | +5 | +5 | +10 | +10 | +15 | Axe +5 | Knife |  |
| Titan | +5 Endurance | +5 | +15 |  | +5 |  | Cannon +10 |  | +20 |
| Vector | +5 Gymnastics | +5 | +5 | +5 | +5 | +10 | Rifle +10 |   | +15 |

## How each holds the other back

| | A good pilot in a poor robot | A poor pilot in a good robot |
|---|---|---|
| Reaction | Medium armor takes 10 and heavy 20 off what Quickness gives (3 × its bonus), never more than there is: the book's Armor Quickness Penalty | A slow pilot has nothing for a light robot to use |
| Detection | Sees only as far as their own Observation | The sensor detects further than they see. There it only gives a warning, and they notice it on an open-ended d100 + Alertness past 50 |
| Any skill | No bonus from the part | A skill with no ranks starts at −30, more than any part gives back |

What a slow pilot costs each robot, in fights won over 1000 of each pair, with the same pilot in both:

| Pilot | Atlas | Lancer | Bastion | Cinder | Titan | Vector |
|---|---|---|---|---|---|---|
| Quickness 85 | 48% | 51% | 48% | 52% | 48% | 53% |
| Quickness 40 | 57% | 40% | 63% | 40% | 63% | 38% |

## Making a character

Rolemaster's steps, and what they become:

| Step in the book | For the pilot | For the robot |
|---|---|---|
| 1. Race: stat bonuses, background options | Rolled pilots: +2 on the bonus of two random stats in place of a race | |
| 2. Profession: costs and bonuses | One for all, the Fighter's. What sets rolled pilots apart is what they prefer | |
| 3. Stats: 660 points; above 90, 90 + the square of the rest | As the book | None |
| 4. Potential stats, and stat gain each level | Rolled pilots have both: a gain roll for every stat at each new level | |
| 5. Adolescence: free ranks (T-1.6) | As the book, for the skills used. The 12 hobby ranks are not used yet | |
| 6. Background options (T-1.5): special items, +5 to +20 | Not used yet: six for a Common Man | **Its parts are these items**, rolled with this table's odds |
| 7. Apprenticeship: development points, the average of Ag, Co, Me, Re and SD | As the book: two ranks a level at most | |
| 8. Equipment: armor, weapons | | Its armor and weapons |
| New levels: development points again | Rolled pilots grow by themselves, with the experience of their battles | Better items, won or from the shop |

The book prices an item by its bonus (T-5.3): +5 costs 10 times the plain item, +10 50 times, +15 250, +20 1000 and +25
5000. Prices that steep would make a great part a treasure; the lab only counts bonuses, up to +25.

## What a player starts with

`web/hangar.html` rolls it: **3 pilots, 3 frames and 20 parts**, and each pilot brings a weapon of the kind it knows best, with no bonus. The player seats a pilot in each frame and equips it, then
fights three against three [on a map](#battles-on-a-map). A frame is a robot with nothing on it: its armor and its looks. The enemy has the other three
frames, with pilots and parts rolled the same way. The code is `web/js/combat/hangar.js`.

**A pilot is never built, only rolled:**

| Step | Roll | From |
|---|---|---|
| Start | Every stat at 20 | Ours |
| Stat gain rolls | Two for each of the ten stats; then two stats, by chance, drop out and the other eight roll once more; then six, four and two | T-2.3; making a pilot with it is ours |
| Prefers | Two stats, one fighting skill of eight and one map skill of nine, by chance: +2 on the bonus of the stats, +5 to the skills, and all four grow faster | In place of the book's race and professions; ours |
| Potential, the most a stat can ever be | From where it ended: at 20–24, 20 + 8d10; at 25–34, 30 + 7d10; and so on up | T-1.3 |
| Training | The level's development points, by chance: the first weapon and the hull come up most, and a preferred skill six times as often | The book's costs for a Fighter; the chance is ours |

So a pilot has 40 rolls: two stats get 6, two get 5, two 4, two 3 and two 2.

| Rolls | The stat ends at, on average | Eight in ten end at |
|---|---|---|
| 6 | 82 | 67–94 |
| 5 | 73 | 58–86 |
| 4 | 62 | 49–74 |
| 3 | 52 | 41–62 |
| 2 | 41 | 33–49 |

A stat gain roll is two d10. Different dice give the low one if the stat is within 10 of the most it can be, the high one within
20, and both added further away. Doubles of 1 to 5 lose that much, never to under 20; doubles of 6 to 10 gain both. The most
is 100 while the pilot is made, and the potential after that: the same roll can raise stats at each new level, as in the book.

### Levels

Nobody spends anything: a pilot grows by itself, and **there is no highest level**. Each time its experience passes what the
level needs (section 7.3):

1. Every stat has a stat gain roll towards its potential; the two it prefers have two. Doubles of 1 to 5 still lose.
2. The new development points, the average of the five stats, go to ranks by chance. A preferred skill comes up six times as often.

The same pilot always grows the same way. Ranks count for less past 10, 20 and 30 (T-2.2), which is what slows high levels
down. On average, before any part, for who prefers it / who does not:

| Level | Own weapon | Hull | Swashbuckling | A map skill, in medium armor |
|---|---|---|---|---|
| 1 | 51 / 45 | 43 / 36 | 31 / 16 | 21 / 4 |
| 3 | 77 / 69 | 72 / 62 | 58 / 42 | 45 / 21 |
| 5 | 96 / 88 | 96 / 85 | 81 / 60 | 65 / 32 |
| 10 | 124 / 117 | 145 / 131 | 112 / 90 | 93 / 49 |
| 20 | 142 / 136 | 213 / 197 | 132 / 120 | 112 / 74 |
| 30 | 152 / 146 | 273 / 252 | 142 / 129 | 121 / 90 |

### Experience

After each battle, by the book (section 31.2.3), then **times 5, which is ours**, for a level about every four battles at first:

| For | Points |
|---|---|
| Each hit given, and each taken | 1 |
| A critical taken | 100 for an A to 500 for an E |
| A critical given | 5 to 25, times the enemy's level; twice in melee |
| The robot put out | 200 at the same level, +50 a level above, down to 40 for one far below; less what its criticals already gave |

The next level needs 10,000 up to level 4, 20,000 up to 9, 30,000 up to 14, 40,000 up to 19 and 50,000 from there on: the steps of T-2.6.

### Winning, losing and the shop

All of this is ours (`web/js/lab/campaign.js`):

- A win takes one part, by chance, off each enemy robot that is out. Scrap picked up on the map is kept, win or lose.
- Robots are whole again for the next battle.
- The next enemy has the other three frames, pilots of the squad's average level and as many random parts as the player owns. It always sends three robots; the player may go in with fewer.
- Any part can be sold, for scrap: plain 1, +5 2, +10 4, +15 8, +20 16, +25 32.
- **A box costs 6 scrap and holds one part**, rolled on the two tables below. Its part sells for 4.4 on average, so boxes never pay for themselves.
- **Pilots for hire**: three others every turn, of any level up to the average of the player's three best, for 8 scrap and 4 more a level above
  the first. Each brings a plain weapon. How far one can grow (its potential) shows only once hired.

### Injuries, healing and death

**A pilot dies only when its reactor blows before it gets out.** Anything else heals, with nothing permanent: the medicine of this
future grows back an eye or a leg. So the book's nerve damage and permanent injuries are left out.

- Every critical its robot takes is an injury: its type of critical says which, or the pilot's head when the robot's head or sensor is struck. Ejecting
  hurt is one more, as a C.
- **The wounds stay after the battle**: −2 each on every skill, as in the fight. With as many as would knock it out, a pilot cannot go in.
- How long each takes is the book's (table T-5.4): an open-ended d100 + 3 × Constitution's bonus gives the days, by kind and by how bad it is: A and B light, C and D medium, E severe. All
  together take as long as the worst and half of the rest (section 32.2.3).
- The base does 30 of those days in a turn, which is ours, and the wounds lessen turn by turn. A battle is a turn, and **only who stays at the base heals**. A turn
  of rest with no battle heals everyone and costs 1 scrap, on credit if need be.

AI campaigns of 15 battles, twenty of each: healing whole between battles wins 61%, always fighting hurt 30%. At level 1 a pilot dies about every 33
battles; from level 10 on, about every 9, as attacks there bring worse criticals.

The hangar is kept in the browser. A new start replaces it.

**A part is two d100.**

| d100 | Part | | d100 | Bonus |
|---|---|---|---|---|
| 1–35 | Attachment, one of 17, eight of them weapons and a shield | | 1–5 | plain |
| 36–47 | Core, for one of the 18 categories with a skill in use | | 6–34 | +5 |
| 48–55 | Head | | 35–85 | +10 |
| 56–64 | Chest | | 86–95 | +15 |
| 65–72 | Waist | | 96–99 | +20 |
| 73–80 | Right arm | | 100 | +25 |
| 81–88 | Left arm | | | |
| 89–94 | Right leg | | | |
| 95–100 | Left leg | | | |

The odds of a bonus are those of the book's special items (T-1.5), put in order; its 100 is a strange creature, here +25. The
odds of each part are ours.

## The fight and the parts

One robot against another, no map: each can always reach the other, and acts once a round. A fight still going
after round 40 is a draw.

**Parts** go from intact through scratched, damaged and critical to destroyed. A blow at a part already
destroyed goes to the chest. Each step takes a quarter of its item's bonus (the chest's stays in the hull); destroyed, it also costs what is below. A destroyed arm takes its hand with it, a leg its foot.

| Part destroyed | What it costs the robot | In a fight | On the map |
|---|---|---|---|
| An arm or its hand | The weapon or shield on that arm: it uses its next weapon, or rams | that weapon's OB, or −20 DB for a shield | |
| Sensor | Aim and sight: 1 step | −15 OB | −15 Observation and Locate Hidden |
| Head | Aim and sight: 2 steps more | −30 OB | −30 to the same |
| A foot | Dodging and moving: 1 step | −8 DB | −8 running, climbing and gliding |
| A leg (with its foot) | 2 steps | −16 DB | −16 to the same |
| Waist | 2 steps, 4 at most in all | −16 DB | −16 to the same |
| Chest | The robot | out of the fight | out |

| Weapon | Critical | Skill category | Hits × |
|---|---|---|---|
| Saber | slash | 1-H Edged | 1 |
| Axe | slash | 1-H Edged | 1.2 |
| Lance | puncture | Pole Arms | 1.7 |
| Hammer | crush | 2-Handed | 1.9 |
| Rifle (gun) | puncture | Missile | 1.8 |
| Cannon (gun) | crush | Missile Artillery | 2.4 |
| Knife | slash | 1-H Edged | 0.7 |
| Ramming | crush | none | 0.6 |

## Stats

All the pilot's.

| Stat | In a fight | On the map | Development points |
|---|---|---|---|
| Strength | Melee weapons (twice), the rifle | Distance Running | |
| Agility | The rifle (twice), melee weapons, the cannon | Climbing and Flying/Gliding (twice), Distance Running, Hiding | yes |
| Quickness | Defence: 3 × its bonus; turn order | Climbing, Flying/Gliding | |
| Constitution | Hull (twice) | Distance Running | yes |
| Self discipline | Stun Removal (twice), hull, wounds the pilot stands | Observation, Locate Hidden, Hiding, Foraging | yes |
| Reasoning | The cannon | Observation, Locate Hidden, Signaling | yes |
| Intuition | The cannon | Observation, Locate Hidden, Hiding, Foraging | |
| Memory | Nothing | Signaling, Foraging | yes |
| Empathy | Its bonus counts on every skill | The same, and once more in Signaling | |
| Presence | Stun Removal | Nothing | |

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
| Weapon | three stat bonuses + 20 (a Fighter's) + category ranks + skill ranks | 1, 5 in the first category learnt, 2, 5 in the second (for each) | OB |
| Ramming, no skill | Strength twice + Agility − 30 | cannot be trained | OB with no weapon |
| Stun Removal | Self discipline twice + Presence + category ranks + skill ranks | 2, 6 (for each) | Shaking off stun |
| Body Development | Constitution twice + Self discipline + 10 + 6 a rank | 2, 5 | Hull |

Category ranks give 2 each and skill ranks 3 each; none at all is −15. A pilot starts with 1 rank in its
first weapon and in that weapon's category, and 2 in Body Development. A category's ranks serve all its weapons: one trained with an axe
knows something of a saber.

## An attack, step by step

1. **Roll** an open-ended d100: on 96–100 roll again and add, on 1–5 roll again and take away; either goes on while the new roll is 96 or more.
2. **Total** = three stat bonuses + the Fighter's + 2 a category rank + 3 a skill rank up to 10 ranks (−15 for none of either) + Empathy's bonus + the robot's item − armor
(medium 10, heavy 20, off running, climbing, gliding and hiding) − lost parts − 2 for each wound of the pilot. Ranks from
adolescence count (table T-1.6).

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
| Stunned n turns | Loses those turns; no Quickness, parry or shield meanwhile | Stun Removal: each lost turn, d100 + skill + the head's item past 100 takes off one more |
| Must defend n turns | Full parry (+50 DB) in place of its turn | Comes after any stun |
| −n | Off its OB for the rest of the fight; they add up | Nothing |
| Leaks n a round | n hits at the end of every round; they add up | Nothing |
| Knocked down | −25 DB until its next turn that is not lost to stun | So stun keeps it down |
| Reactor breach | Out of the fight, at once or in n rounds | Nothing |

**Dodging**: a pilot with ranks in Swashbuckling adds half of the skill to DB, less 5 in medium armor and 10 in heavy; none while
stunned. That half is ours: without it, attack outgrows defence as pilots gain levels.

**Parrying**: 20 or 40 moves from OB to DB until its next turn. Full parry gives +50 DB and no attack.

## Battles on a map

The hangar's battles are games (`game.html?campaign`, `web/js/sim/scenario.js` `fieldGame`): the game's rules, all of them
([RULES.md](../RULES.md)), on a random map of 20 × 14 hexes with two factions, the westmost and eastmost homes, a mothership
each. Each side's pool is its squad, deployed from the mothership as in any game. At the end the hangar takes the pilots as
the game left them (grown, hurt, dead in a blast, or taken by the parasites), a part off each enemy robot put out if it won, and a scrap for every
10 minerals left (`web/js/lab/campaign.js` `afterBattle`). The hangar's "Try it" plays the battle 10 times between AIs.

Where a robot stands changes its attack (`web/js/combat/aim.js`), in every game:

| | Melee weapon | Gun |
|---|---|---|
| Reaches | The next hex | Rifle 5 hexes, cannon 4, with nothing higher in between |
| Loses | Nothing | 10 for each hex past the second; 20 against an enemy in the next hex |
| Parries | The enemy it attacks: 0 to 80 of its OB | Only with a shield |

## The robots
With the test pilot (Agility 80, Constitution 75, Memory 45, Reasoning 70, Self discipline 70, Empathy 42, Intuition 70, Presence 43, Quickness 85, Strength 80) in each:

| Robot | Weapons, armor | OB: pilot + robot | DB | Hull: pilot + robot | Wins |
|---|---|---|---|---|---|
| Atlas | saber and shield, medium | 44 + 10 = 54 | 27 | 39 + 10 = 49 | 48% |
| Lancer | lance and knife, light | 44 + 10 = 54 | 22 | 39 + 5 = 44 | 51% |
| Bastion | hammer, heavy | 44 + 15 = 59 | 0 | 39 + 15 = 54 | 48% |
| Cinder | axe and knife, light | 44 + 15 = 59 | 22 | 39 + 5 = 44 | 52% |
| Titan | cannon, heavy | 40 + 15 = 55 | 0 | 39 + 15 = 54 | 48% |
| Vector | rifle and knife, light | 44 + 15 = 59 | 17 | 39 + 5 = 44 | 53% |

How often the robot of the row beats the one of the column, over 1000 fights of each pair:

| | Atlas | Lancer | Bastion | Cinder | Titan | Vector |
|---|---|---|---|---|---|---|
| Atlas |  | 52% | 41% | 55% | 41% | 49% |
| Lancer | 48% |  | 57% | 44% | 59% | 49% |
| Bastion | 59% | 43% |  | 47% | 50% | 42% |
| Cinder | 45% | 56% | 53% |  | 52% | 54% |
| Titan | 59% | 41% | 50% | 48% |  | 43% |
| Vector | 51% | 51% | 58% | 46% | 57% |  |

Six pilots of their own wait until the robots are settled:

| Pilot | Agility | Constitution | Memory | Reasoning | Self discipline | Empathy | Intuition | Presence | Quickness | Strength | Weapons | Development points spent |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Mara, squad leader | 85 | 85 | 68 | 70 | 80 | 31 | 31 | 31 | 85 | 92 | saber | 75 of 78 |
| Juno, scout | 90 | 75 | 66 | 65 | 75 | 31 | 31 | 31 | 94 | 90 | lance, knife | 70 of 74 |
| Oskar, veteran searcher | 75 | 94 | 65 | 60 | 90 | 31 | 31 | 31 | 65 | 94 | hammer | 67 of 77 |
| Kestrel, duelist | 90 | 80 | 60 | 60 | 65 | 31 | 31 | 31 | 94 | 94 | axe, knife | 71 of 71 |
| Ines, gunner | 92 | 94 | 31 | 90 | 90 | 31 | 90 | 31 | 45 | 52 | cannon | 71 of 79 |
| Wren, sniper | 98 | 70 | 31 | 45 | 70 | 31 | 75 | 31 | 88 | 65 | rifle, knife | 63 of 63 |

## Critical tables

### Crush

| d100 | Part | A | B | C | D | E |
|---|---|---|---|---|---|---|
| 1–10 | Chest | nothing | +1 hits | +2 hits | +3 hits | +4 hits |
| 11–20 | Left arm | +2 hits | +3 hits | 1 wound, +4 hits | 1 wound, +5 hits | 1 wound, +6 hits, must defend 1 turn |
| 21–30 | Right leg | +2 hits, must defend 1 turn | 1 wound, +3 hits | 1 wound, +4 hits, knocked down | 1 wound, +5 hits, knocked down | 2 wounds, +6 hits, knocked down, −10 |
| 31–40 | Waist | +3 hits | 1 wound, +4 hits | 1 wound, +5 hits, must defend 1 turn | 1 wound, +6 hits, −10 | 2 wounds, +8 hits, −10 |
| 41–50 | Right arm | 1 wound, +3 hits | 1 wound, +4 hits, −5 | 1 wound, +5 hits, must defend 1 turn | 2 wounds, +6 hits, −10 | 2 wounds, +8 hits, stunned 1 turn, −10 |
| 51–60 | Chest | 1 wound, +4 hits | 1 wound, +5 hits, must defend 1 turn | 1 wound, +6 hits, stunned 1 turn | 1 wound, +8 hits, stunned 1 turn, −10 | 2 wounds, +10 hits, stunned 1 turn, −15 |
| 61–65 | Left foot | 1 wound, +3 hits | 1 wound, +4 hits, knocked down | 2 wounds, +5 hits, knocked down | 2 wounds, +6 hits, knocked down, −10 | 3 wounds, +8 hits, stunned 1 turn, knocked down |
| 66 | Head | 2 wounds, +5 hits, stunned 2 turns | 2 wounds, +6 hits, stunned 2 turns | 3 wounds, +8 hits, stunned 3 turns | destroyed, +10 hits, stunned 3 turns | destroyed, +10 hits, reactor breach |
| 67–75 | Left leg | 1 wound, +5 hits, knocked down | 2 wounds, +6 hits, knocked down | 2 wounds, +7 hits, knocked down, −15 | 3 wounds, +8 hits, knocked down, −20 | destroyed, +10 hits, stunned 1 turn, knocked down, −25 |
| 76–85 | Head | 1 wound, +5 hits, stunned 1 turn | 1 wound, +6 hits, stunned 1 turn, −10 | 2 wounds, +8 hits, stunned 2 turns | 2 wounds, +9 hits, stunned 2 turns, −15 | 3 wounds, +10 hits, stunned 3 turns, −20 |
| 86–95 | Right hand | 2 wounds, +6 hits | 2 wounds, +7 hits, −10 | 3 wounds, +8 hits, stunned 1 turn | destroyed, +9 hits, stunned 1 turn | destroyed, +12 hits, stunned 2 turns, −20 |
| 96–100 | Chest | 2 wounds, +10 hits, stunned 2 turns | 2 wounds, +12 hits, stunned 3 turns, −20 | 3 wounds, +15 hits, stunned 3 turns, −25 | 3 wounds, +15 hits, reactor breach in 3 rounds | destroyed, +20 hits, reactor breach |

### Slash

| d100 | Part | A | B | C | D | E |
|---|---|---|---|---|---|---|
| 1–10 | Chest | nothing | +1 hits | +2 hits | +3 hits | +4 hits |
| 11–20 | Left hand | +1 hits | +2 hits | 1 wound, +3 hits | 1 wound, +3 hits, must defend 1 turn | 2 wounds, +4 hits |
| 21–30 | Left arm | +2 hits | 1 wound, +2 hits | 1 wound, +3 hits, leaks 1 a round | 2 wounds, +3 hits, leaks 1 a round | 2 wounds, +4 hits, stunned 1 turn, leaks 2 a round |
| 31–40 | Right leg | +2 hits | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 1 a round | 2 wounds, +4 hits, leaks 2 a round | 2 wounds, +5 hits, knocked down, −10, leaks 2 a round |
| 41–50 | Chest | 1 wound, +2 hits | 1 wound, +3 hits, leaks 1 a round | 1 wound, +4 hits, leaks 2 a round | 1 wound, +5 hits, must defend 1 turn, leaks 2 a round | 2 wounds, +6 hits, −10, leaks 3 a round |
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
| 1–10 | Chest | nothing | +1 hits | +1 hits | +2 hits | +3 hits |
| 11–20 | Right foot | +1 hits | 1 wound, +1 hits | 1 wound, +2 hits | 1 wound, +3 hits, must defend 1 turn | 2 wounds, +3 hits, knocked down |
| 21–30 | Waist | +1 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −10, leaks 2 a round |
| 31–40 | Left arm | 1 wound, +1 hits | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, leaks 2 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −10, leaks 3 a round |
| 41–50 | Chest | +2 hits, leaks 1 a round | 1 wound, +2 hits, leaks 1 a round | 1 wound, +3 hits, must defend 1 turn, leaks 2 a round | 1 wound, +4 hits, leaks 3 a round | 2 wounds, +5 hits, stunned 1 turn, leaks 3 a round |
| 51–60 | Right leg | 1 wound, +2 hits | 1 wound, +2 hits, must defend 1 turn, leaks 1 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, knocked down, leaks 2 a round | 3 wounds, +5 hits, knocked down, −10, leaks 3 a round |
| 61–65 | Sensor | 2 wounds, +1 hits | 2 wounds, +2 hits | 3 wounds, +2 hits | destroyed, +3 hits | destroyed, +4 hits, stunned 2 turns |
| 66 | Chest | 2 wounds, +4 hits, stunned 2 turns | 2 wounds, +5 hits, stunned 3 turns, leaks 3 a round | 3 wounds, +6 hits, stunned 3 turns, −25 | 3 wounds, +8 hits, reactor breach in 3 rounds | destroyed, +10 hits, reactor breach |
| 67–75 | Right arm | 1 wound, +2 hits, leaks 2 a round | 2 wounds, +3 hits, leaks 2 a round | 2 wounds, +4 hits, −15, leaks 2 a round | 3 wounds, +5 hits, −15, leaks 3 a round | destroyed, +6 hits, stunned 1 turn, leaks 3 a round |
| 76–85 | Left leg | 1 wound, +3 hits, knocked down, leaks 2 a round | 2 wounds, +3 hits, leaks 3 a round | 2 wounds, +4 hits, −15, leaks 3 a round | 3 wounds, +5 hits, knocked down, leaks 4 a round | destroyed, +6 hits, stunned 1 turn, knocked down, leaks 4 a round |
| 86–95 | Head | 2 wounds, +4 hits, stunned 1 turn | 2 wounds, +5 hits, stunned 2 turns | 3 wounds, +6 hits, stunned 2 turns, −15 | destroyed, +7 hits, stunned 3 turns | destroyed, +9 hits, stunned 3 turns, reactor breach in 6 rounds |
| 96–100 | Chest | 2 wounds, +6 hits, stunned 1 turn, leaks 4 a round | 2 wounds, +7 hits, stunned 2 turns, leaks 5 a round | 3 wounds, +8 hits, leaks 6 a round, reactor breach in 6 rounds | 3 wounds, +10 hits, reactor breach in 3 rounds | destroyed, +12 hits, reactor breach |

# On the map

Thirteen skills say what a robot could do on the game's map. Twelve give fixed numbers, not rolls: a player
has to know what a robot sees and reaches while planning, and orders all play out at once. Alertness is the
one rolled, each round when the game works out what everyone sees. The main game uses all thirteen (`web/js/sim/robots.js` `mapFigures`).

A robot's core adds its bonus to every skill of its category, in a fight and on the map. Every athletic skill takes armor's burden off it: medium 10, heavy 20, less
the pilot's Chain or Plate total, but never less than half. The same lighter burden counts on Hiding and on dodging
(Swashbuckling); Quickness's bonus loses the whole of it.

| Athletic skill | What it does |
|---|---|
| Jumping, Scaling | Other ways across: the better of Jumping and Flying/Gliding prices a below-land hex, of Scaling and Climbing an above-land one |
| Sprinting | One more move a step (15 and more is one), on a round it walks only on land |
| Swimming | From 15, it goes through a nebula even in heavy armor |
| Weight-lifting | In a fight, ramming: what a robot with no weapon attacks with |
| Acrobatics | In a fight, when a critical knocks it down, an open-ended roll + Acrobatics past 100 and it is up at once |
| Tumbling | In a fight, when a critical stuns it, a roll + Tumbling past 100 takes a round off |
| Diving | When the robot is out, its total (if above 0) adds to the pilot's roll to eject |

**Total** = three stat bonuses + 2 a category rank + 3 a skill rank up to 10 ranks (−15 for none of either) − armor (medium 10,
heavy 20, off running, climbing, gliding and hiding) − lost parts − 2 for each wound of the pilot + Empathy's bonus. Ranks from adolescence count (table T-1.6).

A lost leg (the leg or its foot destroyed) is a useless limb: −100 off running, climbing and gliding for each, as the book has
it for an organ or appendage made useless (section 32.2.3.6), and −16 for a destroyed waist. A lost sensor takes 15 off
Observation and Locate Hidden, a lost head 30. Under 0, a total is one step down, and one more for each 50 further: −50 is
two down, −100 three. So a robot with a lost leg is left with no moves, and with both too; moves never go below 0.

| Skill | Under 0 | 0 to 14 | 15 to 29 | 30 to 59 | The old game |
|---|---|---|---|---|---|
| Observation: vision, in hexes; with the sensor, how far it detects | 2 | 3 | 4 | 5 | 3 for most |
| Distance Running: moves (no moves from −50) | 1 | 2 | 3 | 4 | 2 |
| Climbing: onto above-land hexes | no | 2 moves a hex | 1 move | 1 move | only with Jetpack |
| Flying/Gliding: across below-land hexes | no | 2 moves a hex | 1 move | 1 move | only with Jetpack |
| Hiding: in shadow, enemy vision is short by | 0 | 0 | 1 | 2 | none |
| Locate Hidden: undoes that much hiding | 0 | 0 | 1 | 2 | none |
| Foraging: collects minerals this many hexes away | 0 | 0 | 1 | 2 | only with Collector |
| Signaling: takes orders when cut off | no | no | yes | yes | only with Relay |

There is no most: one more hex at 60, 100, 150, 210, 280 and so on, each further off, but for Climbing, Flying/Gliding and Signaling, which have no more to give. The steps, and what each is worth, are ours: Rolemaster rolls these skills against a difficulty.

With the test pilot, who has one rank of each and of three of the categories:

| | Distance Running | Sprinting | Scaling | Swimming | Jumping | Climbing | Flying/Gliding | Alertness | Locate Hidden | Observation | Signaling | Foraging | Hiding |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlas | +15 | −3 | −3 | −3 | −22 | +22 | +22 | +5 | +20 | +20 | +16 | +9 | +8 |
| Lancer | +30 | +12 | +12 | +12 | −7 | +47 | +47 | +5 | +10 | +10 | +11 | +9 | +28 |
| Bastion | +5 | −13 | −13 | −13 | −32 | +7 | +7 | +5 | +20 | +20 | +16 | +9 | −7 |
| Cinder | +25 | +7 | +7 | +7 | −12 | +42 | +42 | +5 | +10 | +10 | +11 | +9 | +28 |
| Titan | +0 | −18 | −18 | −18 | −37 | +2 | +2 | +5 | +30 | +30 | +11 | +9 | −7 |
| Vector | +20 | +2 | +2 | +2 | −17 | +32 | +32 | +5 | +25 | +25 | +11 | +9 | +23 |

| | Sees for sure | Detects | Notices a warning in between | Moves | Sprints on land | Above land | Below land | Swims a nebula | Hides | Finds | Collects | Signals |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlas | 3 | 4 | 55% | 3 | no | 1 a hex | 1 a hex | no | no | 1 | no | yes |
| Lancer | 3 | 3 | none to miss | 4 | no | 1 a hex | 1 a hex | no | 1 | no | no | no |
| Bastion | 3 | 4 | 55% | 2 | no | 2 a hex | 2 a hex | no | no | 1 | no | yes |
| Cinder | 3 | 3 | none to miss | 3 | no | 1 a hex | 1 a hex | no | 1 | no | no | no |
| Titan | 3 | 5 | 55% | 2 | no | 2 a hex | 2 a hex | no | no | 2 | no | no |
| Vector | 3 | 4 | 55% | 3 | no | 1 a hex | 1 a hex | no | 1 | 1 | no | no |

# Every Rolemaster skill

All 168, by category (tables T-2.5 and T-2.8): 13 worked out on the map, 14 used in fights, 58 that could work and 83 with no use. A skill that stands for several
in the book (a weapon, a language, a lore) is one here. The cost is a Fighter's, for each rank in a level. A plain
description is only an idea: no code does it.

| Category | Stats | Cost | Skill | What it does |
|---|---|---|---|---|
| Armor • Light | Ag/St/Ag | 1, 1, 1 | Soft Leather | Light armor slows no one here, so nothing |
|  |  |  | Rigid Leather | Light armor slows no one here, so nothing |
| Armor • Medium | St/Ag/St | 2, 2, 2 | Chain | **In fights and on the map.** Takes the burden of medium armor off its maneuvers, down to half |
| Armor • Heavy | St/Ag/St | 2, 2, 2 | Plate | **In fights and on the map.** Takes the burden of heavy armor off its maneuvers, down to half |
| Artistic • Active | Pr/Em/Ag | 2, 5 | Acting, Dancing, Mimery, Mimicry, Play Instrument, Poetic Improvisation, Singing, Tale Telling, Ventriloquism | No use |
| Artistic • Passive | Em/In/Pr | 2, 5 | Music, Painting, Poetry, Sculpting | No use |
| Athletic • Brawn | St/Co/Ag | 2, 5 | Jumping | **On the map.** Leaps over below-land hexes: the better of it and Flying/Gliding counts |
|  |  |  | Weight-lifting | **In fights.** Ramming: what a robot with no weapon attacks with |
|  |  |  | Athletic Games (Brawn) | No use |
| Athletic • Endurance | Co/Ag/St | 2, 6 | Distance Running | **On the map.** Moves: hexes it walks in a round |
|  |  |  | Scaling | **On the map.** Scales above-land hexes: the better of it and Climbing counts |
|  |  |  | Sprinting | **On the map.** One more move a step, on a round it walks only on land |
|  |  |  | Swimming | **On the map.** Goes through a nebula, even in heavy armor |
|  |  |  | Athletic Games (Endurance), Rowing | No use |
| Athletic • Gymnastics | Ag/Qu/Ag | 2, 5 | Acrobatics | **In fights.** Springs back up when a critical knocks it down: a roll past 100 |
|  |  |  | Climbing | **On the map.** Walks onto above-land hexes |
|  |  |  | Diving | **In fights.** Dives clear: adds to the pilot's roll to eject when the robot is out |
|  |  |  | Flying/Gliding | **On the map.** Crosses below-land hexes |
|  |  |  | Tumbling | **In fights.** Rolls with a blow: a roll past 100 takes a round off a critical's stun |
|  |  |  | Athletic Games (Gymnastics), Contortions, Juggling | No use |
| Awareness • Perceptions | In/Sd/In | 2, 9 | Alertness | **On the map.** Notices a warning of the sensor, past what the pilot reads alone |
|  |  |  | Sense Ambush | The perks Sneak attack and Ambush do not work on it |
| Awareness • Searching | In/Re/Sd | 2, 5 | Detect Traps | Sees traps, if the game gets them |
|  |  |  | Locate Hidden | **On the map.** Sees robots that hide, from further |
|  |  |  | Observation | **On the map.** Vision: how far the pilot sees, and with the sensor's bonus, how far the robot detects |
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
|  |  |  | Swashbuckling | **In fights.** Dodging: half of it is defence (DB), the less the heavier the armor |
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
| Martial Arts • Striking | St/Ag/St | 3, 5 | Tackling | Knocks down in place of a wound |
|  |  |  | Boxing | No use |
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
| Subterfuge • Stealth | Ag/Sd/In | 2, 5 | Hiding | **On the map.** Hides each round it does not strike; found only from near |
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
