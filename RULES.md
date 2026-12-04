# Dominion Isles: rules

These rules are taken from the simulation code in `web/js/sim/` and the controls
in `web/js/app.js`, so they describe what the game does. Where the README
disagrees, the note says so. Prices, upkeep and the round limit are placeholders
to tune.

## Goal

- **Win:** take every rival town. Both rivals must have no towns left.
- **Lose:** you have no towns left.
- **Draw:** the game passes round 40 with neither of the above.

There are three factions: you, and two rivals. Rebels are a side of their own,
not a faction. They have no towns, no turn, and no regard.

## Map and setup

- The map is 24 by 16 hexes and comes from a seed. The same seed gives the same
  map. Press R on the menu for a new seed.
- Hexes are land or water. Forest and swamp patches are also not land, so they
  work like water (see Terrain).
- Three large land regions, spread across the map, are the home regions.
- Each faction starts with:
  - every land hex in its home region,
  - a town on the region's centre hex, holding 20 coins,
  - 2 villagers on free land within 2 hexes of that town.
- Everything else starts neutral. You are faction 0 and go first.

## Turns and rounds

- Turn order is you, rival 1, rival 2. Then the round goes up by one.
- Rebels act once per round, after rival 2 ends its turn and before your
  economy runs.
- At the start of each faction's turn, in this order:
  1. Any of its units that are cut off from every town turn rebel.
  2. Each of its provinces is settled (income, upkeep, rebellion, see below).
  3. All of its units can act again.
- Press E to end your turn.

## Provinces

- A **province** is a group of connected tiles held by one faction that
  contains at least one town.
- A tile that is part of no province goes neutral. This is checked after every
  command, so taking a tile can cut off and neutralise the tiles beyond it.

## Income, upkeep and rebellion

For each province:

- **Income:** 1 coin per tile.
- **Upkeep:** the sum of the upkeep of every unit standing on one of its tiles.
- **Budget:** the coins held in its towns, plus income.
- If the budget covers upkeep, the province keeps budget minus upkeep. The
  coins stay in its towns, with the first town holding the total.
- If the budget does not cover upkeep, every unit in the province turns rebel,
  and the province keeps its budget without paying upkeep.

Upkeep per unit is in the unit table below. Towers pay upkeep too.

## Rebels

A unit turns rebel when it is cut off from every town, or when its province
can't pay its upkeep. A rebel keeps its unit type.

Each round, rebels act in this order:

1. **Found a base.** A rebel that is more than 2 hexes from every rebel base,
   and stands on free land that isn't a town, founds a base on its hex.
2. **Rob.** A rebel standing in a province takes 1 coin from the first town of
   that province that has coins, and deposits it in the nearest rebel base.
   Ties go to the base first in hex order.
3. **Walk.** Each rebel takes one step toward a random coin-earning tile (land
   that belongs to a province). It keeps the same goal until it reaches it or
   the tile stops earning. A rebel doesn't step onto an occupied hex.
4. **Spawn.** Each base with at least 3 coins spawns one villager on a free
   land hex beside it that isn't a town. This costs 3 coins, and a base spawns
   at most once per round.

Conquering a tile where a rebel stands kills the rebel. Killing a rebel costs
no regard. Taking a tile with a rebel base removes the base.

## Units

| Unit     | Price | Upkeep | Strength | Merges into | Key |
|----------|------:|-------:|---------:|-------------|----:|
| Villager |    10 |      2 |        1 | Pikeman     |   1 |
| Pikeman  |    20 |      6 |        2 | Knight      |   2 |
| Knight   |    40 |     18 |        3 | Hero        |   3 |
| Hero     |    80 |     54 |        4 | (none)      |   4 |
| Tower    |    20 |      2 |        2 | (none)      |   5 |

- **Strength** is the number of chevrons a unit is drawn with. It decides what
  a unit can conquer (see Conquest).
- **Towers** are fixed buildings. They never move or merge. They defend with
  strength 2, like a pikeman. Rivals don't move their towers either.
