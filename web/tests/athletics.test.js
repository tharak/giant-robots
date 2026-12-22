// The armor skills, the athletic skills and the robot's core (combat/percentile.js, skills.js, hangar.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { rollRobot, rollPart, partName } from '../js/combat/hangar.js';
import { build, burden, skillOf, skillNow, percentile } from '../js/combat/percentile.js';
import { explore, USED_CATEGORIES, LEARNT_SKILLS } from '../js/combat/skills.js';
import { lookup, SEVERITIES } from '../js/combat/criticals.js';
import { newRobot } from '../js/sim/robots.js';

/** A rolled robot with no core and no set to its name. */
const spec = (seed = 3) => ({ ...rollRobot(new Mulberry32(seed), 1), core: null, sets: {} });
const withCore = (s, category, bonus = 10) => ({ ...s, core: category, items: { ...s.items, core: bonus } });
const learnt = (s, skills) => ({ ...s, pilot: { ...s.pilot, learnt: { categories: s.pilot.learnt.categories, skills: { ...s.pilot.learnt.skills, ...skills } } } });

test('a core adds its bonus to every skill of its category, and to no other', () => {
  const s = spec();
  const run = (x) => skillNow(newRobot(0, x), 'Distance Running');
  assert.equal(run(withCore(s, 'Athletic • Endurance')), run(s) + 10);
  assert.equal(run(withCore(s, 'Subterfuge • Stealth')), run(s));
  assert.equal(build(withCore(s, 'Body Development')).hull, build(s).hull + 10);
  assert.equal(build(withCore(s, 'Self Control')).stun, build(s).stun + 10);
  assert.equal(skillOf(withCore(s, 'Athletic • Brawn'), 'Weight-lifting'), skillOf(s, 'Weight-lifting') + 10);
  // Rolled, a core is for a category in use.
  const rng = new Mulberry32(5);
  for (let i = 0; i < 50; i++) {
    const p = rollPart(rng, 'core');
    assert.ok(USED_CATEGORIES.includes(p.kind), p.kind);
    assert.match(partName(p), /^Core \(/);
  }
});

test('a core for an athletic category helps every skill of it, the ones used in a fight too; the skill of its armor takes its burden off, down to half', () => {
  const s = { ...spec(), armor: 'heavy', attachments: [], core: 'Athletic • Endurance', items: { ...spec().items, core: 10 } };
  const r = (x) => newRobot(0, x);
  const more = { ...s, items: { ...s.items, core: 20 } };
  for (const name of ['Distance Running', 'Scaling', 'Sprinting', 'Swimming']) assert.equal(skillNow(r(more), name), skillNow(r(s), name) + 10, name);
  for (const name of ['Climbing', 'Jumping', 'Observation']) assert.equal(skillNow(r(more), name), skillNow(r(s), name), name);
  const tumbler = { ...s, core: 'Athletic • Gymnastics' };
  assert.equal(skillOf(tumbler, 'Tumbling'), skillOf(s, 'Tumbling') + 10, 'a Gymnastics core helps it roll with a blow');
  assert.equal(r(tumbler).build.acrobatics, r(s).build.acrobatics + 10);
  const rammer = { ...s, core: 'Athletic • Brawn' };
  assert.equal(skillOf(rammer, 'Weight-lifting'), skillOf(s, 'Weight-lifting') + 10, 'a Brawn core rams harder');
  assert.equal(burden({ ...s, armor: 'light' }), 0);
  const trained = learnt(s, { Plate: 30 });
  assert.ok(burden(s) > burden(trained), 'ranks of Plate lighten it');
  assert.equal(burden(trained), 10, 'never below half');
  assert.ok(LEARNT_SKILLS.includes('Plate') && LEARNT_SKILLS.includes('Chain') && LEARNT_SKILLS.includes('Sprinting'));
});

test('Scaling and Jumping are other ways across, Sprinting adds moves and Swimming goes through a nebula', () => {
  const totals = (t) => explore((name) => t[name] ?? -10);
  assert.equal(totals({}).above, null);
  assert.equal(totals({ Scaling: 30 }).above, 1);
  assert.equal(totals({ Climbing: 0, Scaling: 30 }).above, 1);
  assert.equal(totals({ Jumping: 5 }).below, 2);
  assert.deepEqual([totals({}).sprint, totals({ Sprinting: 15 }).sprint, totals({ Sprinting: 30 }).sprint], [0, 1, 2]);
  assert.deepEqual([totals({ Swimming: 14 }).swims, totals({ Swimming: 15 }).swims], [false, true]);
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
