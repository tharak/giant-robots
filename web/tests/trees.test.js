// The trees of trees.html: every category and skill, and every socket with what goes in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, SKILLS } from '../js/combat/skills.js';
import { SLOTS } from '../js/combat/robots.js';
import { fits, MAKES } from '../js/combat/hangar.js';
import { ATTACHMENTS, MOUNTS } from '../js/combat/robots.js';
import { setTree, skillTree, frameTree } from '../js/lab/trees.js';

test('the skill tree has every category, each with its skills', () => {
  const tree = skillTree();
  assert.deepEqual(tree.map((c) => c.name), Object.keys(CATEGORIES));
  for (const c of tree) {
    assert.ok(c.children.length || c.note, c.name);
    if (!c.name.startsWith('Weapon')) assert.deepEqual(c.children.map((s) => s.name), SKILLS.filter((s) => s.category === c.name).map((s) => s.name));
  }
});

test('the frame tree has every socket, each with the items that go in it', () => {
  const { children } = frameTree();
  assert.deepEqual(children.map((s) => s.name), Object.values(SLOTS).map((s) => s.name));
  for (const [mount, m] of Object.entries(MOUNTS)) {
    const own = children.find((s) => s.name === m.name).children.map((x) => x.name);
    const kinds = Object.entries(ATTACHMENTS).filter(([kind]) => fits({ slot: 'attachment', kind }, mount)).map(([, a]) => a.name.toLowerCase());
    for (const k of kinds) assert.ok(own.some((n) => n.toLowerCase() === k || n.endsWith(` ${k})`)), k);
    assert.ok(own.every((n) => kinds.some((k) => n.toLowerCase() === k || n.endsWith(` ${k})`))));
  }
  assert.equal(children.find((s) => s.name === 'Head').children.length, MAKES.length);
});

test('the set tree has the twelve sets, each with eight items', () => {
  assert.deepEqual(setTree().map((s) => [s.name, s.children.length]), MAKES.map((m) => [m, 8]));
});
