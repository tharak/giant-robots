# Dominion Isles

A turn-based game of robots and their pilots on a hex map. Everything about them is rolled: the pilots, the cores and the parts,
twelve zodiac sets of them. You deploy your pool of robots from your mothership, take land whose minerals
keep them running, and put out the rival factions. The fighting and the skills are after Rolemaster.

It runs in the browser with no build step: plain ES modules, and HTML for both
the map (an emoji hex map) and the panels. The Rust prototype is kept at the `rust-prototype`
tag, and the robot tactics game this repo used to be at `robots-v2`.

## Running

```
node --test web/tests/*.test.js          # the rules and the game layer: one behaviour a test, no whole games played
npx http-server web                    # or any static server, then open the page
```

GitHub runs the tests only when `VERSION` changes; every push to main updates the site without them.

`web/index.html` lists every page; the game is `web/game.html`. Opening a page
straight from disk also works in most browsers, but a local server avoids
module-loading restrictions.

Controls: click a unit to pick it up, or press 1 to 9 to deploy a robot of your pool;
either way the unit is held the same way: the borders of the hexes it can go to light up, it
follows the pointer over them, and a click on one moves, conquers or
places it. An arrow shows its path to the hex you are over. A click on another unit of yours picks that one up instead. The hexes your units can take have a mint border at all times. The strip over the map, and the number on each robot, tell who acts when. E ends the
turn, Esc or right click lets go of the held unit (right click undoes when
nothing is held), S (or Skip) plays the rest of the round out within a second, and scroll or +/- zooms. The islands screen links to the sample map (V there too): an island with every
unit, a rival's province and aliens. Click or drag a unit to move it to any free land hex
(its side takes the hex); zoom with the wheel and drag to look round.

On a phone: tap a unit, then a lit hex, or drag the unit there. A drag from anywhere else moves the
map, two fingers zoom it, and so do the + − ⤢ buttons over it (⤢ shows the whole map). A tap on the strip with the
unit's figures opens its whole card.

## Rules

[RULES.md](RULES.md) has them all, and `web/rules.html` shows them on small maps. In short:

- **Rounds:** every robot rolls its initiative, every faction plans at once, then the robots move one at a time by initiative, and strike in the same order: income, upkeep, plan, move, attack, damage.
- **Robots and pilots:** each side has a pool of 12, rolled for the battle, and deploys them at will, up to a cap set by the map's size. The mothership builds a new
  robot, at a high price, for a pilot who lost theirs. There is one kind of
  robot; the pilot, the frame, the core, the body parts and the attachments make the difference
  ([docs/combat-mechanics.md](docs/combat-mechanics.md)).
- **Skills:** everything a robot does is a skill of its pilot, and every part and weapon is a bonus to one: moving, climbing, hiding,
  noticing, striking, foraging and so on.
- **Provinces:** connected hexes of one side. They collect a mineral a hex, and the mothership turns minerals into the energy robots run on. It
  goes 5 hexes, further with relays; a robot whose core is empty is off.
- **Hiding:** there is no fog; a robot that does not strike may hide, and the others may notice it.
- **Wrecks:** a robot put out stays on its hex until a mothership or a repair arm mends it, for energy, or someone takes it. After 5 rounds with no repair it falls apart. So does one that is off.
- **Scavengers** come for robots that no one guards.
- **Parasites** are on some maps, and take over robots and motherships.
- **Regard** between factions is kept, and nothing reads it yet.

## Layout

- `web/index.html`: the list of pages, and the main page.
- `web/hangar.html`: a rolled start of three pilots with a plain weapon each, three frames and twenty parts, to equip and take to battle; with the shop, and pilots who gain levels. Kept in the browser.
- `game.html?campaign`: the hangar's battle. A game like any other (`sim/scenario.js` `fieldGame`), on a small random map with two
  factions, a mothership each, each squad its side's pool. At its end the hangar takes what came of it (`lab/campaign.js` `afterBattle`).
- `web/stat-lab.html`, `web/js/lab/`, `web/js/combat/`: the combat lab: wireframe robots one against one by the game's own rules, to try
  its stats, skills and critical tables (`docs/stat-systems.md`). After changing any of them, `node web/tools/lab-history.mjs "what changed"`
  adds their results to the page's history.
- `web/game.html`, `web/style.css`, `web/js/app.js`: the game page. Screens, input
  and the frame loop.
- `web/js/core/`: hex maths (`hex.js`) and the seeded random numbers (`rng.js`).
- `web/js/ecs/world.js`: the entity component system. Entities are numbers,
  components are plain objects keyed by name, and resources are singletons.
