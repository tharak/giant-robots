# Dominion Isles: rules

What the game does, taken from its code in `web/js/sim/` and `web/js/combat/`. The numbers (prices, upkeep, the round
limit) are placeholders to tune. `web/rules.html` shows most of these rules played on small maps, and
[docs/combat-mechanics.md](docs/combat-mechanics.md) has the whole of the fighting. Where a rule is missing here, the
Rolemaster books are the place to look first: [docs/rolemaster-sources.md](docs/rolemaster-sources.md).

## Goal

- **Win:** yours is the only faction with a unit left (a mothership is a unit).
- **Lose:** you have none.
- **Draw:** the game passes round 100 with neither of the above.

A map seats up to six factions; every map of the game today seats three: you and two rivals. Rebels and parasites are
sides of their own, not factions: they have no motherships, give no orders and hold no regard.

## Map and setup

- A map is one of the drawn islands, one drawn by a formula, or a random one of 32 by 22 hexes made from a seed. The same seed gives
  the same map.
- Every hex has a **terrain**, a level against the land: **below land**, **land** or **above land** (asteroids). Only land
  is owned, and robots are deployed only on land. A land hex may lie in a **nebula**: it makes no minerals, no fence
  stands on it, and a robot in heavy armor goes into it only if it swims. The letter `n` draws one on an island; no map has any yet.
- Each faction starts with its home land, a mothership on it that holds 44 minerals, and a **pool** of 12 robots, none of
  them on the map (see Deploying). On a random or a formula map every home is the mothership's hex and the six round it, so all
  starts are equal and only the terrain differs.
- Everything else is neutral, and may hold rebels or parasites.

## Rounds

Every faction plays at once. A round has six phases:

1. **Income.** Every hex a faction holds makes a mineral, and its units collect them.
2. **Upkeep.** Every province supplies its units (see Income, upkeep and supply). Every unit may act again, and what stands by a mothership is
   repaired.
3. **Plan.** Every faction gives its orders at the same time: moves, and robots to deploy. Each is checked against the
   faction's own plan: the map with its earlier orders carried out, as if no one else moved, and without the robots hidden
   from it. Your units stay drawn where they are, with a placeholder where an order sends them.
4. **Move.** When every faction has ended its turn, the orders play out a step at a time: every faction's first order together,
   then every one's second. Each is checked again as its step begins. A walk the rules now refuse goes as far as it can and
   stops; any other order that can no longer be carried out is skipped. After each step, a faction alone on a hex its units
   arrived on takes it.
5. **Attack.** Every armed unit of a faction, and every host, picks an enemy it can reach.
6. **Damage.** They strike one at a time, in the order of their initiative (see Combat). Then a faction alone on a hex takes it, the
   rebels and then the parasites act, and the robots that did not strike hide, or are noticed (see Hiding).

A game starts in the plan of round 1, its first income and upkeep already run. A faction with no units left is out, and no longer
waited for.

## Provinces

- A **province** is a group of connected hexes held by one faction.
- **Every unit holds minerals.** A province's **treasury** is the minerals of its faction's units standing in it, pooled.
- A province lives as long as one of its faction's units stands in it, mothership or not. With none it is **cut off**: no
  one collects its minerals, and nothing can be deployed in it. Taking a hex can cut off the land beyond it.

## Income, upkeep and supply

- **Income:** each hex makes 1 mineral a round, none in a nebula, on a contested hex or under a parasite. It goes to the nearest unit
  of the province whose **zone** reaches the hex; ties go to the first in hex order. The zone is the unit's hex and the six beside it, further for a pilot
  good at Foraging. No one collects under a rebel.
- **Upkeep:** each province supplies its units with its treasury, **the nearest to the mothership first**, each if the minerals left cover its
  upkeep. One they do not cover **needs supply**; a cheaper one further off may still be supplied.
- **Supplies:** a unit that needs supply lives on its own: **1 round, and 1 more for each step of its pilot's Survival**. Past them it is
  **out of supply** (📦): it still moves, but **cannot attack**. Supplied again, it attacks again and its supplies are whole. No
  unit ever deserts.
- Minerals no unit collected are gone after the upkeep, so no hex holds any while units move.

## Units

What moves and fights is a **robot with a pilot**. There is one kind of robot: what sets two apart is the pilot, its level, the frame
and the parts. All of them are rolled (`combat/hangar.js`); nothing is chosen but, in the hangar, which part goes where.

