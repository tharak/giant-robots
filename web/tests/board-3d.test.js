// The board in 3D (js/view3d/), as far as it is arithmetic: its camera, its hexes, its blows and the models as files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TERRAIN } from '../js/map/mapgen.js';
import { FACTION_COLOURS } from '../js/game/colours.js';
import { BODY_SLOTS } from '../js/combat/robots.js';
import { project, ground, holding, whole, filled, sight, passes, HEX_WIDTH, TILT } from '../js/view3d/camera.js';
import { middle, heightOf, tileColour, landName } from '../js/view3d/land.js';
import { framing } from '../js/view3d/portrait.js';
import { strikeOf, lunge, recoil, LANDS } from '../js/view3d/effects.js';
import { solid, solidPart, solidRobot } from '../js/view3d/export.js';
import { block } from '../js/models/mesh.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const BOX = { w: 400, h: 700 };
const VIEW = { x: 5, z: 8, hex: 40, yaw: 0.7, tilt: TILT };
const MAP = { left: 0, right: 30, top: 0, bottom: 20 };

test('the middle of the view is in the middle of the screen', () => {
  const p = project(VIEW, BOX, [5, 0, 8]);
  assert.deepEqual([Math.round(p.x), Math.round(p.y)], [200, 350]);
});

test('a hex in the middle of the screen is as wide as asked', () => {
  near(project(VIEW, BOX, [5, 0, 8]).scale * HEX_WIDTH, 40);
});

test('a point of the screen is over the ground that shows there', () => {
  const at = ground(VIEW, BOX, 123, 456);
  const p = project(VIEW, BOX, [at.x, 0, at.z]);
  near(p.x, 123);
  near(p.y, 456);
});

test('what is higher shows further up', () => {
  assert.ok(project(VIEW, BOX, [5, 1, 8]).y < project(VIEW, BOX, [5, 0, 8]).y);
});

test('a point held stays under the pointer', () => {
  const at = { x: 3, z: 6 };
  const p = project(holding(VIEW, BOX, at, 77, 300), BOX, [3, 0, 6]);
  near(p.x, 77);
  near(p.y, 300);
});

for (const [name, box] of [['wide', { w: 1300, h: 700 }], ['tall', { w: 400, h: 700 }]]) {
  test(`the whole map fits a ${name} screen`, () => {
    const view = whole(MAP, box);
    const spots = [[MAP.left, MAP.top], [MAP.right, MAP.top], [MAP.left, MAP.bottom], [MAP.right, MAP.bottom]].map(([x, z]) => project(view, box, [x, 0, z]));
    assert.ok(spots.every((p) => p.x >= -0.5 && p.x <= box.w + 0.5 && p.y >= -0.5 && p.y <= box.h + 0.5));
  });
}

test('a map as tall as the screen leaves no room under it', () => {
  const view = filled(MAP, { x: 15, z: 20, hex: 90, yaw: 0, tilt: TILT }, BOX);
  near(ground(view, BOX, 200, 700).z, MAP.bottom, 1);
});

test('a map less tall than the screen is in its middle', () => {
  const view = filled(MAP, { x: 15, z: 0, hex: 20, yaw: 0, tilt: TILT }, BOX);
  const [above, below] = [ground(view, BOX, 200, 0).z, ground(view, BOX, 200, 700).z];
  near((above + below) / 2, 10, 2);
});

test('the line of sight to the head of a unit passes through it', () => {
  const p = project(VIEW, BOX, [6, 1.4, 9]);
  near(passes(sight(VIEW, BOX, p.x, p.y), 6, 9, 1.6).gap, 0);
});

test('the line of sight past a unit misses it', () => {
  const p = project(VIEW, BOX, [8, 0, 9]);
  assert.ok(passes(sight(VIEW, BOX, p.x, p.y), 6, 9, 1.6).gap > 0.5);
});

test('an odd row is half a hex to the right', () => {
  near(middle({ col: 2, row: 1, odd: true }).x - middle({ col: 2, row: 0, odd: false }).x, HEX_WIDTH / 2);
});

test('a unit in the water stands lower than one on land', () => {
  assert.ok(heightOf({ terrain: TERRAIN.BELOW_LAND, ground: 'water' }) < heightOf({ terrain: TERRAIN.LAND, ground: 'open' }));
});

test('a tile takes something of the colour of its owner', () => {
  assert.notEqual(tileColour({ terrain: TERRAIN.LAND, ground: 'open', owner: 1 }), tileColour({ terrain: TERRAIN.LAND, ground: 'open', owner: null }));
});

test('the tile under the unit whose turn it is is lit, whoever holds it', () => {
  const lit = (owner) => tileColour({ terrain: TERRAIN.LAND, ground: 'open', owner, acting: true });
  assert.equal(lit(0), lit(1));
});

test('a hex that changes hands is the same land', () => {
  const cell = { h: { q: 0, r: 0 }, col: 0, row: 0, terrain: 0, ground: 'open' };
  assert.equal(landName([{ ...cell, owner: 0 }]), landName([{ ...cell, owner: 1 }]));
});

test('a picture of something wide is taken from further away', () => {
  const far = (x) => framing({ min: [-x, 0, -1], max: [x, 10, 1] }, [0], 0.2, 0.8).far;
  assert.ok(far(12) > far(4));
});

const POINTS = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }];
for (const weapon of Object.keys(LANDS)) {
  test(`${weapon}: the blow lands before its time is over`, () => {
    const s = strikeOf({ weapon, miss: false, out: false }, ...POINTS, FACTION_COLOURS[0]);
    assert.ok(s.lands > 0 && s.lands < 1);
  });
}

test('drones are away from the robot when they shoot', () => {
  const s = strikeOf({ weapon: 'drones', miss: false, out: false }, ...POINTS, FACTION_COLOURS[0]);
  const [drone] = s.group.children;
  s.update(s.lands);
  assert.ok(drone.position.x > 2.5);
});

test('drones come back', () => {
  const s = strikeOf({ weapon: 'drones', miss: false, out: false }, ...POINTS, FACTION_COLOURS[0]);
  const [drone] = s.group.children;
  s.update(1);
  assert.ok(Math.abs(drone.position.x) < 0.5);
});

test('one who strikes hand to hand is nearest to the enemy as the blow lands', () => {
  near(lunge(LANDS.melee).lean, 1);
});

test('one who strikes hand to hand goes back to its hex', () => {
  near(lunge(1).lean, 0);
});

test('one that is not hit yet does not shake', () => {
  assert.equal(recoil(0), 0);
});

test('a model as a file has a material for each paint', () => {
  const mesh = solid({ at: [...block(1, 1, 1, 'armor').at, ...block(1, 1, 1, 'steel').at], paint: [...block(1, 1, 1, 'armor').paint, ...block(1, 1, 1, 'steel').paint] }, 'two', 'Aries', 0);
  assert.equal(mesh.material.length, 2);
});

test('a part as a file has its set and its slot for its name', () => {
  assert.equal(solidPart('Leo', 'head', 0).name, 'Leo head');
});

test('a robot as a file is in five limbs', () => {
  assert.equal(solidRobot({ name: 'x', makes: Object.fromEntries(BODY_SLOTS.map((slot) => [slot, 'Leo'])) }, {}, 0).children.length, 5);
});
