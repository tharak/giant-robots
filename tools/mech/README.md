# The duel's robot

These make what `web/duel.html` draws, in `web/assets/duel/`. The game doesn't need them to run: run them only to change the robot.

```
python3 -m venv venv && venv/bin/pip install bpy numpy pillow   # Blender as a module; needs the Python it is built for (3.13 for bpy 5.2)
venv/bin/python tools/mech/build.py                              # taurus.bin and taurus-masks.jpg, some ten minutes
venv/bin/python tools/mech/build.py --size 1024 --samples 4      # the same, coarser, in one minute, to try a change
venv/bin/python tools/mech/build.py --no-bake                    # only taurus.bin, in seconds
venv/bin/python tools/mech/textures.py                           # grunge.jpg, surface.jpg, decals.png and studio.jpg
```

- `kit.py`: the shapes a robot is made of: plates with sunk middles and rivets, hulls clad in them, pistons, hoses, vents, bolts, and the frame under the plates.
- `taurus.py`: Taurus out of those, limb by limb, with its joints, pistons and markings. Metres; it faces +z, its right is -x.
- `build.py`: lays its surface flat, bakes what the paint needs to know of it (where its edges are, how open each place lies) and writes it all small.
- `textures.py`: the tiled pictures that chips, scratches, dirt and the metal's own slopes come from, the markings, and the light the metal mirrors.

The paint is not in any picture: `web/js/duel/paint.js` mixes it from those as it draws, so each robot can have its own colours and wear out in the fight.
A plate has a number: 0 can't come off, 1 to 3 can, and 4 is the frame, drawn only once a limb has lost some. After a change of the numbers a corner
has, or of the materials, change `web/js/duel/mech-file.js` and `paint.js` too; `web/tests/duel.test.js` checks that they agree.

`studio.jpg` begins as the studio light that comes with Blender, from [Poly Haven](https://polyhaven.com) (CC0). All else is made here.
