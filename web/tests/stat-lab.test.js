// The combat lab (stat-lab.html): the pilots, the skills, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ATTACHMENTS, itemOf, bodyFor, PART_IDS, DESTROYED, weaponOf, hurtPart, armorAt, armored } from '../js/combat/robots.js';
import { ROBOTS, TEST_PILOTS, man, duel } from '../js/combat/suits.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/combat/criticals.js';
import { STATS, weight, reaction, bond, injury, grit, SHAKES, bonus, attackResult, reachOf, noticing, skillNow, percentile, build, USELESS } from '../js/combat/percentile.js';
import { CATEGORIES, SKILLS, step, ranksAt } from '../js/combat/skills.js';
import { createBattle, current, act, actAi, measure } from '../js/lab/battle.js';
import { wireframe } from '../js/combat/wireframe.js';

test('ranks come with the level alone, twice as many in what a pilot favours and in the weapon it knows best', () => {
  assert.deepEqual([0, 1, 4].map((l) => [ranksAt(l), ranksAt(l, true)]), [[0, 0], [1, 2], [4, 8]]);
  const spec = man(0);
  assert.ok(build(spec).main > build({ ...spec, pilot: { ...spec.pilot, trained: ['saber'] } }).main);
  const at = (level) => build({ ...spec, pilot: { ...spec.pilot, level } });
  for (const k of ['main', 'ram', 'stun', 'dodge', 'body', 'acrobatics', 'tumbling', 'diving']) assert.ok(at(0)[k] < at(1)[k] && at(1)[k] < at(5)[k], k);
});

test('a blow is read against the armor of the part it goes for, and of the chest if that part is gone', () => {
  const spec = { ...man(0), armor: { ...armored('light'), chest: 'heavy', legR: 'medium' } };
  assert.deepEqual(['sensor', 'chest', 'legR', 'footR', 'handL'].map((p) => armorAt(spec, p)), ['light', 'heavy', 'medium', 'medium', 'light']);
  const w = weaponOf({ spec, parts: {} });
  const mixed = percentile.oddsOn(40, { spec, parts: {} }, w);
  const [light, heavy] = ['light', 'heavy'].map((a) => percentile.oddsOn(40, { spec: { ...spec, armor: armored(a) }, parts: {} }, w));
  assert.ok(mixed.hit > light.hit && mixed.hit < heavy.hit);
  const limbless = percentile.oddsOn(40, { spec, parts: Object.fromEntries(['armR', 'handR', 'armL', 'handL', 'head', 'sensor', 'waist', 'legR', 'footR', 'legL', 'footL'].map((p) => [p, DESTROYED])) }, w);
  assert.ok(Math.abs(limbless.hit - heavy.hit) < 1e-9, 'only the chest is left');
  // In a fight, the odds are what happens.
  const b = createBattle(3);
  b.robots[1].spec = { ...b.robots[1].spec, armor: spec.armor };
  const odds = percentile.odds(b, b.robots[0], { target: 1 });
  let hit = 0;
  const N = 3000;
  for (let i = 0; i < N; i++) {
    percentile.create(b.robots[1]);
    for (const p of PART_IDS) b.robots[1].parts[p] = 0;
    b.robots[1].out = null;
    percentile.attack(b, b.robots[0], { target: 1 }, (e) => { if (e.hit) hit++; });
  }
  assert.ok(Math.abs(hit / N - odds.hit) < 0.04, `${hit / N}, ${odds.hit}`);
});

test('the critical tables cover 1 to 100 once, and every cell reads', () => {
  for (const [type, rows] of Object.entries(CRITICALS)) {
    let next = 1;
    for (const row of rows) {
      assert.equal(row.from, next, type);
      next = row.to + 1;
      assert.ok(PART_IDS.includes(row.part));
      assert.equal(row.cells.length, SEVERITIES.length);
      row.cells.forEach(parseCell);
    }
    assert.equal(next, 101, type);
  }
  assert.deepEqual(lookup('slash', 'E', 66).effects.k, 0);
  assert.equal(lookup('slash', 'A', 500).roll, 100, 'a roll past the table reads its last row');
  assert.throws(() => parseCell('x3'));
});

