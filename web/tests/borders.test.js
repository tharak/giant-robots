// The border of a hex a unit can go to (ascii/borders.js markBorder).
import test from 'node:test';
import assert from 'node:assert/strict';
import { markBorder } from '../js/ascii/borders.js';
import { HIGHLIGHT, DANGER, REACH } from '../js/game/colours.js';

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

test('a hex some unit can go to has the border of the reach', () => {
  assert.equal(markBorder({ mark: 'reach' }).colour, REACH);
});
