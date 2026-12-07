# Sample maps for each rule

Each map is 9 by 7 hexes, drawn in odd-r layout (odd rows shift right). Hexes are written as (col,row).

Cell legend, 4 characters per hex: owner (0, 1, 2, `.` neutral, `~` level -1 (water), `f` level 1 (forest), `s` level -0.5 (swamp)), town `T` or rebel base `B`, unit side (`R` for rebels), unit tier (`v` villager, `p` pikeman, `k` knight, `h` hero, `t` tower).

## Provinces: Land with no town is not a province

The three tiles have no town, so they go neutral at the start of your turn.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    0    0    0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Your turn begins.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Provinces: Taking a bridge tile cuts off the tiles beyond it

The rival knight takes (2,3), the bridge between your town and (3,3)-(4,3). Those two tiles are no longer joined to a town, so they go neutral. Your town keeps (1,3).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    1T   .    .    .    .    .    .   
.    .    1 1k .    .    .    .    .    .   
  .    0T   0    0    0    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Knight (2,2) -> (2,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    1T   .    .    .    .    .    .   
.    .    1    .    .    .    .    .    .   
  .    0T   1 1k .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: Income is one coin per tile

Your province has 4 tiles and no units, so the town goes from 10 coins to 14.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Town coins now 14

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: A tile with a rebel on it earns nothing

The same province as the income example, but a rebel stands on (3,3). Income is 3, so the town goes to 13.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0T   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Town coins now 13

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0T   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: Upkeep is paid from the budget

Budget is 10 + 4 = 14. The pikeman costs 6 upkeep, so the town keeps 8 and the pikeman stays loyal.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Town coins now 8

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: A province that cannot pay rebels

Budget is 0 + 4 = 4 and the pikeman costs 6, so it cannot pay. The pikeman turns rebel. The town keeps the whole budget, 4 coins.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Town coins now 4

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 Rp 0    .    .    .    .    .   
  .    .    0T   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels: A unit cut off from every town turns rebel

The villager on (5,3) has no province to belong to, so it turns rebel at the start of your turn.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    0 0v .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Your turn begins.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    . Rv .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels: A tower cut off from every town becomes a rebel base

The tower on (5,3) is removed and leaves a rebel base on its hex, with 0 coins.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    0 0t .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Your turn begins.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .B   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels: A tower whose province cannot pay becomes a rebel base

Budget is 0 + 3 = 3. Upkeep is 2 for the villager plus 2 for the tower, 4 in all, so it cannot pay. The villager turns rebel and the tower becomes a rebel base on (3,2).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    0 0t .    .    .    .    .   
  .    .    0T   0 0v .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Your turn begins.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    0B   .    .    .    .    .   
  .    .    0T   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: A rebel mints into the nearest base

The rebel on (3,3) is 2 hexes from the base on (1,3) and 3 from (6,3). The coin goes to (1,3).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .B   .    . Rv .    .    .B   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base (1,3) coins 1, base (6,3) coins 0

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    . Rv .    .    .    .   
  .    .B   .    .    .    .    .B   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: A tie goes to the base first in hex order

The rebel on (4,3) is 2 hexes from both (2,3) and (6,3). (2,3) comes first in hex order, so it gets the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .B   .    . Rv .    .B   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base (2,3) coins 1, base (6,3) coins 0

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    . Rv .    .    .    .   
  .    .    .B   .    .    .    .B   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: With no base, the coin pays for one under the rebel

There are no bases. The rebel on (4,4) pays for a base on its own hex. No coin is made, the new base has 0 coins, and it fences the rebel in, so the rebel stays put.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    . Rv .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Round over.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .BRv .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: No base can be made on a town

There are no bases and the rebel stands on a town at (4,4). No base is made and no coin is minted. The rebel then moves to a neighbouring hex.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .TRv .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Round over.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .T   .    .    .    .   
  .    .    .    .    . Rv .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move: A rebel moves to a random empty land hex beside it

The rebel on (4,3) has six land neighbours and nothing on them. It moves to one of them. The far base on (0,6) takes the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    . Rv .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

- Rebel now on (3,4)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    . Rv .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move: A rebel with no empty land beside it stays put

Every neighbour of (4,3) is water, so the rebel has nowhere to go and stays on (4,3).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv ~    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

- Round over.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv ~    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move (fenced): A rebel cannot step onto a hex beside a tower

The only free neighbour of the rebel on (4,3) is (5,3). A tower on (6,3) fences (5,3), so the rebel stays put.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    . 0t .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

- Round over.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    . 0t .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move (fenced): A rebel cannot step onto a hex beside a rebel base

As the tower example, but a rebel base on (6,3) fences (5,3). The rebel stays put. The base is nearest, so it takes the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    .B   .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

- Base (6,3) coins 1

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    .B   .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move (fenced): A rebel already on a fenced hex may leave it

The rebel on (5,3) is beside a tower on (6,3), so it stands on a fenced hex. Its only free neighbour is (4,3), which is not fenced, so it moves there.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    ~    ~    .    .   
  .    .    .    .    .    . Rv . 0t .    .   
.    .    .    .    .    ~    ~    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

- Round over.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    ~    ~    .    .   
  .    .    .    .    . Rv .    . 0t .    .   
.    .    .    .    .    ~    ~    .    .   
  .    .    .    .    .    .    .    .    .   
.B   .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A base with more than 2 coins spawns a rebel

The base on (4,3) has 3 coins. It spends 3 and creates one rebel on a free land hex beside it.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins now 0, rebels 1

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   . Rv .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A base with 2 coins spawns nothing

The base on (4,3) has 2 coins, which is not more than 2. It keeps its coins and spawns nothing.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins 2, rebels 0

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A base spawns at most one rebel a round

The base on (4,3) has 9 coins. It spawns one rebel, spending 3, and keeps 6.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins 6, rebels 1

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .B   . Rv .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A unit conquers when its attack beats the protection

The rival pikeman on (3,3) gives protection 2. Your knight has attack 3, so it takes the tile and the pikeman dies.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0k 1 1p .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Knight (2,3) -> (3,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    0 0k .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: Equal attack does not conquer

The rival pikeman on (3,3) gives protection 2. Your pikeman also has attack 2, which is not greater, so it is refused as Protected.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p 1 1p .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Pikeman (2,3) -> (3,3): refused (Protected)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p 1 1p .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A town protects the tiles beside it

The rival town on (4,3) gives its neighbour (3,3) protection 1. A villager has attack 1, so it is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v 1    1T   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (2,3) -> (3,3): refused (Protected)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v 1    1T   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A tower protects the tiles beside it

The rival tower on (4,3) has defence 2 and protects (3,3). A pikeman has attack 2, which is not greater, so it is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p 1    . 1t .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Pikeman (2,3) -> (3,3): refused (Protected)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p 1    . 1t .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A hero ignores protection

The rival hero on (3,3) gives protection 4. Your hero still takes the tile, and the rival hero dies.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0h 1 1h .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Hero (2,3) -> (3,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    0 0h .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: Taking a tile kills the rebel on it

The tile (3,3) is neutral with a rebel on it. Your villager takes it and the rebel dies.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v . Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (2,3) -> (3,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    0 0v .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: Taking a tile removes the rebel base on it

The neutral tile (3,3) holds a rebel base with 4 coins. Your villager takes the tile and the base is removed.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v .B   .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (2,3) -> (3,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    0 0v .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Map and setup: Water, forest and swamp cannot be entered or taken

The villager on (2,3) is refused on water (3,3) and on forest (3,2). Those tiles stay as they are.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    f    .    .    .    .    .   
  .    0T   0 0v ~    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (2,3) -> (3,3) water: refused (Water)
- Villager (2,3) -> (3,2) forest: refused (Water)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    f    .    .    .    .    .   
  .    0T   0 0v ~    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Acting: A unit moves only inside its own province

The villager on (2,3) belongs to the province of town (1,3). The tile (4,3) belongs to the province of town (5,3), so the move is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v .    0    0T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (2,3) -> (4,3): refused (OtherProvince)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v .    0    0T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Acting: A unit acts once per turn

The villager moves from (1,3) to (2,3). A second move in the same turn is refused as Acted.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    .    .    .    .    .    .   
  .    0T0v 0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (1,3) -> (2,3): ok
- Villager (2,3) -> (2,2): refused (Acted)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    .    .    .    .    .    .   
  .    0T   0 0v .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Units and Acting (merge): Two villagers merge into a pikeman

The villager on (1,3) moves onto the villager on (2,3). The moving one is removed and the other becomes a pikeman.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T0v 0 0v .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Villager (1,3) -> (2,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Units and Acting (merge): Heroes do not merge

The hero on (1,3) moves onto the hero on (2,3). The move is refused as Blocked.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T0h 0 0h .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Hero (1,3) -> (2,3): refused (Blocked)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T0h 0 0h .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Towers: Towers never move and cannot be merged into

The tower on (2,3) cannot move, so it is refused as Fixed. A villager moving onto it is refused as Blocked.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    .    .    .    .    .    .   
  .    0T0v 0 0t .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Tower (2,3) -> (2,2): refused (Fixed)
- Villager (1,3) -> (2,3): refused (Blocked)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    .    .    .    .    .    .   
  .    0T0v 0 0t .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: Buy a unit at a town and place it in the province

The town (1,3) has 10 coins. A villager costs 10 and is placed on (2,3), which is in the province. The coins go to 0.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Bought a villager on (2,3)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: A town cannot buy what the province cannot pay for

The town has 10 coins and a pikeman costs 20, so the buy is refused as Cannot.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Buy pikeman at (2,3): refused (Cannot)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: Buying onto your own unit of the same tier merges them

Your villager stands on (2,3). Buying a villager there merges them into a pikeman, and you pay the villager price, 10.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0v .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Buy villager onto (2,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0 0p .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: A unit cannot be bought outside the town's province

The hex (4,3) is neutral and outside the town's province, so the buy is refused as Occupied.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Buy villager at (4,3): refused (Occupied)

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: You win when both rivals have no towns

Your town is the only town on the map, so the outcome is won.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Outcome: won

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: You lose when you have no towns

The rival town on (5,3) stands and you have none, so the outcome is lost.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    1T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Outcome: lost

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    1T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: Past round 40 with no winner is a draw

Both sides still hold a town and the round is 41, so the outcome is a draw.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   .    .    .    1T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Outcome: draw

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0T   .    .    .    1T   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```