test('stat bonuses, and what a total does to each armor', () => {
  assert.deepEqual([100, 99, 90, 70, 50, 1].map(bonus), [10, 9, 5, 1, 0, -9]);
  const saber = weaponOf(createBattle(1).robots[0]);
  assert.equal(attackResult(60, 'light', saber).hits, 0);
  assert.ok(attackResult(60, 'heavy', saber).hits > 0, 'heavy armor is easier to touch');
  assert.ok(attackResult(130, 'light', saber).severity > attackResult(130, 'heavy', saber).severity, 'and harder to hurt');
});

test('a destroyed arm takes its hand and weapon with it', () => {
  const r = createBattle(1).robots[0];
  assert.equal(hurtPart(r, 'armL', DESTROYED), true);
  assert.equal(r.parts.handL, DESTROYED);
  assert.equal(hurtPart(r, 'armL', 1), false, 'only once');
});

test('a critical on a part already gone goes through to the chest', () => {
  const b = createBattle(1);
  const t = b.robots[0];
  hurtPart(t, 'handR', DESTROYED);
  const crit = lookup('slash', 'B', 80);
  assert.equal(crit.part, 'handR');
  assert.equal(b.system.applyCritical(t, crit, 'B').part, 'chest');
  assert.equal(t.parts.chest, 1);
});

test('the same seed is the same fight, and every fight ends', () => {
  const run = () => { const b = createBattle(42); while (b.winner === null) actAi(b); return b; };
  const a = run();
  assert.deepEqual(a.log, run().log);
  assert.ok([0, 1, 'draw'].includes(a.winner));
});

test('a robot out of the fight neither acts nor is a target', () => {
  const b = createBattle(7, [man(0), man(1), man(3, undefined, 1), man(4, undefined, 1)]);
  while (!b.robots.some((r) => r.out)) actAi(b);
  const gone = b.robots.find((r) => r.out);
  assert.notEqual(current(b), gone);
  assert.throws(() => act(b, { target: gone.id }));
});

test('no set is hopeless, and none wins every fight', () => {
  const m = measure(100);
  ROBOTS.forEach((r, i) => assert.ok(m.robots[i] > 0.27 && m.robots[i] < 0.7, `${r.name} wins ${m.robots[i]}`));
  for (const row of m.wins) for (const x of row) assert.ok(x === null || (x > 0.08 && x < 0.92), `a pair at ${x}`);
  assert.ok(m.draws < 0.05);
});

test("the list of skills: every category's stats are real, and only what is in use or could be says what it does", () => {
  assert.equal(Object.keys(CATEGORIES).length, 46);
  for (const [id, c] of Object.entries(CATEGORIES)) {
    assert.ok(c.stats[0] === 'realm' || (c.stats.length === 3 && c.stats.every((s) => s in STATS)), id);
    assert.ok(Object.keys(c.skills).length > 0, id);
  }
  for (const s of SKILLS) assert.equal(s.kind === 'none', s.does === '', s.name);
});

test('what the skills let a robot do stays within what the game allows, and damage takes from it', () => {
  assert.deepEqual([-100, -50, -49, -1, 0, 14, 15, 30].map(step), [-3, -2, -1, -1, 0, 0, 1, 2]);
  for (const r of createBattle(1).robots) {
    const { moves } = reachOf(r);
    assert.ok(moves >= 1 && moves <= 6, r.spec.name);
    const [eyes, run, notices] = [skillNow(r, 'Observation'), skillNow(r, 'Distance Running'), noticing(r)];
    const head = r.spec.items.head;
    hurtPart(r, 'sensor', DESTROYED);
    hurtPart(r, 'head', DESTROYED);
    hurtPart(r, 'legR', DESTROYED);
    assert.equal(skillNow(r, 'Observation'), eyes - 45 - head, 'and what the head added');
    // A lost leg is a useless limb: −100, and the robot can only hobble.
    assert.equal(skillNow(r, 'Distance Running'), run - USELESS - r.spec.items.legR / 2);
    assert.ok(reachOf(r).moves <= 1, r.spec.name);
    assert.ok(noticing(r) <= notices);
  }
});

