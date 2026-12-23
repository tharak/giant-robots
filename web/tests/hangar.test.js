// The hangar (hangar.html): the rolled start, the pilots and parts, and the loadouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { SETS, setBonuses } from '../js/combat/sets.js';
import { newRobot } from '../js/sim/robots.js';
import { ITEMS, SLOTS, MOUNTS, SIZES, ATTACHMENTS, BODY_SLOTS, WEAPONS, armored, attached, mounts, weaponOf, DESTROYED } from '../js/combat/robots.js';
import { STATS, build, bonus, statBonus, skillNow, percentile } from '../js/combat/percentile.js';
import { ROBOTS } from '../js/combat/suits.js';
import { SKILLS, LEARNT_SKILLS, USED_CATEGORIES, skillRanks, categoryRanks } from '../js/combat/skills.js';
import { START, STAT_START, FAVOURITES, BONUS_TABLE, PART_TABLE, statGain, rollPotential, rollPilot, levelUp, atLevel, rollStart, bare, put, autoEquip, assemble, squad, fits, works, rollPart, rollRobot, MAKES, partName, partDoes } from '../js/combat/hangar.js';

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

test('pilots are rolled: from 20, two rolls for each stat, then one more for two stats fewer each time', () => {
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
  }
  assert.ok(Object.values(most).every((n) => n > 50 && n < 110), `any stat may have the most rolls: ${JSON.stringify(most)}`);
});

test('a pilot prefers two stats, with 2 more bonus, and two skills, with 5 more and twice the ranks', () => {
  const rng = new Mulberry32(8);
  const seen = new Set();
  // In light armor: a favourite in Chain or Plate would lighten the others.
  const spec = (pilot) => ({ ...ROBOTS[0], armor: armored('light'), core: 'light', main: 'saber', off: null, pilot, stats: pilot.stats });
  for (let i = 0; i < 300; i++) {
    const p = rollPilot(rng);
    assert.equal(new Set(p.likes.stats).size, 2);
    assert.equal(new Set(p.likes.skills).size, 2);
    assert.ok(p.likes.skills.every((s) => FAVOURITES.includes(s)));
    p.likes.skills.forEach((s) => seen.add(s));
    for (const s of Object.keys(STATS)) assert.equal(statBonus(spec(p), s) - bonus(p.stats[s]), p.likes.stats.includes(s) ? 2 : 0);
    // The same pilot without the skills, its best weapon another kind: 5 less in each and a rank of it and of its category, and nothing else.
    const [own, plain] = [{ ...p, trained: ['knife'] }, { ...p, trained: ['knife'], likes: { ...p.likes, skills: [] } }];
    const [a, b] = [build(spec(own)), build(spec(plain))];
    const gain = (s) => { const c = s === '1-H Edged' ? 'Weapon • 1-H Edged' : SKILLS.find((x) => x.name === s).category; return p.likes.skills.includes(s) ? 5 + skillRanks(c, 2) - skillRanks(c, 1) + categoryRanks(c, 2) - categoryRanks(c, 1) : 0; };
    const more = { ram: 'Weight-lifting', stun: 'Stun Removal', dodge: 'Swashbuckling', body: 'Body Development', main: '1-H Edged' };
    for (const [k, skill] of Object.entries(more)) assert.equal(a[k] - b[k], gain(skill), k);
    for (const s of LEARNT_SKILLS) assert.equal(skillNow({ spec: spec(own), parts: {} }, s) - skillNow({ spec: spec(plain), parts: {} }, s), gain(s), s);
  }
  assert.equal(seen.size, FAVOURITES.length, 'any of them');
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
    const by = (liked) => mean(grown.filter((p) => p.likes.skills.includes(skill) === liked), (p) => build(spec(p))[k]);
    assert.ok(by(true) > by(false) + 8, `${skill}: ${by(true)}, ${by(false)}`);
  }
  const other = (liked) => mean(grown.filter((p) => !liked || p.likes.skills.some((s) => LEARNT_SKILLS.includes(s))), (p) => { const of = LEARNT_SKILLS.filter((s) => p.likes.skills.includes(s) === liked); return of.reduce((a, s) => a + skillNow({ spec: spec(p), parts: {} }, s), 0) / of.length; });
  assert.ok(other(true) > other(false) + 10);
});

