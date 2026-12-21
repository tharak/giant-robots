# Dominion Isles

A hex territory game in the style of Konkr. Take every rival base. Each
province earns a mineral per tile and pays for its units; units that can't be
paid rebel.

It runs in the browser with no build step: plain ES modules, and HTML for both
the map (an emoji hex map) and the panels. The Rust prototype is kept at the `rust-prototype`
tag, and the robot tactics game this repo used to be at `robots-v2`.

## Running

```
node --test web/tests/                 # the rules and the game layer
SKIP_AI_GAMES=1 node --test web/tests/ # the same without the whole AI games, as the deployment runs them
npx http-server web                    # or any static server, then open the page
```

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
(its side takes the hex), and with a unit picked, A, D and S raise its ranged attack, armor and
shield range, to see its guns and shield change; zoom with the wheel and drag to look round.

## Rules in this version

- **Provinces:** connected tiles of one owner. Every unit holds minerals, and a
  province pools the minerals of its side's units in it. A province with none of
  its side's units is cut off: no one collects its minerals.
- **Income:** at the start of a faction's turn each of its hexes makes a mineral.
  Each unit collects the minerals on the hexes it defends (its defence range: its
  hex and the six beside it), the nearest unit first. Then the province pays the
  upkeep of its units. If it can't pay, every unit in it rebels. Minerals no unit
  collected are gone after the upkeep (a rebel steals the one under it), so no
  hex holds minerals while units move.
- **Rebels:** a unit in a province that can't pay its upkeep turns rebel: every rebel has 1 attack and 0 defence. A tower becomes a rebel base instead. No one collects the mineral of a tile with a rebel on it: after the owner's upkeep
  the rebel steals it, into the nearest rebel base, or, if there is none, pay for one
  on a free hex beside it (the rebel base is a unit, so no rebel can stand on it). Each round each rebel moves to a random empty hex next to it that isn't
  fenced. A unit that fences (the tower and the base) fences every hex it defends,
  its defence range, that its owner holds; a rebel base fences only its own hex (range 0). A fence
  keeps out only other owners, so rebels are never trapped by a rebel base. A
  rebel base with more than 2 minerals creates one rebel on a free hex beside it, at most
  once per round.
- **Towers:** a building that can't move (key 5, costs 20, upkeep 2, 0 attack, 2 defence at range 1). It
  defends the tile it stands on and the tiles beside it, and never moves or upgrades.
- **Mobile:** a phone gets its own UI, held upright (`web/mobile.css`, `game/ui-mode.js`): a top
  bar with the menu (☰), the round and your minerals; the map in between, dragged with a finger
  (from anywhere, your own units too: a tap picks one up) and pinched to zoom, starting framed on your mothership; and a bottom bar with Buy (the Key
  slides up), Undo, Let go and End turn (Skip while the round plays out). A unit you tap brings
  up a small sheet with its name, rank and perks (and Choose a perk when it has one), so the map
  stays in sight; the stats and the unit's card along the bottom are the desktop's; the ☰ menu holds Replay, Restart,
  Islands, the shields, the log and the help. The islands page's UI button picks Auto (a touch
  screen or a narrow window gets the mobile UI), Mobile or Desktop, kept in this browser.
- **Your pool:** each game is one battle: units are not kept between games (a campaign mode
  will bring that later; the rosters this browser kept earlier are deleted). Units are not
  bought: each faction starts with its mothership alone, holding the minerals of its first three
  villagers, and a pool of 12 recruits, 1/1s each with a name and one random perk
  (`web/js/sim/roster.js` `armyPool`). The Key lists your pool: press 1 to 9 or click a row to
  deploy that recruit for its price, as buying was. The economy is the same; once the 12 are out
  there are no more. Every AI deploys from a pool of its own. The tutorial still buys units.
- **Lost communication:** a unit standing on land its side doesn't hold (not a contested hex)
  no longer rebels: it stays yours and fights, but can't be moved until you take its hex back or
  join your land to it. The Relay perk keeps communication.
