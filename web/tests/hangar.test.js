// The hangar (hangar.html): the rolled start, the pilots and parts, and the loadouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mulberry32 } from '../js/core/rng.js';
import { SETS, setBonuses } from '../js/combat/sets.js';
import { newRobot } from '../js/sim/robots.js';
import { armyPool } from '../js/sim/roster.js';
import { loaded } from './robots.js';
import { ITEMS, SLOTS, MOUNTS, SIZES, ATTACHMENTS, BODY_SLOTS, WEAPONS, armored, mounts, weaponOf, nameFor, DESTROYED } from '../js/combat/robots.js';
import { STATS, build, bonus, statBonus, skillNow, percentile } from '../js/combat/percentile.js';
import { ROBOTS } from '../js/combat/suits.js';
import { SKILLS, LEARNT_SKILLS, USED_CATEGORIES, WEAPONS_CATEGORY, skillRanks, categoryRanks } from '../js/combat/skills.js';
import { START, STAT_START, FAVOURITES, BONUS_TABLE, PART_TABLE, statGain, rollPotential, rollPilot, levelUp, atLevel, rollStart, bare, put, autoEquip, assemble, squad, fits, works, rollPart, rollRobot, rollSquad, rollStock, refit, MAKES, partName, partDoes } from '../js/combat/hangar.js';

test('two dice that differ are read as table T-2.3 does, by how far the stat may rise', () => {
  assert.deepEqual([10, 11, 20, 21].map((far) => statGain(3, 8, far)), [3, 8, 8, 11]);
});

test('a double of a low number loses, of a high one gains twice', () => {
  assert.deepEqual([1, 5, 6, 10].map((n) => statGain(n, n, 30)), [-1, -5, 12, 20]);
});

test('a potential is never under where the stat starts, and at most 101', () => {
  for (let from = 20; from <= 100; from++) for (const roll of [1, 50, 100]) {
    const p = rollPotential(loaded(roll), from);
    assert.ok(p >= from && p <= 101, `${from}, rolls of ${roll}: ${p}`);
  }
});

const ROLLED = rollPilot(new Mulberry32(7));

test('a pilot has every stat', () => {
  assert.deepEqual(Object.keys(ROLLED.stats), Object.keys(STATS));
});

