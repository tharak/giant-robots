# Giant Robots

A hex tactics game about giant robots. A robot is its parts: damage to a
slot changes what the robot can do, and pilots can die.

## Status

Milestone 1 in progress. Done: the Voronoi battlefield, the headless
simulation, the rules below, and an AI-vs-AI balance runner. Not yet done:
the Bevy battle view, robot detail view, loadout screen, and web build.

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