- A **frame** gives the armor. With a **core** in it, it is a whole robot. Everything else only adds bonuses to skills: seven body parts,
  each of one of the twelve zodiac sets, and attachments, weapons among them, on mounts of their size (light on the head, medium on arms, waist and
  legs, heavy on the back).
- A **pilot** has ten stats, skills, two stats and two skills it prefers, and a level.
- **Price** to deploy: 8 minerals, 4 more for each level of its pilot past the first, and a fifth of what its parts are worth.
  **Upkeep:** 1 and the pilot's level, each round.

What a robot can do comes from its skills, each with what its parts add and what armor, damage and wounds take:

| Skill | What it does |
|---|---|
| Distance Running | Moves: 2, and 1 more or less a step. A lost leg leaves none |
| Sprinting | One more move a step, on a round it walks only on land |
| Climbing or Scaling, the better | Crosses above land |
| Flying/Gliding or Jumping, the better | Crosses below land |
| Swimming | Goes through a nebula in heavy armor |
| Hiding | Hides (see Hiding) |
| Alertness, Observation | Notice who hides |
| Locate Hidden | Finds who hides from further than the next hex |
| Foraging | Collects minerals from further off |
| Signaling | Takes orders while cut off |
| Survival | Fights on while it needs supply |
| Chain, Plate | Lighten medium and heavy armor, down to half |
| Weapon skills | Attack (OB) |
| Weight-lifting | Ramming: the attack of a robot with no weapon left |
| Swashbuckling | Dodging: half of it is defence (DB) |
| Body Development | Its hull |
| Stun Removal, Tumbling, Acrobatics | Shake off a stun, roll with a blow, get back up |
| Diving | Ejecting |

A **step** is counted from the skill's total: 1 from 15, 2 from 30, 3 from 60, 4 from 100 and so on, each further off; under 0 it is −1.

Some units have no pilot, and fight as a body:

| Unit | Body | |
|---|---|---|
| Mothership | Heavy, hull 150, no weapon | Holds its hex; fences |
| Tower | Heavy, hull 100, a cannon with OB 60 | Upkeep 2; fences. Only on the sample map: nothing builds one |
| Rebel base | Heavy, hull 60, no weapon | Holds the rebels' minerals; fences its own hex |
| Parasite, climbing parasite | Light, hull 15, no weapon | See Parasites |
| Infested mothership | Heavy, hull 60, no weapon | See Parasites |

A **fence** stands on every hex of its side within the zone of a unit that fences. It keeps out the rebels and parasites of other sides; the
factions' robots walk through it.

## Deploying

- A faction gets robots only from its **pool**, which is rolled for the battle: 12 of them, at level 1, no two pilots of one name.
- Deploying costs the robot's price, paid by a live province of yours. The robot goes on a free land hex of that province, and may act
  that round; or on any hex it could walk to from the province, whoever holds it: there it arrives as if it had walked, having acted. It never goes on one
  of your own units.
- A robot put out is lost, but its pilot ejects and **comes back to the pool**, hurt or not, with what it has learnt. It can be
  deployed again, in a new robot of the same build at the full price, once it is fit: a round in the pool heals a turn's worth. A pilot who dies
  in a reactor's blast, or is taken by the parasites, is gone.

## Acting

Each unit moves once a round, as far as its moves pay for:

- A **jump** to any hex of its own province costs 1, whatever lies between.
- A **walk** costs 1 a hex of land, more above or below it, from where it stands or where it jumped to.

There is no protection: any hex may be entered, whoever holds it.

- A unit stops on the first hex where another side's unit stands. They share it, **contested**: it keeps its owner and makes nothing, until one is out or leaves.
- Every land hex a unit walks through becomes its side's, and so does the one it ends on, if it is alone there.
- Your own units pass through one another, and never end on the same hex. Your orders play out so that each leaves its hex before another ends there.
- A unit on land its side does not hold, and not contested, has **lost communication**: it fights, but takes no orders until its side takes the hex
  or joins land to it. A pilot good at Signaling still takes them.

## Hiding

There is no fog: every hex is in sight. What hides is a robot. After Rolemaster's Awareness maneuvers (section 21.2, table T-4.8.7).

- **To hide:** at the end of each round every robot that did not strike rolls an open-ended d100 + **Hiding**, and hides past 100. On or
  beside the asteroids it adds 20. It stays hidden until it strikes or a later roll fails.
