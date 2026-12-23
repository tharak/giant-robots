// The combat lab (stat-lab.html): the pilots, the skills, the critical tables and the fights.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { itemOf, bodyFor, PART_IDS, DESTROYED, weaponOf, hurtPart, armorAt, armored } from '../js/combat/robots.js';
import { ROBOTS, TEST_PILOTS, man, duel } from '../js/combat/suits.js';
import { CRITICALS, SEVERITIES, parseCell, lookup } from '../js/combat/criticals.js';
import { STATS, weight, reaction, bond, injury, grit, SHAKES, bonus, attackResult, reachOf, noticing, skillNow, percentile, build, USELESS } from '../js/combat/percentile.js';
import { CATEGORIES, SKILLS, step, ranksAt } from '../js/combat/skills.js';
import { createBattle, current, act, actAi } from '../js/lab/battle.js';
import { loaded } from './robots.js';

test('ranks come with the level', () => {
  assert.deepEqual([0, 1, 4].map((l) => ranksAt(l)), [0, 1, 4]);
});

test('a pilot has twice as many ranks in what it favours', () => {
  assert.deepEqual([0, 1, 4].map((l) => ranksAt(l, true)), [0, 2, 8]);
});

test('a pilot is better with the weapon it knows best', () => {
  const spec = man(0);
  assert.ok(build(spec).main > build({ ...spec, pilot: { ...spec.pilot, trained: ['saber'] } }).main);
});

test('every figure of a robot grows with the level of its pilot', () => {
  const spec = man(0);
  const [none, one, five] = [0, 1, 5].map((level) => build({ ...spec, pilot: { ...spec.pilot, level } }));
  for (const k of ['main', 'ram', 'stun', 'dodge', 'body', 'acrobatics', 'tumbling', 'diving']) assert.ok(none[k] < one[k] && one[k] < five[k], k);
});

/** A robot in light armor but for a heavy chest and a medium right leg. */
const patched = { ...man(0), armor: { ...armored('light'), chest: 'heavy', legR: 'medium' } };
/** The odds of an attack of 40 on `spec` with `parts` damaged. */
const oddsOn = (spec, parts = {}) => percentile.oddsOn(40, { spec, parts }, weaponOf({ spec: patched, parts: {} }));

test('each part has the armor of its own piece', () => {
  assert.deepEqual(['sensor', 'chest', 'legR', 'footR', 'handL'].map((p) => armorAt(patched, p)), ['light', 'heavy', 'medium', 'medium', 'light']);
});

test('the odds on mixed armor are between those on its lightest and its heaviest', () => {
  const [light, heavy] = ['light', 'heavy'].map((a) => oddsOn({ ...patched, armor: armored(a) }).hit);
  const { hit } = oddsOn(patched);
  assert.ok(hit > light && hit < heavy);
});

test('a blow for a part that is gone is read against the armor of the chest', () => {
  const gone = Object.fromEntries(['armR', 'handR', 'armL', 'handL', 'head', 'sensor', 'waist', 'legR', 'footR', 'legL', 'footL'].map((p) => [p, DESTROYED]));
  assert.ok(Math.abs(oddsOn(patched, gone).hit - oddsOn({ ...patched, armor: armored('heavy') }).hit) < 1e-9);
});

test('the odds of a hit are the share of the dice that hit', () => {
  // Every first die with every die for the part; a die that is rolled on adds or takes 50.
  let hit = 0;
  const b = createBattle(3);
  const [a, t] = b.robots;
  t.spec = { ...t.spec, armor: patched.armor };
  const odds = percentile.odds(b, a, { target: 1 });
  const fresh = structuredClone({ ...t, spec: null });
  for (let first = 1; first <= 100; first++) for (let part = 1; part <= 100; part++) {
    Object.assign(t, structuredClone(fresh), { spec: t.spec });
    b.rng = first <= 5 || first >= 96 ? loaded(first, 50, part, 50) : loaded(first, part, 50);
    percentile.attack(b, a, { target: 1 }, (e) => { if (e.hit) hit++; });
  }
  assert.ok(Math.abs(hit / 10000 - odds.hit) < 0.01, `${hit / 10000}, ${odds.hit}`);
});

