// The parts and skills graph (parts-graph.html), and that what the parts say they help is what the rules do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ITEMS, ATTACHMENTS, WEAPONS, BODY_SLOTS, armored } from '../js/combat/robots.js';
import { CATEGORIES, SKILLS, USED_CATEGORIES, WEAPONS_CATEGORY } from '../js/combat/skills.js';
import { build, skillOf } from '../js/combat/percentile.js';
import { rollRobot } from '../js/combat/hangar.js';
import { graphOf, connected } from '../js/lab/parts-graph.js';

const named = (g, ids, column) => g.nodes.filter((n) => n.column === column && ids.has(n.id)).map((n) => n.name);

const GRAPHS = [false, true].map((all) => ({ all, g: graphOf({ all }) }));
/** How many boxes a graph has in `column`. */
const count = (g, column) => g.nodes.filter((n) => n.column === column).length;

test('no two boxes are the same', () => {
  for (const { g } of GRAPHS) assert.equal(new Set(g.nodes.map((n) => n.id)).size, g.nodes.length);
});

test('every line joins two boxes', () => {
  for (const { g } of GRAPHS) {
    const ids = new Set(g.nodes.map((n) => n.id));
    assert.deepEqual(g.edges.filter((e) => !ids.has(e.from) || !ids.has(e.to)), []);
  }
});

test('the graph has the twelve sets', () => {
  assert.equal(count(graphOf(), 'set'), 12);
});

test('the graph has the eight items of each set and the attachments of no set', () => {
  assert.equal(count(graphOf(), 'part'), 12 * 8 + Object.keys(ATTACHMENTS).filter((k) => !(k in WEAPONS) || k === 'shield').length);
});

test('the graph has the categories in use', () => {
  assert.equal(count(graphOf(), 'category'), USED_CATEGORIES.length);
});

test('the whole graph has every category', () => {
  assert.equal(count(graphOf({ all: true }), 'category'), Object.keys(CATEGORIES).length);
});

test('the whole graph has every skill but those of the weapons', () => {
  const names = new Set(graphOf({ all: true }).nodes.filter((n) => n.column === 'skill').map((n) => n.name));
  assert.deepEqual(SKILLS.filter((s) => s.category !== WEAPONS_CATEGORY && !names.has(s.name)), []);
});

/** The names in `column` connected with the box `id`. */
const joined = (id, column) => { const g = graphOf(); return named(g, connected(g, id).nodes, column).sort(); };

test('a skill is connected with what leads to it', () => {
  assert.deepEqual(['set', 'part', 'category'].map((c) => joined('skill:Hiding', c)), [['Scorpio'], ['Camouflage'], ['Subterfuge • Stealth']]);
});

test('a part is connected with its set', () => {
  assert.deepEqual(joined('part:Aries/head', 'set'), ['Aries']);
});

test('a part is connected with what it leads to', () => {
  assert.deepEqual(['category', 'skill'].map((c) => joined('part:Aries/head', c)), [ITEMS.head.helps, ['Locate Hidden', 'Observation']]);
});

test('a set is connected with its eight items', () => {
  assert.equal(joined('set:Aries', 'part').length, 8);
});

test('ramming is connected with the horn and two arms of each set', () => {
  assert.equal(joined('skill:Weight-lifting', 'part').length, 1 + 2 * 12);
});

test('nothing helps wearing armor', () => {
  const g = graphOf();
  assert.deepEqual(named(g, new Set(g.nodes.filter((n) => n.group === 'bare').map((n) => n.id)), 'skill').sort(), ['Chain', 'Plate']);
});

/** The skills that gain 20 on a plain robot given `more`. */
function gaining(more) {
  const rolled = rollRobot(new Mulberry32(3));
  const none = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0]));
  const plain = { ...rolled, stats: Object.fromEntries(Object.keys(rolled.stats).map((s) => [s, 90])), armor: armored('light'), core: 'light', sets: {}, items: none, attachments: [] };
  const spec = { ...plain, ...more, items: { ...none, ...more.items } };
  const names = SKILLS.filter((s) => s.kind === 'used' && s.category !== WEAPONS_CATEGORY && s.name !== 'Swashbuckling').map((s) => s.name);
  return names.filter((s) => (s === 'Body Development' ? build(spec).hull - build(plain).hull : skillOf(spec, s) - skillOf(plain, s)) === 20).sort();
}

test('a body part helps the skills the graph says, and no other', () => {
  for (const slot of BODY_SLOTS.filter((s) => !/^(arm|leg)/.test(s))) assert.deepEqual(gaining({ items: { [slot]: 20 } }), joined(`part:Leo/${slot}`, 'skill'), slot);
});

test('a pair of limbs helps the skills the graph says, and no other', () => {
  for (const limb of ['arm', 'leg']) assert.deepEqual(gaining({ items: { [`${limb}R`]: 20, [`${limb}L`]: 20 } }), joined(`part:Leo/${limb}R`, 'skill'), limb);
});

test('an attachment helps the skills the graph says, and no other', () => {
  for (const kind of Object.keys(ATTACHMENTS).filter((k) => !(k in WEAPONS))) assert.deepEqual(gaining({ attachments: [{ kind, bonus: 20, on: 'onBack' }] }), joined(`part:${kind}`, 'skill'), kind);
});