- `web/js/map/`: the map. `voronoi.js` makes the land from relaxed Voronoi
  regions; `mapgen.js` assigns each hex a terrain (below land, land or above land: -1, 0, 1) from a seed.
  Each inland region is a section of the galaxy, open plains or a swamp holed with space, drawn
  at random; asteroid belts (above land, one hex thick) run along the borders between sections,
  with a pass through each belt for every 10 hexes of it, and no belt or hole cuts land off.
  `even-starts.js` gives every faction of a generated map the same start: its mothership and the
  six hexes round it, always land, so every start has the same minerals and income and only the
  terrain is random. `formulas.js` draws 3-player maps from famous formulas (Vogel's sunflower and
  its Fibonacci spirals, the golden spiral, the rose r = cos 3θ, Koch's snowflake, Sierpinski's
  triangle, the Multibrot z⁴ + c), each the same when turned 120°, so the same from every start.
  They are the Formulas section of the islands page. `web/tools/fairness.mjs` plays AI matches
  on random and formula maps and rates how fair their starts are (`web/fairness.html`). With
  `--peace` it runs peaceful races instead: every faction a pacifist (the `Pacifists` resource:
  its units never shoot or step onto another faction's units or land), the race over once all land
  is owned or no one can claim more, and the starts placed by the minerals their land earned.
- `web/js/sim/`: the headless simulation, with no drawing or DOM. `tier.js` the
  kinds of unit, `robots.js` the robot and pilot in each unit (from `web/js/combat/`), `roster.js` the pools, `rules.js` moving and deploying, `combat.js` the attack and damage phases, `orders.js` the round's phases, `initiative.js` who acts first, `economy.js`
  income and upkeep, `energy.js` energy, `salvage.js` who takes a robot that lies still, `scavengers.js`, `zombies.js` the parasites, `territory.js` provinces (tiles only), `treasury.js` the
  minerals units hold,
  `fence.js` the fences units mark, `players.js` which factions people play, `vision.js` who hides and who notices, `ai.js` the rival, `scenario.js` the start, `world.js` commands, undo and replay.
- `web/js/ascii/`: the map. `view.js` works out what each hex shows (terrain,
  owner, units, reach and rings), `render.js` draws it as
  HTML hexes, with its legend. The map is flat, seen from straight above. **Robots and
  motherships** are drawn as wireframes (`combat/wireframe.js`, as on the unit's card and in the
  combat lab): every part outlined, coloured by its condition (green intact, yellow, orange, red,
  dashed grey destroyed), inside a ring of its side's colour. Each part is drawn by its set; the mothership's (`baseWireframe`) is a carrier seen side-on whose twelve parts
  (hull, flight deck, bridge, radar, hangars, engines, thrusters, launchers) stand for a robot's
  twelve, since a base is a robot too. Everything else (towers, asteroids) is a 3D render in `web/assets/sprites/3d/`, made by
  `tools/render_units_3d.py`, its foot a little below the hex's middle; `3d/icons/` holds the
  legend's crops. The board is open neon outlines over a
  starfield (`neonLines` in `render.js`, `colours.js`, `#stage` in `style.css`), and the hovered hex shows a beacon in the player's colour, a pulsing ring on the hex
  (`beaconElement` in `render.js`). Nothing is drawn below land, so
  the space behind shows; above land, outlined in silver, holds a small cluster of asteroids on
  each hex (`3d/terrain/cluster-1` to `4`). Every page shares the look through `web/theme.css`. A province's hexes are tinted the colour of their own neon rim
  (`lineColour`). Fences lie flat on the board (`fenceFloor`): a belt of small hexes (12 across a hex) along
  the border of the hexes a tower or a mothership fences, in its side's colour. Every hex map (the battle,
  the sample and the small maps of `rules.html` and `hex-views.html`) zooms and drags with one
  code (`ascii/zoom.js`): the mouse wheel zooms about the pointer, a drag moves round the map, and
  the small maps have + − ⟲ buttons in their corner. Fingers on a map you play on are told apart (a tap, a
  unit carried, a drag of the map, a pinch) by `game/touch.js`. Below land is filled deep blue (`colours.js` `BELOW_LAND`). A
  unit you pick up, drag or deploy floats under the pointer (`floaterElement`).
  The money of the game is minerals, blue crystals (`colours.js` `MINERAL`). In the code they are still coins (the
  `Coins` component, `coins` fields).
  A faction's base is shown to the player as its mothership; in the code it is still the `base`
  tier with a `Base` component.
- `web/js/game/`: the player's session. `session.js` holds the live game and
  sizes the map, `text.js` writes the panels, `targets.js` works out where units
  can go, `unit-card.js` the card of a robot and its pilot, `pool.js` the Key, `geometry.js` the zoom
  range, `colours.js` the palette.
- `web/js/map/islands.js`: the islands we drew, each as rows of text
  (`~` below land, `.` land, `^` above land, `f` a forest, `n` a nebula, `1` to `3` the homes, 1 yours, `z` `l` `h` a parasite, a climbing one and an infested mothership;
  the top line is the top of the map). `islandMap` reads them and `sim/scenario.js` `islandGame` starts a game on one.
- `web/js/game/preview.js`: the small map pictures of the menu's islands.
- `web/js/game/world-map.js`: the menu as a world map. Each section is a continent on the sea:
  a hex map whose hexes are its islands, joined, with a coast of land hexes. Its shape is grown
  from the section's id.
- `web/js/build.js`: the commit shown in the corner. CI replaces it on deploy.
- `web/tests/`: `node:test` suites for the core, the simulation and the session. Each test checks one behaviour, and its title says which; shared set-up goes in small helpers. Dice are fixed (`loaded` in `tests/robots.js`), so nothing is played or sampled to find out.
- `web/tools/averages.mjs`: writes `docs/pilot-averages.md`, every stat and skill, which ones the game uses, and their
  averages over random pilots and robots at levels 1, 5 and 10. Rerun it after changing how pilots or robots are rolled.
- `web/tools/skill-extremes.mjs`: writes `docs/skill-extremes.md`, every skill rolled by a pilot with every bonus and one
  with none, each in a robot with every bonus and one with none: how far the bonuses carry a skill.
- `web/tools/graph.mjs`: writes `web/graph.html`, the graph of modules, views, components and page elements.

Colours are the Resurrect 64 palette, solid everywhere. A state that needs to
stand out takes the next palette colour rather than a transparent overlay.

The structure of the game (which module, view, component and page element
connects to which) is drawn in `web/graph.html`. It is generated from the source,
so rerun `node web/tools/graph.mjs` after changing the code.

## Deploying

`.github/workflows/pages.yml` stamps `web/js/build.js` with the commit and publishes `web/` to GitHub Pages on every push to
`main`. It runs the tests first only when `VERSION` has changed.
