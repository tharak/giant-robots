// The armor skills, the athletic skills and the robot's core (combat/percentile.js, skills.js, hangar.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { rollRobot, rollPart, partName } from '../js/combat/hangar.js';
import { build, burden, weight, skillNow, reachOf, maneuver, percentile } from '../js/combat/percentile.js';
import { explore, EASE, SKILLS, LEARNT_SKILLS } from '../js/combat/skills.js';
import { lookup, SEVERITIES } from '../js/combat/criticals.js';
import { ITEMS, CORES, armored } from '../js/combat/robots.js';
import { newRobot } from '../js/sim/robots.js';
import { loaded } from './robots.js';

/** A rolled robot with no attachment and no set to its name, its parts plain. */
const spec = (seed = 3) => { const s = rollRobot(new Mulberry32(seed), 1); return { ...s, attachments: [], sets: {}, items: Object.fromEntries(Object.keys(s.items).map((k) => [k, 0])) }; };
const wear = (s, bonuses) => ({ ...s, items: { ...s.items, ...bonuses } });

/** How much more each skill has with `bonuses` on the parts, those that have more. */
function more(bonuses) {
  const s = spec();
  const now = (x, name) => skillNow(newRobot(0, x), name);
  return LEARNT_SKILLS.map((k) => [k, now(wear(s, bonuses), k) - now(s, k)]).filter(([, n]) => n !== 0);
}
/** Every skill of `categories`, with `n`. */
const all = (categories, n) => SKILLS.filter((k) => LEARNT_SKILLS.includes(k.name) && categories.includes(k.category)).map((k) => [k.name, n]);
/** How much more a robot has of `figure` with `bonuses` on the parts. */
const built = (bonuses, figure) => build(wear(spec(), bonuses))[figure] - build(spec())[figure];

test('a body part adds its bonus to every skill of its categories, and to no other', () => {
  assert.deepEqual(more({ head: 10 }), all(ITEMS.head.helps, 10));
});

test('the waist helps Gymnastics', () => {
  assert.deepEqual(more({ waist: 20 }), all(['Athletic • Gymnastics'], 20));
});

test('a leg adds half of its bonus', () => {
  assert.deepEqual(more({ legR: 10 }), all(['Athletic • Endurance'], 5));
});

test('the halves of two legs add up', () => {
  assert.deepEqual(more({ legR: 10, legL: 20 }), all(['Athletic • Endurance'], 15));
});

test('the arms help Brawn', () => {
  assert.deepEqual(more({ armR: 10, armL: 10 }), all(['Athletic • Brawn'], 10));
});

test('the chest helps no skill a pilot learns', () => {
  assert.deepEqual(more({ chest: 25 }), []);
});

test('the chest adds its bonus to the hull', () => {
  assert.equal(built({ chest: 25 }, 'hull'), 25);
});

test('the arms ram harder', () => {
  assert.equal(built({ armR: 10, armL: 10 }, 'ram'), 10);
});

test('the waist helps Acrobatics', () => {
  assert.equal(built({ waist: 10 }, 'acrobatics'), 10);
});

test('a larger core stores more energy', () => {
  assert.deepEqual(Object.keys(CORES).map((core) => reachOf(newRobot(0, { ...spec(), core })).store), [20, 30, 40]);
});

test('a core rolled has a size and no bonus', () => {
  const p = rollPart(new Mulberry32(5), 'core');
  assert.ok(p.kind in CORES && p.bonus === 0);
});

test('a core is named by its size', () => {
  assert.equal(partName({ slot: 'core', bonus: 0, kind: 'medium', make: null }), 'Medium core');
});

/** A robot all in `armor` with a core of that size, its pilot plain and of `level`. */
function suit(size, level = 0) {
  const s = spec();
  return { ...s, pilot: { ...s.pilot, level, likes: undefined }, stats: Object.fromEntries(Object.keys(s.stats).map((k) => [k, 50])), armor: armored(size), core: size };
}

test('heavier armor and a heavier core weigh more', () => {
  assert.deepEqual(['light', 'medium', 'heavy'].map((a) => weight(suit(a))), [0, 10, 20]);
});

test('armor weighs by the piece, an eighth each', () => {
  assert.equal(weight({ ...suit('light'), armor: { ...armored('light'), legR: 'heavy', legL: 'heavy' } }), 5);
});

test('armor burdens an untrained pilot with all its weight', () => {
  assert.equal(burden(suit('heavy')), 20);
});

test('the skill of its armor takes the burden down to half, never below', () => {
  assert.equal(burden(suit('heavy', 10)), 10);
});

test('the skill of its armor makes the robot no lighter', () => {
  assert.equal(weight(suit('heavy', 10)), 20);
});

/** What a pilot with the skills `t`, and −10 in every other, can do. */
const totals = (t) => explore((name) => t[name] ?? -10);

test('Distance Running gives moves', () => {
  assert.deepEqual([totals({}).moves, totals({ 'Distance Running': 15 }).moves], [2, 4]);
});

test('a maneuver is made with the better of its two skills', () => {
  assert.deepEqual(totals({ Climbing: 15, Scaling: 30, Jumping: 14, Sprinting: 5 }).maneuvers, { sprint: 5, above: 30, below: 14, water: -10 });
});

test('two steps of Scaling make a step above land cost one move', () => {
  assert.deepEqual([29, 30].map((n) => totals({ Scaling: n }).costs.above), [2, 1]);
});

test('two steps of Swimming make a step into water cost one move', () => {
  assert.deepEqual([29, 30].map((n) => totals({ Swimming: n }).costs.water), [2, 1]);
});

test('a pilot swims with a step of Swimming', () => {
  assert.deepEqual([14, 15].map((n) => totals({ Swimming: n }).swims), [false, true]);
});

test('a maneuver comes off when the roll, the skill and the ease pass 100', () => {
  assert.deepEqual([maneuver(100 - EASE, 0), maneuver(101 - EASE, 0), maneuver(81 - EASE, 20)], [false, true, true]);
});

/** The first critical in the tables that knocks down and stuns. */
const FELLING = [...SEVERITIES].flatMap((sev) => Array.from({ length: 100 }, (_, i) => lookup('crush', sev, i + 1))).find((c) => c.effects.d && c.effects.s > 0);
/** A robot whose pilot has `skills` in what helps after a blow. */
function trained(skills) {
  const r = newRobot(0, spec());
  percentile.create(r);
  Object.assign(r.build, { acrobatics: -200, tumbling: -200, diving: 0, ...skills });
  return r;
}
/** The same, after a critical that knocks down and stuns. */
function felled(skills) {
  const r = trained(skills);
  percentile.applyCritical(r, FELLING, 'C', 'crush', loaded(50));
  return r;
}

test('a critical that knocks down leaves a clumsy robot down', () => {
  assert.equal(felled({}).down, true);
});

test('Acrobatics gets up', () => {
  assert.equal(felled({ acrobatics: 200 }).down, false);
});

test('a critical stuns a clumsy robot in full', () => {
  assert.equal(felled({}).stun, FELLING.effects.s);
});

test('Tumbling rolls with a blow, a round less stunned', () => {
  assert.equal(felled({ tumbling: 200 }).stun, FELLING.effects.s - 1);
});

test('Diving helps the pilot eject', () => {
  const ejects = (diving) => percentile.eject({ rng: loaded(30) }, trained({ diving }), 'hull');
  assert.deepEqual([ejects(0), ejects(200)], ['hurt', 'safe']);
});
