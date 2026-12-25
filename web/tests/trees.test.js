// The trees of trees.html: every category and skill, and every socket with what goes in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, SKILLS, WEAPONS_CATEGORY } from '../js/combat/skills.js';
import { SLOTS } from '../js/combat/robots.js';
import { fits, MAKES } from '../js/combat/hangar.js';
import { ATTACHMENTS, MOUNTS } from '../js/combat/robots.js';
import { setTree, skillTree, frameTree } from '../js/lab/trees.js';

test('the skill tree has every category', () => {
  assert.deepEqual(skillTree().map((c) => c.name), Object.keys(CATEGORIES));
});

test('each category of the skill tree has its skills, or a note', () => {
  assert.deepEqual(skillTree().filter((c) => !c.children.length && !c.note).map((c) => c.name), []);
});

test('the skills of a category are those of the rules', () => {
  for (const c of skillTree().filter((x) => x.name !== WEAPONS_CATEGORY)) assert.deepEqual(c.children.map((s) => s.name), SKILLS.filter((s) => s.category === c.name).map((s) => s.name));
});

test('the frame tree has every socket', () => {
  assert.deepEqual(frameTree().children.map((s) => s.name), Object.values(SLOTS).map((s) => s.name));
});

test('each mount of the frame tree has the attachments that go on it', () => {
  const kindOf = (name) => (name.match(/ (\S+)\)$/)?.[1] ?? name).toLowerCase();
  for (const [mount, m] of Object.entries(MOUNTS)) {
    const own = frameTree().children.find((s) => s.name === m.name).children.map((x) => x.name.toLowerCase());
    const kinds = Object.entries(ATTACHMENTS).filter(([kind]) => fits({ slot: 'attachment', kind }, mount)).map(([, a]) => a.name.toLowerCase());
    const has = (k) => (n) => n === k || n.endsWith(` ${k})`);
    assert.deepEqual([kinds.filter((k) => !own.some(has(k))), own.filter((n) => !kinds.some((k) => has(k)(n)))], [[], []], m.name);
  }
});

test('a body socket of the frame tree has a part of every set', () => {
  assert.equal(frameTree().children.find((s) => s.name === 'Head').children.length, MAKES.length);
});

test('the set tree has the twelve sets, each with eight items', () => {
  assert.deepEqual(setTree().map((s) => [s.name, s.children.length]), MAKES.map((m) => [m, 8]));
});
