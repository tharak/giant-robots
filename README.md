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

Controls: the units take their turns one at a time. When one of yours has its turn it is picked up by itself: the borders of the hexes it can
go to light up, an arrow shows its path to the hex you are over, and a click on one sends it there at once. An enemy it can strike has a white border: click it to strike.
In your mothership's turn, at the start of each round, click a robot of your pool, or press 1 to 9, then a lit hex beside the mothership to send it out.
The card of the unit whose turn it is is on top of the side panel; point at any other unit, or click one of yours, to see its card too. The hex of the unit whose turn it is is lit yellow, whatever its side; the strip over the map, and the number on each unit, tell who acts when. E ends the
unit's turn, Esc or right click lets go, S (or Skip) plays everything until the turn of your next unit at once, scroll or +/- zooms, a drag moves the map, and R or a drag with the right button turns it. The islands screen links to the sample map (V there too): an island with every
unit, a rival's province and aliens. Click or drag a unit to move it to any free land hex
(its side takes the hex); zoom with the wheel and drag to look round.

On a phone: tap a lit hex, or drag the unit whose turn it is there, and tap an enemy to strike it. A drag from anywhere else moves the
map, two fingers zoom it, and so do the + − ⤢ buttons over it (⤢ shows the whole map). Two fingers going round each other turn it, and so does ↻. The strip under the map has the figures of the unit whose
turn it is, or of the one you tapped: a tap on it opens its whole card.

## Play with friends

On the islands page, one player presses **Play with friends**, then **Host a game**, and sends the others the link (or its four
letters). They need nothing but the link. The host picks the map and starts; the computer plays the empty seats. The game waits
for the one whose unit has its turn. Friends can join and leave during the game: someone who comes takes over
a faction of the computer's, and the computer plays on for someone who leaves.

The game runs in the host's browser and the others connect straight to it, so there is no server to install or pay for. So:

- The host keeps the page open. When it closes, the game ends for everyone.
- A friend whose connection breaks, or who loads the page again, gets their seat back. The others wait 45 seconds for them, then
  the computer plays on until they return.
- Some mobile and office networks block direct connections. Then try another network, or let someone else host.
- The players' browsers learn each other's IP addresses, and each holds the whole game, what is hidden too: play with people you know.

