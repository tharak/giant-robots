// The lines of the board (ascii/borders.js): the border of a hex a unit can go to, the outlines of the regions, and what is fenced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { markBorder, outlines, fencedBy } from '../js/ascii/borders.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { HIGHLIGHT, DANGER, PREY } from '../js/game/colours.js';

test('a hex no unit can go to keeps its own border', () => {
  assert.equal(markBorder({ owner: 1 }), null);
});

test('a hex the held unit can go to has the highlight for its border', () => {
  assert.equal(markBorder({ mark: 'ring', chance: 1 }).colour, HIGHLIGHT);
});

test('where an enemy could strike the held unit the border warns of it', () => {
  assert.equal(markBorder({ mark: 'ring', chance: 1, danger: true }).colour, DANGER);
});

test('where the held unit surely gets the border is whole', () => {
  assert.equal(markBorder({ mark: 'ring', chance: 1 }).dashed, false);
});

test('where getting there takes a roll the border is dashed', () => {
  assert.equal(markBorder({ mark: 'ring', chance: 0.4 }).dashed, true);
});

test('an enemy the held unit can strike has a border of its own', () => {
  assert.equal(markBorder({ mark: 'prey' }).colour, PREY);
});

test('the hex of the unit whose turn it is has a bold border', () => {
  assert.equal(markBorder({ acting: true }).bold, true);
});

test('no other border is bold', () => {
  assert.equal(markBorder({ mark: 'ring', chance: 1 }).bold, false);
});

/** Two hexes side by side on a row, with what `a` and `b` say of them. */
const two = (a, b) => [a, b].map((c, col) => ({ h: { q: col, r: 0 }, row: 0, col, odd: false, terrain: TERRAIN.LAND, ground: 'open', owner: null, ...c }));

test('two hexes of one side are one outline', () => {
  assert.equal(outlines(two({ owner: 0 }, { owner: 0 })).length, 10);
});

test('hexes of two sides each have their own outline', () => {
  assert.equal(outlines(two({ owner: 0 }, { owner: 1 })).length, 12);
});

test('a hex the held unit can go to has all its border, inside a province too', () => {
  assert.equal(outlines(two({ owner: 0, mark: 'ring', chance: 1 }, { owner: 0 })).filter((l) => l.marked).length, 6);
});

test('the borders of the hexes to go to come last, over the others', () => {
  assert.ok(outlines(two({ owner: 0, mark: 'ring', chance: 1 }, { owner: 0 })).at(-1).marked);
});

test('the border of the unit whose turn it is comes last of all', () => {
  assert.ok(outlines(two({ acting: true }, { mark: 'ring', chance: 1 })).at(-1).bold);
});

test('water has no outline', () => {
  assert.deepEqual(outlines(two({ terrain: TERRAIN.BELOW_LAND, ground: 'water' }, { terrain: TERRAIN.BELOW_LAND, ground: 'water' })), []);
});

test('a unit fences the hexes of its side in its reach', () => {
  assert.equal(fencedBy(two({ owner: 0, side: 0, fence: 1, range: 1 }, { owner: 0 })).get(0).size, 2);
});

test('a unit does not fence the hexes of another side', () => {
  assert.equal(fencedBy(two({ owner: 0, side: 0, fence: 1, range: 1 }, { owner: 1 })).get(0).size, 1);
});

test('a unit that is held fences nothing', () => {
  assert.equal(fencedBy(two({ owner: 0, side: 0, fence: 1, range: 1, held: true }, { owner: 0 })).size, 0);
});