test('the same pilot sits in both robots, trained the same with whatever they hold', () => {
  const [a, b] = duel(0, 5);
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual([a.side, b.side], [0, 1]);
  assert.deepEqual([a.pilot.trained, b.pilot.trained], [['lance'], ['axe']]);
  assert.equal(a.pilot.level, b.pilot.level);
});

test('an item adds its bonus to what it helps, and loses it as its parts are damaged', () => {
  const b = createBattle(1, duel(0, 5));
  const [aries] = b.robots;
  const ob = () => percentile.figures(b, aries)[0][1];
  assert.equal(ob(), aries.build.main + aries.spec.attachments[0].bonus, 'the lance');
  // The waist serves Gymnastics; the legs, half each, Endurance.
  const [climbs, runs] = [skillNow(aries, 'Climbing'), skillNow(aries, 'Distance Running')];
  hurtPart(aries, 'waist', 2);
  assert.equal(itemOf(aries, 'waist'), 5, 'half of it, two steps down');
  assert.equal(skillNow(aries, 'Climbing'), climbs - 5);
  assert.equal(skillNow(aries, 'Distance Running'), runs);
  hurtPart(aries, 'legR', DESTROYED);
  assert.equal(bodyFor(aries.spec, 'Athletic • Endurance', aries.parts), 5, 'its foot goes with it');
});

test('a slow robot takes the Quickness of its pilot away, never more than there is', () => {
  const [heavy, light] = [1, 2];
  assert.equal(reaction(man(light)), 12 - weight(man(light)));
  assert.equal(reaction(man(heavy)), 0, 'a quick pilot in a slow robot');
  assert.equal(reaction(man(light, TEST_PILOTS.slow)), 0, 'a slow pilot in a quick robot');
  assert.equal(reaction({ armor: armored('heavy'), stats: { qu: 25 } }), -6, 'armor makes no one slower than they are');
});

test('how likely a robot notices one that hides: by Observation, and by Locate Hidden when it only senses it', () => {
  const chance = (robot, pilot, more = {}) => noticing({ spec: { ...man(robot, pilot), ...more }, parts: {} });
  for (let i = 0; i < ROBOTS.length; i++) assert.ok(chance(i) >= 0.05 && chance(i) < 0.5, `${ROBOTS[i].name}: ${chance(i)}`);
  assert.ok(chance(4) > chance(4, TEST_PILOTS.distracted));
  // A sensor helps both.
  assert.ok(chance(4, undefined, { attachments: [...man(4).attachments, { kind: 'sensor', bonus: 20, on: 'onHead' }] }) > chance(4));
});

test("Empathy's bonus counts on every skill, and nothing else", () => {
  const spec = man(0);
  const close = { ...spec, stats: { ...spec.stats, em: 90 } };
  assert.equal(bond(close) - bond(spec), 5);
  assert.deepEqual(['main', 'ram', 'stun'].map((k) => build(close)[k] - build(spec)[k]), [5, 5, 5]);
  assert.equal(build(close).hull, build(spec).hull);
});

test('criticals wound the pilot, who does everything worse, is knocked out, and ejects from a lost robot or not', () => {
  const b = createBattle(1);
  const r = b.robots[0];
  const ob = () => percentile.figures(b, r)[0][1];
  const before = ob();
  hurtPart(r, 'head', 2);
  assert.equal(ob(), before, 'damage to the head is only the robot\'s');
  const crit = lookup('slash', 'C', 1);
  b.system.applyCritical(r, crit, 'C');
  assert.equal(injury(r), 6);
  assert.equal(ob(), before - 6 - crit.effects.p);
  assert.ok(SHAKES.E < grit(r.spec), 'never by one critical');
  const saved = (why) => Array.from({ length: 400 }, () => percentile.eject(b, r, why)).filter((f) => f !== 'lost').length;
  assert.equal(saved('hull'), 400, 'only a reactor kills');
  assert.ok(saved('breach') < 400 && saved('breach') > 0);
  r.wounds = grit(r.spec);
  percentile.checkOut(b, r, () => {});
  assert.deepEqual([r.out, r.fate], ['pilot', 'hurt']);
});
