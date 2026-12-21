// The hangar (hangar.html): the rolled start, the pilots and parts, and the loadouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ROBOTS, ITEMS, WEAPONS } from '../js/combat/robots.js';
import { STATS, build, bonus, statBonus, mapTotal } from '../js/combat/percentile.js';
import { MAP_SKILLS, USED_CATEGORIES, ATHLETIC_CATEGORIES, skillRanks, categoryRanks } from '../js/combat/skills.js';
import { START, STAT_START, FIGHTING_SKILLS, BONUS_TABLE, PART_TABLE, statGain, rollPotential, rollPilot, levelUp, atLevel, rollStart, bare, put, autoEquip, assemble, squad } from '../js/combat/hangar.js';

test('a stat gain roll reads its two dice as table T-2.3 does', () => {
  assert.deepEqual([1, 5, 6, 10].map((n) => statGain(n, n, 30)), [-1, -5, 12, 20]);
  assert.deepEqual([10, 11, 20, 21].map((far) => statGain(3, 8, far)), [3, 8, 8, 11]);
});

test('a potential is never under where the stat starts, and at most what table T-1.3 allows', () => {
  const rng = new Mulberry32(4);
  for (let from = 20; from <= 100; from++) for (let i = 0; i < 20; i++) {
    const p = rollPotential(rng, from);
    assert.ok(p >= from && p <= 101, `${from}: ${p}`);
  }
});