- **Heroes** can't merge.
- **Unit cap:** the code caps rival factions at 8 units at once. It does not
  cap yours.

## Buying

1. Press a key from 1 to 5. The unit or tower is held on the cursor, and the
   tiles it can go on are ringed.
2. Click a ringed tile to place it. Right click or Esc cancels.

Rules for buying:

- You must buy at a town you own, and the town's province must hold enough
  coins across all its towns to cover the price. The coins are taken from the
  towns in order.
- Place it on a free land hex in that town's province. You can't place on a
  town or on a rival's unit.
- If you place it on your own unit of the same tier, the two merge into the
  next tier, and you pay the price of the bought unit. A villager placed on a
  villager makes a pikeman. Towers and heroes have no next tier, so they can't
  merge.
- A bought unit can act in the round it is bought.

## Acting

Each unit acts once per turn. Click a unit, then a lit hex. The unit can:

- **Move** to an empty hex inside its own province. You can move onto your
  own town hex. Towers can't move.
- **Merge** into one of your own units of the same tier by moving onto it. The
  moving unit is removed, and the unit it landed on becomes the next tier.
  Heroes can't merge. The unit that stays keeps its acted status.
- **Conquer** a land hex that isn't already yours, next to a tile of its
  province, if protection allows it (see Conquest).

Moving onto a unit that isn't a valid merge is refused.

## Conquest and protection

- **Protection** of a hex is the strength of the strongest unit or town of the
  hex's owner that stands on the hex or on one of its six neighbours. Units
  count by their strength. Towns count as 1. A defending unit standing on the
  target itself counts. Neutral hexes have no protection.
- A unit can conquer only if its strength is **greater than** the protection
  of the hex. Otherwise it is refused as Protected.
- **Heroes ignore protection** and can take any hex next to their province.
- On a conquest, every unit on the hex is removed. Taking a rival's unit costs
  regard (see Regard).
- Taking a town takes the town's coins with it.
- Conquering a neutral hex costs no regard.

## Regard

Regard is tracked between every pair of factions. It starts at 100. It has no
effect on play yet.

- When one faction takes a tile from another, the victim's regard for the
  attacker drops by 1, plus the town's treasury if the tile is a town.
- When one faction kills a unit of another, the victim's regard for the
  attacker drops by the unit's price. Rebels don't count.
- Every other faction's regard for the attacker rises by half of the loss,
  rounded up, up to 100.
- Regard never goes below 0.

## Rival AI

On its turn, each rival does the following.

1. **Buy.** It buys a pikeman, or failing that a villager, at one of its towns
   when:
   - its treasury covers the price,
   - its income still covers its upkeep after the purchase,
   - and it has a free tile.
   It stops buying at 8 units.
2. **Conquer.** Each of its units that hasn't acted, other than towers, moves to
   the best hex it can take. Towns score 30, rival hexes 10, neutral hexes 5.
   Ties go to the first hex in hex order.

A rival takes one action every 350 milliseconds, so you can follow it.

## Undo and replay

- **Right click** undoes your last action. This includes ending your turn, and
  every rival action after it. The game is rebuilt from the seed.
- **Replay** plays back the rivals' last turn from the state where you ended
  yours.
- **Restart** starts the same map again from its seed.

## Controls

- Click a unit, then a lit hex, to move, merge or conquer.
- Press 1 to 5 to buy a unit or tower, then click a ringed tile to place it.
- Press E to end your turn.
- Press Esc to clear the selection and cancel a buy.
- Right click undoes your last action, or cancels a buy if one is waiting.
- Scroll the wheel, or press + or -, to zoom.

## Terrain

- **Water** and **swamp and forest patches** are not land. They can't be
  owned, moved onto or conquered. A refusal shows as "Water".

## Notes on the README

The README's rules section says towers and swamps are not in this version, and
that rival politics is not either. The code does have towers (key 5) and
forest and swamp obstacles on the map. Regard is tracked but does nothing yet.
The README's "not in this version" line should be updated to match.