- **Ranks:** a unit earns experience: 1 for each round it fights (shoots or is shot at), 1 more
  if it lived through fire, and for each kill the victim's might (half for a rebel or zombie).
  Ranks: Recruit, Private (3), Corporal (8), Sergeant (15), Lieutenant (25), Captain (40), shown
  as gold chevrons. Each rank offers three perks: a pop-up shows the unit's card and the three to
  pick from (an order, free); Later puts it off to the next round, and the side panel's Choose a
  perk brings it back. A unit you select or hold shows its card along the bottom of the map:
  stats, rank and experience, record, kills by type and perks (and the perks to pick from).
  A rank adds 1 upkeep and 10 to the regard its death costs. A unit keeps its rank and perks
  when upgraded and when it rebels. Its record also counts its kills by unit type, for bonuses
  to come.
- **Perks:** each breaks one rule: Swift (walks a hex further), Blink (free jump), Jetpack
  (below and above land), Retreat (stopped short, steps back), Scout (sees round its ordered hex
  while planning), Spotter (what it sees while moving shows at once), Charge (walks through a
  unit it would kill), Guard (trades places with an ally),
  Double shot (twice when it held still), Marksman (strongest enemy it can kill), Artillery (an
  ally's sight is enough), Run and gun (shoots first even after moving), Sneak attack (its shots
  land first), Last stand and Evasive (cheat death once a game), Armored (ignores the smallest
  shot), Bulwark (shields add to its defence), Guardian (shield a hex further), Salvager (minerals
  of every kill it helped), Ambush (+1 attack when it held still), Eagle eye (+1 vision), Sensor
  array (sees over high ground), Cloak (seen only from beside it), Banner (takes contested hexes),
  Occupier (contested hex still pays), Collector (collects a hex further), Prospector (+1 mineral
  on its hex), Frugal (half upkeep), Loyal (never rebels unpaid), Relay (can still be moved when cut off),
  Warden (fences), Immunity to an attack type, Discreet (kills cost no regard).
- **Rounds:** income, upkeep, plan (everyone at once), move, attack, damage. In the move
  phase the orders play out a step at a time; then every unit strikes once: in melee an enemy
  on its own hex, else it shoots the nearest enemy from 1 hex away to its range, in sight,
  preferring one already struck: the units that held still first, then the others in the order
  they moved; then the strikes land: each does its attack less the target's armor (or its side's
  shield) off the target's HP (nothing when the armor is as great), and a unit at 0 HP dies.
- **Stats and points:** a robot has seven stats, melee, ranged, range, armor, HP, move and
  vision, each starting at 2 (14 points). In the side panel − takes a point off a stat (kept
  free) and + places a free point (using one move this round); minerals buy more free points,
  and each rank-up gives one. A robot's worth follows its points: 14 cost 10 minerals, and every
  4 more double the price and triple the upkeep. Units are no longer upgraded to the next tier.
- **Acting:** each unit moves once a round, with 2 moves: a jump anywhere in its province (a
  hyperjump) costs 1, each hex walked 1, onto any hex: there is no protection. It stops on the
  first unit of another side it meets. Its path shows on the map; your units pass through one
  another (only the hex a unit ends on must be free of yours), so no move is ever held back. Every hex a unit walks through becomes its side's. Click a unit to see its upgrade to the next tier and its price (a second unit of its tier, as merging cost; not heroes). A
  faction alone on a hex it reached takes it.
- **Zombies:** a side of their own, as in Konkr. Each round every zombie steps
  toward the nearest base, turning a unit it reaches into a zombie and a base into
  a haunted base, which raises more. They can't cross fences (a ladder zombie
  can, once), and never enter a tower, the unique hero, the dread knight or a
  haunted base. Units shoot zombies and rebels in range like any enemy.
