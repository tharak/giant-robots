# Giant Robots

A hex tactics game about giant robots. A robot is its parts: damage to a
slot changes what the robot can do, and pilots can die.

## Status

Milestone 2: towns, provinces and Konkr-style territory are in. Done: the
Voronoi battlefield, the headless simulation with three factions, a playable
battle view, and a balance runner. Balance is not tuned yet: AI-vs-AI games
still mostly end in a draw at the round limit (see `cargo run --bin sim`).

## Running

```
cargo test --lib                       # rules, map and determinism tests
cargo run --release --bin sim -- 300   # 300 AI-vs-AI skirmishes
```

## Layout

- `src/voronoi/` ported from `space-game`: seeded sites, Lloyd relaxation,
  Delaunay cells, biome islands. Pure functions.
- `src/hex.rs`: axial hex math, line, range, path and cost-field search.
- `src/mapgen.rs`: turns the Voronoi regions into hex tiles with terrain.
- `src/sim/`: the headless ECS simulation (Bevy ECS, no rendering).
  - `parts.rs`: chassis, gear catalog, loadouts and the point budget.
  - `combat.rs`: derived abilities, shots, damage, knockdown and ejection.
  - `pilot.rs`: fighting styles and pilot survival.
  - `ai.rs`: opponent logic that follows each pilot's style.
  - `mod.rs`: commands, turns, outcome and `play_out`.

Each robot, pilot and tile is one entity that carries all of its own state,
so it can be spawned and tested alone in a bare `World`.

## Rules as built

### Territory and the economy (from Konkr)

- Three factions (you and two rivals) and bandits. Each faction starts with a
  home region, a town holding 20 coins, and two robots.
- A **province** is connected tiles of one owner that hold a town. Tiles cut
  off from every town go neutral.
- At the start of a faction's turn each province earns a coin per tile, pays
  its robots' upkeep and its castles', and keeps the rest in its towns. Robots
  that can't be paid turn into bandits, for good.
- Buy a robot at a town (click the town, then 1, 2 or 3). Raise a castle on a
  robot's tile with C. Robots standing beside their town repair each turn.
- A robot can move freely over its own tiles. It takes other ground only as the
  last step, and only from beside its own province, and only if its strength
  beats every hostile unit and building on and beside that tile.
- Strength runs 0 to 4: the preset sets it (Scout 1, Assault 2, Artillery 3),
  a nearly undamaged robot adds 1, a damaged torso or a knocked-down robot
  takes 1 away. Towns defend 1 and castles 2.
- Bandits wander after each round, loot the owned tile they stop on, and take
  the coins to the nearest camp. A camp with 3 coins spawns a bandit.
- Rivals hold grudges after captures and gang up on the biggest faction.
- You win by taking every rival town, and lose by losing all of yours.

### Tactical combat

- Every robot starts from the same chassis. Gear is bought with points
  (budget 30 for the presets) and mounted in the first free slot it fits.
- Weight beyond 8 costs one move point per 6 extra.
- Each slot has structure. At or below half it is *damaged*; at zero it is
  *destroyed*. Overkill spills into the torso.
- **Legs:** a damaged leg halves its move bonus. Losing a leg knocks the
  robot down. One leg left: it can stand back up (2 AP). Both legs gone:
  it stays down.
- **Arms:** a damaged arm loses accuracy. A destroyed arm loses its weapon.
- **Head:** a damaged head sees less. A destroyed head leaves the robot
  blind, because the cameras are gone. Opening the cockpit (1 AP) gives it
  the pilot's own sight, 2 hexes.
- **Cockpit:** while the hatch is open, hits to the head or torso also wound
  the pilot.
- **Torso:** a damaged torso costs 1 AP. A destroyed torso wrecks the robot
  and rolls for the pilot's ejection, which depends on nerve.
- **Pilots** have a style (Aggressor, Sniper, Skirmisher, Guardian) that
  changes accuracy and evasion. They die at zero health.
