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

/** A rolled robot with no attachment and no set to its name, its parts plain. */
const spec = (seed = 3) => { const s = rollRobot(new Mulberry32(seed), 1); return { ...s, attachments: [], sets: {}, items: Object.fromEntries(Object.keys(s.items).map((k) => [k, 0])) }; };
const wear = (s, bonuses) => ({ ...s, items: { ...s.items, ...bonuses } });

test('a body part adds its bonus to every skill of its categories, and to no other; an arm or a leg half of it', () => {
  const s = spec();
  const now = (x, name) => skillNow(newRobot(0, x), name);
  const more = (bonuses) => [...LEARNT_SKILLS].filter((k) => now(wear(s, bonuses), k) !== now(s, k)).map((k) => [k, now(wear(s, bonuses), k) - now(s, k)]);
  const of = (category, n) => SKILLS.filter((k) => LEARNT_SKILLS.includes(k.name) && category.includes(k.category)).map((k) => [k.name, n]);
  assert.deepEqual(more({ head: 10 }), of(ITEMS.head.helps, 10));
  assert.deepEqual(more({ waist: 20 }), of(['Athletic • Gymnastics'], 20));
  assert.deepEqual(more({ legR: 10 }), of(['Athletic • Endurance'], 5));
  assert.deepEqual(more({ legR: 10, legL: 20 }), of(['Athletic • Endurance'], 15));
  assert.deepEqual(more({ armR: 10, armL: 10 }), of(['Athletic • Brawn'], 10));
  assert.deepEqual(more({ chest: 25 }), []);
  assert.equal(build(wear(s, { chest: 25 })).hull, build(s).hull + 25);
  assert.equal(build(wear(s, { armR: 10, armL: 10 })).ram, build(s).ram + 10, 'and rams harder');
  assert.equal(build(wear(s, { waist: 10 })).acrobatics, build(s).acrobatics + 10);
});

test('a core helps no skill: it weighs, and a larger one stores more energy', () => {
  const stores = (core) => reachOf(newRobot(0, { ...spec(), core })).store;
  assert.deepEqual(Object.keys(CORES).map(stores), [16, 24, 32]);
  const rng = new Mulberry32(5);
  for (let i = 0; i < 50; i++) {
    const p = rollPart(rng, 'core');
    assert.ok(p.kind in CORES && p.bonus === 0);
    assert.match(partName(p), /^(Light|Medium|Heavy) core$/);
  }
});

test('what a robot wears weighs by the piece, an eighth each; the skill of its armor takes it off maneuvers, down to half', () => {
  const clumsy = { ...spec(), pilot: { ...spec().pilot, level: 0, likes: undefined }, stats: Object.fromEntries(Object.keys(spec().stats).map((k) => [k, 50])) };
  const suit = (armor, core = 'light', s = clumsy) => ({ ...s, armor: armored(armor), core });
  assert.deepEqual([suit('light'), suit('medium', 'medium'), suit('heavy', 'heavy')].map(weight), [0, 10, 20]);
  assert.equal(weight({ ...suit('light'), armor: { ...armored('light'), legR: 'heavy', legL: 'heavy' } }), 5);
  assert.equal(burden(suit('heavy', 'heavy')), 20, 'untrained');
  const sergeant = { ...clumsy, pilot: { ...clumsy.pilot, level: 10 } };
  assert.equal(burden(suit('heavy', 'heavy', sergeant)), 10, 'never below half');
  assert.equal(weight(suit('heavy', 'heavy', sergeant)), 20, 'Quickness loses it all the same');
});

test('running takes no dice; a sprint, a climb and a glide do, with the better of two skills', () => {
  const totals = (t) => explore((name) => t[name] ?? -10);
  assert.deepEqual([totals({}).moves, totals({ 'Distance Running': 15 }).moves], [2, 4]);
  assert.deepEqual(totals({ Climbing: 15, Scaling: 30, Jumping: 14, Sprinting: 5 }).maneuvers, { sprint: 5, above: 30, below: 14, water: -10 });
  assert.deepEqual([totals({ Scaling: 29 }).costs.above, totals({ Scaling: 30 }).costs.above, totals({}).costs.below, totals({ Swimming: 30 }).costs.water], [2, 1, 2, 1]);
  assert.deepEqual([totals({ Swimming: 14 }).swims, totals({ Swimming: 15 }).swims], [false, true]);
  assert.deepEqual([maneuver(100 - EASE, 0), maneuver(101 - EASE, 0), maneuver(81 - EASE, 20)], [false, true, true]);
});

test('Acrobatics gets up, Tumbling rolls with a blow, and Diving helps the pilot eject', () => {
  let down = null;
  for (const sev of SEVERITIES) for (let roll = 1; roll <= 100 && !down; roll++) for (const type of ['crush', 'slash', 'puncture']) {
    const c = lookup(type, sev, roll);
    if (c.effects.d && c.effects.s > 0) { down = c; break; }
  }
  assert.ok(down, 'some critical knocks down and stuns');
  const t = (skill) => {
    const r = newRobot(0, spec());
    percentile.create(r);
    Object.assign(r.build, { acrobatics: skill, tumbling: skill });
    return r;
  };
  const clumsy = t(-200);
  percentile.applyCritical(clumsy, down, 'C', 'crush', new Mulberry32(1));
  assert.equal(clumsy.down, true);
  assert.equal(clumsy.stun, down.effects.s);
  const nimble = t(200);
  percentile.applyCritical(nimble, down, 'C', 'crush', new Mulberry32(1));
  assert.equal(nimble.down, false);
  assert.equal(nimble.stun, down.effects.s - 1);
  // A diver ejects safe more often.
  const ejects = (diving) => {
    const battle = { rng: new Mulberry32(9) };
    const r = t(0);
    r.build.diving = diving;
    return Array.from({ length: 300 }, () => percentile.eject(battle, r, 'breach')).filter((f) => f === 'safe').length;
  };
  assert.ok(ejects(40) > ejects(0));
});
