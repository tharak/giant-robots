// The trees of trees.html: every category and skill, and every socket with what goes in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, SKILLS } from '../js/combat/skills.js';
import { SLOTS } from '../js/combat/robots.js';
import { fits, MAKES } from '../js/combat/hangar.js';
import { ATTACHMENTS, MOUNTS } from '../js/combat/robots.js';
import { skillTree, frameTree } from '../js/lab/trees.js';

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
    assert.deepEqual(own, Object.entries(ATTACHMENTS).filter(([kind]) => fits({ slot: 'attachment', kind }, mount)).map(([, a]) => a.name));
  }
  assert.equal(children.find((s) => s.name === 'Head').children.length, MAKES.length);
});
