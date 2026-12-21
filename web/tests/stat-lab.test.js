// The combat lab (stat-lab.html): its stat systems, the skills, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROBOTS, PART_IDS, DESTROYED, weaponOf, hurtPart } from '../js/lab/robots.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/lab/criticals.js';
import { STATS, STAT_POINTS, statCost, bonus, attackResult, onMap, mapTotal, build as percentileBuild } from '../js/lab/percentile.js';
import { CATEGORIES, SKILLS, MAP_SKILLS, step, costOf } from '../js/lab/skills.js';
import { POINTS, BASE_POINTS, STAT_MIN, STAT_MAX } from '../js/sim/cost.js';
import { hitDamage } from '../js/sim/rules.js';
import { createBattle, current, act, actAi, measure, SYSTEMS } from '../js/lab/battle.js';
import { wireframe } from '../js/lab/wireframe.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('every robot spends exactly what each system gives it', () => {
  for (const r of ROBOTS) {
    const p = percentileBuild(r);
    assert.deepEqual(Object.keys(r.percentile.stats).sort(), Object.keys(STATS).sort());
    assert.equal(p.points, STAT_POINTS, `${r.name}: stat points`);
    assert.ok(p.spent <= p.development, `${r.name}: development points`);
    assert.ok(Object.values(r.percentile.stats).every((v) => v >= 20 && v <= 100));
    assert.equal(sum(r.game), BASE_POINTS, `${r.name}: the game's points`);
    for (const s of POINTS) assert.ok(r.game[s] >= STAT_MIN[s] && r.game[s] <= STAT_MAX[s], `${r.name}: ${s}`);
  }
});

test("stats above 90 cost what the book says, and weapon skills come to a Fighter's", () => {
  assert.deepEqual([90, 92, 98, 100].map(statCost), [90, 94, 154, 190]);
  // The book's own level 1 Fighter has 50 in its first weapon (T-5.8).
  for (const r of ROBOTS) assert.ok(Math.abs(percentileBuild(r).main - 50) <= 10, r.name);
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

test("the list of skills: every category's stats are real, and robots only buy skills the map uses", () => {
  assert.equal(Object.keys(CATEGORIES).length, 46);
  for (const [id, c] of Object.entries(CATEGORIES)) {
    assert.ok(c.stats[0] === 'realm' || (c.stats.length === 3 && c.stats.every((s) => s in STATS)), id);
    assert.ok(Object.keys(c.skills).length > 0, id);
  }
  for (const s of SKILLS) assert.equal(s.kind === 'none', s.does === '', s.name);
  for (const r of ROBOTS) for (const s of Object.keys(r.learnt.skills)) assert.ok(MAP_SKILLS.includes(s), `${r.name}: ${s}`);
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

test('each robot has a wireframe with every part', () => {
  for (const spec of ROBOTS) {
    const svg = wireframe(spec);
    for (const p of PART_IDS) assert.ok(svg.includes(`data-part="${p}"`), `${spec.name} ${p}`);
    assert.ok(!/NaN|undefined/.test(svg));
  }
});
