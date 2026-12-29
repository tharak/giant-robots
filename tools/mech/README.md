# The duel's robots

These make what `web/duel.html` draws, in `web/assets/duel/`. The game doesn't need them to run: run them only to change a robot.

```
python3 -m venv venv && venv/bin/pip install bpy numpy pillow   # Blender as a module; needs the Python it is built for (3.13 for bpy 5.2)
venv/bin/python tools/mech/build.py leo                          # leo.bin and leo-masks.jpg, some minutes; more names, more robots
venv/bin/python tools/mech/build.py leo --size 768 --samples 2   # the same, coarser, to try a change
venv/bin/python tools/mech/build.py leo --no-bake                # only leo.bin, in seconds: its masks no longer fit it, so don't keep it
venv/bin/python tools/mech/textures.py                           # grunge.jpg, surface.jpg, decals.webp and studio.jpg
NODE_PATH=$(npm root -g) node tools/mech/portraits.cjs           # portraits.webp, for the list of robots; needs Playwright
```

- `kit.py`: the shapes a robot is made of: plates with sunk middles and rivets, hulls clad in them, pistons, hoses, vents, bolts, and the frame under the plates.
- `body.py`: what the robots share: joints, hands, reactors, exhausts, swords, shields, tails, scales and fins.
- `taurus.py` and its eleven like: a robot each, limb by limb, with its joints, pistons and markings. Metres; it faces +z, its right is -x. `m.info` is what
  the duel must know of it: its weapon (kind, where it strikes from and which way, where the left hand holds it, what it shoots), its tail, hind legs and exhausts.
- `build.py`: lays a robot's surface flat, bakes what the paint needs to know of it (where its edges are, how open each place lies), finds where blows
  land on each of its parts, and writes it all small. A robot's `.bin` and its masks belong together: always keep both of one run.
- `textures.py`: the tiled pictures that chips, scratches, dirt and the metal's own slopes come from, the markings, and the light the metal mirrors.
- `portraits.cjs`: the robots' pictures for the page, taken in the duel's own light.

The paint is not in any picture: `web/js/duel/paint.js` mixes it from those as it draws, so each robot can have its own colours, two sets of them if it meets its like, and wear out in the fight.
A plate has a number: 0 can't come off, 1 to 3 can, and 4 is the frame, drawn only once a limb has lost some. After a change of the numbers a corner
has, or of the materials, change `web/js/duel/mech-file.js` and `paint.js` too; `web/tests/duel.test.js` checks that they agree.

`studio.jpg` begins as the studio light that comes with Blender, from [Poly Haven](https://polyhaven.com) (CC0). All else is made here.
