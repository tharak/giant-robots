// The combat lab (stat-lab.html): its stat systems, the skills, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROBOTS, PILOTS, TEST_PILOT, TEST_PILOTS, ITEMS, ITEM_POINTS, ITEM_MOST, pointsIn, itemOf, bodyFor, man, duel, PART_IDS, DESTROYED, weaponOf, hurtPart } from '../js/combat/robots.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/combat/criticals.js';
import { STATS, STAT_POINTS, training, reaction, bond, injury, grit, SHAKES, statCost, bonus, attackResult, onMap, mapTotal, percentile, build, USELESS } from '../js/combat/percentile.js';
import { CATEGORIES, SKILLS, MAP_SKILLS, step, costOf } from '../js/combat/skills.js';
import { createBattle, current, act, actAi, measure, SYSTEMS } from '../js/lab/battle.js';
import { wireframe } from '../js/combat/wireframe.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('every pilot spends exactly what it is given, and every robot has items worth the same', () => {
  const everyone = [...PILOTS, ...Object.values(TEST_PILOTS).flatMap((p) => ROBOTS.map((_, i) => man(i, p).pilot))];
  for (const p of everyone) {
    const t = training(p);
    assert.deepEqual(Object.keys(p.stats).sort(), Object.keys(STATS).sort());
    assert.equal(t.points, STAT_POINTS, `${p.name}: stat points`);
    assert.ok(t.spent <= t.development, `${p.name}: ${t.spent} of ${t.development} development points`);
    assert.ok(Object.values(p.stats).every((v) => v >= 20 && v <= 100));
  }
  for (const r of ROBOTS) {
    assert.ok(!('stats' in r), `${r.name}: a robot has no stats`);
    assert.deepEqual(Object.keys(r.items), Object.keys(ITEMS));
    assert.equal(pointsIn(r), ITEM_POINTS, `${r.name}: items`);
    assert.ok([...Object.values(r.items), ...r.attachments.map((a) => a.bonus)].every((n) => n >= 0 && n <= ITEM_MOST && n % 5 === 0), r.name);
  }
});

test("stats above 90 cost what the book says, and weapon skills come to a Fighter's", () => {
  assert.deepEqual([90, 92, 98, 100].map(statCost), [90, 94, 154, 190]);
  // The book's own level 1 Fighter has 50 in its first weapon (T-5.8).
  for (const r of ROBOTS.map((_, i) => man(i, PILOTS[i]))) assert.ok(Math.abs(build(r).main - 50) <= 10, `${r.name} ${build(r).main}`);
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
  const saber = weaponOf(createBattle('percentile', 1).robots[0]);
  assert.equal(attackResult(60, 'light', saber).hits, 0);
  assert.ok(attackResult(60, 'heavy', saber).hits > 0, 'heavy armor is easier to touch');
  assert.ok(attackResult(130, 'light', saber).severity > attackResult(130, 'heavy', saber).severity, 'and harder to hurt');
});

test('a destroyed arm takes its hand and weapon with it', () => {
  const r = createBattle('percentile', 1).robots[0];
  assert.equal(hurtPart(r, 'armL', DESTROYED), true);
  assert.equal(r.parts.handL, DESTROYED);
  assert.equal(hurtPart(r, 'armL', 1), false, 'only once');
});

test('a critical on a part already gone goes through to the chest', () => {
  const b = createBattle('percentile', 1);
  const t = b.robots[0];
  hurtPart(t, 'handR', DESTROYED);
  const crit = lookup('slash', 'B', 80);
  assert.equal(crit.part, 'handR');
  assert.equal(b.system.applyCritical(t, crit, 'B').part, 'chest');
  assert.equal(t.parts.chest, 1);
});

test('the same seed is the same fight, and every fight ends', () => {
  for (const system of Object.keys(SYSTEMS)) {
    const run = () => { const b = createBattle(system, 42); while (b.winner === null) actAi(b); return b; };
    const a = run();
    assert.deepEqual(a.log, run().log);
    assert.ok([0, 1, 'draw'].includes(a.winner));
  }
});

test('a robot out of the fight neither acts nor is a target', () => {
  const b = createBattle('percentile', 7, [man(0), man(1), man(3, undefined, 1), man(4, undefined, 1)]);
  while (!b.robots.some((r) => r.out)) actAi(b);
  const gone = b.robots.find((r) => r.out);
  assert.notEqual(current(b), gone);
  assert.throws(() => act(b, { target: gone.id }));
});

test('no robot is far ahead of the others, whatever two fight', () => {
  const m = measure('percentile', 300);
  ROBOTS.forEach((r, i) => assert.ok(m.robots[i] > 0.42 && m.robots[i] < 0.58, `${r.name} wins ${m.robots[i]}`));
  for (const row of m.wins) for (const x of row) assert.ok(x === null || (x > 0.3 && x < 0.7), `a pair at ${x}`);
  assert.ok(m.draws < 0.05);
});

