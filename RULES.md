# Dominion Isles: rules

What the game does, taken from its code in `web/js/sim/` and `web/js/combat/`. The numbers (minerals, energy, the round
limit) are placeholders to tune. `web/rules.html` shows most of these rules played on small maps, and
[docs/combat-mechanics.md](docs/combat-mechanics.md) has the whole of the fighting. Where a rule is missing here, the
Rolemaster books are the place to look first: [docs/rolemaster-sources.md](docs/rolemaster-sources.md).

## Goal

- **Win:** yours is the only faction with a unit left (a mothership is a unit, a wreck is not).
- **Lose:** you have none.
- **Draw:** the game passes round 100 with neither of the above.

In the hangar, the main game, each battle is against one other squad, and the pilots and robots go on to the next. It passes round 30 at most:
then the side whose robots were put out less often wins, and it is a draw if they are even.

A map seats up to six factions; every map of the game today seats three: you and two rivals. The parasites and the scavengers are
sides of their own, not factions: they have no motherships of their own, no player and hold no regard.

## Map and setup

- A map is one of the drawn islands, one drawn by a formula, or a random one of 32 by 22 hexes made from a seed. The same seed gives
  the same map.
- **A map lies in space or on a planet.** The drawn islands are planets, the formula maps space, and of the random ones every odd seed is a planet.
- Every hex has a **terrain**, a level against the land: **below land**, **land** or **above land**. Only land
  is owned. What lies on it is its **ground**:

| Ground | Where | Level | To enter it | Who can hide in it | |
|---|---|---|---|---|---|
| Open land | both | land | 1 move | no one | |
| Forest | planet | land | 2 moves, 1 with a step of Stalking | Stalking | No one sees or shoots through it |
| Nebula | space | land | 1 move; a robot in heavy armor only if it swims | Swimming | Makes no minerals, no fence stands on it. No map has any yet |
| Open space | space | below | a roll of Flying/Gliding or Jumping | no one | |
| Water | planet | below | a roll of Swimming or Flying/Gliding | Swimming | |
| Asteroids, mountains | space, planet | above | a roll of Climbing or Scaling | Climbing or Scaling | They block the sight of what is behind them |

- Each faction starts with its home land, a mothership on it that holds 30 minerals, and a **pool** of 3 robots, none of
  them on the map (see Deploying). The map stays the same, the robots do not: every game deals new ones, a restart too. On a random or a formula map every home is the mothership's hex and the six round it, so all
  starts are equal and only the terrain differs.
- Everything else is neutral, and may hold parasites.

## Rounds

Units take their turns one at a time, by initiative, whatever their side. What one does takes effect at once, so the next finds the map as it left it. A round has four phases:

1. **Income.** Every hex a faction holds makes a mineral, and its units collect them.
2. **Upkeep.** Every core gives the energy its robot used, and the motherships fill them again (see Income and energy). Every unit may act again, and motherships and
   repair arms mend what is damaged beside them (see Wrecks, repairs and salvage).
3. **Turns.** First every robot rolls its **initiative** for the round: two d10 and its pilot's reaction. Everyone sees the order, but for the robots hidden from them.
   **The motherships go first**, by their own rolls, then everyone else, the highest first, parasites and scavengers too.
   - **A mothership** sends out as many robots of its pool as its side wants (see Deploying). A robot that comes out has its own turn in the same round, by the initiative it rolled.
   - **A robot walks, then strikes.** It may do either alone, but not walk after it struck. A strike ends its turn, and so does having nothing left to do: it has moved, and no enemy is in reach.
     Its side may end the turn before: a robot that did not strike **parries with all it has** until its next turn.
   - **A stunned robot loses its turn;** one that must defend itself may walk, but not strike. One with nothing it can do is passed over, and so is a wreck.
   - What appears during the turns, a parasite spawned or a robot taken over, has rolled nothing: it waits for the next round.
4. **End.** Leaks and breaches run on, a scavenger may come, robots that lie still are taken, and the robots that did not strike hide, or are noticed (see Hiding).

A game starts with the turns of round 1, its first income and upkeep already run. A faction with no units left is out.

## Provinces

- A **province** is a group of connected hexes held by one faction.
- **Every unit holds minerals.** A province's **treasury** is the minerals of its faction's units standing in it, pooled.
- A province lives as long as one of its faction's units stands in it, mothership or not. With none it is **cut off**: no
  one collects its minerals. Taking a hex can cut off the land beyond it.

## Income and energy