[PeerJS](https://peerjs.com)'s free public server introduces the browsers to each other. No game data goes through it. To use one of your own,
set `MEETING_POINT` in `web/js/net/config.js`. **Check playing with friends** on the Actions page (`tools/check-live.mjs`) has two browsers host, join and play
a round on the published game.

## Rules

[RULES.md](RULES.md) has them all, and `web/rules.html` shows them on small maps. In short:

- **Rounds:** income, upkeep, then every robot rolls its initiative and the units take their turns one at a time, the highest first, whatever their side: walk, then strike, at once. The motherships go first, and send robots out.
- **Robots and pilots:** each side starts with 3 pilots, 3 frames and 20 parts by chance, shared out among them, dealt anew for every game. It deploys robots at will, as many as it has the minerals to power, about five, and for each one a new one by chance takes its place. The mothership builds a new
  robot, at a high price, for a pilot who lost theirs. There is one kind of
  robot; the pilot, the frame, the core, the body parts and the attachments make the difference
  ([docs/combat-mechanics.md](docs/combat-mechanics.md)).
- **Skills:** everything a robot does is a skill of its pilot, and every part and weapon is a bonus to one: moving, climbing, hiding,
  noticing, striking, foraging and so on.
- **Provinces:** connected hexes of one side. They collect a mineral a hex, and the mothership turns minerals into the energy robots run on. It
  goes 5 hexes, further with relays; a robot whose core is empty is off.
- **Hiding:** there is no fog; a robot that does not strike may hide, and the others may notice it.
- **Wrecks:** a robot put out stays on its hex, a cog on the map, until a mothership or a repair arm mends it, for energy, or someone takes it. A robot that stops there puts on each of its parts that it has a free slot for. After 5 rounds with no repair it falls apart. So does one that is off.
- **Scavengers** come for robots that no one guards.
- **Parasites** are on some maps, and take over robots and motherships.
- **Regard** between factions is kept, and nothing reads it yet.

## Layout

- `web/index.html`: the list of pages, and the main page.
- `web/hangar.html`: a rolled start of three pilots with a plain weapon each, three frames and twenty parts, to equip and take to battle; with the shop, and pilots who gain levels. Kept in the browser.
- `web/parts-3d.html`: every part of every set as a 3D model, to put on one robot with any other, turn round, see damaged and save as `.glb`.
- `game.html?campaign`: the hangar's battle. A game like any other (`sim/scenario.js` `fieldGame`), on a small random map with two
  factions, a mothership each, each squad its side's pool. At its end the hangar takes what came of it (`lab/campaign.js` `afterBattle`).
- `web/duel.html`, `web/js/duel/`: the duel: two robots one against one, realistic, by the same rules as the combat lab. Any two of the twelve robots
  of the zodiac (`?you=leo&foe=taurus`, or a click on a name), but no scenery yet. `page.js` runs it: the robots, the turns, the camera, the orders.
  `bout.js` tells what of a turn there is to see, `moves.js` has the poses and moves (legs find the floor, blows are aimed at the part they hit),
  `styles.js` fits those to each robot and its weapon (swings, thrusts, shots, drones), `fighter.js` plays them, `drones.js` flies the drones, `effects.js`
  has the sparks, smoke, shots, fire and loose plates. `mech.js` is a robot, `pieces.js` its single plates, `paint.js` its paint, wear and damage,
  `studio.js` the lights, the floor and the lens. The robots are made by [tools/mech](tools/mech/README.md) into `web/assets/duel/`.
- `web/stat-lab.html`, `web/js/lab/`, `web/js/combat/`: the combat lab: robots in 3D one against one by the game's own rules, to try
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
  kinds of unit, `robots.js` the robot and pilot in each unit (from `web/js/combat/`), `roster.js` the pools, `rules.js` moving and deploying, `combat.js` who strikes whom and what comes of it, `round.js` the round and its turns, `initiative.js` who acts first, `economy.js`
  income and upkeep, `energy.js` energy, `salvage.js` who takes a robot that lies still, `loot.js` the parts a robot puts on where it stops, `scavengers.js`, `zombies.js` the parasites, `territory.js` provinces (tiles only), `treasury.js` the
  minerals units hold,
  `fence.js` the fences units mark, `players.js` which factions people play, `vision.js` who hides and who notices, `ai.js` the rival, `scenario.js` the start, `world.js` commands, and who wins.
- `web/js/ascii/view.js`: works out what each hex of the map shows (terrain, owner, units, where the held one can go and whom it can strike, who strikes whom), for whatever draws it.
- `web/js/view3d/`: the map in 3D, on every page. `map.js` is what the pages use: it draws with `board.js` where the browser has WebGL 2, else with the
  flat map (`web/js/ascii/render.js` and `zoom.js`), which `?flat` asks for too. `camera.js` is the camera as plain arithmetic, `land.js` the
  ground, `ribbons.js` the lines of light (`ascii/borders.js` says which edge has which), `figures.js` the units, limb by limb, `effects.js` the
  blows (a blade, a beam, a shell, drones that fly to the enemy and back), `portrait.js` the pictures on cards and in the legend and the robots on a
  turntable, `export.js` the models as `.glb` files. What is written on the map is HTML over the picture. It is drawn only when something changes
  or moves, and with fewer pixels on a slow device. Fences are walls of light round the hexes a tower or a mothership fences. The wheel or two
  fingers zoom, a drag moves the map, and the right button or two fingers turn it (`game/touch.js` tells fingers apart). Every page shares the look through `web/theme.css`.
- `web/js/models/`: the 3D models, made in code of triangles, each with a named paint. **`body.js` has every body part of the twelve sets and of the bare frame**,
  `gear.js` the weapons and attachments, `robot.js` puts them together, `things.js` the mothership, tower, aliens, forests, mountains
  and asteroids, `paints.js` the colours of each set, side and condition, `mesh.js` the shapes they are built from. Every part has the same
  joints (a chest says where its neck and shoulders are, a waist its hips, an arm its grip), so any part goes on any robot: a new
  part needs only a function in `BODY` with its slot's joints. Robots are about 10 high, stand on y = 0 and face +z.
- `web/js/vendor/three.js`: three.js 0.188 (MIT), only what is used, made by `tools/vendor_three.sh` from `tools/three-entry.js`. To use more of it, add it there and run the script.
  The money of the game is minerals, blue crystals (`colours.js` `MINERAL`). In the code they are still coins (the
  `Coins` component, `coins` fields).
  A faction's base is shown to the player as its mothership; in the code it is still the `base`
  tier with a `Base` component.
- `web/js/vendor/peerjs.js`: PeerJS 1.5.5 (MIT), put there by `tools/vendor_peerjs.sh` and loaded only to play with friends.
- `web/js/net/`: playing with friends. `table.js` is the host's table, the one copy of the game that counts: it seats people, takes the command each gives in their unit's turn, plays the
  rest, the AI's turns too, and sends every command to all. `save.js` turns a world into text and back, and into the number by which two browsers check that they have the same game. `link.js` connects
  the browsers, `config.js` has the settings. `web/js/game/friends.js` is the card on the page.
- `web/js/game/`: the player's session. `session.js` holds the live game and
  sizes the map, `text.js` writes the panels, `targets.js` works out where units
  can go, `unit-card.js` the card of a robot and its pilot, `pool.js` the grid of the robots you can deploy, `geometry.js` the zoom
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
