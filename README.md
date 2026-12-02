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
- **Bandits:** a unit cut off from every town turns bandit at the start of its
  owner's next turn. Each round, bandits in a province rob a coin from its
  towns; bandits elsewhere walk one step toward the nearest coin-earning tile.
- **Castles:** a fixed building (key 5, costs 20, upkeep 2, strength 2). It
  defends the tiles beside it, never moves or merges, and is drawn as a block
  until it has art.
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
- **Undo:** the Undo button takes back your last action this turn. Every
  command is recorded; undo replays the record from the seed.

Prices, upkeep and the round limit are placeholders to tune. Castles, rival
politics, swamps and the campaign are not in this version yet.

## Layout

- `src/voronoi/`, `src/hex.rs`, `src/mapgen.rs`: the map. Voronoi regions give
  the land and water.
- `src/sim/`: the headless ECS simulation. `tier.rs` the unit tiers,
  `rules.rs` moving, conquering, merging and buying, `economy.rs` income and
  rebellion, `territory.rs` provinces, `ai.rs` the rival, `scenario.rs` the start.
- `src/game/`: the view (Bevy). Rendering and input only. `assets/robots2.png`
  is the robot art: the white column, tinted per side.
