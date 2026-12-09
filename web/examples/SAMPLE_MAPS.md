# Sample maps for each rule

Each map is 9 by 7 hexes, drawn in odd-r layout (odd rows shift right). Hexes are written as (col,row).

Cell legend, 4 characters per hex: owner (0, 1, 2, `.` neutral, `~` level -1, `f` level 1), base `B` or rebel base `R`, unit side (`R` for rebels), unit tier (`v` villager, `p` pikeman, `k` knight, `h` hero, `t` tower).

## Provinces: Land with no base is not a province

The three tiles have no base, so they are in no province. They stay yours, but earn nothing at the start of your turn.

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
  .    0    0    0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Provinces: Taking a bridge tile cuts off the tiles beyond it

The rival knight takes (2,3), the bridge between your base and (3,3)-(4,3). Those two tiles are no longer joined to a base: they stay yours, but are in no province and earn nothing. Your base keeps (1,3).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    1B   .    .    .    .    .    .   
.    .    1 1k .    .    .    .    .    .   
  .    0B   0    0    0    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Knight (2,2) -> (2,3): ok

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    1B   .    .    .    .    .    .   
.    .    1    .    .    .    .    .    .   
  .    0B   1 1k 0    0    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: Income is one coin per tile

Your province has 4 tiles and no units, so the base goes from 10 coins to 14.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins now 14

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: A tile with a rebel on it earns nothing

The same province as the income example, but a rebel stands on (3,3). Income is 3, so the base goes to 13.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0B   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins now 13

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0    0    .    .    .    .    .   
  .    .    0B   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: Upkeep is paid from the budget

Budget is 10 + 4 = 14. The pikeman costs 6 upkeep, so the base keeps 8 and the pikeman stays loyal.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins now 8

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Income, upkeep and rebellion: A province that cannot pay rebels

Budget is 0 + 4 = 4 and the pikeman costs 6, so it cannot pay. The pikeman turns rebel. The base keeps the whole budget, 4 coins.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 0p 0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base coins now 4

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    0 Rp 0    .    .    .    .    .   
  .    .    0B   0    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels: A unit cut off from every base turns rebel

The villager on (5,3) has no province to belong to, so it turns rebel at the start of your turn.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0    .    .    0 0v .    .    .   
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
  .    0B   0    .    .    0 Rv .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels: A tower cut off from every base becomes a rebel base

The tower on (5,3) is removed and leaves a rebel base on its hex, with 0 coins.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0    .    .    0 0t .    .    .   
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
  .    0B   0    .    .    0R   .    .    .   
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
  .    .    0B   0 0v .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Your turn begins.

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    0R   .    .    .    .    .   
  .    .    0B   0 Rv .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: A rebel mints into the nearest rebel base

The rebel on (3,3) is 2 hexes from the rebel base on (1,3) and 3 from (6,3). The coin goes to (1,3).

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .R   .    . Rv .    .    .R   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base (1,3) coins 1, rebel base (6,3) coins 0

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    . Rv .    .    .    .   
  .    .R   .    .    .    .    .R   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: A tie goes to the rebel base first in hex order

The rebel on (4,3) is 2 hexes from both (2,3) and (6,3). (2,3) comes first in hex order, so it gets the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .R   .    . Rv .    .R   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

- Base (2,3) coins 1, rebel base (6,3) coins 0

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    . Rv .    .    .    .   
  .    .    .R   .    .    .    .R   .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: With no rebel base, the coin pays for one under the rebel

There are no rebel bases. The rebel on (4,4) pays for a rebel base on its own hex. No coin is made, the new rebel base has 0 coins, and it fences the rebel in, so the rebel stays put.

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
.    .    .    .    .RRv .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 1. Mint: No rebel base can be made on a base

There are no rebel bases and the rebel stands on a base at (4,4). No rebel base is made and no coin is minted. The rebel then moves to a neighbouring hex.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .BRv .    .    .    .   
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
.    .    .    .    .B   .    .    .    .   
  .    .    .    .    . Rv .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move: A rebel moves to a random empty land hex beside it

The rebel on (4,3) has six land neighbours and nothing on them. It moves to one of them. The far rebel base on (0,6) takes the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    . Rv .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
```

## Rebels, 2. Move (fenced): A rebel cannot step onto a hex beside a rebel base

As the tower example, but a rebel base on (6,3) fences (5,3). The rebel stays put. The rebel base is nearest, so it takes the coin.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    .R   .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.R   .    .    .    .    .    .    .    .   
```

- Base (6,3) coins 1

