# Dominion Isles

A hex territory game in the style of Konkr. Take every rival base. Each
province earns a mineral per tile and pays for its units; units it can't
supply live on their own supplies, then cannot attack.

It runs in the browser with no build step: plain ES modules, and HTML for both
the map (an emoji hex map) and the panels. The Rust prototype is kept at the `rust-prototype`
tag, and the robot tactics game this repo used to be at `robots-v2`.

## Running

```
node --test web/tests/                 # the rules and the game layer; the whole AI games are skipped for now
RUN_AI_GAMES=1 node --test web/tests/  # with them: each must take no longer than an average map game
npx http-server web                    # or any static server, then open the page
```

GitHub runs the tests only when `VERSION` changes; every push to main updates the site without them.

`web/index.html` lists every page; the game is `web/game.html`. Opening a page
straight from disk also works in most browsers, but a local server avoids
module-loading restrictions.

Controls: click a unit to pick it up, or press 1 to 9 to deploy a recruit of your pool (in the
tutorial, 1 to 5 buys a unit or tower);
either way the unit is held the same way: the hexes it can go to are ringed, it
follows the pointer over them, and a click on one moves, conquers or
places it. The hexes your units can take are outlined at all times. E ends the
turn, Esc or right click lets go of the held unit (right click undoes when
nothing is held), S (or Skip) plays the rest of the round out within a second, and scroll or +/- zooms. The islands screen links to the sample map (V there too): an island with every
unit, a rival's province, rebels and aliens. Click or drag a unit to move it to any free land hex
(its side takes the hex); zoom with the wheel and drag to look round.

## Rules in this version

- **Provinces:** connected tiles of one owner. Every unit holds minerals, and a
  province pools the minerals of its side's units in it. A province with none of
  its side's units is cut off: no one collects its minerals.
- **Income:** at the start of a faction's turn each of its hexes makes a mineral.
  Each unit collects the minerals on the hexes of its zone (its hex and the six beside it, further
  for a pilot good at Foraging), the nearest unit first. Then the province pays the
  upkeep of its units, nearest the mothership first, each the minerals left still cover. The rest
  need supply: they live on their supplies (1 round, and 1 more a step of Survival), then are out of supply and cannot attack until paid. Minerals no unit
  collected are gone after the upkeep (a rebel steals the one under it), so no
  hex holds minerals while units move.
- **Rebels:** on the map from the start; no faction's unit turns rebel. A rebel never strikes. No one collects the mineral of a tile with a rebel on it: after the owner's upkeep
  the rebel steals it, into the nearest rebel base, or, if there is none, pay for one
  on a free hex beside it (the rebel base is a unit, so no rebel can stand on it). Each round each rebel moves to a random empty hex next to it that isn't
  fenced. A unit that fences (the tower and the base) fences every hex of its zone that its
  owner holds; a rebel base fences only its own hex (range 0). A fence
  keeps out only other owners, so rebels are never trapped by a rebel base. A
  rebel base with more than 2 minerals creates one rebel on a free hex beside it, at most
  once per round.
- **Towers:** a building that can't move (key 5, costs 20, upkeep 2): a heavy hull of 100 with a
  cannon (OB 60, range 4). It fences the tile it stands on and the tiles beside it.
- **Mobile:** a phone gets its own UI, held upright (`web/mobile.css`, `game/ui-mode.js`): a top
  bar with the menu (☰), the round and your minerals; the map in between, dragged with a finger
  (from anywhere, your own units too: a tap picks one up) and pinched to zoom, starting framed on your mothership; and a bottom bar with Buy (the Key
  slides up), Undo, Let go and End turn (Skip while the round plays out). A unit you tap brings
  up a small sheet with its card (the robot's wireframe, its pilot, OB, DB, hull and what ails
  it), so the map stays in sight; the ☰ menu holds Replay, Restart, Islands, the fences, the log
  and the help. The islands page's UI button picks Auto (a touch
  screen or a narrow window gets the mobile UI), Mobile or Desktop, kept in this browser.
