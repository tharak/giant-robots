// The parts and skills graph (parts-graph.html), and that what the parts say they help is what the rules do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ITEMS, ATTACHMENTS, WEAPONS, BODY_SLOTS, armored } from '../js/combat/robots.js';
import { CATEGORIES, SKILLS, USED_CATEGORIES } from '../js/combat/skills.js';
import { build, skillOf } from '../js/combat/percentile.js';
import { rollRobot } from '../js/combat/hangar.js';
import { graphOf, connected } from '../js/lab/parts-graph.js';

const named = (g, ids, column) => g.nodes.filter((n) => n.column === column && ids.has(n.id)).map((n) => n.name);

test('every line joins two boxes, and no two boxes are the same', () => {
  for (const all of [false, true]) {
    const g = graphOf({ all });
    const ids = new Set(g.nodes.map((n) => n.id));
    assert.equal(ids.size, g.nodes.length);
    for (const e of g.edges) assert.ok(ids.has(e.from) && ids.has(e.to), `${e.from} to ${e.to}`);
    const count = (c) => g.nodes.filter((n) => n.column === c).length;
    assert.equal(count('set'), 12);
    assert.equal(count('part'), 12 * 8 + Object.keys(ATTACHMENTS).filter((k) => !(k in WEAPONS) || k === 'shield').length, 'the sets and the attachments of no set');
    assert.equal(count('category'), (all ? Object.keys(CATEGORIES) : USED_CATEGORIES).length);
  }
  const whole = graphOf({ all: true }).nodes;
  for (const s of SKILLS.filter((x) => !x.category.startsWith('Weapon'))) assert.ok(whole.some((n) => n.column === 'skill' && n.name === s.name), s.name);
});

test('a box is connected with what leads to it and what it leads to', () => {
  const g = graphOf();
  const hiding = connected(g, 'skill:Hiding').nodes;
  assert.deepEqual(named(g, hiding, 'part').sort(), ['Camouflage']);
  assert.deepEqual(named(g, hiding, 'set'), ['Scorpio']);
  assert.deepEqual(named(g, hiding, 'category'), ['Subterfuge • Stealth']);
  const horns = connected(g, 'part:Aries/head').nodes;
  assert.deepEqual(['set', 'part', 'category'].map((c) => named(g, horns, c)), [['Aries'], ['Ram horns'], ITEMS.head.helps]);
  assert.deepEqual(named(g, horns, 'skill').sort(), ['Alertness', 'Locate Hidden', 'Observation']);
  const ramming = connected(g, 'skill:Weight-lifting').nodes;
  assert.equal(named(g, ramming, 'part').length, 1 + 2 * 12, 'the horn, and two arms of each set');
  assert.equal(named(g, connected(g, 'set:Aries').nodes, 'part').length, 8);
  assert.deepEqual(named(g, new Set(g.nodes.filter((n) => n.group === 'bare').map((n) => n.id)), 'skill').sort(), ['Chain', 'Plate'], 'nothing helps wearing armor');
});

test('every item adds its bonus to the skills the graph says, and to no other', () => {
  const g = graphOf();
  const rolled = rollRobot(new Mulberry32(3));
  const stats = Object.fromEntries(Object.keys(rolled.stats).map((s) => [s, 90]));
  const plain = { ...rolled, stats, armor: armored('light'), core: 'light', sets: {}, items: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])), attachments: [] };
  const names = SKILLS.filter((s) => s.kind === 'used' && !s.category.startsWith('Weapon') && s.name !== 'Swashbuckling').map((s) => s.name);
  const changed = (spec) => names.filter((s) => (s === 'Body Development' ? build(spec).hull - build(plain).hull : skillOf(spec, s) - skillOf(plain, s)) === 20).sort();
  const skillsBy = (id) => { const { nodes } = connected(g, id); return named(g, nodes, 'skill').sort(); };
  for (const slot of BODY_SLOTS.filter((s) => !/^(arm|leg)/.test(s))) assert.deepEqual(changed({ ...plain, items: { ...plain.items, [slot]: 20 } }), skillsBy(`part:Leo/${slot}`), slot);
  for (const limb of ['arm', 'leg']) assert.deepEqual(changed({ ...plain, items: { ...plain.items, [`${limb}R`]: 20, [`${limb}L`]: 20 } }), skillsBy(`part:Leo/${limb}R`), limb);
  for (const kind of Object.keys(ATTACHMENTS).filter((k) => !(k in WEAPONS))) assert.deepEqual(changed({ ...plain, attachments: [{ kind, bonus: 20, on: 'onBack' }] }), skillsBy(`part:${kind}`), kind);
});
