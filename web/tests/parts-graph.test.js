// The parts and skills graph (parts-graph.html), and that what the parts say they help is what the rules do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ITEMS, ATTACHMENTS, WEAPONS } from '../js/combat/robots.js';
import { CATEGORIES, SKILLS, LEARNT_SKILLS, USED_CATEGORIES } from '../js/combat/skills.js';
import { skillNow, percentile, skillOf } from '../js/combat/percentile.js';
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
    assert.equal(count('set'), 12);
    assert.equal(count('part'), 12 * 8 + 1 + Object.keys(ATTACHMENTS).filter((k) => !(k in WEAPONS) || k === 'shield').length, 'the sets, the core and the attachments of no set');
    assert.equal(count('category'), (all ? Object.keys(CATEGORIES) : USED_CATEGORIES).length);
  }
  const whole = graphOf({ all: true }).nodes;
  for (const s of SKILLS.filter((x) => !x.category.startsWith('Weapon'))) assert.ok(whole.some((n) => n.column === 'skill' && n.name === s.name), s.name);
});

test('a box is connected with what leads to it and what it leads to', () => {
  const g = graphOf();
  const hiding = connected(g, 'skill:Hiding').nodes;
  assert.deepEqual(named(g, hiding, 'part').sort(), ['Burrowing leg', 'Camouflage', 'Core', 'Downstream fluke', 'Prowling leg']);
  assert.deepEqual(named(g, hiding, 'set'), ['Leo', 'Scorpio', 'Pisces']);
  assert.deepEqual(named(g, hiding, 'category'), ['Subterfuge • Stealth']);
  const horns = connected(g, 'part:Aries/head').nodes;
  assert.deepEqual(['set', 'part', 'category', 'skill'].map((c) => named(g, horns, c)), [['Aries'], ['Ram horns'], ['Athletic • Brawn'], ['Weight-lifting']]);
  assert.equal(named(g, connected(g, 'part:core').nodes, 'skill').length, g.nodes.filter((n) => n.column === 'skill').length, 'a core may help any');
  const aries = connected(g, 'set:Aries').nodes;
  assert.equal(named(g, aries, 'part').length, 8);
  assert.deepEqual(named(g, aries, 'skill').sort(), ['Body Development', 'Distance Running', 'Jumping', 'Lance', 'Sprinting', 'Stun Removal', 'Weight-lifting']);
  assert.deepEqual(named(g, new Set(g.nodes.filter((n) => n.group === 'core').map((n) => n.id)), 'skill'), [], 'some item helps every skill in use');
});

test('every body part of every set adds its bonus to the skill it says, once, and to no other', () => {
  const rolled = rollRobot(new Mulberry32(3));
  const stats = Object.fromEntries(Object.keys(rolled.stats).map((s) => [s, 90]));
  const attachments = Object.keys(WEAPONS).filter((k) => !['ram', 'shield'].includes(k)).map((kind) => ({ kind, bonus: 0, on: 'onArmR' }));
  const plain = { ...rolled, stats, armor: 'light', core: null, sets: {}, makes: {}, items: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])), attachments };
  const figures = (spec) => {
    const r = newRobot(0, spec);
    const ob = attachments.map((a) => [ATTACHMENTS[a.kind].name, percentile.figures(null, newRobot(0, { ...spec, main: a.kind, attachments: [a] }))[0][1]]);
    return Object.fromEntries([...LEARNT_SKILLS.map((s) => [s, skillNow(r, s)]), ...ob, ['Swashbuckling', percentile.figures(null, r)[1][1]], ['Body Development', r.build.hull], ['Weight-lifting', r.build.ram], ['Acrobatics', r.build.acrobatics], ['Tumbling', r.build.tumbling], ['Diving', r.build.diving]]);
  };
  const before = figures(plain);
  const unseen = new Set();
  for (const [make, set] of Object.entries(SETS)) for (const [slot, { helps: [skill] }] of Object.entries(set.parts)) {
    const after = figures({ ...plain, makes: { [slot]: make }, items: { ...plain.items, [slot]: 20 } });
    const more = Object.keys(before).filter((s) => after[s] !== before[s]).map((s) => [s, after[s] - before[s]]);
    if (!(skill in before)) unseen.add(skill);
    assert.deepEqual(more, skill in before ? [[skill, 20]] : [], `${make} ${slot}`);
  }
  // Rolled in a fight, or what lightens armour: checked apart.
  assert.deepEqual([...unseen].sort().filter((s) => !['Stun Removal', 'Plate', 'Chain'].includes(s)), []);
  for (const [skill, make, slot] of [['Plate', 'Taurus', 'waist'], ['Chain', 'Pisces', 'chest']]) {
    assert.equal(skillOf({ ...plain, makes: { [slot]: make }, items: { ...plain.items, [slot]: 20 } }, skill), skillOf(plain, skill) + 20, skill);
  }
});