- **To notice:** every robot with a pilot then rolls for each hidden enemy within 5 hexes and in line of sight: an open-ended d100 − 30 + its skill.
  **111 or more sees it**, for its whole side, until the robot hides again; **76 to 110 only senses** that something hides near, which the log tells.
- **Which skill:** the better of two. **Alertness** always counts. **Observation** is looking on purpose, which takes time: it counts whole for a robot that neither
  moved nor struck in the round, −20 if it moved, −40 if it struck, and not at all if it did both.
- **Without a roll:** an enemy in the next hex finds it, or as much further as its **Locate Hidden** has steps, with a line of sight.
- A hidden robot is not drawn for those it hides from, nothing of theirs aims at it, and their log does not tell its moves. Yours is drawn faded, in a dashed ring.
- **Striking from hiding** surprises: +20 to that attack, and it is seen.

A **line of sight** is blocked by a hex between the two that is higher than the one looked from.

## Combat

- **Reach.** A blade reaches its own hex and the six beside it, a rifle 5 hexes and a cannon 4, with a line of sight. A gun loses
  20 against a target beside it, and 10 for each hex past the second.
- **A strike** is an open-ended d100 + the attacker's **OB** − the target's **DB** and parry, read off the table of the target's armor: hits off its hull and, from a
  high enough total, a **critical**, A to E, which breaks parts, stuns, knocks down, starts a leak, wounds the pilot or breaches the reactor.
- **Parry.** A robot keeps some of its OB back when it pays. Blades and shields parry blades; only a shield parries shots.
- **Out.** A robot is out when its hull is gone, its pilot is knocked out or its reactor blows. Whoever struck it takes its minerals.
- **Damage stays** from round to round. In the upkeep, a robot beside one of its motherships that did not fight that round is **repaired**, whole
  again, and its pilot heals a turn's worth. So are motherships and towers that did not fight.
- Rebels and parasites never strike; hosts do. Everyone's robots strike them as any enemy.

## Pilots

- **Experience** is by the book (section 31.2.3), times five: for hits and criticals given and taken, and robots put out.
- **Levels** come by themselves, with no highest: 10,000 experience each at first, up to 50,000. Each rolls the stats again, more often those the pilot prefers, and
  buys ranks. Its robot's upkeep goes up by 1.
- **Injuries** heal at a mothership or in the pool, 30 of the book's days a round. Nothing is permanent but death, which comes only from a reactor's blast.
- On the map: the level (L2 and up), 💫 stunned or down, 💧 leaking, 🔥 reactor breached, 🩸 pilot hurt, 📦 out of supply, and a bar for the hull.

## Rebels

Rebels are on the map from the start, and nothing of a faction ever turns rebel. They never strike and keep to the land.

1. **Steal.** After a faction's upkeep, a rebel on one of its hexes takes the mineral made there. It goes into the nearest rebel base. With no rebel base on the map, it
   pays for one on the first free land hex beside the rebel.
2. **Move.** Each round every rebel picks one hex at random from its own and the six beside it. If it can enter it (land, empty, not fenced), it goes. If not, it stays, and its hex loses
   its owner.
3. **Spawn.** Each rebel base with 3 minerals or more pays 3 for a rebel, at level 1, on a free land hex beside it.

A rebel base put out is gone, and whoever put it out takes its minerals.

## Parasites

The alien parasites (in the code, zombies) are a side of their own. Each round, after the rebels:

1. **Climbing parasites, then parasites and hosts,** the nearest to a mothership first, step onto a hex beside them.
   - **Where they may go:** land; never onto a tower, an infested mothership or one of their own, nor across a fence. A climbing parasite may cross one, onto an empty hex
     or a mothership.
   - **Where they go:** a mothership first, then a faction's armed robot, else nearer to a mothership; fewer parasites round the hex is better, and ties are drawn.
   - **What happens:** a **robot** is taken over, pilot and all, and the parasite stays where it is. The pilot resists with d100 + 3 × the bonuses of Constitution and Self
     discipline − 3 a wound. At 50 or more it lives, turned, and the robot fights as it did; under 50 it dies, and the robot has only its parts. Either way the robot is a **host**: it steps as a parasite, and
     strikes as a robot. A **mothership** becomes an **infested mothership**, which keeps its minerals, and its hex loses its owner. Anything else there is destroyed.
   - A climbing parasite that steps is a parasite again. A parasite a fence holds back starts to climb.