**After**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    ~    . Rv .    .R   .    .   
.    .    .    .    ~    ~    .    .    .   
  .    .    .    .    .    .    .    .    .   
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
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
.R   .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A rebel base with more than 2 coins spawns a rebel

The rebel base on (4,3) has 3 coins. It spends 3 and creates one rebel on a free land hex beside it.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .R   .    .    .    .   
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
  .    .    .    .    .R   . Rv .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A rebel base with 2 coins spawns nothing

The rebel base on (4,3) has 2 coins, which is not more than 2. It keeps its coins and spawns nothing.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .R   .    .    .    .   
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
  .    .    .    .    .R   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Rebels, 3. Spawn: A rebel base spawns at most one rebel a round

The rebel base on (4,3) has 9 coins. It spawns one rebel, spending 3, and keeps 6.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .R   .    .    .    .   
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
  .    .    .    .    .R   . Rv .    .    .   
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
  .    0B   0 0k 1 1p .    .    .    .    .   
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
  .    0B   0    0 0k .    .    .    .    .   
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
  .    0B   0 0p 1 1p .    .    .    .    .   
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
  .    0B   0 0p 1 1p .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A base protects the tiles beside it

The rival base on (4,3) gives its neighbour (3,3) protection 1. A villager has attack 1, so it is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0 0v 1    1B   .    .    .    .   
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
  .    0B   0 0v 1    1B   .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Conquest and protection: A tower protects the tiles beside it

The rival tower on (4,3) has defence 1 and protects (3,3). A villager has attack 1, which is not greater, so it is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0 0v 1    . 1t .    .    .    .   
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
  .    0B   0 0v 1    . 1t .    .    .    .   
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
  .    0B   0 0h 1 1h .    .    .    .    .   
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
  .    0B   0    0 0h .    .    .    .    .   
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
  .    0B   0 0v . Rv .    .    .    .    .   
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
  .    0B   0    0 0v .    .    .    .    .   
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
  .    0B   0 0v .R   .    .    .    .    .   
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
  .    0B   0    0 0v .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Map and setup: Water and forest cannot be entered or taken

The villager on (2,3) is refused on water (3,3) and on forest (3,2). Those tiles stay as they are.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    f    .    .    .    .    .   
  .    0B   0 0v ~    .    .    .    .    .   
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
  .    0B   0 0v ~    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Acting: A unit moves only inside its own province

The villager on (2,3) belongs to the province of base (1,3). The tile (4,3) belongs to the province of base (5,3), so the move is refused.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0 0v .    0    0B   .    .    .   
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
  .    0B   0 0v .    0    0B   .    .    .   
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
  .    0B0v 0    .    .    .    .    .    .   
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
  .    0B   0 0v .    .    .    .    .    .   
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
  .    0B0v 0 0v .    .    .    .    .    .   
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
  .    0B   0 0p .    .    .    .    .    .   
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
  .    0B0h 0 0h .    .    .    .    .    .   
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
  .    0B0h 0 0h .    .    .    .    .    .   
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
  .    0B0v 0 0t .    .    .    .    .    .   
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
  .    0B0v 0 0t .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: Buy a unit at a base and place it in the province

The base (1,3) has 10 coins. A villager costs 10 and is placed on (2,3), which is in the province. The coins go to 0.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0    .    .    .    .    .    .   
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
  .    0B   0 0v .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: A base cannot buy what the province cannot pay for

The base has 10 coins and a pikeman costs 20, so the buy is refused as Cannot.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0    .    .    .    .    .    .   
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
  .    0B   0    .    .    .    .    .    .   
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
  .    0B   0 0v .    .    .    .    .    .   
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
  .    0B   0 0p .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Buying: A unit cannot be bought outside the base's province

The hex (4,3) is neutral and outside the base's province, so the buy is refused as Occupied.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   0    .    .    .    .    .    .   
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
  .    0B   0    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: You win when both rivals have no bases

Your base is the only base on the map, so the outcome is won.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   .    .    .    .    .    .    .   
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
  .    0B   .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: You lose when you have no bases

The rival base on (5,3) stands and you have none, so the outcome is lost.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    1B   .    .    .   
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
  .    .    .    .    .    1B   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```

## Goal: Past round 40 with no winner is a draw

Both sides still hold a base and the round is 41, so the outcome is a draw.

**Before**

```
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
  .    0B   .    .    .    1B   .    .    .   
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
  .    0B   .    .    .    1B   .    .    .   
.    .    .    .    .    .    .    .    .   
  .    .    .    .    .    .    .    .    .   
.    .    .    .    .    .    .    .    .   
```
