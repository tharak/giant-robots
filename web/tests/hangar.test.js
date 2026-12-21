// The hangar (hangar.html): the rolled start, the pilots and parts, and the loadouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { ROBOTS, ITEMS, WEAPONS } from '../js/lab/robots.js';
import { STATS, training } from '../js/lab/percentile.js';
import { createBattle, actAi } from '../js/lab/battle.js';
import { START, STAT_START, STAT_ROLLS, STAT_TABLE, BONUS_TABLE, PART_TABLE, statGain, rollPotential, rollPilot, rollStart, bare, put, autoEquip, assemble, squad, match, pack, unpack, chances } from '../js/lab/hangar.js';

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

test('pilots are rolled: from 20 in every stat to two in each band, and all they can buy bought', () => {
  const rng = new Mulberry32(7);
  const pilots = Array.from({ length: 400 }, () => rollPilot(rng));
  const bands = [90, 75, 50, 30, 20];
  const high = Object.fromEntries(Object.keys(STATS).map((s) => [s, 0]));
  for (const p of pilots) {
    assert.deepEqual(Object.keys(p.stats), Object.keys(STATS));
    const counts = bands.map((from, i) => Object.values(p.stats).filter((v) => v >= from && v < (bands[i - 1] ?? 101)).length);
    assert.deepEqual(counts, [2, 2, 2, 2, 2]);
    assert.equal(Object.values(p.rolls).reduce((a, b) => a + b, 0), STAT_ROLLS);
    for (const s of Object.keys(STATS)) {
      assert.ok(p.potential[s] >= p.stats[s] && p.potential[s] <= 100);
      if (p.rolls[s] === 0) assert.equal(p.stats[s], STAT_START);
      if (p.stats[s] >= 90) high[s]++;
    }
    const { spent, development } = training(p);
    assert.ok(spent <= development && development - spent < 7, `${spent} of ${development}`);
  }
  assert.ok(Object.values(high).every((n) => n > 50 && n < 110), `any stat may be the best: ${JSON.stringify(high)}`);
});

test('the same seed rolls the same start: 3 pilots, 3 frames and 20 parts, 3 weapons at least', () => {
  assert.deepEqual(rollStart(12), rollStart(12));
  for (let seed = 1; seed <= 60; seed++) {
    const { player, enemy } = rollStart(seed);
    assert.deepEqual([...player.frames, ...enemy.frames].sort(), ROBOTS.map((_, i) => i));
    assert.equal(new Set([...player.pilots, ...enemy.pilots].map((p) => p.name)).size, 6);
    for (const side of [player, enemy]) {
      assert.deepEqual([side.pilots.length, side.frames.length, side.parts.length], [START.pilots, START.frames, START.parts]);
      assert.ok(side.parts.filter((p) => p.slot === 'weapon').length >= 3);
      for (const p of side.parts) assert.ok(ITEMS[p.slot] && (p.kind === null || p.kind === 'shield' || WEAPONS[p.kind]));
    }
  }
  for (const table of [STAT_TABLE, PART_TABLE, BONUS_TABLE]) assert.equal(table.at(-1)[0], 100);
});

test('nothing is used twice: putting it elsewhere changes places', () => {
  let l = put(put(bare(), 0, 'pilot', 0), 1, 'pilot', 1);
  l = put(l, 0, 'pilot', 1);
  assert.deepEqual(l.map((o) => o.pilot), [1, 0, null]);
  l = put(l, 2, 'pilot', 0);
  assert.deepEqual(l.map((o) => o.pilot), [1, null, 0]);
  assert.deepEqual(put(l, 0, 'pilot', null).map((o) => o.pilot), [null, null, 0]);
});

test('a loadout goes into a link and back, and a wrong one is refused', () => {
  const { player } = rollStart(3);
  const l = autoEquip(player);
  assert.deepEqual(unpack(pack(l), player), l);
  assert.deepEqual(unpack(pack(bare()), player), bare());
  const twice = l.map((o) => ({ ...o, pilot: 0 }));
  const wrong = put(l, 0, 'torso', player.parts.findIndex((p) => p.slot === 'weapon'));
  for (const text of [null, '', 'x', '1_2_3', pack(twice), pack(wrong)]) assert.equal(unpack(text, player), null);
});

test('equipping gives the frame its bonuses, and a frame with no weapon rams', () => {
  const { player } = rollStart(5);
  const l = autoEquip(player);
  const spec = assemble(player, l, 0);
  for (const slot of Object.keys(ITEMS)) assert.equal(spec.items[slot], l[0].parts[slot] === null ? 0 : player.parts[l[0].parts[slot]].bonus);
  assert.equal(assemble(player, put(l, 0, 'weapon', null), 0).main, 'ram');
});

test('squads fight three against three to the end, and parts are worth equipping', () => {
  let [equipped, plain] = [0, 0];
  for (let seed = 1; seed <= 30; seed++) {
    const start = rollStart(seed);
    const l = autoEquip(start.player);
    const b = createBattle('percentile', seed, match(start, l));
    assert.equal(b.robots.length, 6);
    while (b.winner === null) actAi(b);
    equipped += chances(match(start, l), 10);
    plain += chances(match(start, bare().map((o, i) => ({ ...o, pilot: i }))), 10);
  }
  assert.ok(equipped > plain + 9, `${equipped} against ${plain}`);
  assert.equal(squad(rollStart(1).player, autoEquip(rollStart(1).player)).length, 3);
});