- **Robots and pilots:** every unit that moves is a robot with a pilot in it, and every fight
  is the combat lab's, after Rolemaster (`web/js/combat/`, `docs/combat-mechanics.md`). A robot
  is a frame (Vector, Cinder, Bastion, Atlas, Lancer, Titan) with an armour, a weapon and parts
  that give bonuses; its pilot has ten stats, skills and a level, all rolled at random: nothing is
  bought or chosen. On the map the pilot's skills give its moves (Distance Running), sight
  (Observation, and the sensor when it hears it: Alertness), hiding (Hiding) and finding
  those who hide (Locate Hidden), climbing or scaling above land, gliding or leaping over below land,
  sprinting on land and swimming through nebulae, its zone (Foraging) and keeping orders when cut off
  (Signaling); its broken parts take from them. Chain and Plate lighten its armour. A frame needs a
  core, which adds its bonus to every skill of one category; body parts, each of one of twelve zodiac sets, and attachments (weapons, sensors, propulsors
  and so on: light on the head, medium on arms, waist and legs, heavy on the back) only add bonuses to skills. A
  robot's price is 8 minerals, 4 a pilot's level past the first and a fifth of its parts' worth;
  its upkeep 1 and the pilot's level.
- **Your pool:** each game is one battle. Units are not bought: each faction starts with its
  mothership alone, holding the minerals of its first three units, and a pool of 12 robots, each
  with its own pilot (`web/js/sim/roster.js` `armyPool`). The Key lists your pool, each with its
  weapon, level, OB, DB, price and upkeep: press 1 to 9 or click a row to deploy it. A robot put
  out is lost, but its pilot ejects and comes back to the pool hurt, and can be deployed again in
  a new robot of the same build once fit (the Key shows the rounds it needs); only a reactor's
  blast can kill a pilot. Every AI deploys from a pool of its own. The tutorial still buys units.
- **Lost communication:** a unit standing on land its side doesn't hold (not a contested hex)
  no longer rebels: it stays yours and fights, but can't be moved until you take its hex back or
  join your land to it. A pilot good at Signaling keeps communication.
- **Experience:** a pilot learns from the hits and criticals it gives and takes and the robots it
  puts out, and goes up a level by itself, rolling its stats again (more often those it favours).
  The map shows its level, whether it is stunned (💫), leaking (💧), its reactor breached (🔥) or
  its pilot hurt (🩸), and the hull it has left as a bar. A robot you select or hold shows its
  card along the bottom of the map.
- **Rounds:** income, upkeep, plan (everyone at once), move, attack, damage. In the move
  phase the orders play out a step at a time; then every armed robot and tower takes aim at an
  enemy in reach (a blade reaches its own hex and the six beside; a rifle 5 hexes and a cannon 4,
  in sight); then they strike one at a time in initiative order: an open-ended d100 plus the
  attacker's OB less the target's DB and parry, read off the attack table of its armour, for hits
  and criticals that break parts, stun, leak, hurt the pilot or breach the reactor. Damage stays;
  a robot beside its mothership that did not fight is repaired at the round's end, and its pilot
  heals.
- **Acting:** each unit moves once a round, with the moves its pilot and legs give it: a jump
  anywhere in its province (a hyperjump) costs 1, each hex walked 1, onto any hex: there is no
  protection. It stops on the first unit of another side it meets. Its path shows on the map;
  your units pass through one another (only the hex a unit ends on must be free of yours), so no
  move is ever held back. Every hex a unit walks through becomes its side's. A faction alone on a
  hex it reached takes it.
- **Alien parasites:** a side of their own, played as Konkr's zombies. Each round every parasite steps
  toward the nearest base and takes over a robot it reaches, robot and pilot: the pilot may die in
  the assimilation (the robot then fights with nothing of it) or live and fight for the parasites.
  The robot becomes a host, which walks as a parasite and fights as a robot. A base it reaches becomes
  an infested mothership, which spawns more. They can't cross fences (a climbing parasite can, once),
  and never enter a tower, the unique hero, the dread knight or an infested mothership. Robots strike
  parasites, hosts and rebels in reach like any enemy. Parasites are drawn as a wireframe in a green
  ring; hosts as their robot in one.
