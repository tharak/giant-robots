// The parts and skills graph (parts-graph.html), and that what the parts say they help is what the rules do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ITEMS, MOUNTS, ATTACHMENTS, WEAPONS } from '../js/combat/robots.js';
import { CATEGORIES, SKILLS, MAP_SKILLS, USED_CATEGORIES } from '../js/combat/skills.js';
import { mapTotal, percentile, build } from '../js/combat/percentile.js';
import { SETS } from '../js/combat/sets.js';
import { rollRobot } from '../js/combat/hangar.js';
import { newRobot } from '../js/sim/robots.js';
import { graphOf, connected } from '../js/lab/parts-graph.js';

const named = (g, ids, column) => g.nodes.filter((n) => n.column === column && ids.has(n.id)).map((n) => n.name);

test('every line joins two boxes, and no two boxes are the same', () => {
  for (const all of [false, true]) {
    const g = graphOf({ all });
    const ids = new Set(g.nodes.map((n) => n.id));
    assert.equal(ids.size, g.nodes.length);
    for (const e of g.edges) assert.ok(ids.has(e.from) && ids.has(e.to), `${e.from} to ${e.to}`);
    const count = (c) => g.nodes.filter((n) => n.column === c).length;
    assert.equal(count('socket'), Object.keys(ITEMS).length + Object.keys(MOUNTS).length);
    assert.equal(count('part'), Object.keys(ITEMS).length + Object.keys(ATTACHMENTS).length + Object.keys(SETS).length);
    assert.equal(count('category'), (all ? Object.keys(CATEGORIES) : USED_CATEGORIES).length);
  }
  const whole = graphOf({ all: true }).nodes;
  for (const s of SKILLS.filter((x) => !x.category.startsWith('Weapon'))) assert.ok(whole.some((n) => n.column === 'skill' && n.name === s.name), s.name);
});

test('a box is connected with what leads to it and what it leads to', () => {
  const g = graphOf();
  const hiding = connected(g, 'skill:Hiding').nodes;
  assert.deepEqual(named(g, hiding, 'part').sort(), ['Camouflage', 'Core', 'Left leg', 'Right leg', 'Scorpio set']);
  assert.deepEqual(named(g, hiding, 'category'), ['Subterfuge • Stealth']);
  const saber = connected(g, 'part:saber').nodes;
  assert.deepEqual([named(g, saber, 'skill'), named(g, saber, 'category')], [['Saber'], ['Weapon • 1-H Edged']]);
  assert.equal(named(g, saber, 'socket').length, 5);
  assert.equal(named(g, connected(g, 'part:core').nodes, 'skill').length, g.nodes.filter((n) => n.column === 'skill').length, 'a core may help any');
  assert.deepEqual(named(g, connected(g, 'part:set:Aries').nodes, 'skill').sort(), ['Jumping', 'Weight-lifting']);
  assert.deepEqual(named(g, new Set(g.nodes.filter((n) => n.group === 'core').map((n) => n.id)), 'skill').sort(), ['Alertness', 'Chain', 'Diving', 'Plate', 'Swimming', 'Weight-lifting']);
});

test('a body part adds to the map skills it says it helps and to no other, and to the fight likewise', () => {
  const base = rollRobot(new Mulberry32(3));
  const plain = { ...base, main: 'saber', core: null, items: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])), attachments: [{ kind: 'saber', bonus: 0, on: 'onArmR' }] };
  const figures = (spec) => { const r = newRobot(0, spec); return Object.fromEntries([...MAP_SKILLS.map((s) => [s, mapTotal(r, s)]), ['Saber', percentile.figures(null, r)[0][1]], ['Swashbuckling', percentile.figures(null, r)[1][1]], ['Body Development', build(spec).hull]]); };
  const before = figures(plain);
  for (const [slot, item] of Object.entries(ITEMS)) {
    const after = figures({ ...plain, items: { ...plain.items, [slot]: 20 } });
    // Stun Removal is rolled in a fight (percentile.js beforeTurn): it has no figure here.
    assert.deepEqual(Object.keys(before).filter((s) => after[s] !== before[s]).sort(), item.helps.filter((s) => s in before).sort(), item.name);
  }
  for (const w of Object.keys(WEAPONS).filter((k) => !['ram', 'shield'].includes(k))) assert.ok(ITEMS.armR.helps.includes(ATTACHMENTS[w].name), w);
});