test('every stat has two rolls, then one more for two stats fewer each time', () => {
  assert.deepEqual(Object.values(ROLLED.rolls).sort((a, b) => a - b), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
});

test('a stat is between its start and its potential', () => {
  for (const s of Object.keys(STATS)) assert.ok(ROLLED.stats[s] >= STAT_START && ROLLED.stats[s] <= ROLLED.potential[s], s);
});

test('no potential is over 100', () => {
  assert.ok(Object.values(ROLLED.potential).every((p) => p <= 100));
});

/** A pilot in light armor: a favourite in Chain or Plate would lighten the others. */
const seated = (pilot) => ({ ...ROBOTS[0], armor: armored('light'), core: 'light', main: 'saber', off: null, pilot, stats: pilot.stats });
/** `ROLLED`, preferring `skills`; it knows none of the swords best. */
const liking = (...skills) => seated({ ...ROLLED, trained: ['knife'], likes: { ...ROLLED.likes, skills } });
/** What preferring a skill of `category` gives at level 1: 5, and a rank more of it and of its category. */
const preferred = (category) => 5 + skillRanks(category, 2) - skillRanks(category, 1) + categoryRanks(category, 2) - categoryRanks(category, 1);

test('a pilot prefers two stats', () => {
  assert.equal(new Set(ROLLED.likes.stats).size, 2);
});

test('every pilot prefers its weapons', () => {
  assert.deepEqual([...new Set(Array.from({ length: 20 }, (_, seed) => rollPilot(new Mulberry32(seed)).likes.skills[0]))], [WEAPONS_CATEGORY]);
});

test('a pilot prefers two skills more of those in use', () => {
  const [, ...others] = ROLLED.likes.skills;
  assert.deepEqual([new Set(others).size, others.every((s) => FAVOURITES.includes(s))], [2, true]);
});

test('a stat a pilot prefers has 2 more bonus', () => {
  const spec = seated(ROLLED);
  assert.deepEqual(Object.keys(STATS).filter((s) => statBonus(spec, s) - bonus(ROLLED.stats[s]) === 2).sort(), [...ROLLED.likes.stats].sort());
});

test('a skill of the pilot that is preferred has 5 more and twice the ranks', () => {
  for (const s of LEARNT_SKILLS) {
    const now = (spec) => skillNow({ spec, parts: {} }, s);
    assert.equal(now(liking(s)) - now(liking()), preferred(SKILLS.find((x) => x.name === s).category), s);
  }
});

test('a skill of the robot that is preferred has 5 more and twice the ranks', () => {
  const figures = { ram: 'Weight-lifting', stun: 'Stun Removal', dodge: 'Swashbuckling', body: 'Body Development' };
  for (const [figure, s] of Object.entries(figures)) assert.equal(build(liking(s))[figure] - build(liking())[figure], preferred(SKILLS.find((x) => x.name === s).category), s);
});

test('weapons that are preferred have 5 more and twice the ranks', () => {
  assert.equal(build(liking(WEAPONS_CATEGORY)).main - build(liking()).main, preferred(WEAPONS_CATEGORY));
});

test('a pilot is as good with every weapon', () => {
  const armed = { ...seated(ROLLED), attachments: Object.keys(WEAPONS).filter((kind) => kind in ATTACHMENTS && kind !== 'shield').map((kind) => ({ kind, bonus: 0, on: 'onBack' })) };
  assert.equal(new Set(Object.values(build(armed).weapons)).size, 1);
});

test('a skill that is preferred adds to no other', () => {
  const others = (spec) => LEARNT_SKILLS.filter((s) => s !== 'Hiding').map((s) => skillNow({ spec, parts: {} }, s));
  assert.deepEqual(others(liking('Hiding')), others(liking()));
});

test('ranks of a skill count for less past 10, 20 and 30, as in table T-2.2', () => {
  assert.deepEqual([0, 1, 10, 11, 20, 21, 30, 32].map((n) => skillRanks('Athletic • Brawn', n)), [-15, 3, 30, 32, 50, 51, 60, 61]);
});

test('ranks of a category count for less past 10, 20 and 30, as in table T-2.2', () => {
  assert.deepEqual([0, 1, 10, 11, 20, 21, 30, 40].map((n) => categoryRanks('Athletic • Brawn', n)), [-15, 2, 20, 21, 30, 31, 35, 35]);
});

test('ranks of weapons, which every pilot has two of a level, count for less than others', () => {
  assert.deepEqual([2, 10, 20, 30, 40].map((n) => skillRanks(WEAPONS_CATEGORY, n)), [7, 35, 60, 75, 80]);
});

/** The share of blows that miss between pilots of `level`, over 60 rolled robots of which `kind` are struck; `likes`, the skills they prefer in place of their own. */
function missed(level, kind, likes = null) {
  const robots = Array.from({ length: 20 }, (_, seed) => armyPool(seed + 1, 0)).flat().map(({ spec }, id) => {
    const pilot = atLevel(likes ? { ...spec.pilot, likes: { ...spec.pilot.likes, skills: likes } } : spec.pilot, level);
    return newRobot(id, { ...spec, pilot, stats: pilot.stats });
  });
  const odds = robots.flatMap((r) => robots.filter((t) => t !== r && kind(t)).map((t) => percentile.odds({ robots: { [t.id]: t } }, r, { target: t.id }).hit));
  return 1 - odds.reduce((a, b) => a + b, 0) / odds.length;
}
const shielded = (r) => r.spec.attachments.some((a) => a.kind === 'shield');
const dodges = (r) => r.spec.pilot.likes.skills.includes('Swashbuckling');

for (const level of [1, 3, 5, 10]) {
  test(`between pilots of level ${level} about a blow in ten misses who has nothing for defence`, () => {
    const share = missed(level, (r) => !shielded(r) && !dodges(r));
    assert.ok(share > 0.07 && share < 0.15, `${Math.round(100 * share)}%`);
  });
}

test('a pilot who prefers dodging is missed more', () => {
  const kinds = [[WEAPONS_CATEGORY, 'Swashbuckling'], [WEAPONS_CATEGORY]];
  const [dodger, other] = kinds.map((likes) => missed(1, (r) => !shielded(r), likes));
  assert.ok(dodger > 1.4 * other, `${dodger} and ${other}`);
});

test('a robot with a shield is missed more', () => {
  assert.ok(missed(1, shielded) > 2 * missed(1, (r) => !shielded(r) && !dodges(r)));
});

test('a pilot grows a level at a time', () => {
  assert.equal(levelUp(ROLLED).level, ROLLED.level + 1);
});

test('growing leaves the pilot it grew from as it was', () => {
  const before = structuredClone(ROLLED);
  levelUp(ROLLED);
  assert.deepEqual(ROLLED, before);
});

test('the same pilot always grows the same way', () => {
  assert.deepEqual(levelUp(ROLLED), levelUp(ROLLED));
});

test('a pilot has no most level', () => {
  assert.equal(atLevel(ROLLED, 60).level, 60);
});

test('no stat grows past its potential', () => {
  const { stats } = atLevel(ROLLED, 60);
  assert.deepEqual(Object.keys(STATS).filter((s) => stats[s] > ROLLED.potential[s]), []);
});

test('a stat that is preferred has one more gain roll at a new level', () => {
  const [first] = Object.keys(STATS);
  // The same dice for both, and with this fate the extra roll adds.
  const grown = (...stats) => levelUp({ ...ROLLED, fate: 1, stats: { ...ROLLED.stats, [first]: 30 }, potential: { ...ROLLED.potential, [first]: 100 }, likes: { ...ROLLED.likes, stats } }).stats[first];
  assert.ok(grown(first) > grown());
});

test('a skill that is preferred grows faster', () => {
  const at = (level, ...skills) => { const spec = liking(...skills); return skillNow({ spec: { ...spec, pilot: { ...spec.pilot, level } }, parts: {} }, 'Hiding'); };
  assert.ok(at(5, 'Hiding') - at(1, 'Hiding') > at(5) - at(1));
});

const { player: STOCK, enemy: RIVAL } = rollStart(12);
/** What a side has by itself, after the parts rolled. */
const OWN = STOCK.parts.slice(START.parts);

test('the same seed rolls the same start', () => {
  assert.deepEqual(rollStart(12), rollStart(12));
});

test('no two pilots of a start share a name', () => {
  assert.equal(new Set([...STOCK.pilots, ...RIVAL.pilots].map((p) => p.name)).size, 6);
});

test('a side starts with 3 pilots, 3 frames and 20 parts more than it needs', () => {
  assert.deepEqual([STOCK.pilots.length, STOCK.frames, STOCK.parts.length - START.pilots - START.frames * (1 + BODY_SLOTS.length)], [START.pilots, START.frames, START.parts]);
});

test('each pilot brings a plain weapon, the one it knows best', () => {
  assert.deepEqual(OWN.slice(0, START.pilots), STOCK.pilots.map((p) => ({ slot: 'attachment', bonus: 0, kind: p.trained[0], make: null })));
});

test('each frame comes with a plain core', () => {
  assert.deepEqual(OWN.slice(START.pilots, START.pilots + START.frames), Array(START.frames).fill({ slot: 'core', bonus: 0, kind: 'light', make: null }));
});

test('each frame comes with a plain body of one set', () => {
  for (let f = 0; f < START.frames; f++) {
    const body = OWN.slice(START.pilots + START.frames + f * BODY_SLOTS.length).slice(0, BODY_SLOTS.length);
    assert.deepEqual(body, BODY_SLOTS.map((slot) => ({ slot, bonus: 0, kind: null, make: body[0].make })));
  }
});

test('every part of a start fits some slot', () => {
  assert.deepEqual(STOCK.parts.filter((p) => !Object.keys(SLOTS).some((s) => fits(p, s))), []);
});

test('every body part of a start is of a set', () => {
  assert.ok(STOCK.parts.filter((p) => BODY_SLOTS.includes(p.slot)).every((p) => MAKES.includes(p.make)));
});

test('the tables parts are rolled on go to 100', () => {
  assert.deepEqual([PART_TABLE, BONUS_TABLE].map((t) => t.at(-1)[0]), [100, 100]);
});

/** Pilot 0 in the first frame, pilot 1 in the second. */
const twoSeated = put(put(bare(), 0, 'pilot', 0), 1, 'pilot', 1);
const seats = (l) => l.map((o) => o.pilot);

test('a pilot put in a seat that is taken changes places', () => {
  assert.deepEqual(seats(put(twoSeated, 0, 'pilot', 1)), [1, 0, null]);
});

test('a pilot put in an empty seat leaves the one it had', () => {
  assert.deepEqual(seats(put(twoSeated, 2, 'pilot', 0)), [null, 1, 0]);
});

test('a seat can be emptied', () => {
  assert.deepEqual(seats(put(twoSeated, 0, 'pilot', null)), [null, 1, null]);
});

/** A side with its frames equipped. */
function equipped() {
  const { player } = rollStart(5);
  return { player, l: autoEquip(player) };
}

test('a frame has the bonuses of the parts on it', () => {
  const { player, l } = equipped();
  const { items } = assemble(player, l, 0);
  assert.deepEqual(items, Object.fromEntries(Object.keys(ITEMS).map((s) => [s, player.parts[l[0].parts[s]]?.bonus ?? 0])));
});

test('a frame with no weapon rams', () => {
  const { player, l } = equipped();
  assert.equal(assemble(player, Object.keys(MOUNTS).reduce((o, m) => put(o, 0, m, null), l), 0).main, 'ram');
});

/** A side, and a loadout with a pilot in the first frame, and a core if `core`. */
function minimal(core) {
  const { player } = rollStart(5);
  const l = put(bare(), 0, 'pilot', 0);
  return { player, l: core ? put(l, 0, 'core', player.parts.findIndex((p) => p.slot === 'core')) : l };
}

test('a frame with no core does not work', () => {
  assert.equal(works(minimal(false).l[0]), false);
});

test('a frame that does not work is not in the squad', () => {
  const { player, l } = minimal(false);
  assert.deepEqual(squad(player, l), []);
});

test('a frame works with a core and a pilot, and nothing else on it', () => {
  const { player, l } = minimal(true);
  assert.equal(squad(player, l).length, 1);
});

test('a frame with nothing on it still has a hull', () => {
  const { player, l } = minimal(true);
  assert.ok(build(squad(player, l)[0]).hull > 0);
});

test('a robot rolled has a core', () => {
  assert.ok(rollRobot(new Mulberry32(1)).equipped.core);
});

/** Robots of the game, one from each of 200 seeds. */
const some = Array.from({ length: 200 }, (_, i) => rollRobot(new Mulberry32(i + 1)));

test('most robots rolled mix the parts of several sets', () => {
  assert.ok(some.filter((r) => new Set(Object.values(r.makes).filter(Boolean)).size > 1).length > 150);
});

test('a robot with no chest is called by the set of another part', () => {
  assert.equal(nameFor({ chest: null, legR: 'Leo' }), 'Leo');
});

test('a squad has a robot for each of its three pilots', () => {
  assert.equal(new Set(rollSquad(new Mulberry32(1)).map((r) => r.pilot.name)).size, START.pilots);
});

test('the stock of a squad has 20 rolled parts besides a weapon and a core for each robot', () => {
  assert.equal(rollStock(new Mulberry32(1), 3).parts.length, 20 + 3 + 3);
});

test('no part of a squad is on two robots', () => {
  const on = rollSquad(new Mulberry32(1)).flatMap((r) => Object.values(r.equipped).filter(Boolean));
  assert.equal(new Set(on).size, on.length);
});

test('most robots rolled have a body slot free', () => {
  assert.ok(some.filter((r) => BODY_SLOTS.some((s) => !r.makes[s])).length > 150);
});

test('a robot rolled has a weapon', () => {
  assert.ok(some.every((r) => r.main !== 'ram'));
});

test('a part put in a robot changes the armor of its slot', () => {
  assert.equal(refit(some[0], { head: { slot: 'head', bonus: 0, kind: null, make: 'Taurus' } }).armor.head, 'heavy');
});

test('a part taken off a robot leaves its slot with the armor of a bare frame', () => {
  assert.equal(refit(some[0], { chest: null }).armor.chest, 'light');
});

test('a robot given the third item of a set has its bonus', () => {
  const of = (slot) => ({ slot, bonus: 0, kind: null, make: 'Leo' });
  assert.equal(refit(some[0], { head: of('head'), chest: of('chest'), waist: of('waist') }).sets.Leo.length >= 3, true);
});

/** The mounts that take an attachment of `size`. */
const takes = (size) => Object.keys(MOUNTS).filter((m) => mounts(m, Object.keys(ATTACHMENTS).find((k) => ATTACHMENTS[k].size === size)));

test('light attachments go on the head', () => {
  assert.deepEqual(takes('light'), ['onHead']);
});

test('medium attachments go on the limbs, the chest and the waist', () => {
  assert.deepEqual(takes('medium').sort(), ['onArmL', 'onArmR', 'onChest', 'onLegL', 'onLegR', 'onWaist']);
});

test('heavy attachments go on the back', () => {
  assert.deepEqual(takes('heavy'), ['onBack']);
});

test('the robots of the sets have their attachments on mounts that take them', () => {
  for (const r of ROBOTS) for (const a of r.attachments) assert.ok(mounts(a.on, a.kind), `${r.name}: ${a.kind}`);
});

test('an attachment helps only skills in use', () => {
  for (const [kind, a] of Object.entries(ATTACHMENTS)) for (const s of a.helps) assert.ok((WEAPONS[kind] && s === a.name) || SKILLS.find((x) => x.name === s)?.kind === 'used', `${kind}: ${s}`);
});

test('every weapon but ramming has a size', () => {
  assert.deepEqual(Object.values(WEAPONS).filter((w) => !SIZES.includes(w.size)).map((w) => w.name), ['ram']);
});

test('a robot that equips itself puts parts only where they fit', () => {
  const { player, l } = equipped();
  for (const o of l) for (const [slot, n] of Object.entries(o.parts)) assert.ok(n === null || fits(player.parts[n], slot), slot);
});

test('a robot that equips itself never has two attachments of a kind', () => {
  const { player, l } = equipped();
  for (const { attachments } of squad(player, l)) assert.equal(new Set(attachments.map((a) => a.kind)).size, attachments.length);
});

/** A robot with only `attachments`, and `parts` of it damaged. */
const mounted = (attachments, parts = {}) => ({ spec: { ...rollRobot(new Mulberry32(3)), attachments }, parts });
/** How much more it runs with them. */
const runs = (attachments, parts = {}) => skillNow(mounted(attachments, parts), 'Distance Running') - skillNow(mounted([], parts), 'Distance Running');
const propulsor = (bonus, on) => ({ kind: 'propulsor', bonus, on });

test('an attachment adds its bonus to what it helps', () => {
  assert.equal(runs([propulsor(20, 'onArmL')]), 20);
});

test('the better of two attachments that help the same counts', () => {
  assert.equal(runs([propulsor(20, 'onArmL'), propulsor(10, 'onArmR')]), 20);
});

test('an attachment fades with the part it is on', () => {
  assert.equal(runs([propulsor(20, 'onArmL')], { armL: 2 }), 10);
});

test('plating adds its bonus to the hull', () => {
  const hull = (attachments) => build(mounted(attachments).spec).hull;
  assert.equal(hull([{ kind: 'plating', bonus: 15, on: 'onBack' }]) - hull([]), 15);
});

test('an attachment moved to another mount leaves the first one', () => {
  const [{ parts }] = put(put(bare(), 0, 'onArmR', 7), 0, 'onArmL', 7);
  assert.deepEqual([parts.onArmR, parts.onArmL], [null, 7]);
});

test('a part moved onto another frame\'s changes places with it', () => {
  const swapped = put(put(put(bare(), 0, 'head', 1), 1, 'head', 2), 0, 'head', 2);
  assert.deepEqual([swapped[0].parts.head, swapped[1].parts.head], [2, 1]);
});

/** The parts rolled for `slot` with every number the generator picks a kind and a set by. */
const every = (slot) => Array.from({ length: 40 }, (_, a) => Array.from({ length: MAKES.length }, (_, b) => rollPart(loaded(50, a, b), slot))).flat();

test('a rolled body part may be of any set', () => {
  const seen = new Set(Array.from({ length: MAKES.length }, (_, n) => rollPart(loaded(50, n), 'armR').make));
  assert.deepEqual([...seen].sort(), [...MAKES].sort());
});

test('a rolled weapon is of a set that has it', () => {
  for (const { kind, make } of every('attachment').filter((p) => p.kind in WEAPONS && p.kind !== 'shield')) assert.equal(SETS[make].weapon.kind, kind);
});

test('a rolled attachment that is no weapon is of no set', () => {
  assert.ok(every('attachment').filter((p) => !(p.kind in WEAPONS)).every((p) => p.make === null));
});

/** A robot with a plain saber on its right arm and a cannon +25 on its back, `lost` parts destroyed. */
function twoWeapons(...lost) {
  const { player } = rollStart(5);
  const pilot = { ...player.pilots[0], likes: { ...player.pilots[0].likes, skills: [] } };
  const stock = { ...player, pilots: [pilot], parts: [{ slot: 'core', bonus: 0, kind: 'light' }, { slot: 'attachment', bonus: 0, kind: 'saber' }, { slot: 'attachment', bonus: 25, kind: 'cannon' }] };
  const l = put(put(put(put(bare(), 0, 'pilot', 0), 0, 'core', 0), 0, 'onArmR', 1), 0, 'onBack', 2);
  return { spec: assemble(stock, l, 0), parts: Object.fromEntries(lost.map((p) => [p, DESTROYED])) };
}

test('the weapon that does the most fights', () => {
  assert.equal(weaponOf(twoWeapons()).name, 'cannon');
});

test('when a weapon is lost the next takes over', () => {
  assert.equal(weaponOf(twoWeapons('chest')).name, 'saber');
});

test('a lost hand loses what is on its arm', () => {
  assert.equal(weaponOf(twoWeapons('chest', 'handR')).name, 'ram');
});

test('a weapon adds its bonus to its own skill', () => {
  const { spec } = twoWeapons();
  const ob = (x) => percentile.figures(null, newRobot(0, x))[0][1];
  assert.equal(ob(spec) - ob({ ...spec, attachments: spec.attachments.map((a) => ({ ...a, bonus: 0 })) }), 25);
});

test('the waist carries a medium weapon', () => {
  assert.ok(fits({ slot: 'attachment', kind: 'saber' }, 'onWaist'));
});

test('the waist does not carry a heavy weapon', () => {
  assert.ok(!fits({ slot: 'attachment', kind: 'cannon' }, 'onWaist'));
});

const horns = { slot: 'head', bonus: 10, kind: null, make: 'Aries' };

test('there are twelve sets', () => {
  assert.equal(Object.keys(SETS).length, 12);
});

test('each set has every body part', () => {
  for (const [make, set] of Object.entries(SETS)) assert.deepEqual(Object.keys(set.parts), BODY_SLOTS, make);
});

test('no two items of the sets share a name', () => {
  const names = Object.values(SETS).flatMap((s) => [...Object.values(s.parts), s.weapon.name]);
  assert.equal(new Set(names).size, names.length);
});

test('a third of the sets are of each armor', () => {
  assert.deepEqual(SIZES.map((a) => Object.values(SETS).filter((s) => s.armor === a).length), [4, 4, 4]);
});

test('four sets help the weapons, and each other set a category of its own', () => {
  const cores = Object.values(SETS).map((s) => s.core);
  assert.deepEqual([cores.filter((c) => c === WEAPONS_CATEGORY).length, new Set(cores).size], [4, 9]);
});

test('the sets help categories in use', () => {
  assert.deepEqual(Object.values(SETS).map((s) => s.core).filter((c) => !USED_CATEGORIES.includes(c)), []);
});

test('every weapon but the shield is of some set', () => {
  assert.deepEqual(new Set(Object.values(SETS).map((s) => s.weapon.kind)), new Set(Object.keys(WEAPONS).filter((w) => !['ram', 'shield'].includes(w))));
});

test('a body part is named with its set, its place and its armor', () => {
  assert.equal(partName(horns), 'Ram horns (Aries head, medium) +10');
});

test('a weapon is named with its set and its kind', () => {
  assert.equal(partName({ slot: 'attachment', bonus: 5, kind: 'lance', make: 'Aries' }), 'Battering ram (Aries lance) +5');
});

test('the hint of a body part says its armor, what it helps and what its set gives', () => {
  assert.match(partDoes(horns), /^Medium armor\. Every skill of Awareness • Searching\. .*3 of its items give \+5, 8 of its items give \+10 to Athletic • Brawn$/);
});

/** A robot in body parts of `makes`, with the weapon of the set `weapon`. In light armor all of them, so only the sets differ. */
function wear(makes, weapon = null) {
  const { player } = rollStart(5);
  const parts = [{ slot: 'core', bonus: 0, kind: 'light' }, ...BODY_SLOTS.map((slot, i) => ({ slot, bonus: 0, kind: null, make: makes[i] })), ...(weapon ? [{ slot: 'attachment', bonus: 0, kind: SETS[weapon].weapon.kind, make: weapon }] : [])];
  const where = (p) => (p.slot === 'attachment' ? Object.keys(MOUNTS).find((m) => fits(p, m)) : p.slot);
  const l = parts.reduce((o, p, i) => put(o, 0, where(p), i), put(bare(), 0, 'pilot', 0));
  return { ...assemble({ ...player, parts }, l, 0), armor: armored('light') };
}
const MIXED = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Virgo', 'Libra', 'Scorpio'];
const none = wear(MIXED);
const three = wear(['Aries', 'Aries', ...MIXED.slice(2)], 'Aries');
const whole = wear(Array(7).fill('Aries'), 'Aries');
/** How much more of Jumping, a skill of Brawn, `spec` has than one with no set, `lost` destroyed. */
const jumps = (spec, ...lost) => skillNow({ spec, parts: Object.fromEntries(lost.map((p) => [p, DESTROYED])) }, 'Jumping') - skillNow({ spec: none, parts: {} }, 'Jumping');

test('parts of different sets give no set bonus', () => {
  assert.deepEqual(setBonuses(none), []);
});

test('three items of a set are told as such', () => {
  assert.deepEqual(setBonuses(three), [{ make: 'Aries', count: 3, bonus: 5, category: 'Athletic • Brawn' }]);
});

test('three items of a set add 5 to its category', () => {
  assert.equal(jumps(three), 5);
});

test('seven items of a set add no more than three', () => {
  assert.equal(jumps(wear(Array(7).fill('Aries'))), 5);
});

test('all eight items of a set add 10', () => {
  assert.equal(jumps(whole), 10);
});

test('an item on a destroyed part no longer counts for its set', () => {
  assert.equal(jumps(three, 'head'), 0);
});

test('a weapon on a destroyed part no longer counts for its set', () => {
  // The lance is on the back.
  assert.equal(jumps(three, 'chest'), 0);
});

test('a whole set that loses an item still adds 5', () => {
  assert.equal(jumps(whole, 'head'), 5);
});

test('a set of Brawn rams harder', () => {
  assert.equal(build(whole).ram - build(none).ram, 10);
});

test('a set of Body Development has more hull', () => {
  assert.equal(build(wear(Array(7).fill('Cancer'), 'Cancer')).hull - build(none).hull, 10);
});

test('a robot may have the bonuses of two sets', () => {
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