- **Stealth:** there is no fog of war and no shadow. Each round a robot that did not strike rolls
  to hide (d100 + Hiding past 100, +20 beside the asteroids); a hidden robot is found only from the
  next hex, or further with Locate Hidden, and strikes from hiding with +20. Sight is worked out
  after the damage phase, once a round. The AI plans
  on the same view. Random maps are 32 x 22 hexes.
- **Winning:** no rival has a unit left. You lose when you have none. Past 100
  rounds it is a draw. A unit that puts out another takes its minerals.
- **Undo and replay:** every command by every faction is recorded. Right click takes
  back the planned order on the hex (and the later ones it makes impossible), or your
  last action, ending a turn included, rebuilding the game from the
  seed. Replay plays back the rivals' last turn from the state where you ended
  yours.
- **Regard:** each faction starts at 100 for every other. When one faction
  takes a faction's tile, the victim's regard for the attacker drops by 1 mineral
  plus its base's treasury; putting out its unit drops it by the robot's price. Every
  other faction's regard for the attacker rises by half that, rounded up, up to
  100. Regard never goes below 0. Rebels hold no regard.

Prices, upkeep and the round limit are placeholders to tune. Towers, rival
politics, swamps and the campaign are not in this version yet.

## Layout

- `web/index.html`: the list of pages, and the main page.
- `web/hangar.html`: a rolled start of three pilots with a plain weapon each, three frames and twenty parts, to equip and take to battle; with the shop, and pilots who gain levels. Kept in the browser.
- `game.html?campaign`: the hangar's battle. A game like any other (`sim/scenario.js` `fieldGame`), on a small random map with two
  factions, a mothership each, each squad its side's pool. At its end the hangar takes what came of it (`lab/campaign.js` `afterBattle`).
- `web/stat-lab.html`, `web/js/lab/`, `web/js/combat/`: the combat lab, Rolemaster's stats, skills and critical tables tried on wireframe robots one against one, beside
  the game's own rules (`docs/stat-systems.md`). After changing any of them, `node web/tools/lab-history.mjs "what changed"`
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
  unit tiers, `robots.js` the robot and pilot in each unit (from `web/js/combat/`), `roster.js` the pools, `rules.js` moving and buying, `combat.js` the attack and damage phases, `orders.js` the round's phases, `economy.js`
  income and rebellion, `territory.js` provinces (tiles only), `treasury.js` the
  minerals units hold,
  `fence.js` the fences units mark, `players.js` which factions people play, `orders.js` the round (every faction plans, then the orders play out together), `vision.js` sight and the shadows, `ai.js` the rival, `scenario.js` the start, `world.js` commands, undo and replay.
- `web/js/ascii/`: the map. `view.js` works out what each hex shows (terrain,
  owner, units, stacks, base labels, reach and rings), `render.js` draws it as
  HTML hexes, with its legend. The map is flat, seen from straight above. **Robots and
  motherships** are drawn as wireframes (`combat/wireframe.js`, as on the unit's card and in the
  combat lab): every part outlined, coloured by its condition (green intact, yellow, orange, red,
  dashed grey destroyed), inside a ring of its side's colour (grey for a rebel). Each frame has its
  own wireframe; the mothership's (`baseWireframe`) is a carrier seen side-on whose twelve parts
  (hull, flight deck, bridge, radar, hangars, engines, thrusters, launchers) stand for a robot's
  twelve, since a base is a robot too. Everything else (towers, rebel bases, mineral
  clusters, asteroids) is a 3D render in `web/assets/sprites/3d/`, made by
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
  the small maps have + − ⟲ buttons in their corner. Below land is filled deep blue (`colours.js` `BELOW_LAND`). A
  unit you pick up, drag or buy floats under the pointer (`floaterElement`).
  The money of the game is minerals, blue crystals (`colours.js` `MINERAL`; the price and upkeep
  icon is a crystal), shown as 🔷 where they lie loose. In the code they are still coins (the
  `Coins` component, `coins` fields), as are Konkr's chests (`3d/chest`, a big mineral cluster breaking out of an asteroid),
  presents (`3d/present`, a small one) and gold mines (`3d/terrain/mineral-mine`).
  A faction's base is shown to the player as its mothership; in the code it is still the `base`
  tier with a `Base` component.