2. **Each infested mothership** does the same to one hex beside it; on an empty one it spawns a parasite.

Whoever puts out an infested mothership takes its minerals.

## Regard

Every faction holds a regard for every other, from 100 down to 0. Taking a hex of a faction lowers its regard for you by 1, and putting out a unit of it by the unit's price; every other
faction's for you rises by half of that. **No rule reads it yet.**

## Rival AI

A rival looks at everything it could order, scores each and gives the best, then looks again, until nothing is worth doing. A score adds up what the order takes (land, more
from a rival; joining its own provinces; cutting a rival's units off), what the robot could strike from there, how it leaves its own hexes covered, the rivals' fire there, repairs, the minerals its units
collect, and the price and upkeep of what it deploys. It never spends what its province needs for the next upkeep. It plans on what it knows: no robot hidden from it.

## Undo and replay

- **Right click** (or Undo) lets go of the unit you hold; else it takes back your order on that hex, or your last action, ending your turn included. An order
  that is no longer possible without it goes too.
- **Replay** plays the last round again. **Restart** starts the same map again.

## Controls

Everything works with the mouse alone.

- Click a unit or drag it, then a lit hex, to move. The lit hexes are all it can reach; its path is dashed where it jumps.
- Hover a hex, and your weakest robot that can go there is picked up: one click sends it.
- Click a row of the Key, or press 1 to 9, to hold a robot of your pool, then a ringed hex to deploy it.
- End turn (E), Let go (Esc), Skip (S: the rest of the round within a second), zoom (wheel, + and −). V shows the sample map, with every kind of unit.
- Several people can play at one screen, as many as the map has factions (P on the islands page): the map is covered between their plans.

## Implementation

Plain JavaScript modules. `web/js/sim/` knows nothing of the page; `web/js/app.js` and `web/js/game/` read it and send it commands. The tests are in `web/tests/`.
`web/graph.html` draws which module, component and page element uses which.

**The world** (`ecs/world.js`) is a small entity-component store. A hex has `HexPos`, `TileTerrain`, `Owner`, `Fenced`, `HexCoins` and perhaps `Nebula`. A unit has `Side`,
`HexPos`, `Unit`, `Acted`, `Coins`, `Move`, `Zone`, `Finds`, `Upkeep` and a `Robot`; one from a pool a `Recruit`, one that has gone short a `Supply`; `Base`, `RebelBase` and `HauntedBase` mark
those. The kinds of unit are the table in `sim/tier.js`. Minerals are called coins in the code.

**Resources:** `Seed`, `Rng` (chances), `Dice` (the fighting), `Turn`, `Orders`, `Roster` (the pools), `EventLog`, `Relations`, `Players`, `TileIndex`. `AiNoise` and `Pacifists` are only for
`tools/fairness.mjs`, `Sandbox` for the sample map.

**Commands** go through `applyCommand` (`sim/world.js`), and there are three: `Order` (a `Move` or a `Buy`, which deploys), `Ready`, and `Step`, which plays the next piece of the round (`sim/orders.js`). A refused one throws a
`CommandError` and changes nothing. **The seed, the players and the commands are the whole game:** undo, replay and restart play them again (`game/session.js`), and so could a game over a network. Examples and tests carry out a single order
with `carryOut`.

| Rule | Where |
|---|---|
| Moving, deploying, taking hexes | `sim/rules.js`: `moveReach`, `checkMove`, `checkBuy`, `walk`, `settle`. Whatever lights hexes for the player asks the same functions |
| Rounds, plans, the order moves play out in | `sim/orders.js`: `step`, `projection`, `playOrder` |
| Provinces, fences, minerals | `sim/territory.js`, `sim/fence.js`, `sim/treasury.js` |
| Income, upkeep, supply, rebels | `sim/economy.js` |
| Parasites | `sim/zombies.js` |
| Attack and damage phases | `sim/combat.js`, by the rules of `combat/percentile.js`, `criticals.js` and `aim.js` |
| Hiding and noticing | `sim/vision.js`: `stealth`, `notice`, `hides` |
| Robots, pilots, parts, sets, skills | `combat/robots.js`, `hangar.js`, `sets.js`, `skills.js`; `sim/robots.js` puts one in a unit |
| Pools | `sim/roster.js` |
| Starts, maps | `sim/scenario.js`; `map/` |
| The AI | `sim/ai.js` |
