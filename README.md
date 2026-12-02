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
  rebels. Units that lost their town are stranded and lost.
- **Units:** villager (strength 1), pikeman (2), knight (3), hero (4). Buy at a
  town and place on a free tile of its province. A bought unit can act in the
  round it is created.
- **Acting:** each unit acts once per turn: move anywhere inside its province,
  merge with an equal unit (not heroes) to get the next tier, or conquer a tile
  next to its province.
- **Protection:** a unit or town protects the tiles beside it that belong to
  the same owner. A tile can be taken only by a unit stronger than everything
  protecting it. Heroes can take any tile next to their province.
- **Winning:** take every rival town. You lose when you have none. Past 40
  rounds it is a draw.

Prices, upkeep and the round limit are placeholders to tune. Bandits, castles,
rival politics, swamps and the campaign are not in this version yet.

## Layout

- `src/voronoi/`, `src/hex.rs`, `src/mapgen.rs`: the map. Voronoi regions give
  the land and water.
- `src/sim/`: the headless ECS simulation. `tier.rs` the unit tiers,
  `rules.rs` moving, conquering, merging and buying, `economy.rs` income and
  rebellion, `territory.rs` provinces, `ai.rs` the rival, `scenario.rs` the start.
- `src/game/`: the view (Bevy). Rendering and input only.