- **Shadows:** there is no fog of war; above-land terrain casts a shadow on the hexes beside it,
  and a unit standing in shadow is hidden from a faction unless it holds the hex, or one of its
  units can move there or sees it (its vision stat, blocked by higher ground). Sight is worked
  out after the damage phase, once a round. The AI plans on the same view. Random maps are
  32 x 22 hexes, so battles run 60 or 70 rounds and units rank up.
- **Winning:** no rival has a unit left. You lose when you have none. Past 100
  rounds it is a draw. A unit that destroys another takes its minerals.
- **Undo and replay:** every command by every faction is recorded. Right click takes
  back the planned order on the hex (and the later ones it makes impossible), or your
  last action, ending a turn included, rebuilding the game from the
  seed. Replay plays back the rivals' last turn from the state where you ended
  yours.
- **Regard:** each faction starts at 100 for every other. When one faction
  takes a faction's tile, the victim's regard for the attacker drops by 1 mineral
  plus its base's treasury; killing its unit drops it by the unit's price. Every
  other faction's regard for the attacker rises by half that, rounded up, up to
  100. Regard never goes below 0. Rebels hold no regard.

Prices, upkeep and the round limit are placeholders to tune. Towers, rival
politics, swamps and the campaign are not in this version yet.

## Layout

- `web/index.html`: the list of pages, and the main page.
- `web/hangar.html`: a rolled start of three pilots with a plain weapon each, three frames and twenty parts, to equip and take to battle; with the shop, and pilots who gain levels. Kept in the browser.
- `web/battle.html`: the hangar's squad against another, three against three on a piece of a random map (`docs/combat-mechanics.md`).
- `web/stat-lab.html`, `web/js/lab/`: the combat lab, Rolemaster's stats, skills and critical tables tried on wireframe robots one against one, beside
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
  unit tiers, `rules.js` moving, buying and upgrading, `combat.js` the attack and damage phases, `orders.js` the round's phases, `economy.js`
  income and rebellion, `territory.js` provinces (tiles only), `treasury.js` the
  minerals units hold, `cost.js` a unit's price and upkeep from its stats,
  `fence.js` the fences units mark, `players.js` which factions people play, `orders.js` the round (every faction plans, then the orders play out together), `vision.js` sight and the shadows, `ai.js` the rival, `scenario.js` the start, `world.js` commands, undo and replay.
