// The combat lab (stat-lab.html): its stat systems, the skills, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROBOTS, PILOTS, man, manned, PART_IDS, DESTROYED, weaponOf, hurtPart } from '../js/lab/robots.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/lab/criticals.js';
import { STATS, ROBOT_STATS, PILOT_STATS, ROBOT_POINTS, PILOT_POINTS, pointsOf, training, strangeness, injury, statCost, bonus, attackResult, onMap, mapTotal, percentile, build } from '../js/lab/percentile.js';
import { CATEGORIES, SKILLS, MAP_SKILLS, step, costOf } from '../js/lab/skills.js';
import { POINTS, BASE_POINTS, STAT_MIN, STAT_MAX } from '../js/sim/cost.js';
import { hitDamage } from '../js/sim/rules.js';
import { createBattle, current, act, actAi, measure, SYSTEMS } from '../js/lab/battle.js';
import { wireframe } from '../js/lab/wireframe.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('every robot spends exactly what each system gives it', () => {
  assert.deepEqual([...ROBOT_STATS, ...PILOT_STATS].sort(), Object.keys(STATS).sort());
  for (const p of PILOTS) {
    const t = training(p);
    assert.deepEqual(Object.keys(p.stats).sort(), [...PILOT_STATS].sort());
    assert.equal(t.points, PILOT_POINTS, `${p.name}: stat points`);
    assert.ok(t.spent <= t.development, `${p.name}: ${t.spent} of ${t.development} development points`);
    assert.ok(Object.values(p.stats).every((v) => v >= 20 && v <= 100));
  }
  for (const r of ROBOTS) {
    assert.deepEqual(Object.keys(r.stats).sort(), [...ROBOT_STATS].sort());
    assert.equal(pointsOf(r.stats), ROBOT_POINTS, `${r.name}: stat points`);
    assert.equal(sum(r.game), BASE_POINTS, `${r.name}: the game's points`);
    for (const s of POINTS) assert.ok(r.game[s] >= STAT_MIN[s] && r.game[s] <= STAT_MAX[s], `${r.name}: ${s}`);
  }
});

test("stats above 90 cost what the book says, and weapon skills come to a Fighter's", () => {
  assert.deepEqual([90, 92, 98, 100].map(statCost), [90, 94, 154, 190]);
  // The book's own level 1 Fighter has 50 in its first weapon (T-5.8).
  for (const r of manned()) assert.ok(Math.abs(build(r).main - 50) <= 10, `${r.name} ${build(r).main}`);
});

test("the game's system fights by the game's rules: no dice, and a round's damage lands together", () => {
  const b = createBattle('game', 1);
  const t = b.robots.find((r) => r.spec.side === 1);
  act(b, { target: t.id });
  assert.equal(b.system.health(t).left, t.spec.game.hp, 'not yet');
  assert.equal(t.incoming, hitDamage(ROBOTS[0].game.melee, t.spec.game.armor));
  assert.throws(() => act(b, { guard: true }));
  const log = (seed) => { const x = createBattle('game', seed); while (x.winner === null) actAi(x); return x.log; };
  assert.deepEqual(log(1), log(2));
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
  assert.ok(attackResult(120, 'light', saber).severity > attackResult(120, 'heavy', saber).severity, 'and harder to hurt');
});

test('a destroyed arm takes its hand and weapon with it', () => {
  const r = createBattle('percentile', 1).robots[0];
  assert.equal(hurtPart(r, 'armL', DESTROYED), true);
  assert.equal(r.parts.handL, DESTROYED);
  assert.equal(hurtPart(r, 'armL', 1), false, 'only once');
});

test('a critical on a part already gone goes through to the torso', () => {
  const b = createBattle('percentile', 1);
  const t = b.robots[0];
  hurtPart(t, 'handR', DESTROYED);
  const crit = lookup('slash', 'B', 80);
  assert.equal(crit.part, 'handR');
  assert.equal(b.system.applyCritical(t, crit).part, 'torso');
  assert.equal(t.parts.torso, 1);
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
  const b = createBattle('percentile', 7);
  while (!b.robots.some((r) => r.out)) actAi(b);
  const gone = b.robots.find((r) => r.out);
  assert.notEqual(current(b), gone);
  assert.throws(() => act(b, { target: gone.id }));
});

test('neither side starts far ahead', () => {
  const m = measure('percentile', 300);
  assert.ok(m.blue > 0.35 && m.blue < 0.65, `Blue wins ${m.blue}`);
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
  assert.deepEqual([-1, 0, 14, 15, 30].map(step), [-1, 0, 0, 1, 2]);
  for (const r of createBattle('percentile', 1).robots) {
    const m = onMap(r);
    assert.ok(m.vision >= STAT_MIN.vision && m.vision <= STAT_MAX.vision && m.moves >= STAT_MIN.move && m.moves <= STAT_MAX.move, r.spec.name);
    const [sight, run] = [mapTotal(r, 'Observation'), mapTotal(r, 'Distance Running')];
    hurtPart(r, 'sensor', DESTROYED);
    hurtPart(r, 'legR', DESTROYED);
    assert.equal(mapTotal(r, 'Observation'), sight - 15);
    assert.equal(mapTotal(r, 'Distance Running'), run - 16);
    assert.ok(onMap(r).vision < m.vision);
  }
});

test('any pilot can sit in any robot: the body stays, the skills move, and a strange robot costs them', () => {
  assert.throws(() => manned([0, 0, 2, 3, 4, 5]), 'one seat each');
  const [mara, bastion] = [0, 2];
  const own = man(bastion, bastion);
  const swapped = man(bastion, mara);
  assert.deepEqual(ROBOT_STATS.map((s) => swapped.stats[s]), ROBOT_STATS.map((s) => own.stats[s]));
  assert.ok(build(swapped).main < build(own).main - 30, 'never trained with a hammer');
  assert.equal(strangeness(own), 0);
  assert.equal(strangeness({ own: false, stats: { em: 90 } }), 5);
  // A pilot trained with an axe knows something of a saber, its category.
  assert.ok(build(man(0, 3)).main > build(man(0, 1)).main);
  const b = createBattle('percentile', 5, manned([5, 4, 3, 2, 1, 0]));
  while (b.winner === null) actAi(b);
  for (const r of b.robots) assert.equal(r.fate !== null, r.out !== null);
});

test('the pilot sits in the head: hurt there it does everything worse, and it ejects from a lost robot or not', () => {
  const b = createBattle('percentile', 1);
  const r = b.robots[0];
  const ob = () => percentile.figures(b, r)[0][1];
  const before = ob();
  hurtPart(r, 'head', 2);
  assert.equal(injury(r), 10);
  assert.equal(ob(), before - 10);
  const saved = (why) => Array.from({ length: 400 }, () => percentile.eject(b, r, why)).filter((f) => f !== 'lost').length;
  assert.ok(saved('hull') > saved('breach') && saved('breach') > 0);
});

test('each robot has a wireframe with every part', () => {
  for (const spec of ROBOTS) {
    const svg = wireframe(spec);
    for (const p of PART_IDS) assert.ok(svg.includes(`data-part="${p}"`), `${spec.name} ${p}`);
    assert.ok(!/NaN|undefined/.test(svg));
  }
});