test('the critical tables cover 1 to 100 once', () => {
  for (const [type, rows] of Object.entries(CRITICALS)) assert.deepEqual(rows.flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i)), Array.from({ length: 100 }, (_, i) => i + 1), type);
});

test('every row of the critical tables is for a part of a robot', () => {
  assert.ok(Object.values(CRITICALS).flat().every((r) => PART_IDS.includes(r.part)));
});

test('every row of the critical tables has a cell for each severity, and all read', () => {
  for (const row of Object.values(CRITICALS).flat()) assert.equal(row.cells.map(parseCell).length, SEVERITIES.length);
});

test('a critical whose reactor blows at once says so', () => {
  assert.equal(lookup('slash', 'E', 66).effects.k, 0);
});

test('a roll past the critical table reads its last row', () => {
  assert.equal(lookup('slash', 'A', 500).roll, 100);
});

test('a cell that makes no sense is refused', () => {
  assert.throws(() => parseCell('x3'));
});

test('a stat gives a bonus, or takes one', () => {
  assert.deepEqual([100, 99, 90, 70, 50, 1].map(bonus), [10, 9, 5, 1, 0, -9]);
});

test('heavy armor is easier to touch than light', () => {
  const saber = weaponOf(createBattle(1).robots[0]);
  assert.ok(attackResult(60, 'heavy', saber).hits > attackResult(60, 'light', saber).hits);
});

test('heavy armor is harder to hurt than light', () => {
  const saber = weaponOf(createBattle(1).robots[0]);
  assert.ok(attackResult(130, 'light', saber).severity > attackResult(130, 'heavy', saber).severity);
});

test('a destroyed arm takes its hand with it', () => {
  const r = createBattle(1).robots[0];
  hurtPart(r, 'armL', DESTROYED);
  assert.equal(r.parts.handL, DESTROYED);
});

test('a part is destroyed only once', () => {
  const r = createBattle(1).robots[0];
  assert.deepEqual([hurtPart(r, 'armL', DESTROYED), hurtPart(r, 'armL', 1)], [true, false]);
});

test('a critical on a part already gone goes through to the chest', () => {
  const b = createBattle(1);
  const [t] = b.robots;
  hurtPart(t, 'handR', DESTROYED);
  // This one is for the right hand.
  assert.equal(b.system.applyCritical(t, lookup('slash', 'B', 80), 'B').part, 'chest');
});

test('the same seed is the same exchange of blows', () => {
  const log = () => { const b = createBattle(42); actAi(b); actAi(b); return b.log; };
  assert.deepEqual(log(), log());
});

test('a fight ends when one side is out', () => {
  const b = createBattle(42);
  b.robots[1].taken = b.robots[1].build.hull;
  percentile.checkOut(b, b.robots[1], () => {});
  actAi(b);
  assert.equal(b.winner, 0);
});

/** Two against two, the robot whose turn is next and a rival's out of the fight. */
function twoOut() {
  const b = createBattle(7, [man(0), man(1), man(3, undefined, 1), man(4, undefined, 1)]);
  const gone = b.robots.find((r) => r.spec.side !== current(b).spec.side);
  gone.out = 'hull';
  return { b, gone };
}

test('a robot out of the fight is no target', () => {
  const { b, gone } = twoOut();
  assert.throws(() => act(b, { target: gone.id }));
});

test('a robot out of the fight does not act', () => {
  const { b, gone } = twoOut();
  const acted = [];
  for (let i = 0; i < 4; i++) { acted.push(current(b)); actAi(b); }
  assert.ok(!acted.includes(gone));
});

test('the list has the 46 categories of the book', () => {
  assert.equal(Object.keys(CATEGORIES).length, 46);
});