- **Income:** each hex makes 1 mineral a round, none in a nebula or under a parasite. It goes to the nearest unit
  of the province whose **zone** reaches the hex; ties go to the first in hex order. The zone is the unit's hex and the six beside it, further for a pilot
  good at Foraging. Minerals no unit collected are gone after the upkeep, so no hex holds any while units move.
- **A robot runs on energy**, which its core stores: 20 in a light one, 30 in a medium one, 40 in a heavy one. Each round it uses 5 for the frame, 1 for each medium
  attachment and 2 for each heavy one, less a step of its pilot's Survival, and at least 1. A light attachment uses none.
- **The mothership makes energy out of minerals:** 1 for each. **A robot uses about 8 a round, and with the usual zone collects 7 at most,** so a side keeps about five going: more only with much land, good foragers, or minerals to spare. In the upkeep every core first gives what its robot used. Then the mothership fills those of its province's units
  **within 5 hexes**, those on water, mountains and other ground no side can hold too: first enough for the coming round, the nearest first, then until they are full.
- The mothership sends energy out by its own relay: with that destroyed, none goes out until it is mended.
- **A relay**, an attachment, sends the energy on: 5 hexes further, and one more a step of the pilot's Signaling, from any robot that carries one and is reached itself. Relays pass it on to one another.
- **Further off, in another province, or with no minerals left, a robot lives on its core,** 3 rounds or so, more with a better pilot or a bigger core. With an empty one it is **off** (🔌): it neither moves,
  strikes, parries, hides nor looks around, but stays its side's, and is on again once energy reaches it. Until then **anyone beside it may take it** (see Wrecks, repairs and salvage).

## Units

What moves and fights is a **robot with a pilot**. There is one kind of robot: what sets two apart is the pilot, its level, the core
and the parts. All of them are rolled (`combat/hangar.js`); nothing is chosen but, in the hangar, which part goes where.

- A **frame** is only a skeleton: it gives no armor. With a **core** in it, light, medium or heavy, it is a whole robot; the bigger the core, the more
  energy it stores. Everything else only adds: seven body parts, each of one of the twelve zodiac sets, with **an armor of its own** (light, medium or
  heavy) and a bonus on a whole category of skills; and attachments, weapons among them, each with a bonus on single skills, on mounts of their size (light on
  the head, medium on arms, chest, waist and legs, heavy on the back).
- **A robot is a mix by chance** of the parts its side got (see Deploying), of any set and each with a bonus of its own: about half of its body slots are filled. The slots
  left empty are bare frame, with light armor, and have room for the parts it finds (see Wrecks, repairs and salvage).
- A **pilot** has ten stats, **every skill**, two stats and two skills it prefers, weapons that it prefers too, as they all do, and a level.
- **No robot has a price.** What keeps an army small is the energy it uses each round (see Income and energy). Its **worth**, 8, 4 more for each level of its pilot past the
  first, and a fifth of what its parts are worth, only tells others how much a loss is.

What a robot can do comes from its skills, each with what its parts add and what armor, damage and wounds take:

| Skill | What it does |
|---|---|
| Distance Running | Moves: 3, and 1 more or less a step. A lost leg leaves about one |
| Sprinting | Runs 2 hexes further, on a roll (see Acting) |
| Climbing or Scaling, the better | Climbs asteroids and mountains, on a roll, and hides there |
| Flying/Gliding or Jumping, the better | Leaps over open space, on a roll |
| Swimming | Swims, on a roll, goes through a nebula in heavy armor, and hides in both |
| Stalking | Goes through forests at no loss, and hides there |
| Hiding | Hides (see Hiding) |
| Observation | Notices who hides |
| Locate Hidden | Finds who Observation only senses |
| Foraging | Collects minerals from further off |
| Signaling | A relay it carries sends energy further |
| Metal-crafts | Its repair arm gives more of the hull back a round |
| Survival | Uses less energy |
| Chain, Plate | Lighten medium and heavy armor, down to half |
| Weapons | Attack (OB): **one skill category for every weapon**, melee or gun, and every pilot prefers it |
| Weight-lifting | Ramming: the attack of a robot with no weapon left |
| Swashbuckling | Dodging: it is defence (DB), less what its armor takes |
| Body Development | Its hull |
| Stun Removal, Tumbling, Acrobatics | Shake off a stun, roll with a blow, get back up |
| Diving | Ejecting |

A **step** is counted from the skill's total: 1 from 15, 2 from 30, 3 from 60, 4 from 100 and so on, each further off; under 0 it is −1.

Some units have no pilot, and fight as a body:

| Unit | Body | |
|---|---|---|
| Mothership | Heavy, hull 150, no weapon, a relay on its left arm and a repair arm on its right | Makes and sends out energy, repairs; fences |
| Tower | Heavy, hull 100, a cannon on its back with OB 60 | Uses 8 energy a round, out of a heavy core; fences. Only on the sample map: nothing builds one |
| Parasite, climbing parasite | Light, hull 15, no weapon | See Parasites |
| Infested mothership | Heavy, hull 60, no weapon | See Parasites |
| Scavenger | Light, hull 25, DB 20, no weapon | See Scavengers |

A **fence** stands on every hex of its side within the zone of a unit that fences. It keeps out the parasites; the
factions' robots walk through it.

## Deploying

- **Every faction starts with 3 pilots, 3 frames and 20 parts, all by chance,** dealt anew for every game: the pilots' stats, what they prefer, and each part's kind, set and bonus (see
  [What a player starts with](docs/combat-mechanics.md#what-a-player-starts-with)). The parts are shared out among the three to best use, and each has a light core at least and the weapon its pilot brought. A part no slot is left for stays out.
- **For every robot deployed a new one by chance takes its place**, with a pilot of level 1 and 7 parts rolled for it. So three always wait, and no two pilots of a side have one name.
- They wait in the mothership, a faction's **pool**, and come out at will: **deploying costs nothing**, and the core is full. But the mothership sends one out only while its province holds **the minerals to power it for a round with all the side's other robots** that are on, near or far. With too few it is passed over, and the log says how many it takes. They come out in the mothership's turn, at the start of
  each round, each on a free land hex beside it, and have their own turn later in that round.
- **No number limits how many robots a side has on the map,** only the energy they use every round (see Income and energy): with more than its minerals can run, the furthest live on their cores, and are off when those are empty.
- A robot put out does not come back to the mothership: it is a wreck, to be repaired where it lies. A pilot whose robot is gone for good waits in the pool, **afoot**, for one
  its side takes, or for **a new one**: the mothership builds the robot again, with the parts it had at the end, for **40 minerals** of its province, once the pilot is fit, and it comes out as any other. A pilot who dies in a reactor's blast, or is taken by the parasites, is gone.

## Acting

Each unit moves once a round, in its turn, as far as its moves pay for. After Rolemaster, what is easy takes no dice and what is hard a **maneuver**: an open-ended d100 + the skill + 30, which
comes off past 100. The card tells the chance of each.

- **Running** takes no dice: a hex of land costs 1 move.
- **A sprint** takes a robot 2 moves further. It rolls once, on Sprinting, as it sets out. If it slips it goes only as far as it runs.
- **Above and below land** any robot may try to go. Each such hex costs 2 moves, 1 with 2 steps of the skill, and takes a roll of the skill its ground asks for (see Map and setup), the better of two. If it slips it stops before the hex, its move spent.
- **A hex holds one unit,** and any wrecks. Units walk round each other, their own side's too, and nothing enters a hex another stands on: it has to be put out, or leave.
- **One walks at a time,** by **initiative** (see Rounds): the first to a hex has it, so a fast one can bar the way, or slip out of reach before
  a slow one comes. A unit stops a hex short of a robot in its way that it did not know of, one that hides.
- There is no other protection: any land may be entered, whoever holds it. Every land hex a unit walks through becomes its side's.

## Hiding

There is no fog: every hex is in sight. What hides is a robot. After Rolemaster's Awareness maneuvers (section 21.2, table T-4.8.7).

- **To hide** a robot needs **ground that gives cover** and a pilot at home in it, one with a step of the skill (see Map and setup). **Camouflage** on its back hides it
  anywhere.
- **The roll:** at the end of each round every such robot that did not strike makes a maneuver of **Hiding**: an open-ended d100 + the skill + 30, past 100. It stays hidden
  until it strikes or a later roll fails, so it may leave its cover hidden and strike in the same turn.
- **To notice:** every robot with a pilot then rolls for each hidden enemy within 8 hexes and in line of sight, whatever it did in the round: an open-ended d100 + **Observation**.
  **111 or more sees it**, for its whole side, until the robot hides again. **76 to 110 senses** that something hides near, and the pilot tries to find it: an open-ended d100 +
  **Locate Hidden**, past 100, sees it too. If it does not, the log tells only that something is there.
- **Without a roll,** an enemy in the next hex finds it.
- A hidden robot is not drawn for those it hides from, nothing of theirs aims at it, and their log does not tell its moves. Yours is drawn faded, in a dashed ring.
- **Striking from hiding** surprises: +20 to that attack, and it is seen.

A **line of sight** is blocked by a hex between the two that is higher than the one looked from, and by a forest unless one looks from above land.

## Combat

A robot strikes once a round, in its turn, at an enemy its side picks. What it puts out falls at once.

- **Reach.** A blade reaches the six hexes beside its own, a small gun 4 hexes, a cannon and drones 6, a rifle 8, with a line of sight. A gun loses
  20 against a target beside it, and 10 for each hex past what is near for it: 2 for a small gun, 3 for a cannon, 4 for a rifle and drones.
- **A shot flies straight and goes for the first robot on its line, your own included.** So a gun takes aim only at an enemy no one stands before. **A miss flies on** and rolls against
  the next on the line, as far as the gun reaches; a hit stops it, and so do a parry and higher ground. **Drones** fly over whatever stands between.
- **A strike** is an open-ended d100 + the attacker's **OB** − the target's **DB** and parry, read off the table of the armor of the part it goes for: hits off its hull and, from a
  high enough total, a **critical**, A to E, which breaks parts, stuns, knocks down, starts a leak, wounds the pilot or breaches the reactor. **Between pilots of one level
  about one strike in ten misses**, at any level; one in five to two in five against who prefers dodging, one in three against a shield, and more from afar.
- **Armor opens.** Every critical makes the armor of the part it goes for a step lighter, until the robot is repaired: heavy, medium, light.
- **Parry.** A robot keeps some of its OB back when it pays. **A shield** is a weapon for it: all it keeps back is defence, against blades and shots, and what it stops meets heavy armor. It
  bashes when no other weapon is left, better than a ram. Any other blade parries blades alone, and only half of what it keeps back is defence.
- **Out.** A robot is out when its hull is gone, its pilot is knocked out or its reactor blows. Whoever struck it takes its minerals.
- **Damage stays** from round to round, until it is repaired.
- Parasites never strike; hosts do. Everyone's robots strike them as any enemy.

## Wrecks, repairs and salvage

- **A wreck.** A robot put out by its hull or its pilot is only its parts, on its hex: it does nothing, holds nothing, and no one shoots at it. It takes up no room: units walk over it, and one may stand on it. Its pilot is back at the mothership,
  and heals there. A reactor that blows leaves nothing.
- **Its parts are for whoever stops on it.** A faction's robot that ends its walk on a wreck, a rival's or its own side's, or comes out of the mothership there, puts on at once every part it has a **free slot** for,
  and may use it in the same turn. One that only walks over it takes nothing.
  - A **body part** goes in its own slot, free when it is empty or something in it is destroyed: so a lost arm is replaced. It keeps the wear it has.
  - An **attachment** goes on an empty mount of its size, if the part under it is not destroyed. One no better than another of its kind the robot carries stays. It uses energy like any other.
  - Of several for one slot the best is taken. What is destroyed is no use to anyone, and the **core** stays: what is left can still be repaired, or taken whole.
  - The panel tells what a robot would put on at a hex you point at, its card which slots it has free, and the wreck's card what is on it.
- **It lasts 5 rounds** if no one mends it, then falls apart. Each step of repair, or whoever takes it, gives it 5 more. When it falls apart its pilot is afoot.
- **A step of repair** gives a share of the hull back, mends every damaged part a step (destroyed, critical, damaged, scratched, intact), and closes leaks and breaches. It takes **2 energy**, and whoever
  repairs must have had a **quiet round**: neither striking nor struck at.
  - A **mothership** mends itself and every unit beside it, a quarter of the hull each, out of minerals (2 a step). For the others it needs its repair arm. The pilot of one with nothing left to mend heals a turn.
  - A robot with a **repair arm**, an attachment, mends the worst damaged unit beside it, out of its core: a fifth of the hull, and a twentieth more a step of Metal-crafts.
- **It works again** in the upkeep when it has half of its hull, its pilot is fit and no one stands on it.
- **Taking one that lies still.** At the end of a round, a robot that is **off or a wreck** goes to whoever stands on it or beside it, if **no working unit of its own side** does: the side with
  more units there, and by chance between equals. A wreck is safe the round it falls. The taker gets the robot as it is, the hex under it, and seats a pilot that is afoot, or a new one of
  level 1. The one it had is afoot. Taking one costs regard, as putting it out does.

### Scavengers

They have no home and hold no land. While more robots of the factions lie still than there are scavengers on foot, one more comes at the end of every other round or so, on land no one holds, 4 hexes from its prey or more.

- On foot one walks 3 hexes in its turn to the nearest robot that lies still, and never strikes. It drives away one that is off, and carries off a wreck, for good. With nothing to take it goes away.
- A robot they drive needs no energy. It goes for the next that lies still, else for the nearest unit of a faction, and strikes. Put out, it is a wreck like any other, there for whoever takes it.

## Pilots

- **Experience** is by the book (section 31.2.3), times 50 for what a robot does, hits, criticals and putting an enemy out, and times 5 for the hits and criticals it takes. **So a pilot of level 1 to 4
  who beats one of its own level, alone, goes up a level.** What cannot fight, as a parasite, is worth a tenth of that. The kill goes to who struck last.
- **Levels** come by themselves, with no highest: 10,000 experience each at first, up to 50,000. Each rolls the stats again, more often those the pilot prefers, and
  raises every skill a rank, those it prefers, weapons among them, two.
- **Injuries** heal beside a mothership, in the pool, or while its robot is a wreck, 30 of the book's days a round. Nothing is permanent but death, which comes only from a reactor's blast.
- On the map: the level (L2 and up), 💫 stunned or down, 💧 leaking, 🔥 reactor breached, 🩸 pilot hurt, 🔌 out of energy, and a bar for the hull. A wreck is a small cog in its side's colour, one for each on the hex, beside whoever stands there; point at the hex, or tap it, to see its card.

## Parasites

The alien parasites (in the code, zombies) are a side of their own. They act by initiative, as everyone does:

1. **A parasite, a climbing one or a host** steps onto a hex beside it in its turn; a host then strikes.
   - **Where they may go:** land; never onto a tower, an infested mothership or one of their own, nor across a fence. A climbing parasite may cross one, onto an empty hex
     or a mothership.
   - **Where they go:** to the nearest unit they can take, whoever's it is. Beside several, a mothership first, then a robot; fewer parasites round the hex is better, and ties are drawn.
   - **What happens:** a **robot** is taken over, pilot and all, and the parasite stays where it is. The pilot resists with d100 + 3 × the bonuses of Constitution and Self
     discipline − 3 a wound. At 50 or more it lives, turned, and the robot fights as it did; under 50 it dies, and the robot has only its parts. Either way the robot is a **host**: it steps as a parasite, and
     strikes as a robot. A **mothership** becomes an **infested mothership**, which keeps its minerals, and its hex loses its owner. Anything else there is destroyed.
   - A climbing parasite that steps is a parasite again. A parasite a fence holds back starts to climb.
2. **A mothership they took** gives them the robots of the faction it was, **one a round**, in its turn: first those still inside, which come out beside it as hosts, then those on the
   map, the nearest first. With none left it does nothing more. One that was theirs from the start (Gravemoor has one) takes one hex beside it each round instead; on an empty one it spawns a parasite.

Whoever puts out an infested mothership takes its minerals.

## Regard

Every faction holds a regard for every other, from 100 down to 0. Taking a hex of a faction lowers its regard for you by 1, and putting out a unit of it by the unit's worth; every other
faction's for you rises by half of that. **No rule reads it yet.**

## Rival AI

In the turn of a unit of its, a rival looks at everything that one could do, scores each and does the best, then looks again: a mothership sends robots out until none is worth it, a robot walks and strikes the enemy it does the most to. A score adds up what the move takes (land, more
from a rival; joining its own provinces; cutting a rival's units off), what the robot could strike from there, how it leaves its own hexes covered, the rivals' fire there, repairs, wrecks and robots that are off to take or to guard, the parts it would put on there, the minerals its units
collect, and the energy each robot uses: it deploys no more than its minerals can run, and turns back before a core is empty. Minerals count for less the more it has; with many to spare it builds new robots and dares more. It marches on the mothership of the rival it outnumbers most, for its
nearness, its relays in front, over water and mountains if it must. It goes by what it knows: no robot hidden from it.

## Replay

- **Replay** plays the last round again. **Restart** starts the same map again. What a unit does is done at once, with its dice rolled, so nothing is taken back.

## Controls

Everything works with the mouse alone.

- **When a unit of yours has its turn it is picked up by itself**, and the map moves to it if it is out of sight. Click a lit hex, or drag the unit there, and it goes at once. An arrow shows the path it would take to the hex you are over. The border of each hex it can reach is lit: yellow, or orange where an enemy you can see could strike it. It is dashed where getting there takes a roll, and so is the path from there on.
- **An enemy it can strike has a white border:** click it to strike. Over a lit hex, those it could strike from there have it. The panel tells the chance to hit.
- **The card of the unit whose turn it is, any side's, stays in sight:** on top of the side panel, or on a phone in the strip under the map, which a tap opens. Point at any other unit to see its card too.
- Click another unit of yours to look at its card. Let go (Esc or right click) goes back to the one whose turn it is.
- In your mothership's turn, click a robot of your pool, in the grid at the bottom of the map, or press 1 to 9, then a lit hex beside the mothership to send it out there. End turn when no more shall come.
- **The hex of the unit whose turn it is is lit yellow**, whatever its side, but for a robot hidden from you. The strip over the map lists who acts when this round, those who have had their turn dimmed, and every unit has its number in its hex. A click on one of yours in the strip shows its card. Your robots in the pool roll too: pick one to see what, on its card.
- End turn (E), Let go (Esc), Skip (S: everything until the turn of your next unit, at once), zoom (wheel, + and −). V shows the sample map, with every kind of unit.
- Several people can play at one screen, as many as the map has factions (P on the islands page): the screen shows the side whose unit has its turn.
- Or each in their own browser (**Play with friends** on the islands page): one hosts, the others join with a link. The game waits for the one whose unit has its turn.

## Implementation

Plain JavaScript modules. `web/js/sim/` knows nothing of the page; `web/js/app.js` and `web/js/game/` read it and send it commands. The tests are in `web/tests/`.
`web/graph.html` draws which module, component and page element uses which.

**The world** (`ecs/world.js`) is a small entity-component store. A hex has `HexPos`, `TileTerrain`, `Owner`, `Fenced` and `HexCoins`. A unit has `Side`,
`HexPos`, `Unit`, `Acted`, `Coins`, `Move`, `Zone`, `Energy` and a `Robot`; one from a pool a `Recruit`; `Base` and `HauntedBase` mark
those. The kinds of unit are the table in `sim/tier.js`. Minerals are called coins in the code.

**Resources:** `Seed`, `Rng` (chances), `Dice` (the fighting), `Turn` (the phase, and whose turn it is), `Initiative`, `Fight` (who hurt whom), `Roster` (the pools), `Supply` (what new robots are rolled from), `EventLog`, `Relations`, `Players`, `TileIndex`. `AiNoise` and `Pacifists` are only for
`tools/fairness.mjs`, `Sandbox` for the sample map.

**Commands** go through `applyCommand` (`sim/world.js`), and there are five. In the turn of a faction's unit: `Move`, `Strike`, `Deploy` and `Pass`, which ends it. At any other time: `Step`, which plays the next piece of the round (`sim/round.js`). A refused one throws a
`CommandError` and changes nothing. **The seed, the players and the commands are the whole game:** a replay plays them again (`game/session.js`), and every friend's browser does (`net/table.js`). `playNext` gives the next one no person does: a `Step`, or the AI's. Examples and tests carry out a single move
with `carryOut`, whoever's turn it is.

| Rule | Where |
|---|---|
| Moving, deploying, taking hexes | `sim/rules.js`: `moveReach`, `checkMove`, `checkDeploy`, `takeStep`, `settle`. Whatever lights hexes for the player asks the same functions |
| Rounds, turns, how units walk | `sim/round.js`: `step`, `command`, `known`, `strikable`, `walk` |
| Who acts first | `sim/initiative.js`; what the player sees of it, `game/turn-order.js` |
| Provinces, fences, minerals | `sim/territory.js`, `sim/fence.js`, `sim/treasury.js` |
| Income, upkeep, repairs | `sim/economy.js` |
| Energy | `sim/energy.js` |
| Wrecks, theft, scavengers | `sim/robots.js` (`wreck`, `mend`, `wake`), `sim/salvage.js`, `sim/scavengers.js` |
| The parts of a wreck | `sim/loot.js` |
| Parasites | `sim/zombies.js` |
| Fighting | `sim/combat.js`: `beginTurn`, `strike`, `endFighting`, by the rules of `combat/percentile.js`, `criticals.js` and `aim.js` |
| Hiding and noticing | `sim/vision.js`: `stealth`, `notice`, `hides` |
| Robots, pilots, parts, sets, skills | `combat/robots.js`, `hangar.js`, `sets.js`, `skills.js`; `sim/robots.js` puts one in a unit |
| Pools | `sim/roster.js` |
| Starts, maps | `sim/scenario.js`; `map/` |
| The AI | `sim/ai.js` |