test('pilots are rolled: from 20, two rolls for each stat, then one more for two stats fewer each time, and all they can buy bought', () => {
  const rng = new Mulberry32(7);
  const pilots = Array.from({ length: 400 }, () => rollPilot(rng));
  const most = Object.fromEntries(Object.keys(STATS).map((s) => [s, 0]));
  for (const p of pilots) {
    assert.deepEqual(Object.keys(p.stats), Object.keys(STATS));
    assert.deepEqual(Object.values(p.rolls).sort((a, b) => a - b), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    for (const s of Object.keys(STATS)) {
      assert.ok(p.stats[s] >= STAT_START && p.stats[s] <= p.potential[s] && p.potential[s] <= 100);
      assert.ok(p.stats[s] <= STAT_START + 20 * p.rolls[s]);
      if (p.rolls[s] === 6) most[s]++;
    }
    assert.ok(p.unspent >= 0 && p.unspent < 9, `${p.unspent} left`);
  }
  assert.ok(Object.values(most).every((n) => n > 50 && n < 110), `any stat may have the most rolls: ${JSON.stringify(most)}`);
});

test('a pilot prefers two stats, with 2 more bonus, and a fighting and a map skill, with 5 more', () => {
  const rng = new Mulberry32(8);
  const seen = new Set();
  const spec = (pilot) => ({ ...ROBOTS[0], main: 'saber', off: null, pilot, stats: pilot.stats });
  for (let i = 0; i < 300; i++) {
    const p = rollPilot(rng);
    assert.equal(new Set(p.likes.stats).size, 2);
    assert.ok(FIGHTING_SKILLS.includes(p.likes.skills[0]) && MAP_SKILLS.includes(p.likes.skills[1]));
    p.likes.skills.forEach((s) => seen.add(s));
    for (const s of Object.keys(STATS)) assert.equal(statBonus(spec(p), s) - bonus(p.stats[s]), p.likes.stats.includes(s) ? 2 : 0);
    // The same pilot without the skills: 5 less in each, and nothing else.
    const plain = { ...p, likes: { ...p.likes, skills: [] } };
    const [a, b] = [build(spec(p)), build(spec(plain))];
    const [fight, map] = p.likes.skills;
    const more = { main: '1-H Edged', ram: null, stun: 'Stun Removal', dodge: 'Swashbuckling', body: 'Body Development' };
    for (const [k, skill] of Object.entries(more)) assert.equal(a[k] - b[k], fight === skill ? 5 : 0, k);
    for (const s of MAP_SKILLS) assert.equal(mapTotal({ spec: spec(p), parts: {} }, s) - mapTotal({ spec: spec(plain), parts: {} }, s), map === s ? 5 : 0, s);
  }
  assert.equal(seen.size, FIGHTING_SKILLS.length + MAP_SKILLS.length, 'any of them');
});

test('ranks count for less past 10, 20 and 30, as in table T-2.2', () => {
  assert.deepEqual([0, 1, 10, 11, 20, 21, 30, 32].map((n) => skillRanks('Weapon • Missile', n)), [-15, 3, 30, 32, 50, 51, 60, 61]);
  assert.deepEqual([0, 1, 10, 11, 20, 21, 30, 40].map((n) => categoryRanks('Weapon • Missile', n)), [-15, 2, 20, 21, 30, 31, 35, 35]);
});

test('a pilot grows by itself, with no most level: always the same way, within its potential, and most in what it prefers', () => {
  const rng = new Mulberry32(11);
  const pilots = Array.from({ length: 500 }, () => rollPilot(rng));
  const grown = pilots.map((p) => atLevel(p, 5));
  const mean = (list, f) => list.reduce((a, p) => a + f(p), 0) / list.length;
  const spec = (p) => ({ ...ROBOTS[0], main: p.trained[0], off: null, pilot: p, stats: p.stats });
  grown.forEach((p, i) => {
    assert.deepEqual([pilots[i].level, p.level], [1, 5], 'the pilot itself is left as it was');
    for (const s of Object.keys(STATS)) assert.ok(p.stats[s] <= pilots[i].potential[s]);
    assert.ok(p.unspent < 13);
  });
  assert.deepEqual(levelUp(pilots[0]), levelUp(pilots[0]));
  assert.equal(atLevel(pilots[0], 60).level, 60);
  // How much of the way to its potential a stat has gone, for the two it prefers and the others.
  const way = (liked) => mean(pilots, (p) => {
    const q = levelUp(p);
    const of = Object.keys(STATS).filter((s) => p.likes.stats.includes(s) === liked);
    return of.reduce((a, s) => a + q.stats[s] - p.stats[s], 0) / of.length;
  });
  assert.ok(way(true) > way(false) + 3, `${way(true)}, ${way(false)}`);
  for (const [k, skill] of [['body', 'Body Development'], ['dodge', 'Swashbuckling']]) {
    const by = (liked) => mean(grown.filter((p) => (p.likes.skills[0] === skill) === liked), (p) => build(spec(p))[k]);
    assert.ok(by(true) > by(false) + 8, `${skill}: ${by(true)}, ${by(false)}`);
  }
  const map = (liked) => mean(grown, (p) => { const of = MAP_SKILLS.filter((s) => (p.likes.skills[1] === s) === liked); return of.reduce((a, s) => a + mapTotal({ spec: spec(p), parts: {} }, s), 0) / of.length; });
  assert.ok(map(true) > map(false) + 10);
});

test('the same seed rolls the same start: 3 pilots with a plain weapon each, 3 frames and 20 parts', () => {
  assert.deepEqual(rollStart(12), rollStart(12));
  for (let seed = 1; seed <= 60; seed++) {
    const { player, enemy } = rollStart(seed);
    assert.deepEqual([...player.frames, ...enemy.frames].sort(), ROBOTS.map((_, i) => i));
    assert.equal(new Set([...player.pilots, ...enemy.pilots].map((p) => p.name)).size, 6);
    for (const side of [player, enemy]) {
      assert.deepEqual([side.pilots.length, side.frames.length, side.parts.length], [START.pilots, START.frames, START.parts + START.pilots]);
      assert.deepEqual(side.parts.slice(START.parts), side.pilots.map((p) => ({ slot: 'weapon', bonus: 0, kind: Object.keys(p.weapons)[0] })));
      for (const p of side.parts) assert.ok(ITEMS[p.slot] && (p.kind === null || p.kind === 'shield' || WEAPONS[p.kind] || (p.slot === 'core' && USED_CATEGORIES.includes(p.kind)) || (p.slot === 'legs' && ATHLETIC_CATEGORIES.includes(p.kind))));
    }
  }
  for (const table of [PART_TABLE, BONUS_TABLE]) assert.equal(table.at(-1)[0], 100);
});

test('nothing is used twice: putting it elsewhere changes places', () => {
  let l = put(put(bare(), 0, 'pilot', 0), 1, 'pilot', 1);
  l = put(l, 0, 'pilot', 1);
  assert.deepEqual(l.map((o) => o.pilot), [1, 0, null]);
  l = put(l, 2, 'pilot', 0);
  assert.deepEqual(l.map((o) => o.pilot), [1, null, 0]);
  assert.deepEqual(put(l, 0, 'pilot', null).map((o) => o.pilot), [null, null, 0]);
});

test('equipping gives the frame its bonuses, and a frame with no weapon rams', () => {
  const { player } = rollStart(5);
  const l = autoEquip(player);
  const spec = assemble(player, l, 0);
  for (const slot of Object.keys(ITEMS)) assert.equal(spec.items[slot], l[0].parts[slot] === null ? 0 : player.parts[l[0].parts[slot]].bonus);
  assert.equal(assemble(player, put(l, 0, 'weapon', null), 0).main, 'ram');
});