test('the same seed rolls the same start: 3 pilots with a plain weapon each, 3 frames with a plain core and a plain body of one set each, and 20 parts', () => {
  assert.deepEqual(rollStart(12), rollStart(12));
  for (let seed = 1; seed <= 60; seed++) {
    const { player, enemy } = rollStart(seed);
    assert.equal(new Set([...player.pilots, ...enemy.pilots].map((p) => p.name)).size, 6);
    for (const side of [player, enemy]) {
      assert.deepEqual([side.pilots.length, side.frames, side.parts.length], [START.pilots, START.frames, START.parts + START.pilots + START.frames * (1 + BODY_SLOTS.length)]);
      const own = side.parts.slice(START.parts);
      assert.deepEqual(own.slice(0, START.pilots + START.frames), [...side.pilots.map((p) => ({ slot: 'attachment', bonus: 0, kind: p.trained[0], make: null })), ...Array(START.frames).fill({ slot: 'core', bonus: 0, kind: 'light', make: null })]);
      for (let f = 0; f < START.frames; f++) {
        const body = own.slice(START.pilots + START.frames + f * BODY_SLOTS.length).slice(0, BODY_SLOTS.length);
        assert.deepEqual(body, BODY_SLOTS.map((slot) => ({ slot, bonus: 0, kind: null, make: body[0].make })));
      }
      for (const p of side.parts) {
        assert.ok(Object.keys(SLOTS).some((s) => fits(p, s)), JSON.stringify(p));
        assert.equal(BODY_SLOTS.includes(p.slot) || (p.slot === 'attachment' && p.kind in WEAPONS && p.kind !== 'shield' && p.make !== null), MAKES.includes(p.make), 'body parts are of a set');
      }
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
  assert.equal(assemble(player, Object.keys(MOUNTS).reduce((o, m) => put(o, 0, m, null), l), 0).main, 'ram');
});

test('a frame works with a core and a pilot, and nothing else on it', () => {
  const { player } = rollStart(5);
  const core = player.parts.findIndex((p) => p.slot === 'core');
  const seated = put(bare(), 0, 'pilot', 0);
  assert.equal(works(seated[0]), false);
  assert.deepEqual(squad(player, seated), []);
  const [naked] = squad(player, put(seated, 0, 'core', core));
  assert.deepEqual([naked.main, naked.off, naked.attachments], ['ram', null, []]);
  assert.ok(build(naked).hull > 0);
  // Any robot rolled has a core.
  for (let seed = 1; seed <= 100; seed++) assert.ok(rollRobot(new Mulberry32(seed)).equipped.core);
});

test('attachments go on mounts of their own size: light on the head, medium on limbs, chest and waist, heavy on the back', () => {
  const on = (size) => Object.keys(MOUNTS).filter((m) => mounts(m, Object.keys(ATTACHMENTS).find((k) => ATTACHMENTS[k].size === size)));
  assert.deepEqual(SIZES.map((s) => on(s).length), [1, 6, 1]);
  assert.deepEqual(on('heavy'), ['onBack']);
  assert.deepEqual(on('light'), ['onHead']);
  for (const r of ROBOTS) for (const a of r.attachments) assert.ok(mounts(a.on, a.kind), `${r.name}: ${a.kind}`);
  for (const [kind, a] of Object.entries(ATTACHMENTS)) for (const s of a.helps) assert.ok((WEAPONS[kind] && s === a.name) || SKILLS.find((x) => x.name === s)?.kind === 'used', `${kind}: ${s}`);
  for (const w of Object.values(WEAPONS)) assert.ok(w.name === 'ram' || SIZES.includes(w.size), w.name);
  // Every robot that equips itself keeps to it, and never has two of a kind.
  for (let seed = 1; seed <= 100; seed++) {
    const { player } = rollStart(seed);
    for (const o of autoEquip(player)) for (const [slot, n] of Object.entries(o.parts)) assert.ok(n === null || fits(player.parts[n], slot), slot);
    for (const spec of squad(player, autoEquip(player))) assert.equal(new Set(spec.attachments.map((a) => a.kind)).size, spec.attachments.length);
  }
});

test('an attachment adds its bonus to what it helps, the better of two counts, and it fades with the part it is on', () => {
  const spec = { ...rollRobot(new Mulberry32(3)), attachments: [] };
  const run = (attachments, parts = {}) => skillNow({ spec: { ...spec, attachments }, parts }, 'Distance Running');
  const propulsor = (bonus, on) => ({ kind: 'propulsor', bonus, on });
  assert.equal(run([propulsor(20, 'onArmL')]), run([]) + 20);
  assert.equal(run([propulsor(20, 'onArmL'), propulsor(10, 'onArmR')]), run([]) + 20);
  assert.equal(run([propulsor(20, 'onArmL')], { armL: 2 }), run([]) + 10);
  const plated = { ...spec, attachments: [{ kind: 'plating', bonus: 15, on: 'onBack' }] };
  assert.equal(attached(plated, 'Body Development'), 15);
  assert.equal(build(plated).hull, build(spec).hull + 15);
});

test('an attachment moved to another mount leaves the first one', () => {
  const l = put(put(bare(), 0, 'onArmR', 7), 0, 'onArmL', 7);
  assert.deepEqual([l[0].parts.onArmR, l[0].parts.onArmL], [null, 7]);
  const swapped = put(put(put(bare(), 0, 'head', 1), 1, 'head', 2), 0, 'head', 2);
  assert.deepEqual([swapped[0].parts.head, swapped[1].parts.head], [2, 1]);
});

test('a rolled body part is of any set, and a weapon of one that has it', () => {
  const rng = new Mulberry32(2);
  const seen = new Set(Array.from({ length: 400 }, () => rollPart(rng, 'armR').make));
  assert.equal(seen.size, MAKES.length);
  for (let i = 0; i < 300; i++) {
    const { kind, make } = rollPart(rng, 'attachment');
    if (kind in WEAPONS && kind !== 'shield') assert.equal(SETS[make].weapon.kind, kind);
    else assert.equal(make, null, kind);
  }
});

test('a weapon is an attachment that helps its own skill; the best in the pilot\'s hands fights, and the next takes over', () => {
  const knows = 'cannon';
  const player = Array.from({ length: 200 }, (_, i) => rollStart(i + 1).player).find((p) => p.pilots[0].trained[0] === knows);
  const stock = { ...player, parts: [{ slot: 'core', bonus: 0, kind: 'light' }, { slot: 'attachment', bonus: 0, kind: 'saber' }, { slot: 'attachment', bonus: 25, kind: knows }] };
  const l = put(put(put(put(bare(), 0, 'pilot', 0), 0, 'core', 0), 0, 'onArmR', 1), 0, 'onBack', 2);
  const spec = assemble(stock, l, 0);
  assert.deepEqual([spec.main, spec.off], [knows, 'saber']);
  assert.equal(weaponOf({ spec, parts: {} }).name, knows);
  assert.equal(weaponOf({ spec, parts: { chest: DESTROYED } }).name, 'saber');
  assert.equal(weaponOf({ spec, parts: { chest: DESTROYED, handR: DESTROYED } }).name, 'ram', 'a lost hand loses what is on its arm');
  const ob = (x) => percentile.figures(null, newRobot(0, x))[0][1];
  const plain = { ...spec, attachments: spec.attachments.map((a) => ({ ...a, bonus: 0 })) };
  assert.equal(ob(spec), ob(plain) + 25);
  // The waist carries one too.
  assert.ok(fits(stock.parts[1], 'onWaist') && !fits({ slot: 'attachment', kind: 'cannon' }, 'onWaist'));
});

test('the twelve sets: seven body parts, all of one armor, and a weapon, each with a name of its own', () => {
  assert.equal(Object.keys(SETS).length, 12);
  const names = Object.values(SETS).flatMap((s) => [...Object.values(s.parts), s.weapon.name]);
  assert.equal(new Set(names).size, 12 * (BODY_SLOTS.length + 1), 'no two items share a name');
  for (const [make, set] of Object.entries(SETS)) {
    assert.deepEqual(Object.keys(set.parts), BODY_SLOTS, make);
    assert.ok(USED_CATEGORIES.includes(set.core), make);
  }
  assert.deepEqual(SIZES.map((a) => Object.values(SETS).filter((s) => s.armor === a).length), [4, 4, 4]);
  assert.equal(new Set(Object.values(SETS).map((s) => s.core)).size, 12, 'each helps a category of its own');
  assert.deepEqual(new Set(Object.values(SETS).map((s) => s.weapon.kind)), new Set(Object.keys(WEAPONS).filter((w) => !['ram', 'shield'].includes(w))), 'every weapon is of some set');
  const horns = { slot: 'head', bonus: 10, kind: null, make: 'Aries' };
  assert.equal(partName(horns), 'Ram horns (Aries head, medium) +10');
  assert.match(partDoes(horns), /^Medium armor\. Every skill of Awareness • Perceptions and Awareness • Searching\. .*3 of its items give \+5, 8 of its items give \+10 to Athletic • Brawn$/);
  assert.equal(partName({ slot: 'attachment', bonus: 5, kind: 'lance', make: 'Aries' }), 'Battering ram (Aries lance) +5');
});

test('three items of a set add 5 to its category, all eight 10; one on a destroyed part no longer counts', () => {
  const { player } = rollStart(5);
  const wear = (makes, weapon = null) => {
    const parts = [{ slot: 'core', bonus: 0, kind: 'light' }, ...BODY_SLOTS.map((slot, i) => ({ slot, bonus: 0, kind: null, make: makes[i] })), ...(weapon ? [{ slot: 'attachment', bonus: 0, kind: SETS[weapon].weapon.kind, make: weapon }] : [])];
    const where = (p) => (p.slot === 'attachment' ? Object.keys(MOUNTS).find((m) => fits(p, m)) : p.slot);
    const l = parts.reduce((o, p, i) => put(o, 0, where(p), i), put(bare(), 0, 'pilot', 0));
    // In light armor all of them, so only the sets differ.
    return { ...assemble({ ...player, parts }, l, 0), armor: armored('light') };
  };
  const mixed = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Virgo', 'Libra', 'Scorpio'];
  const jump = (spec, parts = {}) => skillNow({ spec, parts }, 'Jumping');
  const none = wear(mixed);
  assert.deepEqual(setBonuses(none), []);
  const three = wear(['Aries', 'Aries', ...mixed.slice(2)], 'Aries');
  assert.deepEqual(setBonuses(three), [{ make: 'Aries', count: 3, bonus: 5, category: 'Athletic • Brawn' }]);
  const all = wear(Array(7).fill('Aries'), 'Aries');
  assert.deepEqual([wear(Array(7).fill('Aries')), three, all].map((x) => jump(x) - jump(none)), [5, 5, 10]);
  assert.equal(jump(three, { head: DESTROYED }), jump(none));
  assert.equal(jump(three, { chest: DESTROYED }), jump(none), 'the lance is on the back');
  assert.equal(jump(all, { head: DESTROYED }), jump(none) + 5);
  assert.equal(build(all).ram, build(none).ram + 10);
  assert.equal(build(wear(Array(7).fill('Cancer'), 'Cancer')).hull, build(none).hull + 10);
  assert.equal(setBonuses(wear(['Aries', 'Aries', 'Aries', 'Cancer', 'Cancer', 'Cancer', 'Leo'])).length, 2);
});

test('the robots are equipped with parts that go together', () => {
  const { player } = rollStart(5);
  const parts = [...player.parts.filter((p) => !BODY_SLOTS.includes(p.slot)), ...BODY_SLOTS.flatMap((slot) => ['Aries', 'Pisces', 'Libra'].map((make) => ({ slot, bonus: 10, kind: null, make })))];
  const stock = { ...player, parts };
  const l = autoEquip(stock);
  const counts = l.map((_, i) => setBonuses(assemble(stock, l, i))[0]?.count ?? 0);
  assert.ok(counts.filter((n) => n >= 3).length >= 2, `${counts}`);
});
