// The combat lab (stat-lab.html): its two stat systems, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROBOTS, PART_IDS, DESTROYED, weaponOf, hurtPart } from '../js/lab/robots.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/lab/criticals.js';
import { STATS, bonus, attackResult } from '../js/lab/percentile.js';
import { RINGS, TRAITS, rollKeep, woundRank, toughness, rings } from '../js/lab/rings.js';
import { createBattle, current, act, actAi, measure } from '../js/lab/battle.js';
import { wireframe } from '../js/lab/wireframe.js';
import { Mulberry32 } from '../js/core/rng.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('ten stats in each system, spread over the same total for every robot', () => {
  assert.equal(Object.keys(STATS).length, 10);
  assert.equal(Object.keys(RINGS).length, 5);
  assert.deepEqual(Object.values(RINGS).flatMap((r) => r.traits), Object.keys(TRAITS));
  for (const r of ROBOTS) {
    assert.deepEqual(Object.keys(r.percentile).sort(), Object.keys(STATS).sort());
    assert.deepEqual(Object.keys(r.rings), Object.keys(TRAITS));
    assert.equal(sum(r.percentile), sum(ROBOTS[0].percentile), r.name);
    assert.equal(sum(r.rings), sum(ROBOTS[0].rings), r.name);
  }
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

test('rolling and keeping: a die at least, and more dice kept roll more', () => {
  const rng = new Mulberry32(3);
  const mean = (r, k) => Array.from({ length: 800 }, () => rollKeep(rng, r, k)).reduce((a, b) => a + b) / 800;
  assert.ok(rollKeep(rng, 0, 0) >= 1);
  assert.ok(mean(6, 3) > mean(6, 2));
  assert.ok(mean(12, 3) > mean(10, 3), 'dice past ten become kept dice');
});

test('aiming costs Raises, and wears down the part and the robot', () => {
  const b = createBattle('rings', 1);
  const r = current(b);
  const t = b.robots.find((o) => o.spec.side !== r.spec.side);
  const hit = (part) => rings.odds(b, r, { target: t.id, part }).hit;
  assert.ok(hit('torso') > hit('armR') && hit('armR') > hit('handR') && hit('handR') > hit('head') && hit('head') >= hit('sensor'));
  assert.equal(rings.wound(t, 'handR', toughness(t, 'handR')), true);
  assert.equal(t.parts.handR, DESTROYED);
  assert.notEqual(weaponOf(t).name, t.spec.main);
  assert.equal(woundRank(t).name, 'Healthy', 'a hand is lost well before the robot is');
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
  for (const system of ['percentile', 'rings']) {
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

test('neither side starts far ahead in either system', () => {
  for (const system of ['percentile', 'rings']) {
    const m = measure(system, 300);
    assert.ok(m.blue > 0.35 && m.blue < 0.65, `${system}: Blue wins ${m.blue}`);
    assert.ok(m.draws < 0.05);
  }
});

test('each robot has a wireframe with every part', () => {
  for (const spec of ROBOTS) {
    const svg = wireframe(spec);
    for (const p of PART_IDS) assert.ok(svg.includes(`data-part="${p}"`), `${spec.name} ${p}`);
    assert.ok(!/NaN|undefined/.test(svg));
  }
});
