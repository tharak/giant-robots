# Dominion Isles: rules

These rules are taken from the simulation code in `web/js/sim/` and the controls
in `web/js/app.js`, so they describe what the game does. Where the README
disagrees, the note says so. Prices, upkeep and the round limit are placeholders
to tune.

## Goal

- **Win:** no rival has a unit left (its base counts as a unit).
- **Lose:** you have no units left.
- **Draw:** the game passes round 100 with neither of the above.

There are up to six factions: you, and up to five rivals. The random island and
our own islands have three (you and two rivals); a map imported from Konkr has
one for each of its factions that holds land. Rebels are a side of their own,
not a faction. They have no bases, no turn, and no regard.

## Map and setup

- The map is 24 by 16 hexes and comes from a seed. The same seed gives the same
  map. Press R on the menu for a new seed.
- Every hex has a terrain: below land, land or above land (see Terrain). Units walk only
  on land.
- Three large land regions, spread across the map, are the home regions.
- Each faction starts with:
  - every land hex in its home region,
  - a base on the region's centre hex, holding 20 minerals,
  - 2 robots on free land within 2 hexes of that base (fewer if its home has
    no room for two, as on some of Konkr's maps). In a battle they are turned into minerals
    to deploy the robots of its pool (see Pool).
- Everything else starts neutral. You are faction 0 and go first.

## Turns and rounds

This is where the game stops following Konkr (the tag `konkr-baseline` marks the last version
that played like it): every faction plays at once, and no one sees the whole map.

A round has six phases, in order:

1. **Income.** For every faction: its captured derelicts are restored and its lairs gather
   mana; each hex it owns makes a mineral (see below), replacing any left on it (a contested
   hex makes nothing); and the units of each province collect them.
2. **Upkeep.** For every faction: each province supplies its units, nearest its mothership first, each its minerals still cover; the rest need supply (see Supply); the
   minerals no one collected are gone; and all its units can act again. A province with none of
   the faction's units in it is skipped.
3. **Plan.** Every faction gives its orders at the same time: moves and deployments (buys),
   as many as the rules allow, each checked against its own plan (the map with its earlier
   orders already carried out, as if no one else moved). Your units stay drawn where they are;
   where an order sends one, a placeholder shows (as a dragged unit leaves one), and the move
   phase shows it going there. Nothing has happened yet. A move may go into the fog: it is checked only against
   what you can see, and is refused, or stopped short, only when it plays out in the move phase.
   Planning it lifts no fog: the hex stays fogged (your unit shows there, greyed) until
   the unit really arrives. Right click with nothing held (or Undo) takes back your
   last order. Press E to end your turn when your orders are given.
4. **Move.** When every faction still in the game has ended its turn, the orders play out
   together, one step at a time: step 1 carries out every faction's first order at once, step 2
   every faction's second, and so on. Each order is checked again as its step begins, against
   the map as it then stands. A walk the rules now refuse (it meets what the fog hid, or the
   way is blocked) is not skipped: the unit goes along its planned path as far as it can and
   stops, on the first unit of another side it meets or before a hex it can no longer enter.
   Any other order that can no longer be carried out is skipped. A unit that walks onto another
   side's unit stops there. After each step, a faction whose units arrived alone on a hex takes
   it, so its province grows for its next orders, exactly as its plan showed. A hex where
   another side stands too waits for the damage phase.
5. **Attack.** Every armed robot and tower of a faction takes aim at one enemy it can reach (see
   Combat): any unit of another faction, a rebel or a parasite, never nature. It picks the one it
   would do the most to, for what that one has left. No one is hurt yet.
6. **Damage.** The robots act one at a time, in the order of their **initiative**, rolled again
   each round. Each strikes its target (another one if its target is already out), and the dice
   say what it does (see Combat). Each strike is a step of its own: the screen shows it, its hits or
   its miss floating over the robot struck, before the next. The hosts of the parasites strike too.
   Then every hex is settled: a faction alone on a hex takes it;
   sides still sharing one keep it **contested**. Then the rebels, the parasites and the spawners
   act, the robots that did not strike roll to hide, and sight is worked out again (see Stealth).

A game starts in the plan phase of round 1, its first income and upkeep already run. A faction
with no units left (no base either) is out: the round no longer waits for it.

## Stealth (sight)

- There is no fog of war and no shadow: every hex is in sight. What hides is a robot.
- **Hiding.** At the end of each round, after the damage phase, every robot with a pilot (or a
  parasite's host) that did **not strike** that round rolls to hide: an open-ended d100 + its pilot's
  **Hiding**, past 100. On or beside the **asteroids** (above-land terrain) it adds **+20**, the
  cover of the rocks. A level-1 pilot hides about 1 round in 8 in the open, 1 in 3 by the asteroids.
  One that struck is seen, and rolls again only after a round without a strike.
- A hidden robot is found by an enemy unit within **1 hex** of it, and as many more as that unit's
  pilot's **Locate Hidden** finds, with a line of sight to it. Until then it is not drawn for that
  faction, and nothing of it aims at it. Your own hidden robots are drawn faded, in a dashed ring.
- **Striking from hiding** surprises the target: **+20** to the attack (Arms Law 5.5.2, surprise),
  and the robot is seen again.
- A robot's **sight** is what its pilot reads off the sensor (Observation); each round the pilot rolls
  to hear the sensor's warnings (an open-ended d100 + Alertness over 50), and one who hears them
  sees as far as the sensor detects that round. A tower sees 3. Terrain stands at levels: below
  land, land, above land. A hex **higher** than the hex a unit stands on blocks its sight of
  everything beyond it; a unit standing high looks over everything lower. Below land blocks nothing.
- Sight is worked out **once a round, after the damage phase**: what a faction sees then is what it
  sees until the next damage phase. A unit that jumps to the edge of its province and walks out
  sees what is there only next round. Your own units always show.
- Every unit's hex is in sight, but a hidden robot is not drawn for those it hides from, and the
  log tells only of what happens in sight.
- Every faction plans on that view, the AI and the players alike: the units of other sides it
  cannot see are not on its plan, so the hexes offered and the orders allowed never depend on
  what the fog hides.
- With several people at one screen, the map is hidden between their plans: a card names the
  player to plan next, and the map shows when they take it. While the orders play out, the
  screen shows what any of them can see.

## Provinces

- A **province** is a group of connected tiles held by one faction.
- **Every unit holds minerals**, the base and the rebel base included. A
  province's **treasury** is the minerals of its faction's units standing in it,
  pooled.
- A province with no base lives on as long as one of its faction's units stands
  in it. A province with none is **cut off**: no unit holds minerals there, so no
  one collects its minerals and it can't buy. Taking a tile can cut off the tiles beyond it
  this way. You can take a cut-off tile of your own back like any other, and it
  has no protection against you; it joins your unit's province.

## Income, upkeep and supply

For each province:

- **Minerals on hexes:** at the start of a faction's turn each hex it owns makes 1
  mineral, which lies on the hex. A hex with a parasite on it makes none.
- **Income:** the province's units collect the minerals. A hex's minerals go to its
  **holder**: the nearest unit of the province whose **zone** reaches the hex (1 for the
  mothership, the tower and every robot: its own hex and the six beside it; a robot whose pilot
  is good at Foraging reaches further); on a tie, the first in hex order. No one collects a hex
  in no unit's zone, or one with a rebel or parasite
  standing on it. A cut-off province collects nothing.
- **Upkeep:** the sum of the upkeep of every unit standing on one of its tiles.
- **Budget:** the treasury (with this turn's income in it).
- **Supply goes out from the mothership:** the units nearest it first (ties in hex
  order), each paid its upkeep from the minerals of the units nearest it, its own
  first, if the budget left covers it. A unit it does not cover **needs supply** that
  round; a cheaper one further off may still be supplied. No unit deserts: see Supply.
- **Uncollected minerals:** after the upkeep, a rebel steals the mineral on the hex
  it stands on (see Rebels), and every other mineral no unit collected is gone. No
  hex holds minerals while units move.

Upkeep per unit is in the unit table below. Towers pay upkeep too.

## Supply

- A unit that **needs supply** lives on its own **supplies**: **1 round, and 1 more for each
  step of its pilot's Survival** (15, 30, 60, 100...). A robot with no pilot, and a tower, has 1.
- Needing supply longer than its supplies last, it is **out of supply** (📦 on the map): it still moves,
  but **cannot attack**. It stays its side's, robot and pilot.
- The first round its province supplies it again, it attacks again, and its supplies
  are whole.

## Rebels

Rebels are on the map from the start; no unit of a faction turns rebel. A rebel never strikes,
and keeps to the land. The only other rebel thing is the rebel base, a rebel unit that can't
move (an unarmed hull of 60) and holds the rebels' minerals. Like every unit it takes a whole
hex: no rebel can step onto it.

Rebels steal during each faction's turn, and move and spawn once a round:

1. **Steal.** After a faction's upkeep, each rebel standing on one of its hexes
   takes the mineral the hex made there, which the faction couldn't collect. It goes
   into the nearest rebel base, ties going
   to the rebel base first in hex order. If there is no rebel base at all, one mineral
   pays for one on the first free land hex beside the rebel, in hex order (the
   rebel's own hex holds the rebel), and the rest go into it. If there is no such
   hex, the mineral is gone. A rebel on a hex nobody owns takes nothing.

Then, each round after the last rival's turn:

2. **Move.** Each rebel picks one hex at random from its own and the six beside
   it. If it can move there (land, no unit on it, not fenced), it moves. If not,
   because it picked its own hex or one it can't enter, it stays put, and the hex
   it stands on loses its owner.
3. **Spawn.** Each rebel base with more than 2 minerals creates one rebel: a level 1 robot on a
   free land hex beside it that isn't a base. This costs 3 minerals, and a rebel base
   spawns at most once per round.

A hex is **fenced** when it is in the zone of a unit that fences: every unit has a `fenced` flag,
and a unit that fences fences every hex within its zone that its owner holds.
The unit marks those hexes itself whenever it is placed, moves, changes tier or side,
or is removed; a mark counts only while the hex is its side's. A
fence stands only on owned hexes: a neutral or rival hex beside a tower is not fenced.
The tower and the base fence (range 1: their hex and the six beside it, where those are
theirs); a rebel base fences too, but its range is 0, so only its own hex. The rebels
own no hexes, so the hex under a rebel base counts as theirs. A fence belongs to its unit's owner and keeps out only
other owners: allied units, those with the same owner, are never fenced out. So a
rebel base never traps rebels, but a tower or base fences rebels out.
Rebels can't move onto a hex fenced by another owner, but one may already stand on it.

A rebel is put out as any robot is, by striking it (see Combat). Putting one out costs
no regard. A rebel base is a unit too: struck down, it is gone, and whoever put it out takes its minerals.

## Units

Every unit that moves is a **robot** with a **pilot** in it (`sim/robots.js`), built and fought
by the combat rules of the lab (`combat/percentile.js`, after Rolemaster; see
docs/combat-mechanics.md). The robot is one of six frames (Vector, Cinder, Bastion, Atlas, Lancer,
Titan), which gives its armour, with a core that powers it, and body parts and attachments (weapons too) that give bonuses to skills; the pilot has ten stats, skills and a
level, all rolled (`combat/hangar.js rollRobot`). Nothing about them is bought or chosen.

What a robot does on the map comes from its pilot's skills and the state of its parts:

| On the map | Comes from | What it does |
|------------|------------|--------------|
| Moves | Distance Running, a propulsor | Hexes it walks a round, 0 and up; a jump inside its province costs 1. A lost leg (−100, a useless limb) leaves it none |
| Sprints | Sprinting, a propulsor | More moves on a round it walks only on land |
| Climbs | Climbing or Scaling, a grapple | Walks onto above-land hexes, at a cost a hex |
| Glides | Flying/Gliding or Jumping, a jetpack | Crosses below-land hexes, at a cost a hex |
| Swims | Swimming | Goes through a nebula, even in heavy armor |
| Sight | Observation, a sensor | How far it sees; further in a round its pilot hears the sensor (Alertness) |
| Hides | Hiding, camouflage | Rolls to hide each round it does not strike, +20 by the asteroids (see Stealth) |
| Finds | Locate Hidden, a sensor | Finds hidden robots from further than the next hex |
| Zone | Foraging, a cargo pack | How far it collects minerals, 1 and more |
| Relay | Signaling, an antenna | Can still be moved when cut off from its side's land |
| Supplies | Survival, a cargo pack | Rounds it fights on while it needs supply: 1, and 1 more a step (see Supply) |

A robot's core adds its bonus to every skill of one category, rolled with it, in a fight as on the map.
Every body part is of one of the twelve zodiac sets, and adds its bonus to the skill its set says.
Three items of one set, its weapon too, add 5 to every skill of the set's category, all eight 10.
Attachments are fixed on a part of the body, by size: light on the head, medium on arms, waist and legs, heavy on the back. Every athletic skill is hampered by heavy and medium armor, less
the pilot's Plate or Chain. A broken part
takes what it gives, and what is fixed on it, from these as from the fighting. A heavy robot never enters a nebula, unless it swims.

- **Price:** 8 minerals, 4 more for each level of its pilot past the first, and a fifth of what its
  parts are worth (a plain part 1, +5 2, +10 4, +15 8, +20 16, +25 32).
- **Upkeep:** 1 and the pilot's level, each round. A pilot who goes up a level costs 1 more.
- **The plain units** (the tutorial, the rule examples, Konkr's maps) are robots rolled from the
  game's seed, the hex and the round, with a pilot of a set level:

| Unit (key) | Pilot's level | Price | Upkeep |
|------------|------:|------:|-------:|
| Robot (1)  | 1  | 10 | 2  |
| Robot (2)  | 4  | 20 | 6  |
| Robot (3)  | 8  | 40 | 18 |
| Robot (4)  | 18 | 80 | 54 |
| Tower (5)  | none | 20 | 2 |

- **Towers** are buildings with no pilot: a heavy hull of 100 and a cannon with an OB of 60 that
  reaches 4 hexes. They never move. The **mothership** is a heavy hull of 150 with no weapon; a
  **rebel base** and an **infested mothership** a heavy hull of 60, unarmed. **Parasites** have a light hull of
  15 and strike no one: they take over what they reach (see Alien parasites); a **host**, a robot they took, fights as a robot. Konkr's unique hero is a level 18
  robot, its dread knight a level 8 one.
- **UnitType:** every kind of unit is a value of the `UnitType` enum (`sim/tier.js`), and `NONE`
  stands for no unit. **unitName** is the name the player sees; a robot is called after its pilot
  and its frame ("Ada's Atlas").
- **fenced:** whether a unit fences the hexes of its zone (see Rebels): towers, bases and rebel
  bases do.
- **rebelsAs:** the UnitType a unit becomes when it rebels: a rebel, a rebel base (the tower), or
  `NONE` (the bases, the rebels and the unique hero never rebel).
- **resistances:** `zombie` for what no parasite enters or turns: the tower, the unique hero, the
  dread knight, the infested mothership, the spawner and the refuge.
- Every unit, the bases and the rebel included, is a row of the unit table (`TIERS` in
  `sim/tier.js`) and differs from the others only in its parameters. Konkr's other pawns are rows
  too (`KONKR_UNITS`): an infested mothership, a bunny, a big and a small mineral cluster, a parasite and a
  climbing parasite, a ghost, a grave, a spawner and a refuge (the last two can't be struck or taken).
- **Unit cap:** the code caps rival factions at 8 units at once. It does not cap yours.

## Pool

Units are not bought in a battle: each faction deploys the robots of its **pool**
(`sim/roster.js`), each with its own pilot, frame and parts.

- **Start:** each faction starts with its motherships alone: every first unit the map gives a
  faction is taken off and its price goes to the faction's mothership nearest it. Towers, and
  Konkr's unique heroes and dread knights, stay. A faction with no mothership keeps its units.
- **The pool:** POOL_SIZE (12) robots for every faction in the game, each rolled whole at level 1
  (`armyPool`, from the seed and the side), no two pilots of one name.
- **Deploying:** the Key lists your robots not on the map, with each one's weapon, its pilot's
  level, its OB, DB, price and upkeep; a number key (1 to 9) or a click deploys one, as buying does
  (see Buying), at its price. Buying a plain unit is refused (`NoBuying`).
- **Coming back:** a robot put out is lost, but its pilot ejects and comes back to the pool with
  its injuries (and the experience it gained). A pilot too badly hurt to fight (wounds at its
  knock-out limit) can't be deployed until it heals (`Unfit`); the Key shows how many rounds that
  takes. Each round in the pool heals a turn's worth. Deployed again, it comes in a new robot of
  the same frame and parts, at the full price. A pilot who dies in a reactor's blast leaves the
  pool for good, and so does one whose robot goes over to the rebels.
- Rivals deploy from their pools as you do. The tutorial and the rule examples play without pools:
  they buy plain units.

## Buying

1. Press a key from 1 to 9 (a recruit of your pool), or 1 to 5 in the tutorial (a unit or
   tower). It is held on the cursor, and the tiles it can go on are ringed.
2. Click a ringed tile to place it. Right click or Esc cancels.

Rules for buying:

- You buy with a province of yours that isn't cut off, and its treasury must
  cover the price. The minerals are taken from the units nearest where the bought
  unit is placed first.
- Place it on a free land hex in that province. You can't place on a base.
- Or place a unit (not a tower) on any hex it could walk to from the province (its move
  amount beyond it), whoever holds it or stands there. It arrives as a walking unit does,
  having used its action for the round; alone on a hex, it takes it.
- It can't be placed on one of your own units.
- A bought unit placed in the province can act in the round it is bought.

## Acting

Each unit moves once per round. Click a unit, then a lit hex, or drag the unit onto the
hex: a drag does exactly what the two clicks do. The lit hexes are its **reach**: what its
**moves** (from its pilot and its legs: see Units) can pay for. Its planned path is drawn on the map,
dashed where it jumps, solid where it walks, with an arrow at its end. The unit can:

- **Jump** to any hex of its own province, for 1 move: inside the province a unit moves
  instantly, a hyperjump (a streak of light), whatever lies between. The mothership holds
  its own hex, so no unit can stand on it. Towers and motherships can't move.
- **Walk**, for 1 move a hex of land (more above or below land, for a pilot who climbs or
  glides), from where it stands or where it jumped to, onto any hex of a terrain it can move on: neutral, a rival's, guarded or not. There is no protection:
  any hex can be entered. A unit that meets another side's unit on its way stops there,
  and it stops before a hex where one of its own stands. Alone on a hex nobody else stands
  on, it takes it; sharing one with another side, the fight decides (see Turns and rounds).
  So a robot with 2 moves can jump to the edge of its province and walk one hex out, or walk
  two hexes from where it stands. On the map a walk is one smooth glide from hex centre to hex centre
  (a walk through the fog is not shown so). Every land hex it walks through becomes yours too, as the hex it
  ends on does (unless another side's unit stands there).
**Your units pass through one another.** No move of yours is ever held back by another: a
unit walks through the hexes your other units stand on or cross, and only its last hex must be
free. A hex one of your earlier moves ends on is out of reach, and your moves play out in an
order where each unit leaves its hex before an ally ends there, whichever you gave first.

Moving onto your own unit is refused (`Blocked`): your units never share a hex.

A shortcut: hover any hex, and your ready robot that strikes least hard of those that can go
there this round is selected, so one click sends it there. A hex with one of your own
units is skipped, so clicking it still selects that unit, and a unit you clicked
yourself stays selected whatever you hover.

## Alien parasites

Alien parasites play as Konkr's zombies do (`sim/zombies.js`: the code still calls them zombies). They are a
side of their own, like the rebels: they hold no tiles, have no turn, and hold no regard. The parasite, the
climbing parasite, the host and the infested mothership are theirs. Once a round, after the rebels:

1. **Climbing parasites, then parasites and hosts,** nearest a faction base first, each step onto
   one hex beside them.
   - **Where it may step:** land, never onto a unit that resists
     its attack type, `zombie` (`resistances`), never onto a unit of its own side
     (another parasite included), and never across a fence. A step crosses a fence when
     exactly one of the two hexes is inside a fence (a faction's, or the rebel base's
     own hex), or when either is and their owners differ. A climbing parasite may cross, but only onto an empty hex or a
     base.
   - **Where it steps:** the hex with the best score. A base scores 30, a
     faction's fighting unit (one that moves and attacks) 20, each less the parasites
     beside that hex. Any other hex scores 10 less the parasites beside it, over its
     distance to the nearest faction base (walking over land), and at least 1. An
     empty hex farther from every base than the parasite scores 0: a parasite never walks
     away from the bases. Ties go to a random hex; a hex that scores 0 is never picked.
   - **What happens:** the parasite takes over a fighting unit, robot and pilot, and stays where it is.
     The pilot resists: d100 + 3 × the bonuses of Constitution and Self discipline − 3 a wound
     (`sim/robots.js assimilate`). Under 50, the pilot **dies in the assimilation** and the robot
     fights on with nothing of it: no stats, no ranks, no bond, untrained as a tower is, with only its
     parts' bonuses. At 50 or more, the pilot **lives and turns**: the robot fights as it did, for the
     parasites. Either way the pilot is lost to its side, and the robot is a **host**: it steps as a
     parasite does, taking over the robots it reaches, and fights in the attack phase as any robot does
     (Combat). A base turns into an infested mothership that keeps its minerals, and its hex
     loses its owner; the parasite is gone into it. Anything else there (a rebel, a
     pest, another side's parasite) is destroyed and the parasite moves in. A parasite never takes a tile.
   - A climbing parasite that steps becomes a parasite again. A parasite with nowhere to
     step that has a fence between it and a hex nearer a base starts to climb.
2. **Each infested mothership** turns one hex beside it the same way, as if a parasite
   stepped there from it, and it may reach away from the bases too. On an empty hex
   it spawns a new parasite.

A parasite takes over any unit that doesn't resist it, whatever its robot. A tile with a parasite or a host on
it earns nothing. The robots strike parasites like any enemy: a parasite has a light hull of 15, a host
its own robot's. An infested mothership is an unarmed hull of 60, and whoever puts it out takes its minerals.

## Combat

Every fight is the lab's (`combat/percentile.js`; the whole of it is in docs/combat-mechanics.md),
played on the map: `sim/combat.js`.

- **Reach.** A blade (saber, axe, lance, hammer) reaches its own hex and the six beside it. A gun
  (rifle 5 hexes, cannon 4) reaches its range, with a line of sight past the hexes beside it
  (higher ground blocks the shot, as it blocks sight). A gun is −20 against a target beside it and
  −10 for each hex past 2. A robot that hides is not aimed at until it is found.
- **A strike** is an open-ended d100, plus the attacker's **OB** (its pilot's weapon skill and
  stats, its weapon part), less the target's **DB** (its dodging and its parts) and the parry the
  target keeps back. The total is read off the attack table of the target's armour: hits off its
  hull, and from a high enough roll a **critical**, A to E, of the weapon's kind. A critical breaks
  parts (which take from what the robot does, on the map too), stuns, knocks down, makes the hull
  leak each round, hurts the pilot, or breaches the reactor.
- **Parry.** A robot keeps part of its OB back as parry when it pays (a melee weapon or a shield
  parries blades; only a shield parries shots). One with nothing to strike keeps 50 back to parry.
- **Out.** A robot is out when its hull is gone, its pilot is knocked out, or its reactor blows.
  It leaves the map. Its pilot ejects and goes back to the pool (see Pool), hurt or not; only a
  reactor's blast can kill it, and the pilot may still get out then. Whoever struck it last takes
  its minerals.
- **Damage stays.** What a robot takes stays from round to round, and its pilot's wounds make it
  worse at everything. At the end of a round (in its upkeep), a robot standing beside one of its
  side's motherships that did not fight that round is **repaired**: whole again, and its pilot
  heals a turn's worth of injury. A tower or a mothership that did not fight is repaired too.
- **Contested hexes.** Units of different sides on one hex share it, contested, until one side
  is put out or leaves: it keeps its owner and makes nothing, and neither side's unit rebels for
  standing on it.
- Putting out a faction's unit costs regard by its robot's price; rebels, parasites and neutral
  hexes cost none.
- Only the factions' robots and towers strike, and the parasites' hosts. Rebels and parasites act by their own rules after
  the damage phase. A faction of pacifists never strikes the other factions.

## Pilots

- **Experience:** a pilot learns from what it gives and takes, by the book: the hits it does and
  takes, the criticals it gives and takes (taken count most), and the robots it puts out, more for
  a foe of a higher level. All of it times five (`combat/aim.js learnt`).
- **Levels:** a pilot goes up a level by itself at 10,000 experience a level (20,000 from level 4,
  and so on, up to 50,000), and keeps what is over. Each level rolls its stats again, more often
  the stats and skills it favours. Its upkeep goes up by 1 a level.
- **Injuries** heal at the base: a round beside a mothership heals a turn's worth (30 days by the
  book), whatever the injury; advanced medicine heals everything, given the time.
- The map shows a robot's level (L2 and up) at the top left of its hex, a 💫 when it is stunned or
  down, 💧 when it leaks, 🔥 when its reactor is breached and 🩸 when its pilot is hurt, and the
  hull it has left as a bar under it.

## Regard

Regard is tracked between every pair of factions. It starts at 100. It has no
effect on play yet.

- When one faction takes a tile from another, the victim's regard for the
  attacker drops by 1, plus the base's treasury if the tile is a base.
- When one faction puts out a unit of another, the victim's regard for the
  attacker drops by the unit's price. Rebels don't count.
- Every other faction's regard for the attacker rises by half of the loss,
  rounded up, up to 100.
- Regard never goes below 0.

## Rival AI

On its turn, a rival looks at every action open to it, and scores each one.
The actions are:
- a conquest with a unit that hasn't acted,
- a move inside its province, or killing a rebel or parasite,
- a deployment, placed on a free hex inside its province or on a hex it conquers.

It plays the best action, then looks again. It ends its turn when no action
scores above zero. Each score adds up:

- **Gain.** What the action takes:
  - a hex (a rival's is worth more than a neutral one),
  - what its robot could strike from there: a mothership most, then by the price of the robot
    and the minerals it holds, by how much of it a round of strikes would take,
  - nature's things with their minerals,
  - a mineral mine (worth more), a derelict (worth nearly a mothership, with its minerals) and
    loose minerals; a nebula is worth a little less,
  - a rival's units cut off from their base,
  - two of its own provinces joined.
  A unit standing on a derelict it captured moves off, so the derelict can be restored.
- **Defence.** A hex of the rival's is exposed when the robots other factions could walk onto it
  next turn strike harder than the stoutest of its units covering the hex stands. An exposed base
  counts far more than other hexes, and a gold mine more than a bare hex. Moving a unit away can
  expose hexes, and that counts against the move.
- **Risk.** What the rivals' fire on a hex would take off the robot, against what it stands.
- **Repairs.** A badly damaged robot goes back beside a mothership.
- **Income.** The minerals the hexes brought into, or taken out of, a unit's
  collecting range make (8 for a mineral mine, none for a nebula).
- **Cost.** The price and upkeep of what it deploys.

Necromancers pay no upkeep, so only their minerals limit them. Otherwise it never buys
when the province couldn't then pay its upkeep next turn, or the turn after if it is losing minerals. Ties go to the first action in a
fixed order, so the same position always gets the same reply. Each rival has a
personality that weighs these scores. All rivals use `competitive` for now.

A rival takes one action every 350 milliseconds, so you can follow it.

## Undo and replay

- **Right click** undoes your last action. This includes ending your turn, and
  every rival action after it. The game is rebuilt from the seed.
- **Right click on a hex with one of your planned orders** takes back that order instead:
  a move that ends there (or starts there), or a buy placed there. Every order you gave after it is checked again, and one that is no longer
  possible (it moved the unit you bought, say, or needs the minerals) is taken back too.
- **Replay** plays back the rivals' last turn from the state where you ended
  yours.
- **Restart** starts the same map again from its seed.

## Controls

Everything can be done with the mouse alone; the keys are shortcuts.

- Click a unit (or drag it), then a lit hex, to move or conquer. The unit you hold floats under
  the pointer, and its card shows along the bottom of the map: its robot as a wireframe, each part
  coloured by its state, its pilot, OB, DB, hull, moves, sight and what ails it.
- Click a row of the Key (bottom left), or press 1 to 9, to deploy a robot of your pool (1 to 5
  in the tutorial: a unit or tower), then click a ringed tile to place it.
- The action bar above the minerals: End turn (E), Let go (Esc), Undo, Skip (S), and zoom −
  and +. Skip, while the rivals plan and the round plays out (or a replay runs), speeds it all
  up so it is over within a second and it is your turn again.
- Right click lets go of the unit you hold, or undoes your planned order on that hex, or
  your last action.
- Scroll the wheel, or press + or -, to zoom.
- Sample map (V) shows every kind of hex and unit; Back to the battle returns.
- When the game is over: Play again, or Islands.

## Terrain

- Every hex has a **terrain**, one of the `TERRAIN` enum in `map/mapgen.js`, a level
  against the land: `BELOW_LAND` (-1, what was water), `LAND` (0) or `ABOVE_LAND` (1, what
  was mountain). Konkr's water is below land and its forests above land.
- A unit moves only onto the terrains in its `Move.terrains`: land, and above or below land
  for a pilot good at Climbing or Flying/Gliding (each with a cost a hex). A refusal shows as
  "Terrain". Units are bought and spawned only on land, and only land is owned.
- On the map nothing is drawn below land, so the space behind shows; above land is outlined
  in silver and holds a small cluster of asteroids on each hex.

## Features and nature (from Konkr's maps)

A land hex can hold a **feature** (`territory.featureAt`), imported from Konkr's pawns:

- **Nebula** (Konkr's swamp): the hex makes no minerals; a robot with heavy armour can't
  move or be deployed into it; motherships, towers and rebel bases don't fence it.
- **Mineral mine** (Konkr's gold mine): the hex makes 8 minerals a turn for its owner instead of 1. It draws bandits:
  a rebel beside a mineral mine someone holds goes onto it (if it can), and a rebel on one
  stays there.
- **Derelict mothership** (Konkr's town ruins, and a town that belongs to no one): a
  faction captures it by conquering its hex. At the start of that faction's turn, each
  derelict it has captured, on a hex it still holds with nothing standing on it, is
  restored as its mothership, holding the derelict's minerals. One that starts on a faction's
  land stays a wreck until it is captured.
- Nothing can be built (no tower) on any of them.

What belongs to no one stands on the **nature** side (`NATURE`), which never acts and
holds no tiles. A unit takes it by moving onto its hex inside the
province or by conquering the hex, and gets the minerals it holds:

- **Big mineral cluster** (Konkr's chest), crystals in an asteroid: holds the coins Konkr puts on it, as minerals.
  **Small mineral cluster** (Konkr's present): 10 minerals.
- **Bunny**: when a unit comes for it, it flees to a free land hex beside it, picked at
  random; cornered, it is caught, with its 10 minerals.
- **Spawner** and **refuge**: nothing strikes or takes them. Once a round, after the
  parasites, each spawner grows a small mineral cluster on a free land hex beside it.

A hex with a nature thing on it makes no mineral for its owner while it is there. Bandits go for
mineral clusters too: a rebel beside one steps onto it and takes it, and its minerals go to the
nearest rebel base.

**Loose minerals**: the coins Konkr leaves on bare ground or on a mineral mine lie on the hex; the first
faction's unit to stand there (moved, conquering or bought there) picks them up.

## Necromancers (Konkr's undead factions)

A Konkr map can make a home **undead** (Konkr's lich). An undead faction lives on mana,
not minerals: it makes no minerals and pays no upkeep, so nothing of it ever needs supply.

- Each of its motherships is a **lair**. Parasites don't turn on the undead, and its lairs
  raise parasites as infested motherships do (over their own fence).
- A parasite killed on the undead's ground gives one **mana** to their nearest lair that has
  fewer than 6.
- At the start of the undead turn, each lair with 6 mana **summons a dread knight** on the
  free hex of its province nearest it (not a nebula). The knight is bound to the lair, which
  gathers no more mana while its knight is out.
- If a lair is destroyed, its knight turns into a parasite at the start of the next turn. If
  the knight dies, its lair starts again from no mana.
- Mana on a Konkr map goes to the lair nearest it, and the undead's dread knights are bound
  to their nearest lairs.

## Notes on the README

The README's rules section says towers and swamps are not in this version, and
that rival politics is not either. The code does have towers (key 5) and
forest and swamp obstacles on the map. Regard is tracked but does nothing yet.
The README's "not in this version" line should be updated to match.

## Implementation

The game is plain JavaScript modules in `web/js/`. The simulation in `web/js/sim/`
has no knowledge of the page. The page (`app.js`, `game/`) reads it and sends it
commands. Tests are in `web/tests/`.

### Data model

`web/js/ecs/world.js` is a small entity-component store. Every hex is an entity
with `HexPos`, `TileTerrain` (its `terrain`), `Owner`: `owner` (0, 1, 2, or `null` for neutral)
and `base`, the base entity that holds it (or `null`), and `Fenced` (`sides`: the owners whose
fencing units defend it). A unit is an entity with `Side`,
`HexPos`, `Unit` (`tier`, `unitName`, `fenced`, `rebelsAs`, `resistances`), `Acted`, and what it
can do on the map as components, attached from the tier table by `unitComponents`: `Move`
(`terrains`, `amount`, `costs`, `heavy`, `relay`), `Zone` (`range`), `Vision` (`range`, `hidden`,
`finds`) and `Upkeep` (`coins`). A unit that fights has a `Robot` (`sim/robots.js`): the robot of
`combat/percentile.js` with its spec (pilot, frame, parts) and all that befalls it; `sync` writes
what it can do into `Move`, `Zone` and `Vision`. A unit from the pool has a `Recruit` (`id`). The base is a unit of tier `base` with one more component, `Base`
(`coins`): the province's treasury. The rebel base is a rebel unit of tier `rebelBase`
with `RebelBase` (`coins`): the rebels' minerals. `spawnUnit`, `spawnBase` and
`spawnRebelBase` make them. Side number 3 is the rebels
(`REBELS` in `sim/constants.js`).

Resources hold the rest: `Rng` (a seeded Mulberry32), `Dice` (another, for the fighting alone), `Fight` (who hurt whom, for experience), `Roster` (the pools), `Turn` (`side`, `round`),
`EventLog`, `Relations` (the 3 by 3 regard table in `sim/relations.js`) and
`TileIndex` (hex key to tile entity), and `Players` (`humans`: the factions
people play, in seat order; `sim/players.js`). A world with no `Players` is played by faction 0
alone. A sandbox world (the sample map) also holds `Sandbox`.

### Players

People play the factions in `Players`; the AI plays every other. Every faction plans at once
and a round waits for every faction still in the game. The game is lost when no person has a
unit left, and won when a single faction has (`winner` says which); past the round limit it is
a draw. With one person, faction 0, this is the single-player game.

The session (`game/session.js`) keeps the game (`game`) and what the screen shows (`world`: while
you plan, your plan), says which people sit at this screen (`local`) and whose eyes the screen
shows (`me`). Today all of them do: they plan one after another, the screen handed over between
them (`handover`, `takeOver`). A player takes back only their own orders this round, and their
end of turn while the others still plan. Choose how many play with Players on the islands menu (P).

The game is made only of its seed, `Players` and the list of commands, and the same commands on
the same seed make the same game everywhere (a test checks it; map making compares squared
distances so no browser rounds differently). A network game needs only to send each command to
the other players and give `local` this browser's seat.

### Commands and turns

Every change goes through `applyCommand` in `sim/world.js`. Each handler checks the rules
before it changes anything, and throws `CommandError` to refuse. A refused command leaves
the world as it was.

- `Order` (`side`, `order`) gives one of a faction's orders: a `Move` or a `Buy`.
  `sim/orders.js` checks it against the faction's plan (`projection`: a copy of the world,
  `World.clone` in `ecs/world.js`, with its earlier orders played) and keeps it in the `Orders`
  resource. The `Turn` resource holds `round`, `phase` (one of `PHASES`: `income`, `upkeep`,
  `plan`, `move`, `attack`, `damage`), `ready` (the factions done planning) and `step`.
- `Ready` (`side`) ends a faction's planning; when every faction in the game is ready the
  phase becomes `move`.
- `Step` carries out the next piece of the round. In `move`, one step: every faction's next
  order is checked (`checkMove`, `checkBuy`) and carried out; a jump inside the
  province and a walk beyond it (`kind: 'advance'`) go along the path the order was given with `walk`, stopping on the first hex where another side stands, and
  a bought unit arrives with `buy(…, arriving)`; once the step's orders are all done,
  `takeArrivals` settles each hex a faction reached alone (`settle`: `claimHex`). Plans play
  orders the same way (`carryOut`), so a plan's province grows as the move phase's will. With no order left, it runs `attack` (`attackPhase` in
  `sim/combat.js`, which keeps the picks in `Attacks`). The next `Step` runs `damage`
  (`damagePhase`: the robots strike in initiative order, those put out are removed and their pilots
  go home (`comeHome`), the pilots learn (`learn`), then `settle` every unsettled hex: `claimHex` for a
  faction alone, `Contested` otherwise; then `rebelsAct`, `zombiesAct`, `spawnersAct`, and
  `refreshSight`), then `income` (`incomePhase` in `sim/economy.js` for each faction), then
  `upkeep` (`upkeepPhase`), after which the next round's plan begins.
- `Move` and `Buy` on their own carry a rule out at once (a `side` on them says
  whose); a plan is made of them, and the rule examples (`sim/examples.js`) use them with
  `EndTurn`, which still plays one faction's turn after another for the examples' sake.
- A unit may act if it has not acted yet; `Move` with a `side` refuses another side's unit
  (`NotYours`).
- A unit standing on land its side doesn't hold (not a contested hex) has **lost
  communication** (`isStranded`): it stays its side's and still fights, but it can't be moved
  (`Stranded`) until its side takes the hex or the hex beside it joins its land. A pilot good at
  Signaling keeps communication.
- `beginFaction` in `sim/economy.js` is `incomePhase` then `upkeepPhase` for one faction
  (the setup and the examples use it): each province with a unit of its side is settled (a
  cut-off one is skipped). A unit rebels as
  its `rebelsAs` says (`rebel`: a unit turns into a rebel through `setSide` and
  `setTier`, a tower into a rebel base through `createRebelBase`), and acted
  flags are cleared. Then `serviced` repairs what stands by a mothership and did not fight, and
  the pilots in the pool heal (`healReserves`).
- The AI gives its orders with `aiOrders`: `nextCommand` (`sim/ai.js`) on its own plan with
  the units it cannot see taken off (`fogged`), one after another. It steers clear of hexes
  where the rivals' fire would take much of its robot (`danger`).
- Fog of war is `sim/vision.js`: `visionRange`, `lineOfSight` (along `line` in `core/hex.js`)
  and `visibleHexes` (held hexes, `moveReach` and sight); `stealth` rolls who hides, `hides` says who is unseen, and
  `listen` (`sim/robots.js`) rolls each pilot's Alertness once a round. `refreshSight` keeps each faction's
  view in the `Sight` resource after the damage phase (and at setup); `sightOf` reads it. The
  session's `sight` gives the hexes the screen shows units on: the kept view, and wherever the
  watching sides' own units stand.

### Provinces

`sim/territory.js` knows only tiles: it reads no unit. `provinces` flood-fills a
faction's owned hexes into connected groups; `provinceOf` finds the group that
holds a hex. Each tile's `Fenced.by` lists the marks of the fencing units whose
zone covers it; `fenceSides`, `isFenced`, `fencedBy` and `fences` read
them, counting a mark only on its side's own hex (or any hex for the rebels).
Nothing is cached: provinces are recomputed when asked, which is cheap at 24 by 16.

`sim/fence.js`: the units mark their fences. `markFence` marks the tiles a fencing
unit covers and keeps them in its `FenceMark`; `clearFence` takes them back. The
rules change a unit only through `spawnUnit`, `placeUnit`, `setTier`, `setSide`
and `removeUnit` (`sim/rules.js`), and each marks again.

`sim/treasury.js`: the minerals. Every unit has a `Coins` component. `holdersIn` is
the units of a province's side standing in it; `isAlive` says whether there are
any, and `isCutOff` whether a hex is in a province with none. `treasuryOf` sums
their minerals, `holderOf` names the unit a tile pays (nearest, then hex order), `payIncome` pays each tile's mineral to its holder, `spend` takes
minerals nearest a hex first, and `give` hands minerals to the holder nearest a hex.

### Income, upkeep and rebellion

`beginFaction` in `sim/economy.js`, for each province:

- a province with no unit of its side is skipped,
- income is its tiles with no rebel standing on them, each paid to its holder (`payIncome`),
- upkeep is the sum of `upkeepOf` over the units on its tiles,
- budget is `treasuryOf` the province, income included.

If budget is below upkeep, every unit in the province rebels (`rebel`), and the
minerals of those that rebel go to the nearest unit that stays (`give`). Otherwise
each unit's upkeep is `spend`-ed from the units nearest it.

### Rebels

`rebelsAct` in `sim/economy.js` runs once per round from `endTurn`. It goes
through the rebels in creation order, and for each one does two things.

1. **Mint.** `deposit` adds the mineral to the nearest rebel base, ties going to the lower
   hex. If there is no rebel base, `createRebelBase` spawns a rebel base on the first
   free land hex beside the rebel, in hex order. The new rebel base starts with 0 minerals. If neither
   applies, nothing happens.
2. **Move.** `randomEmptyStep` picks a neighbouring land hex with no unit on it
   and not `fenced` against the rebels, using `Rng`, and the rebel moves there. `fenced` (exported
   from `sim/economy.js`) reads the hex's `Fenced` component: a hex is fenced against
   a side when another side fences it.

Then each rebel base in hex order with more than 2 minerals (at least `SPAWN_COST`, 3) spawns a
level 1 robot on the first free land neighbour that isn't a base.

### Buying and moving

`sim/rules.js`.

- `buy` asks `checkBuy`, which changes nothing and checks, in order: there is a base, it is yours, its province holds
  enough minerals (`coinsIn`), and the hex is free land in that
  province, or a hex in the bought tier's `moveReach` from the province. `spend` takes the
  price from the province's bases in order. A bought unit starts with `acted` false.
- `moveReach` is a unit's reach: every hex of its province for `JUMP_COST` (a jump), then a
  search by cost out to its `Move.amount` over the terrains in `Move.terrains`, each at its cost
  in `Move.costs`. A unit outside its province walks from its own hex.
- `moveUnit` asks `checkMove`, which changes nothing and checks, in order: the unit can move
  (`CantMove`), has not acted (`NoMove`), the terrain (`Terrain`), the hex is in its reach
  (`TooFar`), and no unit of yours stands there (`Blocked`). The order is an `advance`
  (`Jumped` for a jump, `Moved` for the whole move). The
  player's lit hexes (`game/targets.js`) ask the same `checkMove` and `checkBuy`, so they
  always match the rules.
- `claimHex` takes a hex for the faction alone on it: the rebels, parasites and nature left there
  are destroyed (their minerals go to the unit), the owner is set, and regard is charged.
- Fights are `sim/combat.js`: `attackPhase` (`targetsOf`, and the pick by `combat/aim.js worth`)
  and `damagePhase`.

### Regard

`sim/relations.js`. `penalise(victim, attacker, coins)` lowers the victim's regard
for the attacker by `coins`, to a floor of 0. Every other faction's regard for the
attacker rises by `ceil(coins / 2)`, to a cap of 100. `moveUnit` calls it with 1
plus the base's treasury for a tile, and with the robot's price (`killWorth`) for each
non-rebel unit put out. The regard is shown in the info text (`game/text.js`). No rule reads
it.

### Robots, pilots and pools

- `sim/robots.js`: the `Robot` component (`newRobot`, `mount`), the robots of the plain units
  (`tierSpec`, rolled from the seed, side, hex and round) and the bodies of towers, bases and
  parasites (`bodySpec`: no pilot, `crew: false`); `sync`, `mapFigures`, `figuresOf`, `mightOf` (what
  a robot strikes and stands, for the AI), `robotPrice`, `robotUpkeep`, `repair`, `learn`, `listen`.
- `combat/` holds the rules of a fight, shared with the lab: `percentile.js` (OB, DB, the attack
  tables, criticals), `criticals.js`, `skills.js`, `robots.js` (frames, parts, weapons), `hangar.js`
  (rolling pilots and parts, levels, injuries), `aim.js` (reach, picking a target, parry,
  experience) and `wireframe.js` (the card's drawing).
- `sim/roster.js`: the `Roster` resource (a list of recruits per side, or null), `armyPool`,
  `reserves` (the fit ones first), `comeHome`, `desert`, `healReserves`. `checkBuy` and `buy` take a
  `recruit` to deploy; without one, a faction with a pool is refused (`NoBuying`), and one too badly
  hurt is refused as `Unfit`. `enlist` (`sim/rules.js`) puts the recruit's robot in the unit.
  `withPools` (`sim/scenario.js`) sets the pools, takes each faction's first units off (the
  `Starters` resource) and puts their price on its mothership.

### Rival AI

`sim/ai.js`. `nextCommand(world, side, personality)` returns one command at a
time, or null to end the turn.

- `context` works out these once per call:
  - every unit's `power` and `stand` (`sim/robots.js mightOf`) and price,
  - the side's live provinces,
  - `fire`: how hard the rivals' robots can strike each hex next turn, and `threat`, how hard
    those that can walk onto it do; `shield`, the most our units covering each hex stand.
- `moveCandidates` lists every hex each ready robot can reach (`moveReach`), scored by
  `strikeGain`, `repairGain`, `pull` and `danger` there. `buyCandidates` lists each recruit of the
  pool (or each buyable tier) on each free or border hex.
- Each candidate is scored as gain + defence + income − cost:
  - `takeGain` gives the gain, with `cutGain` for rival units cut off from their
    base.
  - `effect` measures the change in `exposure` and `covered` (collecting) over
    the hexes the action touches. The unit moves are simulated in a `placed`
    map.
  - `affordable` rejects buys the province couldn't pay for.
- Candidates sort by score, best first. The first legal one (checked with
  `checkMove`/`checkBuy`) above `THRESHOLD` is played. `PERSONALITIES` sets the
  weights: `daring` lowers defence, `thrifty` raises cost, `ambitious` raises
  the gain of a hex.
- `scoredCandidates` returns the scored list, for tools.

`sim/ai-greedy.js` is the first AI, kept to compare against.
`tools/ai-test-maps.mjs` plays one turn of either AI on each of Konkr's AI test
maps (loaded by `game/konkr-position.js`), then whole AI-only games.

### Undo, replay and restart

`game/session.js`.

- `act` appends `{side, cmd, text}` to `history` for every command that succeeds,
  including the rivals'.
- `undoLast` cuts `history` before the last player entry, then `rebuild`s the
  world from the seed by replaying what's left. Refused commands are skipped.
- `startReplay` rebuilds the state after the player's last `EndTurn`, and queues
  the rivals' commands from `history`. `aiStep` plays one each `AI_STEP_MS` (350
  ms), driven by the frame loop in `app.js`.
- `restart` calls `skirmish(seed)` and clears `history`.

### Map and setup

`map/mapgen.js` generates a Voronoi map (`map/voronoi.js`) of 24 regions. Each
region gets a biome, and `terrainOf` gives each hex its terrain.
`sim/scenario.js` `skirmish` picks the home regions with `homeRegions`. It takes
regions with at least 8 land hexes. The leftmost and rightmost by centre become
two of them, and the third is the one furthest from both centres. The base goes
on `regionCentreHex`, the land hex nearest the region's centre.

### Winning, losing and draws

`outcome` in `sim/world.js`, checked by `checkOutcome` in `session.js` after each
command. In order: no bases for you is a loss, no bases for any rival is a win,
and a round above 100 is a draw. So the draw comes when round 101 begins, after
round 100 has ended.

### Controls

`app.js`.

- Left click: `click` selects a unit, shows a base, or moves to a lit hex.
- Digit 1 to 5: `buyTier`. Left click on a ringed tile: `placeAt`.
- E: `endTurn`. Esc: `clearSelection`.
- Right click: cancels a placing, or else calls `undoLast`.
- Wheel, `+` and `-`: zoom. R and Enter on the menu, Enter on the game-over screen.

### Where the code differs from the rules

- **Rival AI.** The rules say rivals move to the best hex. The code only conquers.
  Rival units don't move inside their province.
