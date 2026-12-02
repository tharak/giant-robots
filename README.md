# Dominion Isles

A hex territory game in the style of Konkr. Take every rival town. Each
province earns a coin per tile and pays for its units; units that can't be
paid rebel.

The robot tactics game this repo used to be is kept at the `robots-v2` tag.

## Running

```
cargo test --lib                       # the rules
cargo run --release --bin sim -- 200   # 200 rival-vs-rival games
cargo run --bin giant-robots           # play (opens on the map)
bash scripts/build-web.sh              # the browser build into dist/
```

## Rules in this version

- **Provinces:** connected tiles of one owner that hold a town. Tiles cut off
  from every town go neutral.
- **Income:** each turn a province earns a coin per tile and pays the upkeep
  of its units. Surplus is kept in its towns. If it can't pay, every unit in it
  rebels.
- **Rebels:** a unit cut off from every town, or in a province that can't pay
  its upkeep, turns rebel. Rebels roam toward a random coin-earning tile and rob
  a coin from its province, depositing it in the nearest rebel base. A rebel
  outside every rebel area (within 2 hexes of a base) founds a base where it
  stands. A base with 3 coins spawns one rebel on a free hex beside it, at most
  once per round.
- **Towers:** a fixed building (key 5, costs 20, upkeep 2, strength 2). It
  defends the tiles beside it and never moves or merges.
- **Units:** villager (strength 1), pikeman (2), knight (3), hero (4). Buying
  creates the unit at once, on the free tile nearest a town that can pay for it.
  It can act in the round it is bought.
- **Acting:** each unit acts once per turn: move anywhere inside its province,
  merge with an equal unit (not heroes) to get the next tier, or conquer a tile
  next to its province.
- **Protection:** a unit or town protects the tiles beside it that belong to
  the same owner. A tile can be taken only by a unit stronger than everything
  protecting it. Heroes can take any tile next to their province.
- **Winning:** take every rival town. You lose when you have none. Past 40
  rounds it is a draw.
- **Undo and replay:** every command by every faction is recorded. Undo takes
  back your last action, ending a turn included, rebuilding the game from the
  seed. Replay plays back the rivals' last turn from the state where you ended
  yours.
- **Regard:** each faction starts at 100 regard for every other. Taking a
  faction's tile costs 1 coin plus its town's treasury; killing its unit costs
  the unit's price. The victim's regard for the attacker drops by that amount
  (halved, rounded up, when the victim ranks below the attacker by tiles held),
  never below 0. Rebels hold no regard.

Prices, upkeep and the round limit are placeholders to tune. Towers, rival
politics, swamps and the campaign are not in this version yet.

## Layout

- `src/voronoi/`, `src/hex.rs`, `src/mapgen.rs`: the map. Voronoi regions give
  the land and water.
- `src/sim/`: the headless ECS simulation. `tier.rs` the unit tiers,
  `rules.rs` moving, conquering, merging and buying, `economy.rs` income and
  rebellion, `territory.rs` provinces, `ai.rs` the rival, `scenario.rs` the start.
- `src/game/`: the view (Bevy). Rendering and input only. `assets/robots2.png`
  is the robot art: the white column, tinted per side. `tower.png` is the tower
  and rebel base. `base_level1.png` to `base_level5.png` are the towns: the
  picture follows the upkeep of the town's province (10 per level, 50 and up is
  the largest).