- `web/js/ascii/`: the map. `view.js` works out what each hex shows (terrain,
  owner, units, stacks, base labels, reach and rings), `render.js` draws it as
  HTML hexes, with its legend. The view is isometric: the board is tilted (`TILT`), land
  tiles are raised with a darker side, and units and bases stand upright on their
  tile, back rows first, anchored by their foot. The units are 3D renders in
  `web/assets/sprites/3d/`, made by `tools/render_units_3d.py` (numpy ray marching of simple
  shapes, lit from the board's angle). All share one frame (1.4 hexes wide, the foot 64 px up
  from the bottom of 320), so they keep their sizes; `3d/icons/` holds the legend's crops.
  **Robots:** the villager, pikeman, knight, hero and unique hero are giant robots, cut from
  `web/assets/sources/robots.png` by `tools/cut_robots.py` into `3d/robots/<tier>-l|-r` (facing
  left or right, the way they last moved, `view.js` `shipSprite`); their blue glow is grey with a
  paint mask, so it takes the faction's colour. The rest that move (the rebels' and dread knights) are space warships
  flying level, all built by one `warship()` in one design language (light grey armour, a wedge
  prow, a stepped bridge, twin-barrelled turrets, an engine block, and hangar sponsons on the
  bigger tiers), the mothership the largest of them, with a flight deck; they are rendered in 12
  headings (`3d/ships/<name>-g<guns>-<k>`, k × 30° from east towards north); each faces the way it last
  moved, its deck plates, bridge and fins painted its faction's colour (a mask, `<ship>-paint.png`, multiplied in): its `Heading`, the vector from the hex it started on to the hex it ended on
  (`headingBetween`, set by `placeUnit` and by a move). The board is open neon outlines over a
  starfield (`neonLines` in `render.js`, `colours.js`, `#stage` in `style.css`), and the hovered hex shows a beacon in the player's colour, a ring on the hex and a
  beam standing up from it (`beaconElement` in `render.js`). Nothing is drawn below land, so
  the space behind shows; above land, outlined in silver, holds a small cluster of asteroids on
  each hex (`3d/terrain/cluster-1` to `4`). Every page shares the look through `web/theme.css`. A province's hexes are tinted the colour of their own neon rim
  (`lineColour`). Defence shows as shield belts (`beltLayers`): walls of small hexagons standing
  up from the board, one belt for each point of defence, the back walls under the pieces and the
  front ones over them. Every unit of a faction has a shield round the hexes it defends,
  whole: its side's own hexes within its defence range; rebels have none. One code draws them
  all (`ascii/shields.js`, traced by marching squares): each unit's shield is belts with rounded
  corners round all the hexes it covers, one for each point of defence: the first just inside
  their rim, each next one a ring further in. A weaker shield merges with the stronger ones
  it meets, its rings going round them too, and each stronger one has its own rings closed round
  its hexes, inside; as strong ones that meet share their rings. Or flat on the board (B in the
  game switches; `shieldFloor`), on a honeycomb of small hexes (12 across a hex): a shield's belt is the small
  hexes along the border of the hexes it guards, a row of them for each point of the shield. Every hex map (the battle,
  the sample and the small maps of `rules.html` and `hex-views.html`) zooms and drags with one
  code (`ascii/zoom.js`): the mouse wheel zooms about the pointer, a drag moves round the map, and
  the small maps have + − ⟲ buttons in their corner. The shields that stop a move or a
  buy blink (`session.js` `blinkGuards`). A ship carries one gun turret for each point of its
  attack, rendered with as many as it has (`3d/ships/<name>-g<n>-<k>`, `view.js` `shipSprite`); the
  rebels' ship and the aliens (the zombies) have an eye for each point of attack instead, and are
  bigger by a sixth for each point of defence. Below land is filled deep blue (`colours.js` `BELOW_LAND`). A
  unit you pick up, drag or buy floats under the pointer (`floaterElement`).
  The money of the game is minerals, blue crystals (`colours.js` `MINERAL`; the price and upkeep
  icon is a crystal), shown as 🔷 where they lie loose. In the code they are still coins (the
  `Coins` component, `coins` fields), as are Konkr's chests (`3d/chest`, a big mineral cluster breaking out of an asteroid),
  presents (`3d/present`, a small one) and gold mines (`3d/terrain/mineral-mine`).
  A faction's base is shown to the player as its mothership, an aircraft carrier (`3d/mothership`, painted its side's
  colour through `3d/mothership-paint` like the ships); in the code it is still the `base` tier
  with a `Base` component.
- `web/js/game/`: the player's session. `session.js` holds the live game and
  sizes the map, `text.js` writes the panels, `targets.js` works out where units
  can go, `upgrade.js` the panel that buys stats for a unit, `geometry.js` the zoom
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
- `web/tools/graph.mjs`: writes `web/graph.html`, the graph of modules, views, components and page elements.

Colours are the Resurrect 64 palette, solid everywhere. A state that needs to
stand out takes the next palette colour rather than a transparent overlay.

Units are drawn as rows of icons: swords for attack, then shields for defence, one icon
for each point, with a space above, between and below the rows. A tower is a square with its
rows inside. An empty tile that a unit defends shows that unit's shields.

The structure of the game (which module, view, component and page element
connects to which) is drawn in `web/graph.html`. It is generated from the source,
so rerun `node web/tools/graph.mjs` after changing the code.

## Deploying

`.github/workflows/pages.yml` runs the tests, stamps `web/js/build.js` with the
commit and publishes `web/` to GitHub Pages on pushes to `main`.
