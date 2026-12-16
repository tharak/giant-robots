# Dominion Isles: rules

These rules are taken from the simulation code in `web/js/sim/` and the controls
in `web/js/app.js`, so they describe what the game does. Where the README
disagrees, the note says so. Prices, upkeep and the round limit are placeholders
to tune.

## Goal

- **Win:** no rival has a unit left (its base counts as a unit).
- **Lose:** you have no units left.
- **Draw:** the game passes round 40 with neither of the above.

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
  - 2 villagers on free land within 2 hexes of that base (fewer if its home has
    no room for two, as on some of Konkr's maps).
- Everything else starts neutral. You are faction 0 and go first.

## Turns and rounds

This is where the game stops following Konkr (the tag `konkr-baseline` marks the last version
that played like it): every faction plays at once, and no one sees the whole map.

A round has six phases, in order:

1. **Income.** For every faction: its captured derelicts are restored and its lairs gather
   mana; each hex it owns makes a mineral (see below), replacing any left on it (a contested
   hex makes nothing); and the units of each province collect them.
2. **Upkeep.** For every faction: its units standing on a tile it doesn't hold rebel, cut off
   (unless the hex is contested); each province pays its units' upkeep, or they rebel; the
   minerals no one collected are gone; and all its units can act again. A province with none of
   the faction's units in it is skipped.
3. **Plan.** Every faction gives its orders at the same time: moves, buys and stat upgrades,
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
   Any other order that can no longer be carried out is skipped. The order the
   units move in (or are bought in) is their **initiative**. A unit that walks onto another
   side's unit stops there. After each step, a faction whose units arrived alone on a hex takes
   it, so its province grows for its next orders, exactly as its plan showed. A hex where
   another side stands too waits for the damage phase.
5. **Attack.** Every faction's unit with an attack shoots once: first the units that did not
   move (holding their ground, they are ready to fire), then the ones that moved, in initiative
   order. It shoots the **nearest enemy** within its attack range that it has a **line of
   sight** to (higher ground between them blocks the shot, as it blocks sight; see Fog of war):
   any unit of another faction, a rebel or a zombie, never nature. It **prefers one already shot
   at** this phase, so fire gathers on a target. No one is hurt yet.
6. **Damage.** The shots land at once. A unit takes the sum of the attacks aimed at it (an
   attack of a type it is immune to does nothing) and dies when that sum is **greater than its
   defence**: its own, or its side's strongest shield over its hex, whichever is more. Its
   minerals go to the first unit that shot it, if that one lives. Then every hex is settled: a
   faction alone on a hex takes it; sides still sharing one keep it **contested**. Then the
   rebels, the zombies and the spawners act, and the fog lifts (see Fog of war).

A game starts in the plan phase of round 1, its first income and upkeep already run. A faction
with no units left (no base either) is out: the round no longer waits for it.

## Fog of war

- A faction sees every hex it holds: its provinces lift the fog.
- It sees every hex its units could move to this round (see Acting).
- Every unit also sees the hexes within its **vision**, a stat of its own (3 for most units, 4
  for the archer, 2 for the rebel base and the pests that guard only their hex), that it has a
  line of sight to. Terrain stands at levels: below land, land, above land. A hex
  **higher** than the hex a unit stands on blocks its sight of everything beyond it; a unit
  standing high looks over everything lower. Below land blocks nothing.
- The fog lifts **once a round, after the damage phase**: what a faction sees then is what it
  sees until the next damage phase. A unit that jumps to the edge of its province and walks out
  sees what is there only next round. Your own units always show.
- Elsewhere the hexes look disabled, grey and dim: only the ground shows, its terrain and its fixed features
  (mines, derelicts, nebulas). Not who holds the hexes, the units on them, their shields or the
  minerals lying there, and the log tells only of
  what happens in sight.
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

## Income, upkeep and rebellion

For each province:

- **Minerals on hexes:** at the start of a faction's turn each hex it owns makes 1
  mineral, which lies on the hex. A hex with a zombie on it makes none.
- **Income:** the province's units collect the minerals. A hex's minerals go to its
  **holder**: the nearest unit of the province whose defence range reaches the
  hex (the base, the tower and every unit that moves: range 1, its own hex and the
  six beside it); on a tie, to the unit with the higher defence, then the first in
  hex order. No one collects a hex no unit defends, or one with a rebel or zombie
  standing on it. A cut-off province collects nothing.
- **Upkeep:** the sum of the upkeep of every unit standing on one of its tiles.
- **Budget:** the treasury (with this turn's income in it).
- If the budget covers upkeep, each unit's upkeep is paid from the minerals of the
  units nearest it, its own first.
- If the budget does not cover upkeep, every unit in the province turns rebel,
  and pays nothing. The minerals of the units that rebel go to the nearest unit
  that stays (the base, which never rebels); with none, they are lost.
- **Uncollected minerals:** after the upkeep, a rebel steals the mineral on the hex
  it stands on (see Rebels), and every other mineral no unit collected is gone. No
  hex holds minerals while units move.

Upkeep per unit is in the unit table below. Towers pay upkeep too.

## Rebels

A unit turns rebel when its province can't pay its upkeep, or when it stands on
a tile its side doesn't hold. What it becomes is its `rebelsAs`: every unit that moves
becomes a rebel, a 1/0 with no upkeep. The only other rebel thing is the rebel base, a
rebel unit that can't move (a 0/1 at defence range 0) and holds the rebels' minerals. Like
every unit it takes a whole hex: no rebel can step onto it. A tower whose province
can't pay becomes a rebel base: it is removed and
leaves a rebel base on its hex, with 0 minerals. The base never rebels.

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
3. **Spawn.** Each rebel base with more than 2 minerals creates one rebel: a villager on a
   free land hex beside it that isn't a base. This costs 3 minerals, and a rebel base
   spawns at most once per round.

A hex is **fenced** when a unit that fences defends it: every unit has a `fenced` flag,
and a unit that fences fences every hex within its defence range that its owner holds.
The unit marks those hexes itself whenever it is placed, moves, changes tier or side,
or is removed; a mark counts only while the hex is its side's. A
fence stands only on owned hexes: a neutral or rival hex beside a tower is not fenced.
The tower and the base fence (range 1: their hex and the six beside it, where those are
theirs); a rebel base fences too, but its range is 0, so only its own hex. The rebels
own no hexes, so the hex under a rebel base counts as theirs. A fence belongs to its unit's owner and keeps out only
other owners: allied units, those with the same owner, are never fenced out. So a
rebel base never traps rebels, but a tower or base fences rebels out.
Rebels can't move onto a hex fenced by another owner, but one may already stand on it.

Conquering a tile where a rebel stands kills the rebel. Killing a rebel costs
no regard. A rebel base is a 0/1 with defence range 0: it protects only its own hex, with 1,
so only a unit with attack 2 or more can take it. It is a unit, so taking its hex destroys it.

## Units

| Unit  | Attack | Defence | Price | Upkeep | Upgrades to      | Key |
|-------|-------:|--------:|------:|-------:|------------------|----:|
| Unit  |      1 |       1 |    10 |      2 | Unit 2/2, for 10 |   1 |
| Unit  |      2 |       2 |    20 |      6 | Unit 3/3, for 20 |   2 |
| Unit  |      3 |       3 |    40 |     18 | Unit 4/3, for 40 |   3 |
| Unit  |      4 |       3 |    80 |     54 | (none)           |   4 |
| Tower |      0 |       2 |    20 |      2 | (none)           |   5 |

The base (0/1, defence range 1) and the rebel base (0/1, defence range 0) are units too,
but they are never bought.

- **Attack** is what a unit shoots with in the attack phase, out to its attack range.
  **Defence** is what it takes before it dies, and the shield it lends its side's units within
  its defence range. Every unit with an attack shoots 2 hexes (the archer 4, the zombies 2).
  Every unit that doesn't fence defends at range 1 (its hex and the six beside it).
  The tower has an attack range of 0 and a defence range of 1. The base is a
  unit that can't move, with attack 0 at range 0 and defence 1 at range 1. It starts with
  the faction's minerals, never rebels, and is never bought. Like every unit it takes a whole hex: no other unit
  can stand on it, and nothing can be bought onto it.
  The archer (sample map only, not bought yet) has attack 2 at range 4, defence 1 at
  range 1. Both are drawn as icons: a sword for
  attack and a shield for defence, each with its number.
- **Towers** are buildings. They never move, upgrade or attack. They defend
  with 2 at range 1. Rivals don't move their towers either.
- **Types:** every attack has a type (`crush`, `slash`, `puncture`, `siege` or `zombie`) and every
  defence an armor (`unarmored`, `light`, `medium`, `heavy` or `fortified`). Units default
  to slash and unarmored. The zombies attack with `zombie`. Towers and bases are fortified. Only `resistances` reads them.
- **UnitType:** every kind of unit is a value of the `UnitType` enum (`sim/tier.js`),
  and `NONE` stands for no unit. **unitName** is the name the player sees.
- **mergeInto:** the UnitType a unit is upgraded to, or `NONE` (the name is from Konkr,
  where two equal units merged). Only the 1/1, 2/2 and 3/3 units upgrade; heroes, towers,
  archers, bases and rebels have `NONE`. Any
  attack/defence pair is a valid unit; the table lists only the ones the game has now.
- **fenced:** every unit says whether it fences the hexes it defends (see Rebels).
  Towers, bases and rebel bases do; the other units and rebels don't.
- **vision:** how far a unit sees (see Fog of war), a stat of its own, not bought yet.
- **move:** every unit has a `Move` with the terrains it can move onto and an **amount**,
  its moves a round: 2 for every unit that moves (a jump in its province costs 1, each hex
  walked 1). The default is land and 2; towers, bases
  and rebel bases have no terrains and 0, so they never move, and a move with one is refused
  as CantMove. A move onto a terrain not in the list is refused as Terrain.
- **rebelsAs:** the UnitType a unit becomes when it rebels: a rebel, a rebel base
  (the tower), or `NONE` (the bases and rebels never rebel).
- **resistances:** the attack types that can never take the unit's hex, whatever
  the attack (refused as Resists). The zombies attack with the `zombie` type, and
  the tower, the unique hero, the dread knight, the haunted base, the
  spawner and the refuge resist it. The zombies don't (Konkr's do): a zombie may
  step onto another side's zombie, never onto its own side's. No other unit resists anything.
- Every unit, the bases and the rebel included, is a row of the unit table
  (`TIERS` in `sim/tier.js`) and differs from the others only in its parameters.
- **Konkr's units:** Konkr's other pawns are rows of the table too (`KONKR_UNITS`):
  a unique hero (4/3, never rebels, resists zombies), a dread knight (3/3), a haunted
  base, a bunny, a big and a small mineral cluster (its chest and present), a zombie and a ladder zombie (see Zombies), a
  ghost, a grave, a spawner and a refuge (the last two defend with 99: no unit takes
  them). The zombies, the ladder zombie and the haunted base play as in Konkr. The
  others act only through their numbers and parameters: loot and fleeing have no rule
  yet. Nothing places them on the game's maps, and none is for sale.
- **Unit cap:** the code caps rival factions at 8 units at once. It does not
  cap yours.

## Roster

Every unit a faction buys is a **recruit** of its roster (`sim/roster.js`): a unit with a name
and a past, its tier, the stats it bought, its perks and its service record (see Ranks and perks).

- **Start:** a game with rosters starts with each faction's motherships alone: every first unit
  the map gives a faction, however many, is taken off and its price goes to the faction's
  mothership nearest it. On our maps that is two 1/1s (20 minerals); on a Konkr island it is each
  1/1 to 4/3 Konkr places (Reckoning's knights are 40 each). Towers, and Konkr's unique heroes and
  dread knights, stay. A faction with no mothership keeps its units.
- **New recruits:** a unit bought (keys 1 to 4) joins the roster with a name, and picks its first
  perk from three drawn for it (from the seed, the side, the round, its hex and the roster's size,
  so the plan and the move phase draw the same). The panel shows the three as soon as it is
  placed; the pick is an order like a rank's. Towers are bought as before and are not recruits.
- **Calling in:** the recruits of your roster from earlier games are listed in the Key below the
  units for sale; a click calls one in, as buying does, at the price of its stats. It arrives with
  its stats, perks and record (and any perk choices it has not made), and gets no new pick. Each
  recruit is called in once a game.
- **Your roster** is kept in this browser between games, one per player at the screen, and starts
  empty. After a game every recruit of yours still standing comes back as it is then; one that
  died, or rebelled, is gone for good. A win brings no recruit: you buy new ones, or call in those
  you have. A game left before
  its end (Restart, Menu) counts as played once a round has played out.
- **Rivals** start every game with an empty roster, and buy as you do.
- The tutorial and the rule examples play without rosters: they buy plain units.

## Buying

1. Press a key from 1 to 5. The unit or tower is held on the cursor, and the
   tiles it can go on are ringed.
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

## Buying stats

A unit's price and upkeep come from its stats (`sim/cost.js`):

- Its **might** is the larger of its attack and defence. Might 1 to 4 costs 10, 20,
  40, 80 minerals with upkeep 2, 6, 18, 54: each step doubles the price and triples the
  upkeep. This gives the table above.
- Each point of attack range beyond 2, and of defence range beyond 1, adds 10 minerals and 2 upkeep.
- Each immunity to an attack type adds 20 minerals and 4 upkeep.
- A unit that can't move pays a third of the upkeep, rounded up, and resists
  zombies for free. So the tower (defence 2, immune to zombies) costs 20 with upkeep 2.

Click one of your units, and the side panel offers its stats. Each button buys one
point:

- attack and defence, up to 6
- attack range up to 4, defence range up to 3
- an immunity to one attack type: crush, slash, puncture, siege or zombie. The unit
  takes no damage from that attack.

A point costs what it adds to the unit's price, and its upkeep grows by what it adds
to the upkeep. A point never costs less than 10 minerals and 2 upkeep, so raising the
lesser of attack and defence isn't free. The minerals come from the unit's province,
from the units nearest it first. A unit that has acted can still buy stats.

Only units for sale (the ladder and the tower) can buy stats, not bases. A unit that
can't move can't buy attack or attack range.

When a unit is upgraded to the next tier, it keeps the best of each stat (the new tier's,
or the ones it bought) and all its immunities. Its upkeep is the new tier's plus what the
kept stats add. Killing a unit costs regard by its worth from its stats.

## Acting

Each unit moves once per round. Click a unit, then a lit hex, or drag the unit onto the
hex: a drag does exactly what the two clicks do. The lit hexes are its **reach**: what its
**moves** (2 for every unit that moves) can pay for. Its planned path is drawn on the map,
dashed where it jumps, solid where it walks, with an arrow at its end. The unit can:

- **Jump** to any hex of its own province, for 1 move: inside the province a unit moves
  instantly, a hyperjump (a streak of light), whatever lies between. The mothership holds
  its own hex, so no unit can stand on it. Towers and motherships can't move.
- **Walk**, for 1 move a hex, from where it stands or where it jumped to, onto any hex of
  a terrain it can move on: neutral, a rival's, guarded or not. There is no protection:
  any hex can be entered. A unit that meets another side's unit on its way stops there,
  and it stops before a hex where one of its own stands. Alone on a hex nobody else stands
  on, it takes it; sharing one with another side, the fight decides (see Turns and rounds).
  So a unit can jump to the edge of its province and walk one hex out, or walk two hexes
  from where it stands. On the map a walk is one smooth glide from hex centre to hex centre
  (a walk through the fog is not shown so). Every land hex it walks through becomes yours too, as the hex it
  ends on does (unless another side's unit stands there).
- **Upgrade** to the next tier: click the unit, and the panel shows the upgrade and its
  price. It costs what merging two units used to: the price of a second unit of its tier
  (10 for a 1/1 to a 2/2, 20 for a 2/2 to a 3/3, 40 for a 3/3 to a 4/3), paid by the province
  it stands in, nearest it first. It is an order like any other, and the unit can still move
  that round. Heroes, towers and bases have no upgrade.

**Your units never collide.** A move takes one tick a hex (a jump is one tick too), and all
of a round's moves happen at once: two of your units collide only if they would be on the same
hex at the same tick, or swap hexes. Following an ally into the hex it has just left is fine, so
two ships in a line can move on behind each other. A unit's path keeps clear of the moves you
have already ordered (a hex one of them ends on is out of reach), and your moves play out in an
order where they never meet, whichever you gave first. A unit given no order stays where it is,
and a unit walking into it stops before it. A move that would still collide (after an undo, say)
is drawn as a warning (orange, with a ⚠) and its unit is **held back**: it does not move that
round. The AI never gives one.

Moving onto your own unit is refused (`Blocked`): your units never share a hex (a Guard trades
places with it instead; see Ranks and perks).

A shortcut: hover any hex, and your ready unit with the lowest attack that can go
there this round is selected, so one click sends it there. A hex with one of your own
units is skipped, so clicking it still selects that unit, and a unit you clicked
yourself stays selected whatever you hover.

## Zombies

Zombies play as in Konkr (`sim/zombies.js`). They are a side of their own, like
the rebels: they hold no tiles, have no turn, and hold no regard. The zombie, the
ladder zombie and the haunted base are theirs. Once a round, after the rebels:

1. **Ladder zombies, then zombies,** nearest a faction base first, each step onto
   one hex beside them.
   - **Where it may step:** land, never onto a unit that resists
     its attack type, `zombie` (`resistances`), never onto a unit of its own side
     (another zombie included), and never across a fence. A step crosses a fence when
     exactly one of the two hexes is inside a fence (a faction's, or the rebel base's
     own hex), or when either is and their owners differ. A ladder zombie may cross, but only onto an empty hex or a
     base.
   - **Where it steps:** the hex with the best score. A base scores 30, a
     faction's fighting unit (one that moves and attacks) 20, each less the zombies
     beside that hex. Any other hex scores 10 less the zombies beside it, over its
     distance to the nearest faction base (walking over land), and at least 1. An
     empty hex farther from every base than the zombie scores 0: a zombie never walks
     away from the bases. Ties go to a random hex; a hex that scores 0 is never picked.
   - **What happens:** a fighting unit turns into a zombie, and the zombie stays
     where it is. A base turns into a haunted base that keeps its minerals, and its hex
     loses its owner; the zombie is gone into it. Anything else there (a rebel, a
     pest, another side's zombie) is destroyed and the zombie moves in. A zombie never takes a tile.
   - A ladder zombie that steps becomes a zombie again. A zombie with nowhere to
     step that has a fence between it and a hex nearer a base picks up a ladder.
2. **Each haunted base** turns one hex beside it the same way, as if a zombie
   stepped there from it, and it may reach away from the bases too. On an empty hex
   it raises a new zombie.

A zombie's attack and defence are not used by this rule: it turns any unit that
doesn't resist zombies, whatever its defence. A tile with a zombie on it earns
nothing. A zombie is a 4/0, so any unit kills it; a haunted base is a 0/1 that
guards only its own hex, and whoever takes it loots its minerals.

## Combat

- There is no protection any more: any unit can enter any hex (see Acting), and fights are
  decided by the attack and damage phases (see Turns and rounds).
- A unit's **defence** in a fight is the stronger of its own defence and its side's shields
  over its hex: a tower or a base lends its defence to the units within its defence range.
- Units of different sides on one hex that cannot destroy each other share it, **contested**:
  it keeps its owner and makes nothing, both units' shields cover it (the belts and the hex's
  colour mix both sides' colours), and neither side's unit rebels for standing on it. It
  stays so until one leaves or dies.
- There is no retreat: a unit destroyed dies, inside its fence or not (unless a perk says
  otherwise: Last stand, Evasive; see Ranks and perks).
- Taking a hex destroys the rebels, zombies and nature left on it (a bunny flees if it can).
  The rest of a province lives on while one of its units stands in it; tiles left with none
  keep their owner, but are cut off and earn nothing.
- Destroying a faction's unit costs regard by its worth; rebels, zombies and neutral hexes
  cost none.
- Only the factions' units shoot. Rebels and zombies act by their own rules after the
  damage phase.

## Ranks and perks

`sim/perks.js`. Every faction unit that moves keeps a **service record**: the rounds it fought,
its kills, how often it lived through fire, and its kills by the victim's unit type (for bonuses to
come, not used yet).

- **Experience:** in each damage phase, 1 for a unit that shot or was shot at, 1 more if it was
  shot at and lived, and for each unit it helped kill the victim's might (the larger of its attack
  and defence; half, at least 1, for a rebel or a zombie).
- **Ranks:** Recruit (0), Private (3), Corporal (8), Sergeant (15), Lieutenant (25), Captain (40).
  The map shows a gold chevron for each rank above Recruit.
- **Perks:** each rank offers three perks the unit lacks, drawn from the game's own generator for
  perks (so ranks change no other chance in the game). Click the unit: the panel shows its rank,
  record and perks, and the offer. Choosing one is an order (an `Upgrade` with stat `perk`): free,
  given in the plan, taken back like any order. Offers wait until chosen, oldest first. The AI
  takes the perk it values most at once.
- **Cost of rank:** each rank adds 1 upkeep, and 10 to the regard its death costs its killer.
- A unit keeps its rank and perks when it is upgraded and when it rebels.

Each perk breaks one rule:

| Perk | Rule it breaks |
|------|----------------|
| Swift | Walks one hex further each round (its move amount +1; the jump still costs 1). |
| Blink | Its jump in the province costs no move: it walks its whole amount from where it lands. |
| Jetpack | Moves onto below-land and above-land hexes too, and doesn't rebel standing there (no tile to hold). |
| Retreat | Stopped short by a unit it meets, it steps back to the hex it came from instead of stopping on it. |
| Scout | While you plan, it sees round the hex it is ordered to, as from there. |
| Spotter | What it sees after each step of the move phase is added to your sight at once. |
| Charge | Walks on through a hex whose units its attack would kill (more than their defence with shields). |
| Nimble | Never collides with your units: its moves never cross, it passes through allies, never held back. |
| Guard | Moving onto one of your units, it trades places: that unit goes to where the Guard stood. |
| Double shot | Shoots twice in a round it did not move. |
| Marksman | Shoots the most valuable enemy in range it can kill (with the fire already aimed there), else the nearest. |
| Artillery | Needs no line of sight: a unit of its side that sees the target is enough. |
| Run and gun | Shoots with the units that held their ground, even after moving. |
| Sneak attack | Its shots land first: a unit they kill fires no shot. |
| Last stand | Lives through the first deadly hit, once a game. |
| Armored | The smallest shot at it does nothing. |
| Bulwark | The best shield over it adds to its own defence instead of replacing it. |
| Guardian | Its shield reaches one hex further. (Every unit already lends its defence to allies in range.) |
| Evasive | Killed, it steps to a free hex beside it instead, once a game. |
| Salvager | Gets the minerals of a unit it helped kill, even when it didn't shoot first. |
| Ambush | +1 attack in a round it did not move. |
| Eagle eye | +1 vision. |
| Sensor array | Sees over higher ground. |
| Cloak | Seen, and shot, only by enemies with a unit beside it. |
| Banner | Takes a contested hex it stands on for its side (when only one side's Banner is there). |
| Occupier | A contested hex of its side it stands on still makes minerals, and it collects them. |
| Collector | Collects minerals one hex further. |
| Prospector | The hex it stands on makes one more mineral. |
| Frugal | Half upkeep, rounded up. |
| Loyal | Never rebels when its province can't pay: it stays, and pays nothing. |
| Forager | Never rebels for standing on a tile its side doesn't hold. |
| Warden | Fences the hexes it defends, as a tower does. |
| Immunity to X | Takes no damage from attacks of type X (crush, slash, puncture, siege or zombie), at no upkeep. |
| Discreet | Its kills cost no regard. |

## Regard

Regard is tracked between every pair of factions. It starts at 100. It has no
effect on play yet.

- When one faction takes a tile from another, the victim's regard for the
  attacker drops by 1, plus the base's treasury if the tile is a base.
- When one faction kills a unit of another, the victim's regard for the
  attacker drops by the unit's price. Rebels don't count.
- Every other faction's regard for the attacker rises by half of the loss,
  rounded up, up to 100.
- Regard never goes below 0.

## Rival AI

On its turn, a rival looks at every action open to it, and scores each one.
The actions are:
- a conquest with a unit that hasn't acted,
- a move inside its province, or killing a rebel or zombie,
- a purchase, placed on a free hex inside its province or on a hex it conquers,
- an upgrade of a unit to the next tier, for the conquests it opens up or the danger it
  takes the unit out of.

It plays the best action, then looks again. It ends its turn when no action
scores above zero. Each score adds up:

- **Gain.** What the action takes:
  - a hex (a rival's is worth more than a neutral one),
  - a base and its minerals (worth far more), and the units on the hex,
  - a rebel or zombie it kills, and nature's things with their minerals,
  - a mineral mine (worth more), a derelict (worth nearly a mothership, with its minerals) and
    loose minerals; a nebula is worth a little less,
  - a rival's units cut off from their base,
  - two of its own provinces joined.
  A unit standing on a derelict it captured moves off, so the derelict can be restored.
- **Defence.** A hex of the rival's is exposed when another faction could take
  it next turn: with a unit it has, one it can afford to upgrade, or one it can
  afford to buy. An exposed base counts far more than other hexes, and a gold
  mine more than a bare hex. Motherships and towers don't protect nebulas. Moving a
  unit away can expose hexes, and that counts against the move.
- **Income.** The minerals the hexes brought into, or taken out of, a unit's
  collecting range make (8 for a mineral mine, none for a nebula).
- **Cost.** The price and upkeep of what it buys or upgrades.

Necromancers pay no upkeep, so only their minerals limit them. Otherwise it never buys
or upgrades when the province couldn't then pay its upkeep next turn, or the turn after if it is losing minerals. Ties go to the first action in a
fixed order, so the same position always gets the same reply. Each rival has a
personality that weighs these scores. All rivals use `competitive` for now.

A rival takes one action every 350 milliseconds, so you can follow it.

## Undo and replay

- **Right click** undoes your last action. This includes ending your turn, and
  every rival action after it. The game is rebuilt from the seed.
- **Right click on a hex with one of your planned orders** takes back that order instead:
  a move that ends there (or starts there), a buy placed there, an upgrade of the unit
  there. Every order you gave after it is checked again, and one that is no longer
  possible (it moved the unit you bought, say, or needs the minerals) is taken back too.
- **Replay** plays back the rivals' last turn from the state where you ended
  yours.
- **Restart** starts the same map again from its seed.

## Controls

Everything can be done with the mouse alone; the keys are shortcuts.

- Click a unit (or drag it), then a lit hex, to move or conquer. A clicked unit shows its
  upgrade price in the panel. The unit you hold
  floats under the pointer. Clicking a hex shields keep it out of makes those shields blink.
- Click a row of the Key (bottom left), or press 1 to 5, to buy a unit or tower, then click
  a ringed tile to place it.
- Click one of your units, then a button in the side panel, to buy it a stat.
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
- A unit moves or conquers only onto the terrains in its `canMove`. Every unit that moves
  has `[LAND]`, so for now below and above land can't be moved onto or conquered; a refusal
  shows as "Terrain". Units are bought and spawned only on land, and only land is owned.
- On the map nothing is drawn below land, so the space behind shows; above land is outlined
  in silver and holds a small cluster of asteroids on each hex.

## Features and nature (from Konkr's maps)

A land hex can hold a **feature** (`territory.featureAt`), imported from Konkr's pawns:

- **Nebula** (Konkr's swamp): the hex makes no minerals; knights and dread knights can't
  move, be bought or be upgraded into it; motherships, towers and rebel bases neither
  protect nor fence it (a ship's own defence still counts).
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
holds no tiles. A unit takes it as it kills a pest, by moving onto its hex inside the
province or by conquering the hex, and gets the minerals it holds:

- **Big mineral cluster** (Konkr's chest), crystals in an asteroid: holds the coins Konkr puts on it, as minerals.
  **Small mineral cluster** (Konkr's present): 10 minerals.
- **Bunny**: when a unit comes for it, it flees to a free land hex beside it, picked at
  random; cornered, it is caught, with its 10 minerals.
- **Spawner** and **refuge**: defence 99, so nothing takes them. Once a round, after the
  zombies, each spawner grows a small mineral cluster on a free land hex beside it.

A hex with a nature thing on it makes no mineral for its owner while it is there. Bandits go for
mineral clusters too: a rebel beside one steps onto it and takes it, and its minerals go to the
nearest rebel base.

**Loose minerals**: the coins Konkr leaves on bare ground or on a mineral mine lie on the hex; the first
faction's unit to stand there (moved, conquering or bought there) picks them up.

## Necromancers (Konkr's undead factions)

A Konkr map can make a home **undead** (Konkr's lich). An undead faction lives on mana,
not minerals: it makes no minerals and pays no upkeep, so nothing of it rebels unpaid.

- Each of its motherships is a **lair**. Zombies don't turn on the undead, and its lairs
  raise zombies as haunted bases do (over their own fence).
- A zombie killed on the undead's ground gives one **mana** to their nearest lair that has
  fewer than 6.
- At the start of the undead turn, each lair with 6 mana **summons a dread knight** on the
  free hex of its province nearest it (not a nebula). The knight is bound to the lair, which
  gathers no more mana while its knight is out.
- If a lair is destroyed, its knight turns into a zombie at the start of the next turn. If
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
`HexPos`, `Unit` (`tier`, `unitName`, `mergeInto`, `fenced`, `canMove`, `rebelsAs`), `Acted` and its stats as
components, attached from the tier table by `unitComponents`: `Attack` (`value`, `range`,
`type`), `Defense` (`value`, `range`, `armor`) and `Upkeep` (`coins`). The base is a unit of tier `base` with one more component, `Base`
(`coins`): the province's treasury. The rebel base is a rebel unit of tier `rebelBase`
with `RebelBase` (`coins`): the rebels' minerals. `spawnUnit`, `spawnBase` and
`spawnRebelBase` make them. Side number 3 is the rebels
(`REBELS` in `sim/constants.js`).

Resources hold the rest: `Rng` (a seeded Mulberry32), `Turn` (`side`, `round`),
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

- `Order` (`side`, `order`) gives one of a faction's orders: a `Move`, `Buy` or `Upgrade`.
  `sim/orders.js` checks it against the faction's plan (`projection`: a copy of the world,
  `World.clone` in `ecs/world.js`, with its earlier orders played) and keeps it in the `Orders`
  resource. The `Turn` resource holds `round`, `phase` (one of `PHASES`: `income`, `upkeep`,
  `plan`, `move`, `attack`, `damage`), `ready` (the factions done planning) and `step`.
- `Ready` (`side`) ends a faction's planning; when every faction in the game is ready the
  phase becomes `move`.
- `Step` carries out the next piece of the round. In `move`, one step: every faction's next
  order is checked (`checkMove`, `checkBuy`, `checkUpgrade`) and carried out; a jump inside the
  province and a walk beyond it (`kind: 'advance'`) go along the path the order was given with `walk`, stopping on the first hex where another side stands, and
  a bought unit arrives with `buy(…, arriving)`; once the step's orders are all done,
  `takeArrivals` settles each hex a faction reached alone (`settle`: `claimHex`). Plans play
  orders the same way (`carryOut`), so a plan's province grows as the move phase's will. Each unit that moves or is bought
  joins the `Initiative` resource. With no order left, it runs `attack` (`attackPhase` in
  `sim/combat.js`, which keeps the shots in `Attacks`). The next `Step` runs `damage`
  (`damagePhase`: the dead are removed, then `settle` every unsettled hex: `claimHex` for a
  faction alone, `Contested` otherwise; then `rebelsAct`, `zombiesAct`, `spawnersAct`, and
  `refreshSight`), then `income` (`incomePhase` in `sim/economy.js` for each faction), then
  `upkeep` (`upkeepPhase`), after which the next round's plan begins.
- `Move`, `Buy` and `Upgrade` on their own carry a rule out at once (a `side` on them says
  whose); a plan is made of them, and the rule examples (`sim/examples.js`) use them with
  `EndTurn`, which still plays one faction's turn after another for the examples' sake.
- A unit may act if it has not acted yet; `Move` with a `side` refuses another side's unit
  (`NotYours`).
- `beginFaction` in `sim/economy.js` is `incomePhase` then `upkeepPhase` for one faction
  (the setup and the examples use it): units on a tile their side doesn't hold rebel with cause
  `CutOff` (not on a contested hex); then each province with a unit of its side is settled (a
  cut-off one is skipped). A unit rebels as
  its `rebelsAs` says (`rebel`: a unit turns into a rebel through `setSide` and
  `setTier`, a tower into a rebel base through `createRebelBase`), and acted
  flags are cleared.
- The AI gives its orders with `aiOrders`: `nextCommand` (`sim/ai.js`) on its own plan with
  the units it cannot see taken off (`fogged`), one after another. It steers clear of hexes
  where the rivals' fire in range beats its unit's defence (`danger`).
- Fog of war is `sim/vision.js`: `visionRange`, `lineOfSight` (along `line` in `core/hex.js`)
  and `visibleHexes` (held hexes, `moveReach` and sight). `refreshSight` keeps each faction's
  view in the `Sight` resource after the damage phase (and at setup); `sightOf` reads it. The
  session's `sight` gives the hexes the screen shows units on: the kept view, and wherever the
  watching sides' own units stand.

### Provinces

`sim/territory.js` knows only tiles: it reads no unit. `provinces` flood-fills a
faction's owned hexes into connected groups; `provinceOf` finds the group that
holds a hex. Each tile's `Fenced.by` lists the marks of the fencing units whose
defence range covers it; `fenceSides`, `isFenced`, `fencedBy` and `fences` read
them, counting a mark only on its side's own hex (or any hex for the rebels).
Nothing is cached: provinces are recomputed when asked, which is cheap at 24 by 16.

`sim/fence.js`: the units mark their fences. `markFence` marks the tiles a fencing
unit covers and keeps them in its `FenceMark`; `clearFence` takes them back. The
rules change a unit only through `spawnUnit`, `placeUnit`, `setTier`, `setSide`
and `removeUnit` (`sim/rules.js`), and each marks again.

`sim/treasury.js`: the minerals. Every unit has a `Coins` component. `holdersIn` is
the units of a province's side standing in it; `isAlive` says whether there are
any, and `isCutOff` whether a hex is in a province with none. `treasuryOf` sums
their minerals, `holderOf` names the unit a tile pays (nearest, then higher defence,
then hex order), `payIncome` pays each tile's mineral to its holder, `spend` takes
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
villager on the first free land neighbour that isn't a base.

### Buying, upgrading and moving

`sim/rules.js`.

- `buy` asks `checkBuy`, which changes nothing and checks, in order: there is a base, it is yours, its province holds
  enough minerals (`coinsIn`), and the hex is free land in that
  province, or a hex in the bought tier's `moveReach` from the province. `spend` takes the
  price from the province's bases in order. A bought unit starts with `acted` false.
- `moveReach` is a unit's reach: every hex of its province (path `[]`, a jump), then a
  breadth-first walk out to its `Move.amount` over the terrains in `Move.terrains`, never
  past a hex where another side stands. A unit outside its province walks from its own hex.
- `moveUnit` asks `checkMove`, which changes nothing and checks, in order: the unit can move
  (`CantMove`), has not acted (`NoMove`), the terrain (`Terrain`), the hex is in its reach
  (`TooFar`), and no unit of yours stands there (`Blocked`). The order is an `advance`
  (`Jumped` for a jump, `Moved` for the whole move). The
  player's lit hexes (`game/targets.js`) ask the same `checkMove` and `checkBuy`, so they
  always match the rules.
- `claimHex` takes a hex for the faction alone on it: the other sides' units there are
  destroyed (their minerals go to the unit), the owner is set, and regard is charged.
- Fights are `sim/combat.js`: `attackPhase` and `damagePhase`; `shieldOf` gives a unit's
  defence (its own, or its side's best shield over its hex).

### Buying stats

`sim/cost.js` holds the worth of a unit: `costOf(stats)` (price and upkeep),
`statsOf`, `unitCost`, `canRaise` (caps), and `upgradeCost`. `upgradeCost` is the
difference `costOf` makes, never below `POINT_FLOOR`. The constants `RANGE`,
`IMMUNITY`, `POINT_FLOOR`, `STAT_MAX` and `RANGE_MAX` tune it. A test checks that it
agrees with the tier table for every unit for sale.

The command is `{type:'Upgrade', unit, stat, resist}` (`sim/rules.js`). `checkUpgrade`
changes nothing and refuses with:

- `NotUpgradable`: not your unit, a base, not for sale, or attack on a unit that can't
  move.
- `Maxed`: the stat is at its cap, or the unit already has the immunity.
- `NotOwned` or `NoProvince`: the unit's hex isn't yours, or its province has no unit.
- `Cannot`: the treasury is short.

`upgrade` spends the price nearest the unit, raises the component (`Attack`,
`Defense` or `Unit.resistances`), and adds the upkeep to `Upkeep`. A new defence
range re-marks its fence. The stat `tier` upgrades the unit to its `mergeInto` for
`promoteCost` (`sim/cost.js`: the price of its own tier, as a merge consumed a second unit):
`setTier`, then `keepUpgrades`, keeping its `acted`; the event is `Promoted`. The UI is
`game/upgrade.js`. The AI upgrades tiers (`promoteCandidates`) but doesn't buy stats.

### Regard

`sim/relations.js`. `penalise(victim, attacker, coins)` lowers the victim's regard
for the attacker by `coins`, to a floor of 0. Every other faction's regard for the
attacker rises by `ceil(coins / 2)`, to a cap of 100. `moveUnit` calls it with 1
plus the base's treasury for a tile, and with the unit's worth (`unitCost`, from its
stats) for each non-rebel unit killed. The regard is shown in the info text (`game/text.js`). No rule reads
it.

### Perks, ranks and rosters

- `sim/perks.js` reads components only, so every rule can ask it. `Perks {list}` holds a unit's
  perks (an immunity is `immunity:<type>`), `Service {xp, rank, battles, kills, survived, killsOf,
  offers, spent}` its record. `hasPerk` is asked where each rule is decided. Perks that change a
  number are in `unitView` (`sim/rules.js`): move amount, vision, terrains, fencing, immunities,
  upkeep (rank and Frugal); the components keep the unit as bought, so `cost.js` prices it without
  them. `earn`, `noteBattle` and `noteKill` (from `damagePhase`) add experience; a new rank draws an
  offer from the `PerkRng` resource. `choosePerk` takes one (`upgrade` with stat `perk`).
- `sim/roster.js`: the `Roster` resource (a list of recruits per side, or null), `reserves`,
  `recruitPrice`, `freshRecruit` (a new recruit and its perk offer, drawn from the `Seed`
  resource), `gameRosters` (the people's kept rosters, empty ones for the rest) and `debrief`.
  `checkBuy` and `buy` take a `recruit` to call in; without one, `buy` makes a fresh recruit of the
  new unit. `enlist` (`sim/rules.js`) makes a unit the recruit, with a `Recruit` component `{id,
  name}`. `withRosters` (`sim/scenario.js`) sets the rosters, takes each faction's first units off
  (the `Starters` resource) and puts their price on its mothership.
- `game/roster-store.js` keeps each seat's roster in localStorage; `session.js` `debriefSession`
  works out every person's roster after a game, once.

### Rival AI

`sim/ai.js`. `nextCommand(world, side, personality)` returns one command at a
time, or null to end the turn.

- `context` works out these once per call:
  - every hex's protection,
  - the side's live provinces,
  - `threat`: the strongest attack any other faction can bring onto each hex
    next turn. That is its best unit, one it can upgrade, or a unit it can buy with its
    minerals plus about one turn's income.
- `moveCandidates` lists the conquests on the province border and the moves
  inside it (repositioning, pest kills). `buyCandidates` lists each buyable tier on each
  free or border hex. `promoteCandidates` lists each unit worth upgrading.
- Each candidate is scored as gain + defence + income − cost:
  - `takeGain` gives the gain, with `cutGain` for rival units cut off from their
    base.
  - `effect` measures the change in `exposure` and `covered` (collecting) over
    the hexes the action touches. The unit moves are simulated in a `placed`
    map.
  - `affordable` rejects buys and upgrades the province couldn't pay for.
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
and a round above 40 is a draw. So the draw comes when round 41 begins, after
round 40 has ended.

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