- `web/js/game/`: the player's session. `session.js` holds the live game and
  sizes the map, `text.js` writes the panels, `targets.js` works out where units
  can go, `unit-card.js` the card of a robot and its pilot, `buy.js` the Key, `geometry.js` the zoom
  range, `colours.js` the palette.
- `web/js/game/tutorial.js`: the tutorial (no longer offered on the game's menu). Ten short
  lessons, each a small map played with the game's controls: one rule explained in the side
  panel, a goal, and the next lesson once the goal is reached (N). Lesson maps are drawn as two
  layers of text, land and units. `tests/tutorial.test.js` solves every lesson with real
  commands, so each one can be finished.
- `web/js/map/islands.js`: the islands the game's menu offers, each drawn as rows of text
  (`~` below land, `.` land, `^` above land, `1` to `6` home regions (`1` yours; our islands use three), `r` `R` rebels, `z` `l` `h` zombies;
  the top line is the top of the map). `islandMap` reads them, `mapRows` writes any map back as
  text, `islandProblems` says why a map can't be played. `sim/scenario.js` `islandGame` starts a
  game on one.
- Making maps: use Konkr's map editor. "Import a Konkr map" on the game's menu takes the map
  text Konkr copies (or a file holding it); the map is kept in the browser
  (`js/game/custom-map.js`) and shows on the island menu.
- `web/js/game/konkr-map.js`: maps in Konkr's save format (`konkrmap.v7.` and the game state as
  JSON, gzip or LZUTF8), both ways. `konkrTextToIsland` reads a Konkr map into this game's rows;
  `islandToKonkrText` writes one of ours as the game it starts (bases, villagers and minerals
  included) for Konkr. Konkr forests are above land here. Each Konkr town of a
  faction becomes one of its bases, on the same hex (the island's `bases`, as [row, column] of
  its rows), and the island starts as Konkr's does: each home's villagers, pikemen, knights,
  heroes and castles (towers) where Konkr has them (`units`), and each mothership and rebel base
  holding Konkr's coins on its town, camp or haunted town (`coins`) as minerals. Chests and
  presents become big and small mineral clusters; they, bunnies, spawners and refuges come in
  as nature's things (`things`), and swamps, gold mines (our mineral mines), town
  ruins and towns of no one as hex features (`features`: nebula, mine, derelict); see RULES.md.
  Konkr's coins on bare ground or a mine lie loose as minerals (`loot`); undead factions (`undead`) are
  necromancers whose motherships keep Konkr's `mana` and summon dread knights. The first turn starts as the save does, with
  no income or upkeep run first. Islands of our own start each home with two villagers and 20
  minerals.
- `web/js/map/konkr-islands.js`: Konkr's maps as islands of this game: its built-in levels, one
  menu section per expedition (Tutorial, Old World, Dead Islands, Islands of Pain, Unstable
  Vortex, Mapmaker's Archipelago, the last with each map's author), then its test maps. Each has
  `source: 'konkr'` and the `section` it goes in; `KONKR_SECTIONS` lists the sections. Generated
  by `node web/tools/konkr-islands.mjs [a Konkr release's assets folder]` from `content.json`
  and `test-maps.json`. It skips the maps that can't be played here: you need a home, and at
  least one rival needs one.
- `web/js/game/preview.js`: the small map pictures of the menu's islands.
- `web/js/game/world-map.js`: the menu as a world map. Each section is a continent on the sea:
  a hex map whose hexes are its islands, joined, with a coast of land hexes. Its shape is grown
  from the section's id.
  It imports only `sim/`, `core/` and `map/`, to check that the rules stand apart from the page.
- `web/js/build.js`: the commit shown in the corner. CI replaces it on deploy.
- `web/tests/`: `node:test` suites for the core, the simulation and the session.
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

`.github/workflows/pages.yml` runs the tests, stamps `web/js/build.js` with the
commit and publishes `web/` to GitHub Pages on pushes to `main`.
