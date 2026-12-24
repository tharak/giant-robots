// Fingers on the map (game/touch.js): which of a tap, a drag of a unit, a drag of the map and a pinch it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fingers, edgeScroll, SLIP } from '../js/game/touch.js';

/** A hand on a map whose units are left of x = 100; `did` holds what it was told, in order. */
function hand() {
  const did = [];
  const note = (name) => (...args) => did.push([name, ...args]);
  const on = Object.fromEntries(['tap', 'grab', 'carry', 'drop', 'letGo', 'pan', 'pinch', 'pinched'].map((n) => [n, note(n)]));
  return { did, names: () => did.map(([n]) => n), ...fingers({ ...on, carries: (x) => x < 100 }) };
}

test('a finger down and up is a tap', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.up(1, 200, 50);
  assert.deepEqual(h.did, [['tap', 200, 50]]);
});

test('a tap that slips a little is a tap where it came down', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.move(1, 200 + SLIP, 50);
  h.up(1, 200 + SLIP, 50);
  assert.deepEqual(h.did, [['tap', 200, 50]]);
});

test('a drag from the ground moves the map by all the finger went', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.move(1, 220, 50);
  h.move(1, 225, 57);
  assert.deepEqual(h.did, [['pan', 20, 0], ['pan', 5, 7]]);
});

test('the end of a drag of the map is no tap', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.move(1, 240, 50);
  h.up(1, 240, 50);
  assert.deepEqual(h.names(), ['pan']);
});

test('a drag from a unit picks it up where the finger came down', () => {
  const h = hand();
  h.down(1, 50, 50);
  h.move(1, 80, 50);
  assert.deepEqual(h.did, [['grab', 50, 50], ['carry', 80, 50]]);
});

test('a unit is dropped where the finger lifts', () => {
  const h = hand();
  h.down(1, 50, 50);
  h.move(1, 150, 50);
  h.up(1, 160, 55);
  assert.deepEqual(h.did.at(-1), ['drop', 160, 55]);
});

test('a second finger ends the drag of a unit without a drop', () => {
  const h = hand();
  h.down(1, 50, 50);
  h.move(1, 80, 50);
  h.down(2, 200, 50);
  assert.equal(h.names().at(-1), 'letGo');
});

test('a drag of a unit the browser cancels comes to nothing', () => {
  const h = hand();
  h.down(1, 50, 50);
  h.move(1, 80, 50);
  h.cancel(1);
  assert.equal(h.names().at(-1), 'letGo');
});

test('a pinch is told by how much the fingers have spread since they came down', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.move(2, 350, 50);
  h.move(2, 400, 50);
  assert.deepEqual(h.did.map(([, factor]) => factor), [1.5, 2]);
});

test('a pinch follows the point between the fingers', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.move(2, 400, 50);
  assert.deepEqual(h.did[0].slice(2, 4), [{ x: 250, y: 50 }, { x: 300, y: 50 }]);
});

test('a pinch tells how far the fingers have gone round each other', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.move(2, 200, 150);
  assert.ok(Math.abs(h.did[0][4] - Math.PI / 2) < 1e-9);
});

test('a pinch is over when one finger lifts', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.up(2, 300, 50);
  assert.deepEqual(h.names(), ['pinched']);
});

test('the finger left after a pinch drags the map', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.up(2, 300, 50);
  h.move(1, 203, 50);
  assert.deepEqual(h.did.at(-1), ['pan', 3, 0]);
});

test('no finger of a pinch taps as it lifts', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.up(2, 300, 50);
  h.up(1, 200, 50);
  assert.equal(h.names().includes('tap'), false);
});

test('a tap after a pinch is a tap', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.up(1, 200, 50);
  h.up(2, 300, 50);
  h.down(3, 210, 60);
  h.up(3, 210, 60);
  assert.deepEqual(h.did.at(-1), ['tap', 210, 60]);
});

test('a third finger does nothing', () => {
  const h = hand();
  h.down(1, 200, 50);
  h.down(2, 300, 50);
  h.down(3, 400, 50);
  h.move(3, 500, 50);
  h.up(3, 500, 50);
  assert.deepEqual(h.did, []);
});

test('a unit carried in the middle of the map does not scroll it', () => {
  assert.equal(edgeScroll(200, 0, 400), 0);
});

test('a unit carried to the near edge scrolls the map back', () => {
  assert.ok(edgeScroll(5, 0, 400) < 0);
});

test('a unit carried to the far edge scrolls the map on', () => {
  assert.ok(edgeScroll(395, 0, 400) > 0);
});