test('the stats of every category are real', () => {
  for (const [id, c] of Object.entries(CATEGORIES)) assert.ok(c.stats[0] === 'realm' || (c.stats.length === 3 && c.stats.every((s) => s in STATS)), id);
});

test('every category has skills', () => {
  assert.deepEqual(Object.keys(CATEGORIES).filter((id) => Object.keys(CATEGORIES[id].skills).length === 0), []);
});

test('only a skill in use, or that could be, says what it does', () => {
  for (const s of SKILLS) assert.equal(s.kind === 'none', s.does === '', s.name);
});

/** The first robot of the lab, whole, and the same with `lost` destroyed. */
function losing(...lost) {
  const [whole] = createBattle(1).robots;
  const [r] = createBattle(1).robots;
  for (const p of lost) hurtPart(r, p, DESTROYED);
  return { whole, r, items: r.spec.items };
}

test('a skill gives a step at 15 and at 30, and takes one below 0 and at −50 and −100', () => {
  assert.deepEqual([-100, -50, -49, -1, 0, 14, 15, 30].map(step), [-3, -2, -1, -1, 0, 0, 1, 2]);
});

test('every robot of the lab has 1 to 6 moves', () => {
  for (const spec of ROBOTS.map((_, i) => man(i))) { const { moves } = reachOf({ spec, parts: {} }); assert.ok(moves >= 1 && moves <= 6, spec.name); }
});

test('a robot with no head or sensor observes worse', () => {
  const { whole, r, items } = losing('sensor', 'head');
  assert.equal(skillNow(r, 'Observation'), skillNow(whole, 'Observation') - 45 - items.head);
});

test('a robot with no head or sensor notices less', () => {
  const { whole, r } = losing('sensor', 'head');
  assert.ok(noticing(r) < noticing(whole));
});

test('a lost leg is a useless limb: 100 off what needs it', () => {
  const { whole, r, items } = losing('legR');
  assert.equal(skillNow(r, 'Distance Running'), skillNow(whole, 'Distance Running') - USELESS - items.legR / 2);
});

test('a robot with a lost leg can only hobble', () => {
  assert.ok(reachOf(losing('legR').r).moves <= 1);
});

test('the same pilot sits in both robots of a duel', () => {
  const [a, b] = duel(0, 5);
  assert.deepEqual([a.stats, a.pilot.level], [b.stats, b.pilot.level]);
});

test('the robots of a duel are on two sides', () => {
  assert.deepEqual(duel(0, 5).map((r) => r.side), [0, 1]);
});

test('each pilot of a duel knows best the weapon they hold', () => {
  assert.deepEqual(duel(0, 5).map((r) => r.pilot.trained), [['lance'], ['axe']]);
});

/** The Aries of a duel, with `damage` done to its parts. */
function aries(damage = {}) {
  const b = createBattle(1, duel(0, 5));
  const [r] = b.robots;
  for (const [p, steps] of Object.entries(damage)) hurtPart(r, p, steps);
  return { b, r };
}

test('a weapon adds its bonus to the attack', () => {
  const { b, r } = aries();
  assert.equal(percentile.figures(b, r)[0][1], r.build.main + r.spec.attachments[0].bonus);
});

test('an item two steps down gives half of its bonus', () => {
  assert.equal(itemOf(aries({ waist: 2 }).r, 'waist'), itemOf(aries().r, 'waist') / 2);
});

test('a skill loses what a damaged item gave it', () => {
  // The waist serves Gymnastics.
  assert.equal(skillNow(aries({ waist: 2 }).r, 'Climbing'), skillNow(aries().r, 'Climbing') - 5);
});

test('damage to an item leaves the skills it does not help', () => {
  assert.equal(skillNow(aries({ waist: 2 }).r, 'Distance Running'), skillNow(aries().r, 'Distance Running'));
});

test('a leg destroyed gives nothing, and the other still its half', () => {
  const { r } = aries({ legR: DESTROYED });
  assert.equal(bodyFor(r.spec, 'Athletic • Endurance', r.parts), 5);
});

