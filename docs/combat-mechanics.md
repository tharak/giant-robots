# The robots' and pilots' stats, skills and combat, after Rolemaster

How the robots of the game, of its hangar and of its combat lab work (`web/js/combat/`). For what is ours and how the fights turn
out, see [stat-systems.md](stat-systems.md); for the round, the land and the rest of the game, [RULES.md](../RULES.md).

## Robots and pilots

**A pilot is a whole Rolemaster character. A robot is what they wear: a frame, which is only a skeleton, with a core in it and
parts on it that are items.** Every total is the pilot's skill plus the robot's bonus:

> ranks (the pilot's level) + stats (pilot) + the Fighter's bonus (pilot) + **item bonus (robot)** − what armor, damage and wounds take

| | Pilot | Robot |
|---|---|---|
| Has | Ten stats and every skill | A core, body parts each with its own armor and a bonus up to +25, and attachments on them, weapons too |
| Gets better by | Experience: every skill rises with the level | Better parts |
| Hurt | By every critical its robot takes: A 1, B 2, C 3, D 4, E 5 wounds. Each is −2 on every skill | Part by part: each step of damage takes a quarter of the item's bonus |
| Out | At 6 + Self discipline's bonus in wounds, it is knocked out, and the robot stops with it | Hull at 0, chest destroyed or a breach |
| When the robot is lost | Ejects: d100 + 3 × Agility's bonus − 3 a wound − 40 in a breach. 50 is safe, under it hurt; **only in a breach, under 20 is death** | |

Empathy's bonus is the bond with the robot: it counts on every skill but the hull. In the combat lab the same test pilot sits in every
robot, as good with whatever weapon it holds, so that only the robots differ.

## What each part helps

As the book has it, a "+10 item" adds 10 to any skill it is used with (table T-1.5).

**The core is the robot's energy, the body parts help whole categories of skills, and the attachments single skills.** A frame with a core
in it is a working robot, naked: all the rest only adds.

| Slot | Helps |
| --- | --- |
| Core | No skill. It stores the energy the robot runs on: 20 in a light one, 30 in a medium one, 40 in a heavy one. Each weighs as armor of its size |
| Head | Every skill of Awareness • Searching |
| Chest | Every skill of Body Development |
| Waist | Every skill of Athletic • Gymnastics |
| Right arm | Every skill of Athletic • Brawn, half of its bonus: the pair makes a whole |
| Left arm | Every skill of Athletic • Brawn, half of its bonus: the pair makes a whole |
| Right leg | Every skill of Athletic • Endurance, half of its bonus: the pair makes a whole |
| Left leg | Every skill of Athletic • Endurance, half of its bonus: the pair makes a whole |

**Each body part has an armor of its own**, light, medium or heavy, and a bare place counts as light. What a robot wears weighs by the
piece: an eighth of a suit for each of the seven body parts, and an eighth for the core. A blow is read against the armor of the part it goes for.

**The twelve sets** (`web/js/combat/sets.js`), one for each sign of the zodiac: seven body parts, all of one armor, and a weapon. A set gives its
parts their armor and their looks, and a robot goes by the set of its chest. **There are no other body parts.** Any fits any frame. A
bonus fades as its part is damaged.

**Three items of one set, its weapon too, add 5 to every skill of the set's category; all eight add 10.** A destroyed part no longer
counts, nor what is on it. Two sets of three count both. The plain weapon a pilot brings is of no set.

| Set | Theme | Armor | Set bonus |
| --- | --- | --- | --- |
| Aries, the ram | Charges, and rams what it reaches | medium | Athletic • Brawn |
| Taurus, the bull | Slow, thick and hard-hitting | heavy | Weapons |
| Gemini, the twins | Never fights alone: its drones are always in touch | light | Communications |
| Cancer, the crab | A shell that outlasts the fight | heavy | Body Development |
| Leo, the lion | Leads from the front, blade in hand | medium | Weapons |
| Virgo, the maiden | Reaps the land and lives off it | light | Outdoor • Environmental |
| Libra, the scales | Never off balance, on the ground or over it | medium | Athletic • Gymnastics |
| Scorpio, the scorpion | Hides, grips and stings | light | Subterfuge • Stealth |
| Sagittarius, the archer | Runs, sees far and shoots | light | Weapons |
| Capricorn, the sea-goat | Climbs anything and does not flinch | heavy | Self Control |
| Aquarius, the water-bearer | Pours fire from afar behind a shield | heavy | Weapons |
| Pisces, the fishes | Swims the nebulae unseen | medium | Athletic • Endurance |

| Set | Head | Chest | Waist | Right arm | Left arm | Right leg | Left leg | Weapon |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Aries | Ram horns | Fleece mantle | Charger waist | Butting shoulder | Bracing arm | Trampling hoof | Driving hoof | Battering ram: Lance |
| Taurus | Bull horns | Ox chest | Yoke belt | Goring arm | Anvil arm | Stamping hoof | Plough hoof | Stampede maul: Hammer |
| Gemini | Twin visor | Mirror chest | Joined waist | Castor's arm | Pollux's arm | Castor's stride | Pollux's stride | Castor and Pollux: Drones |
| Cancer | Stalk eyes | Carapace | Shell girdle | Crusher claw | Cutter claw | Sidestep leg | Tidal leg | Shell crusher: Hammer |
| Leo | Mane crest | Proud chest | Tail guard | Right paw | Left paw | Pouncing leg | Prowling leg | King's fang: Saber |
| Virgo | Wheat crown | Harvest robe | Sheaf sash | Reaping arm | Gathering arm | Furrow step | Orchard step | Harvest scythe: Axe |
| Libra | Pointer crest | Fulcrum chest | Beam waist | Right pan | Left pan | Plumb leg | Counterweight leg | Blade of justice: Saber |
| Scorpio | Many-eyed mask | Chitin plate | Tail coil | Pincer arm | Venom arm | Skittering leg | Burrowing leg | Stinger: Knife |
| Sagittarius | Hunter's hood | Quiver chest | Centaur waist | Drawing arm | Bow arm | Galloping leg | Cantering leg | Centaur's bow: Rifle |
| Capricorn | Ibex horns | Crag chest | Fishtail waist | Summit arm | Ledge arm | Cliff hoof | Scree hoof | Horn pike: Lance |
| Aquarius | Rain visor | Urn chest | Spillway waist | Pouring arm | Vessel arm | Current leg | Eddy leg | Flood cannon: Cannon |
| Pisces | Gill mask | Scale chest | Ribbon waist | Right fin | Left fin | Upstream fluke | Downstream fluke | Harpoon gun: Gun |

**Attachments** are no part of the body, but are fixed on one, on a mount of their own size: the head's is light, those of arms,
chest, waist and legs medium, the back's heavy. The back belongs to the chest, and is damaged with it. Each place takes one. Its bonus fades with the part it is on, and of two
that help the same skill the better counts.

| Attachment | Size | Helps |
|---|---|---|
| Sensor | light | Observation, Locate Hidden |
| Horn | light | Weight-lifting: ramming |
| Antenna | light | Signaling |
| Repair arm | medium | Metal-crafts, and repairs a robot beside it (RULES.md, Wrecks, repairs and salvage) |
| Relay | medium | Signaling, and sends the mothership's energy on (RULES.md, Income and energy) |
| Camouflage | heavy | Hiding |
| Propulsor | medium | Distance Running, Sprinting |
| Grapple | medium | Climbing, Scaling |
| Gyro | medium | Acrobatics, Tumbling |
| Jetpack | heavy | Flying/Gliding, Jumping |
| Plating | heavy | Body Development: the hull |
| Cargo pack | heavy | Foraging, Survival |
| Knife, Gun | light | The skill of the same name |
| Saber, Hammer | medium | The skill of the same name |
| Axe, Lance, Rifle, Cannon, Drones | heavy | The skill of the same name |
| Shield | medium | Swashbuckling, all of it defence (DB), and 20 more. It parries best, and bashes when no weapon is left |

**A weapon is an attachment** like the others. A robot may carry several, and fights with the one that is best in its pilot's hands
(its attack, and how hard it hits) of those that still work: one is lost when the part it is on is destroyed, or for an arm its hand.
With none left it bashes with its shield, or rams. A heavy weapon goes on the back, so it is never lost before the robot, but takes the place of a jetpack,
plating, camouflage or cargo pack.

The lab has twelve robots, one wearing each set whole with +10 on every part and on its weapon, a medium core, and a plain shield beside a
one-handed weapon.

## Making a character

Rolemaster's steps, and what they become:

| Step in the book | For the pilot | For the robot |
|---|---|---|
| 1. Race: stat bonuses, background options | Rolled pilots: +2 on the bonus of two random stats in place of a race | |
| 2. Profession: costs and bonuses | One for all, the Fighter's bonuses. What sets rolled pilots apart is what they prefer | |
| 3. Stats | Rolled, below | None |
| 4. Potential stats, and stat gain each level | Rolled pilots have both: a gain roll for every stat at each new level | |
| 5. Adolescence: free ranks (T-1.6) | None: every skill has a rank a level | |
| 6. Background options (T-1.5): special items, +5 to +20 | Not used yet: six for a Common Man | **Its parts are these items**, rolled with this table's odds |
| 7. Apprenticeship: development points | **None. Nobody buys ranks**: every pilot has every skill, and all rise with the level | |
| 8. Equipment: armor, weapons | | Its parts, their armor, and its weapons |
| New levels | Rolled pilots grow by themselves, with the experience of their battles | Better items, won or from the shop |

The book prices an item by its bonus (T-5.3): +5 costs 10 times the plain item, +10 50 times, +15 250, +20 1000 and +25
5000. Prices that steep would make a great part a treasure; the lab only counts bonuses, up to +25.

## What a player starts with

`web/hangar.html` rolls it: **3 pilots, 3 frames and 20 parts**. Each pilot brings a weapon, by chance, and each frame a light core and a whole body of one set, by chance, all with no bonus. The player seats a pilot in each frame and equips it, then
fights three against three [on a map](#battles-on-a-map). The enemy is rolled the same way. The code is `web/js/combat/hangar.js`.

**A game's factions start the same way** (`web/js/sim/roster.js`), but for the plain bodies: a slot no part came for stays empty, for a part found on a wreck. The best use of the parts is
found for them (`autoEquip`). Each robot that comes later, one for each deployed, has a third of the 20 parts rolled for it: 7.

**A pilot is never built, only rolled:**

| Step | Roll | From |
|---|---|---|
| Start | Every stat at 20 | Ours |
| Stat gain rolls | Two for each of the ten stats; then two stats, by chance, drop out and the other eight roll once more; then six, four and two | T-2.3; making a pilot with it is ours |
| Prefers | Weapons, as every pilot does; and by chance two stats and two of the 24 other skills in use: +2 on the bonus of the stats, +5 to the skills, and all of them rise twice as fast | In place of the book's race and professions; ours |
| Potential, the most a stat can ever be | From where it ended: at 20–24, 20 + 8d10; at 25–34, 30 + 7d10; and so on up | T-1.3 |
| Its weapon | A plain one, by chance. It is as good with any other | Ours |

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
2. Every skill has one rank more, and its category too. The skills it prefers, weapons among them, have two.

The same pilot always grows the same way. Ranks count for less past 10, 20 and 30 (T-2.2), which is what slows high levels
down. On average, before any part, for who prefers it / who does not (weapons, which every pilot prefers, have one figure):

| Level | Weapons | Hull | Swashbuckling | Any other skill, in medium armor |
| --- | --- | --- | --- | --- |
| 1 | 51 | 49 / 38 | 31 / 21 | 19 / 10 |
| 3 | 71 | 77 / 55 | 57 / 37 | 45 / 25 |
| 5 | 88 | 101 / 69 | 80 / 50 | 67 / 38 |
| 10 | 114 | 149 / 97 | 111 / 76 | 97 / 63 |
| 20 | 134 | 216 / 144 | 131 / 106 | 116 / 92 |
| 30 | 144 | 276 / 181 | 141 / 121 | 126 / 107 |

### Experience

As the fight goes, by the book (section 31.2.3), then **times 50 for what a robot does and 5 for what it takes, which is ours**: a pilot who beats one of its own level, alone, gets 10,000 for it, a level up to level 4.

| For | Points | Times |
|---|---|---|
| Each hit given | 1 | 50 |
| Each hit taken | 1 | 5 |
| A critical taken | 100 for an A to 500 for an E | 5 |
| A critical given | 5 to 25, times the enemy's level; twice in melee | 50 |
| The robot put out, to who struck it last | 200 at the same level, +50 a level above, down to 40 for one far below; less what its own criticals on it already gave | 50 |
| What cannot fight put out: a parasite, a scavenger, a mothership (ours) | 20 | 50 |

A host or a tower, with no pilot, counts as one of level 1.

The next level needs 10,000 up to level 4, 20,000 up to 9, 30,000 up to 14, 40,000 up to 19 and 50,000 from there on: the steps of T-2.6.

### Winning, losing and the shop

All of this is ours (`web/js/lab/campaign.js`):

- A win takes one part, by chance, off each enemy robot it put out. Scrap picked up on the map is kept, win or lose.
- Robots are whole again for the next battle.
- The next enemy has pilots of the squad's average level and as many random parts as the player owns. It always sends three robots; the player may go in with fewer.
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
| 1–35 | Attachment, one of 21, 10 of them weapons and a shield | | 1–5 | plain |
| 36–47 | Core, light, medium or heavy, with no bonus | | 6–34 | +5 |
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

| Part destroyed | What it costs the robot | Attack and defence | Other skills |
|---|---|---|---|
| An arm or its hand | The weapon or shield on that arm: it uses its next weapon, or rams | that weapon's OB, or for a shield −20 DB and the better parry | |
| Sensor | Aim and looking: 1 step | −15 OB | −15 Observation and Locate Hidden |
| Head | Aim and looking: 2 steps more | −30 OB | −30 to the same |
| A foot | Dodging and moving: 1 step, and its leg no longer carries it | −8 DB | −100 on every athletic skill |
| A leg (with its foot) | 2 steps | −16 DB | −100 on every athletic skill: a move or none left |
| Waist | 2 steps, 4 at most in all | −16 DB | −16 on every athletic skill |
| Chest | The robot | out of the fight | out |

| Weapon | Critical | Hits × | Reaches, in hexes | −10 for each past |
| --- | --- | --- | --- | --- |
| Saber | slash | 1 | 1 |  |
| Axe | slash | 1.3 | 1 |  |
| Lance | puncture | 1.9 | 1 |  |
| Hammer | crush | 1.9 | 1 |  |
| Rifle (gun) | puncture | 1.8 | 8 | 4 |
| Cannon (gun) | crush | 2.4 | 6 | 3 |
| Gun (gun) | puncture | 1 | 4 | 2 |
| Drones (they fly) | puncture | 1.7 | 6 | 4 |
| Knife | slash | 0.7 | 1 |  |
| Shield | crush | 0.8 | 1 |  |
| Ramming | crush | 0.6 | 1 |  |

One skill category serves them all; a shield bashes with it too. Only ramming, with no weapon, is Weight-lifting.

## Stats

All the pilot's.

| Stat | Part of |
|---|---|
| Strength | Every weapon, ramming (twice), Distance Running |
| Agility | Every weapon, climbing and gliding (twice), running, Hiding |
| Quickness | Defence, 3 × its bonus; turn order; climbing and gliding |
| Constitution | The hull (twice), running, healing |
| Self discipline | Stun Removal (twice), the hull, the wounds the pilot stands, Observation, Locate Hidden, Hiding, Foraging |
| Reasoning | Observation, Locate Hidden, Signaling |
| Intuition | Every weapon, Observation, Locate Hidden, Hiding, Foraging |
| Memory | Signaling, Foraging |
| Empathy | Every skill, and once more in Signaling |
| Presence | Stun Removal |

| Stat value | 31–69 | 70 | 75 | 80 | 85 | 90 | 92 | 94 | 96 | 98 | 100 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bonus | 0 | +1 | +2 | +3 | +4 | +5 | +6 | +7 | +8 | +9 | +10 |

Under 31 the bonus is negative: −1 at 26–30, −2 at 21–25, −3 at 20, the least allowed.

## Skills

**Every pilot has every skill.** At level n a skill and its category have n ranks each, or 2n for the skills the pilot prefers, weapons
among them. Category ranks give 2 each and skill ranks 3 each, up to 10 ranks; a weapon's give 3.5 up to 10, 2.5 up to 20, 1.5 up to 30 and 0.5 past them. Nobody buys any.

| Skill | Total | Used for |
|---|---|---|
| Weapons, any of them | Strength + Agility + Intuition + 33 (ours; a book Fighter's is 20) + 3.5 a rank (ours) | OB |
| Ramming | Weight-lifting: Strength + Constitution + Agility + 5 a rank | OB with no weapon |
| Stun Removal | Self discipline twice + Presence + 5 a rank | Shaking off stun |
| Swashbuckling | Agility + Quickness + Self discipline + 10 + 5 a rank | DB |
| Body Development | Constitution twice + Self discipline + 10 + 6 a rank, and 3 ranks more | Hull |

The other skills in use add up the same way: [RULES.md](../RULES.md#units) says what each does, and
[pilot-averages.md](pilot-averages.md) lists every one of Rolemaster's skills, whether the game uses it, and what a pilot has in it.

**Noticing one that hides** is Rolemaster's (section 21.2, table T-4.8.7): an open-ended d100 + Observation, for free every round. 111 or more
sees it; 76 to 110 only senses that something is there, and an open-ended d100 + Locate Hidden past 100 then finds it. The 8 hexes it works within are ours,
as far as a rifle shoots.

## An attack, step by step

1. **Roll** an open-ended d100: on 96–100 roll again and add, on 1–5 roll again and take away; either goes on while the new roll is 96 or more.
2. **Total** = three stat bonuses + the 33 of weapons + 3.5 a rank up to 10 ranks + Empathy's bonus + the robot's item − armor
(a whole suit of medium 10, of heavy 20, off running, climbing, gliding and hiding) − lost parts − 2 for each wound of the pilot.

| Armor of the part it goes for | First hit at | One more hit every | Slash critical from | Puncture from | Crush from | A whole suit takes off its Quickness (3 × bonus) |
|---|---|---|---|---|---|---|
| Light | 48 | 9 | 91 | 96 | 100 | 0 |
| Medium | 38 | 9 | 101 | 99 | 101 | 10 |
| Heavy | 28 | 18 | 123 | 119 | 111 | 20 |

## What the effects of a critical do

| Effect | What happens | What works with it or against it |
|---|---|---|
| +n hits | Off the hull at once | Constitution |
| Wounds | Steps of the part's colour, 4 destroy it | They add up from critical to critical |
| Any critical | Wounds the pilot too: 1 for an A to 5 for an E | Self discipline |
| Any critical | Opens the armor of the part a step, heavy to medium to light, until it is repaired: the next blow there does more | Nothing |
| Stunned n turns | Loses those turns; no Quickness, parry or shield meanwhile | Stun Removal: each lost turn, d100 + skill past 100 takes off one more |
| Must defend n turns | Full parry (+50 DB) in place of its turn | Comes after any stun |
| −n | Off its OB for the rest of the fight; they add up | Nothing |
| Leaks n a round | n hits at the end of every round; they add up | Nothing |
| Knocked down | −25 DB until its next turn that is not lost to stun | So stun keeps it down |
| Reactor breach | Out of the fight, at once or in n rounds | Nothing |

**Dodging**: the pilot's Swashbuckling, less what its armor takes off maneuvers, is DB; none while stunned. That is ours: without
it, attack outgrows defence as pilots gain levels.

**Misses**: where each armor is first hit, and how fast weapons rise, are set so that between pilots of one level about a blow in ten misses, at any level, by who has nothing
for defence. On average over random robots, with no parry and a gun at its best range:

| Level of both | Nothing for defence | Prefers Swashbuckling | A shield |
|---|---|---|---|
| 1 | 11% | 20% | 33% |
| 2 | 12% | 24% | 33% |
| 3 | 12% | 28% | 33% |
| 5 | 10% | 35% | 31% |
| 7 | 11% | 38% | 32% |
| 10 | 11% | 41% | 32% |

**Parrying**: a robot keeps back 0 to 80 of its OB, in steps of 20, until its next turn. **With a shield all of it is DB, and what the shield meets counts as heavy
armor**, whatever the part wears. With any other weapon half of it is DB. Full parry gives +50 DB and no attack. The book gives every weapon the whole; ours sets the shield apart.

## Battles on a map

The hangar's battles are games (`game.html?campaign`, `web/js/sim/scenario.js` `fieldGame`): the game's rules, all of them
([RULES.md](../RULES.md)), on a random map of 20 × 14 hexes with two factions, the westmost and eastmost homes, a mothership
each. Each side's pool is its squad, deployed from the mothership as in any game, and no new robots come. After round 30 the side whose robots were put out less often has won. At the end the hangar takes the pilots as
the game left them (grown, hurt, dead in a blast, or taken by the parasites), a part off each enemy robot put out if it won, and a scrap for every
10 minerals left (`web/js/lab/campaign.js` `afterBattle`). The hangar's "Try it" plays the battle 10 times between AIs.

Where a robot stands changes its attack (`web/js/combat/aim.js`), in every game:

| | Melee weapon | Gun |
|---|---|---|
| Reaches | The next hex | Rifle 8 hexes, cannon and drones 6, small gun 4, with nothing higher in between |
| Loses | Nothing | 10 for each hex past the fourth for a rifle and drones, the third for a cannon, the second for a small gun; 20 against an enemy in the next hex |
| Hits | The one it goes for | The first robot on its line, friend or foe. A miss flies on and rolls against the next, till it hits, is parried, meets higher ground or is out of reach. Drones fly over all: only the one they go for |
| Parries | The enemy it attacks | Only with a shield |
| Is parried | By a shield or a melee weapon | Only by a shield |

## The robots
With the test pilot (Agility 80, Constitution 75, Memory 45, Reasoning 70, Self discipline 70, Empathy 42, Intuition 70, Presence 43, Quickness 85, Strength 80) in each:

| Robot | Weapons, armor | OB: pilot + robot | DB | Hull: pilot + robot | Wins |
| --- | --- | --- | --- | --- | --- |
| Aries | lance, medium | 52 + 10 = 62 | 20 | 39 + 10 = 49 | 28% |
| Taurus | hammer, heavy | 62 + 10 = 72 | 14 | 39 + 10 = 49 | 65% |
| Gemini | drones, light | 52 + 10 = 62 | 33 | 39 + 10 = 49 | 48% |
| Cancer | hammer, heavy | 52 + 10 = 62 | 14 | 39 + 20 = 59 | 57% |
| Leo | saber and shield, medium | 62 + 10 = 72 | 40 | 39 + 10 = 49 | 53% |
| Virgo | axe, light | 52 + 10 = 62 | 33 | 39 + 10 = 49 | 36% |
| Libra | saber and shield, medium | 52 + 10 = 62 | 40 | 39 + 10 = 49 | 37% |
| Scorpio | knife and shield, light | 52 + 10 = 62 | 53 | 39 + 10 = 49 | 54% |
| Sagittarius | rifle, light | 62 + 10 = 72 | 33 | 39 + 10 = 49 | 65% |
| Capricorn | lance, heavy | 52 + 10 = 62 | 14 | 39 + 10 = 49 | 46% |
| Aquarius | cannon, heavy | 62 + 10 = 72 | 14 | 39 + 10 = 49 | 73% |
| Pisces | gun and shield, medium | 52 + 10 = 62 | 40 | 39 + 10 = 49 | 38% |

How often the robot of the row beats the one of the column, over 300 fights of each pair:

|  | Aries | Taurus | Gemini | Cancer | Leo | Virgo | Libra | Scorpio | Sagittarius | Capricorn | Aquarius | Pisces |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Aries |  | 18% | 26% | 22% | 31% | 41% | 44% | 24% | 17% | 31% | 12% | 41% |
| Taurus | 82% |  | 64% | 56% | 65% | 77% | 76% | 64% | 46% | 72% | 38% | 75% |
| Gemini | 74% | 36% |  | 48% | 40% | 55% | 58% | 33% | 34% | 54% | 30% | 62% |
| Cancer | 78% | 44% | 52% |  | 55% | 68% | 69% | 51% | 39% | 67% | 34% | 66% |
| Leo | 69% | 35% | 60% | 45% |  | 74% | 67% | 59% | 43% | 48% | 23% | 62% |
| Virgo | 60% | 23% | 45% | 32% | 26% |  | 44% | 27% | 28% | 38% | 22% | 47% |
| Libra | 56% | 24% | 42% | 31% | 33% | 56% |  | 41% | 25% | 34% | 16% | 45% |
| Scorpio | 76% | 36% | 67% | 49% | 41% | 73% | 59% |  | 48% | 56% | 31% | 60% |
| Sagittarius | 83% | 54% | 67% | 61% | 57% | 72% | 75% | 52% |  | 71% | 49% | 79% |
| Capricorn | 69% | 28% | 46% | 33% | 52% | 62% | 66% | 44% | 29% |  | 19% | 63% |
| Aquarius | 88% | 62% | 70% | 66% | 77% | 78% | 84% | 69% | 51% | 81% |  | 82% |
| Pisces | 59% | 25% | 38% | 34% | 38% | 53% | 55% | 40% | 21% | 37% | 18% |  |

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

# What the other skills come to

Most skills outside a fight give fixed numbers, not rolls: a player has to know what a robot reaches before it goes. What is hard is rolled: sprinting, going above and below land
(the map shows the chance), and, at the end of each round, hiding and noticing. `web/js/combat/skills.js` `explore` has the numbers.

**Total** = three stat bonuses + 2 a category rank + 3 a skill rank up to 10 ranks (−15 for none of either) + Empathy's bonus + 5 if the pilot
prefers the skill + what the robot's part, attachment and sets add − what armor takes − lost parts − 2 for each wound of the pilot.

- **Armor** burdens every athletic skill, Hiding and dodging: a whole suit of medium 10, of heavy 20, by the piece, less the pilot's Chain or Plate total, but never less than half. Quickness's bonus loses the whole of it.
- **A lost leg** (the leg or its foot destroyed) is a useless limb: −100 on every athletic skill for each, as the book has it for an appendage made
  useless (section 32.2.3.6), and −16 for a destroyed waist. A lost sensor takes 15 off Observation and Locate Hidden, a lost head 30.

| Skill | Under 0 | 0 to 14 | 15 to 29 | 30 to 59 |
|---|---|---|---|---|
| Distance Running: moves (none from −100) | 2 | 3 | 4 | 5 |
| Climbing or Scaling, the better: moves a hex of asteroids or mountains costs | 2 | 2 | 2 | 1 |
| Flying/Gliding or Jumping, the better: moves a hex of open space costs | 2 | 2 | 2 | 1 |
| Swimming or Flying/Gliding, the better: moves a hex of water costs | 2 | 2 | 2 | 1 |
| Stalking: moves a hex of forest costs | 2 | 2 | 1 | 1 |
| Climbing or Scaling, Swimming, Stalking: can hide in the ground of that skill | no | no | yes | yes |
| Swimming: through a nebula in heavy armor | no | no | yes | yes |
| Foraging: collects minerals from this many hexes | 1 | 1 | 2 | 3 |
| Survival: energy it uses less a round | −1 (1 more) | 0 | 1 | 2 |
| Signaling: how much further a relay it carries sends energy | 0 | 0 | 1 | 2 |
| Metal-crafts: the share of a hull its repair arm gives back a round | 20% | 20% | 25% | 30% |

There is no most: one more at 60, 100, 150, 210, 280 and so on, each further off, but for hard ground, hiding in it and Swimming, which have no more to give. Under 0 a total is
one step down, and one more for each 50 further: a robot with a lost leg has a move or none left. The steps are ours: Rolemaster rolls these skills against a difficulty.

**Moving maneuvers** are Rolemaster's: running is routine and takes no dice. A sprint (2 moves more, one roll as it sets out) and each hex above or below land take an open-ended d100 + the skill
+ 30, and come off past 100: 30% at 0, half the time at 20, 75% at 45.

Hiding is a maneuver too. The rest are open-ended rolls that succeed past 100: Acrobatics (up at once when a critical knocks it down) and Tumbling (a round off a critical's stun). Diving, if above 0, adds to the roll to eject. Weight-lifting is the attack of a ramming robot.

With the test pilot, at level 1:

|  | Chain | Plate | Jumping | Weight-lifting | Distance Running | Scaling | Sprinting | Swimming | Acrobatics | Climbing | Diving | Flying/Gliding | Tumbling | Locate Hidden | Observation | Signaling | Metal-crafts | Foraging | Survival | Hiding | Stalking |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Aries | +24 | +24 | +28 | +33 | +18 | +18 | +18 | +18 | +25 | +20 | +25 | +20 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +5 | +10 |
| Taurus | +24 | +24 | +14 | +23 | +14 | +14 | +14 | +14 | +25 | +16 | +25 | +16 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +1 | +10 |
| Gemini | +24 | +24 | +22 | +23 | +22 | +22 | +22 | +22 | +25 | +24 | +25 | +24 | +25 | +18 | +18 | +16 | +9 | +7 | +7 | +9 | +10 |
| Cancer | +24 | +24 | +14 | +23 | +14 | +14 | +14 | +14 | +25 | +16 | +25 | +16 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +1 | +10 |
| Leo | +24 | +24 | +18 | +23 | +18 | +18 | +18 | +18 | +25 | +20 | +25 | +20 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +5 | +10 |
| Virgo | +24 | +24 | +22 | +23 | +22 | +22 | +22 | +22 | +25 | +24 | +25 | +24 | +25 | +18 | +18 | +6 | +9 | +17 | +17 | +9 | +10 |
| Libra | +24 | +24 | +18 | +23 | +18 | +18 | +18 | +18 | +35 | +30 | +35 | +30 | +35 | +18 | +18 | +6 | +9 | +7 | +7 | +5 | +10 |
| Scorpio | +24 | +24 | +22 | +23 | +22 | +22 | +22 | +22 | +25 | +24 | +25 | +24 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +19 | +20 |
| Sagittarius | +24 | +24 | +22 | +23 | +22 | +22 | +22 | +22 | +25 | +24 | +25 | +24 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +9 | +10 |
| Capricorn | +24 | +24 | +14 | +23 | +14 | +14 | +14 | +14 | +25 | +16 | +25 | +16 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +1 | +10 |
| Aquarius | +24 | +24 | +14 | +23 | +14 | +14 | +14 | +14 | +25 | +16 | +25 | +16 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +1 | +10 |
| Pisces | +24 | +24 | +18 | +23 | +28 | +28 | +28 | +28 | +25 | +20 | +25 | +20 | +25 | +18 | +18 | +6 | +9 | +7 | +7 | +5 | +10 |

|  | Moves | Sprints | Climbs | Leaps over space | Swims | Forest | Can hide in | Hides | Finds one hiding | Collects from | Its relay sends further | Energy a round, of what it stores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Aries | 4 | 48% | 50%, 2 a hex | 57%, 2 a hex | 50%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 35% | 14% | 1 | 0 | 6 of 24 |
| Taurus | 3 | 44% | 46%, 2 a hex | 46%, 2 a hex | 46%, 2 a hex | 2 a hex | asteroids, mountains | 31% | 14% | 1 | 0 | 5 of 24 |
| Gemini | 4 | 52% | 54%, 2 a hex | 54%, 2 a hex | 54%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 39% | 14% | 1 | 1 | 6 of 24 |
| Cancer | 3 | 44% | 46%, 2 a hex | 46%, 2 a hex | 46%, 2 a hex | 2 a hex | asteroids, mountains | 31% | 14% | 1 | 0 | 5 of 24 |
| Leo | 4 | 48% | 50%, 2 a hex | 50%, 2 a hex | 50%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 35% | 14% | 1 | 0 | 6 of 24 |
| Virgo | 4 | 52% | 54%, 2 a hex | 54%, 2 a hex | 54%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 39% | 14% | 2 | 0 | 5 of 24 |
| Libra | 4 | 48% | 59%, 1 a hex | 59%, 1 a hex | 59%, 1 a hex | 2 a hex | nebula, water, asteroids, mountains | 35% | 14% | 1 | 0 | 6 of 24 |
| Scorpio | 4 | 52% | 54%, 2 a hex | 54%, 2 a hex | 54%, 2 a hex | 1 a hex | forest, nebula, water, asteroids, mountains | 49% | 14% | 1 | 0 | 5 of 24 |
| Sagittarius | 4 | 52% | 54%, 2 a hex | 54%, 2 a hex | 54%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 39% | 14% | 1 | 0 | 6 of 24 |
| Capricorn | 3 | 44% | 46%, 2 a hex | 46%, 2 a hex | 46%, 2 a hex | 2 a hex | asteroids, mountains | 31% | 14% | 1 | 0 | 6 of 24 |
| Aquarius | 3 | 44% | 46%, 2 a hex | 46%, 2 a hex | 46%, 2 a hex | 2 a hex | asteroids, mountains | 31% | 14% | 1 | 0 | 6 of 24 |
| Pisces | 4 | 57% | 57%, 2 a hex | 50%, 2 a hex | 57%, 2 a hex | 2 a hex | nebula, water, asteroids, mountains | 35% | 14% | 1 | 0 | 5 of 24 |

# Every Rolemaster skill

All 162, by category (tables T-2.5 and T-2.8), those of weapons made one: 25 in use, 46 that could work and 91 with no use. A skill that stands for several
in the book (a weapon, a language, a lore) is one here. A plain
description is only an idea: no code does it.

| Category | Stats | Skill | What it does |
|---|---|---|---|
| Armor • Light | Ag/St/Ag | Rigid Leather | Light armor slows no one here, so nothing |
|  |  | Soft Leather | Light armor slows no one here, so nothing |
| Armor • Medium | St/Ag/St | Chain | **In use.** Takes the burden of medium armor off its maneuvers, down to half |
| Armor • Heavy | St/Ag/St | Plate | **In use.** Takes the burden of heavy armor off its maneuvers, down to half |
| Artistic • Active | Pr/Em/Ag | Acting, Dancing, Mimery, Mimicry, Play Instrument, Poetic Improvisation, Singing, Tale Telling, Ventriloquism | No use |
| Artistic • Passive | Em/In/Pr | Music, Painting, Poetry, Sculpting | No use |
| Athletic • Brawn | St/Co/Ag | Jumping | **In use.** Leaps over open space, on a roll: the better of it and Flying/Gliding counts |
|  |  | Weight-lifting | **In use.** Ramming: what a robot with no weapon attacks with |
|  |  | Athletic Games (Brawn) | No use |
| Athletic • Endurance | Co/Ag/St | Distance Running | **In use.** Moves: hexes it walks in a round |
|  |  | Scaling | **In use.** Scales asteroids and mountains, on a roll, and hides there: the better of it and Climbing counts |
|  |  | Sprinting | **In use.** Runs 2 hexes further, on a roll |
|  |  | Swimming | **In use.** Swims through water, on a roll, and through a nebula, even in heavy armor; hides in both |
|  |  | Athletic Games (Endurance), Rowing | No use |
| Athletic • Gymnastics | Ag/Qu/Ag | Acrobatics | **In use.** Springs back up when a critical knocks it down: a roll past 100 |
|  |  | Climbing | **In use.** Climbs onto asteroids and mountains, on a roll, and hides there |
|  |  | Diving | **In use.** Dives clear: adds to the pilot's roll to eject when the robot is out |
|  |  | Flying/Gliding | **In use.** Glides over open space and water, on a roll |
|  |  | Tumbling | **In use.** Rolls with a blow: a roll past 100 takes a round off a critical's stun |
|  |  | Athletic Games (Gymnastics), Contortions, Juggling | No use |
| Awareness • Perceptions | In/Sd/In | Alertness | Notices one that moves while it hides |
|  |  | Sense Ambush | A robot that strikes it from hiding gets no bonus for surprise |
| Awareness • Searching | In/Re/Sd | Detect Traps | Sees traps, if the game gets them |
|  |  | Locate Hidden | **In use.** Finds the hidden robot its Observation only senses, on a roll past 100 |
|  |  | Observation | **In use.** Looks for hidden robots around it, every round, whatever it does: sees them, or only senses that one is there |
|  |  | Reading Tracks | Shows which units crossed a hex last round |
|  |  | Surveillance | Notices better the longer it stands still |
|  |  | Tracking | Keeps a hidden robot it noticed in sight for a round more |
|  |  | Lie Perception, Poison Perception | No use |
| Awareness • Senses | In/Sd/In | Sense Awareness | Notices over higher ground |
|  |  | Situational Awareness | Two attackers get no advantage on it |
|  |  | Direction Sense, Time Sense | No use |
| Body Development | Co/Sd/Co | Body Development | **In use.** Its hull |
| Combat Maneuvers | Ag/Qu/Sd | Quickdraw | Acts earlier in the first round |
|  |  | Swashbuckling | **In use.** Dodging: all of it is defence (DB), the less the heavier the armor |
|  |  | Two-weapon Combat | Attacks with both hands |
|  |  | Mounted Combat | No use |
| Communications | Re/Me/Em | Lip Reading | Shows an enemy order nearby |
|  |  | Signaling | **In use.** A relay it carries sends energy a hex further a step |
|  |  | Language (spoken), Language (written) | No use |
| Crafts | Ag/Me/Sd | Metal-crafts | **In use.** Its repair arm gives more of the hull back a round |
|  |  | Stone-crafts | Cheaper towers |
|  |  | Cooking, Leather-crafts, Rope Mastery, Wood-crafts, Other craft | No use |
| Directed Spells | Ag/Sd/Ag | Directed attack | No use |
| Influence | Pr/Em/In | Bribery | Turns a scavenger for minerals |
|  |  | Diplomacy | Its kills cost less regard |
|  |  | Duping | Shows enemies a false order |
|  |  | Leadership | Robots beside it fight better |
|  |  | Trading | Sells minerals or stats for more |
|  |  | Interrogation, Public Speaking, Seduction | No use |
| Lore • General | Me/Re/Me | Race Lore | Shows a rival robot's stats and skills |
|  |  | Flora Lore, Heraldry, History, Philosophy, Religion, Fauna Lore, Region Lore | No use |
| Lore • Magical | Me/Re/Me | Undead Lore | Fights the parasites better |
|  |  | Artifact Lore, Spell Lore | No use |
| Lore • Obscure | Me/Re/Me | Demon/Devil Lore, Dragon Lore, Faerie Lore, Xeno-Lores | No use |
| Lore • Technical | Me/Re/Me | Herb Lore, Lock Lore, Poison Lore, Trading Lore, Metal Lore, Stone Lore | No use |
| Martial Arts • Striking | St/Ag/St | Tackling | Knocks down in place of a wound |
|  |  | Boxing | No use |
| Outdoor • Animal | Em/Ag/Em | Animal Handling, Animal Training, Driving, Riding | No use |
| Outdoor • Environmental | Sd/In/Me | Foraging | **In use.** Collects minerals from hexes further off |
|  |  | Star-gazing | Notices from further on above-land hexes |
|  |  | Survival | **In use.** Uses 1 energy a round less a step |
|  |  | Weather Watching, Caving, Hunting | No use |
| Power Awareness | Em/In/Pr | Attunement, Read Runes | No use |
| Power Point Development | Realm | Power Point Development | No use |
| Science/Analytic • Basic | Re/Me/Re | Research | Learns ranks faster |
|  |  | Basic Math | No use |
| Science/Analytic • Specialized | Re/Me/Re | Advanced Math, Alchemy, Anthropology, Other specialized science | No use |
| Self Control | Sd/Pr/Sd | Frenzy | Attacks better and cannot parry |
|  |  | Stun Removal | **In use.** Shakes off turns of stun |
|  |  | Meditation, Mnemonics | No use |
| Spells • Own Realm Closed Lists | Realm | Spell list | No use |
| Spells • Own Realm Open Lists | Realm | Spell list | No use |
| Spells • Own Realm Own Base Lists | Realm | Spell list | No use |
| Subterfuge • Attack | Ag/Sd/In | Ambush | Strikes harder from hiding, or picks the part it hits |
|  |  | Silent Attack | Its shots land first |
| Subterfuge • Mechanics | In/Ag/Re | Camouflage | Hides better while it stands still |
|  |  | Disarming Traps | Takes a trap away, if the game gets them |
|  |  | Disguise | Looks like a rival's robot from far |
|  |  | Setting Traps | Leaves a trap on a hex, if the game gets them |
|  |  | Picking Locks, Using/Removing Poison | No use |
| Subterfuge • Stealth | Ag/Sd/In | Hiding | **In use.** Hides, on a roll, at the end of each round it does not strike, in ground its pilot is at home in or anywhere with camouflage |
|  |  | Picking Pockets | Takes minerals from the hex beside it |
|  |  | Stalking | **In use.** Goes through a forest as over open land, and hides in it |
|  |  | Trickery | No use |
| Technical/Trade • General | Re/Me/Sd | First Aid | Stops a leak on an ally beside it |
|  |  | Operating Equipment | A tower fires better with it inside |
|  |  | Orienteering | Plans a walk over two rounds |
|  |  | Sailing | Moves at no loss through space, as a ship |
|  |  | Begging, Gambling, Tactical Games, Using Prepared Herbs, Mapping | No use |
| Technical/Trade • Professional | Re/Me/In | Diagnostics | Shows the state of an enemy's parts |
|  |  | Engineering | Builds a tower where it stands |
|  |  | Mining | Its hex makes one more mineral |
|  |  | Second Aid | Repairs a destroyed part |
|  |  | Mechanition | No use |
| Technical/Trade • Vocational | Me/In/Re | Administration | Its province makes more energy of a mineral |
|  |  | Evaluate Armor | Shows an enemy's weakest armor |
|  |  | Evaluate Weapon | Shows an enemy's attack |
|  |  | Navigation | Runs further inside its own province |
|  |  | Tactics | Its side acts earlier in the round |
|  |  | Appraisal, Evaluate Metal, Evaluate Stone, Boat Pilot | No use |
| Urban | In/Pr/Re | Scrounging | Gets the minerals of what it helped kill |
|  |  | Contacting, Mingling, Streetwise | No use |
| Weapons | St/Ag/In | One skill for each weapon | **In use.** Attack (OB). One category in place of the book's seven |