test("the list of skills: every category's stats are real, and pilots only buy skills the map uses", () => {
  assert.equal(Object.keys(CATEGORIES).length, 46);
  for (const [id, c] of Object.entries(CATEGORIES)) {
    assert.ok(c.stats[0] === 'realm' || (c.stats.length === 3 && c.stats.every((s) => s in STATS)), id);
    assert.ok(Object.keys(c.skills).length > 0, id);
  }
  for (const s of SKILLS) assert.equal(s.kind === 'none', s.does === '', s.name);
  for (const p of PILOTS) for (const s of Object.keys(p.learnt.skills)) assert.ok(MAP_SKILLS.includes(s), `${p.name}: ${s}`);
  assert.equal(costOf({ categories: { Communications: 3 }, skills: { Observation: 2 } }), 9 + 7);
  assert.throws(() => costOf({ categories: {}, skills: { Observation: 3 } }), 'two ranks a level');
});

test('skills on the map stay within what the game allows, and damage takes from them', () => {
  assert.deepEqual([-100, -50, -49, -1, 0, 14, 15, 30].map(step), [-3, -2, -1, -1, 0, 0, 1, 2]);
  for (const r of createBattle('percentile', 1).robots) {
    const m = onMap(r);
    assert.ok(m.vision >= 1 && m.vision <= 6 && m.moves >= 1 && m.moves <= 4, r.spec.name);
    const [sight, run] = [mapTotal(r, 'Observation'), mapTotal(r, 'Distance Running')];
    const sensor = r.spec.attachments.find((a) => a.kind === 'sensor')?.bonus ?? 0;
    hurtPart(r, 'sensor', DESTROYED);
    hurtPart(r, 'head', DESTROYED);
    hurtPart(r, 'legR', DESTROYED);
    assert.equal(mapTotal(r, 'Observation'), sight - 45 - sensor, 'the sensor on the head goes with it');
    // A lost leg is a useless limb: −100, and the robot is left with no moves.
    assert.equal(mapTotal(r, 'Distance Running'), run - USELESS);
    assert.ok(onMap(r).moves <= 0, r.spec.name);
    assert.ok(onMap(r).detects < m.detects);
  }
});

test('the same pilot sits in both robots, trained the same with whatever they hold', () => {
  const [a, b] = duel(0, 5);
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual([a.side, b.side], [0, 1]);
  assert.deepEqual([Object.values(a.pilot.weapons)[0], Object.values(b.pilot.weapons)[0]], [[2, 2], [2, 2]]);
});

test('an item adds its bonus to the skills it is used with, and loses it as its parts are damaged', () => {
  const b = createBattle('percentile', 1, duel(0, 5));
  const [atlas] = b.robots;
  const ob = () => percentile.figures(b, atlas)[0][1];
  assert.equal(ob(), atlas.build.main + atlas.spec.items.armR + 5, 'the right arm, and its saber +5');
  assert.equal(atlas.build.hull, atlas.build.body + atlas.spec.items.chest);
  // Atlas's core serves Brawn: Jumping.
  const whole = mapTotal(atlas, 'Jumping');
  hurtPart(atlas, 'chest', 2);
  assert.equal(itemOf(atlas, 'core'), 5, 'half of it, two steps down');
  assert.equal(mapTotal(atlas, 'Jumping'), whole - 5);
  assert.equal(bodyFor(atlas.spec, 'Climbing', atlas.parts), 5);
  hurtPart(atlas, 'legR', DESTROYED);
  assert.equal(bodyFor(atlas.spec, 'Climbing', atlas.parts), 0, 'its foot goes with it');
});

test('a slow robot takes the Quickness of its pilot away, never more than there is', () => {
  const [lancer, bastion] = [1, 2];
  assert.equal(reaction(man(lancer)), 12);
  assert.equal(reaction(man(bastion)), 0, 'a quick pilot in a slow robot');
  assert.equal(reaction(man(lancer, TEST_PILOTS.slow)), 0, 'a slow pilot in a quick robot');
  assert.equal(reaction({ armor: 'heavy', stats: { qu: 25 } }), -6, 'armor makes no one slower than they are');
});

test('the sensor detects further than its pilot sees; there the pilot may miss the warning', () => {
  const map = (robot, pilot) => onMap({ spec: man(robot, pilot), parts: {} });
  const titan = map(4);
  assert.deepEqual([titan.vision, titan.detects], [3, 5]);
  assert.ok(titan.notices > 0.3 && titan.notices < 0.8);
  const missed = map(4, TEST_PILOTS.distracted);
  assert.ok(missed.vision < titan.vision && missed.detects < titan.detects && missed.notices < titan.notices);
  assert.equal(map(1).detects, map(1).vision, 'no bonus, no warnings');
});

test("Empathy's bonus counts on every skill, and nothing else in a robot the pilot has not learnt", () => {
  const spec = man(0);
  const close = { ...spec, stats: { ...spec.stats, em: 90 } };
  assert.equal(bond(close) - bond(spec), 5);
  assert.deepEqual(['main', 'ram', 'stun'].map((k) => build(close)[k] - build(spec)[k]), [5, 5, 5]);
  assert.equal(build(close).hull, build(spec).hull);
});

test('criticals wound the pilot, who does everything worse, is knocked out, and ejects from a lost robot or not', () => {
  const b = createBattle('percentile', 1);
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

test('each robot has a wireframe with every part', () => {
  for (const spec of ROBOTS) {
    const svg = wireframe(spec);
    for (const p of PART_IDS) assert.ok(svg.includes(`data-part="${p}"`), `${spec.name} ${p}`);
    assert.ok(!/NaN|undefined/.test(svg));
  }
});