const [LIGHT, HEAVY] = [2, 1];

test('the weight of a robot takes from the Quickness of its pilot', () => {
  assert.equal(reaction(man(LIGHT)), 12 - weight(man(LIGHT)));
});

test('a quick pilot in a slow robot has no Quickness left, and no less', () => {
  assert.equal(reaction(man(HEAVY)), 0);
});

test('a slow pilot in a quick robot is no quicker', () => {
  assert.equal(reaction(man(LIGHT, TEST_PILOTS.slow)), 0);
});

test('armor makes no pilot slower than they are', () => {
  assert.equal(reaction({ armor: armored('heavy'), stats: { qu: 25 } }), -6);
});

/** How likely the robot `i` of the lab notices one that hides. */
const notices = (i, pilot, more = {}) => noticing({ spec: { ...man(i, pilot), ...more }, parts: {} });

test('every robot of the lab may notice one that hides, but likely does not', () => {
  for (let i = 0; i < ROBOTS.length; i++) assert.ok(notices(i) >= 0.05 && notices(i) < 0.5, `${ROBOTS[i].name}: ${notices(i)}`);
});

test('a distracted pilot notices less', () => {
  assert.ok(notices(4, TEST_PILOTS.distracted) < notices(4));
});

test('a sensor helps to notice', () => {
  assert.ok(notices(4, undefined, { attachments: [...man(4).attachments, { kind: 'sensor', bonus: 20, on: 'onHead' }] }) > notices(4));
});

const plain = man(0);
const close = { ...plain, stats: { ...plain.stats, em: 90 } };

test("Empathy's bonus is the bond of a pilot with the robot", () => {
  assert.equal(bond(close) - bond(plain), 5);
});

test("Empathy's bonus counts on every skill", () => {
  assert.deepEqual(['main', 'ram', 'stun'].map((k) => build(close)[k] - build(plain)[k]), [5, 5, 5]);
});

test("Empathy's bonus does not count on the hull", () => {
  assert.equal(build(close).hull, build(plain).hull);
});

/** A battle, its first robot, and that robot's attack. */
function pilotIn() {
  const b = createBattle(1);
  const [r] = b.robots;
  return { b, r, ob: () => percentile.figures(b, r)[0][1] };
}
/** What becomes of a pilot whose dice roll `roll`, the robot out by `why`. */
function fate(roll, why) {
  const { b, r } = pilotIn();
  Object.assign(r.build, { diving: 0 });
  return percentile.eject({ ...b, rng: loaded(roll) }, r, why);
}

test('damage to the head is only the robot\'s, not the pilot\'s', () => {
  const { r, ob } = pilotIn();
  const before = ob();
  hurtPart(r, 'head', 2);
  assert.equal(ob(), before);
});

test('a critical wounds the pilot', () => {
  const { b, r } = pilotIn();
  b.system.applyCritical(r, lookup('slash', 'C', 1), 'C');
  assert.equal(injury(r), 2 * SHAKES.C);
});

test('a wounded pilot attacks worse', () => {
  const { r, ob } = pilotIn();
  const before = ob();
  r.wounds = 3;
  assert.equal(ob(), before - 6);
});

test('no single critical knocks a pilot out', () => {
  assert.ok(SHAKES.E < grit(pilotIn().r.spec));
});

test('a pilot who rolls low when the hull gives out is hurt', () => {
  assert.equal(fate(1, 'hull'), 'hurt');
});

test('a pilot who rolls low when the reactor blows is lost', () => {
  assert.equal(fate(1, 'breach'), 'lost');
});

test('a pilot who rolls high when the reactor blows gets out', () => {
  assert.equal(fate(100, 'breach'), 'safe');
});

test('a pilot with too many wounds is knocked out, and the robot with them', () => {
  const { b, r } = pilotIn();
  r.wounds = grit(r.spec);
  percentile.checkOut(b, r, () => {});
  assert.deepEqual([r.out, r.fate], ['pilot', 'hurt']);
});
