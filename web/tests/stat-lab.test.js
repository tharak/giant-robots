// The combat lab (stat-lab.html): its two stat systems, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ROBOTS, PARTS, PART_IDS, DESTROYED, weaponOf, hurtPart } from '../js/lab/robots.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/lab/criticals.js';
import { STATS, STAT_POINTS, statCost, bonus, attackResult, build as percentileBuild } from '../js/lab/percentile.js';
import { EXPERIENCE, START_MOST, build as ringsBuild, rollKeep, woundRank, toughness, rings } from '../js/lab/rings.js';
import { POINTS, BASE_POINTS, STAT_MIN, STAT_MAX } from '../js/sim/cost.js';
import { hitDamage } from '../js/sim/rules.js';
import { createBattle, current, act, actAi, measure, SYSTEMS } from '../js/lab/battle.js';
import { wireframe } from '../js/lab/wireframe.js';
import { Mulberry32 } from '../js/core/rng.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('every robot spends exactly what each system gives it', () => {
  for (const r of ROBOTS) {
    const p = percentileBuild(r);
    assert.deepEqual(Object.keys(r.percentile.stats).sort(), Object.keys(STATS).sort());
    assert.equal(p.points, STAT_POINTS, `${r.name}: stat points`);
    assert.ok(p.spent <= p.development, `${r.name}: development points`);
    assert.ok(Object.values(r.percentile.stats).every((v) => v >= 20 && v <= 100));
    const l = ringsBuild(r);
    assert.equal(l.spent, EXPERIENCE, `${r.name}: experience`);
    assert.notEqual(r.rings.family, r.rings.school);
    assert.ok([...Object.values(l.traits), ...Object.values(l.skills)].every((v) => v <= START_MOST), `${r.name}: nothing past ${START_MOST}`);
    assert.equal(sum(r.game), BASE_POINTS, `${r.name}: the game's points`);
    for (const s of POINTS) assert.ok(r.game[s] >= STAT_MIN[s] && r.game[s] <= STAT_MAX[s], `${r.name}: ${s}`);
  }
});

test('stats above 90, traits, Void and skills cost what the books say', () => {
  assert.deepEqual([90, 92, 98, 100].map(statCost), [90, 94, 154, 190]);
  const spec = { ...ROBOTS[0], rings: { family: 'agility', school: 'stamina', traits: { reflexes: 3, void: 3 }, skills: { Kenjutsu: 3, Knives: 1 } } };
  assert.equal(ringsBuild(spec).spent, 12 + 18 + (2 + 3) + 1);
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

test('no more Raises than Void', () => {
  const b = createBattle('rings', 1);
  const r = current(b);
  const t = b.robots.find((o) => o.spec.side !== r.spec.side);
  assert.throws(() => act(b, { target: t.id, part: 'sensor' }));
  while (b.winner === null) {
    const o = b.system.choose(b, current(b));
    assert.ok(PARTS[o.part].raises <= current(b).build.traits.void);
    act(b, o);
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
