// The hangar's campaign (campaign.js), whose battles are games (sim/scenario.js fieldGame, played in game.html?campaign).
import { WEAPONS } from '../js/combat/robots.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../js/combat/skills.js';
import { put, seat, xpFor, learnFrom, autoEquip, bare, injure, heal, fit, woundsOf, turnsToHeal, DAYS_A_TURN } from '../js/combat/hangar.js';
import { killXp, XP_TIMES, learnt } from '../js/combat/aim.js';
import { outcome } from '../js/sim/world.js';
import { rosterOf } from '../js/sim/roster.js';
import { snapshot, removeUnit } from '../js/sim/rules.js';
import { factionsPlaying } from '../js/sim/orders.js';

import { Mulberry32 } from '../js/core/rng.js';
import { RECRUITS, REST_PRICE, pilotPrice, hire, rest, WORTH, BOX_PRICE, newCampaign, sell, buyBox, nextEnemy, matchOf, afterBattle, battleOf, MINERALS_A_SCRAP, load, save } from '../js/lab/campaign.js';

test('a hangar battle is a game: the two squads, each the pool of its side, on a small map with a mothership each', () => {
  const c = { ...newCampaign(3), loadout: autoEquip(newCampaign(3)) };
  const world = battleOf(c);
  assert.deepEqual(factionsPlaying(world), [0, 1]);
  assert.deepEqual([0, 1].map((side) => rosterOf(world, side).length), [3, 3]);
  assert.deepEqual(rosterOf(world, 0).map((r) => r.spec.pilot.name), matchOf(c).filter((x) => x.side === 0).map((x) => x.pilot.name));
  assert.deepEqual([0, 1].map((side) => snapshot(world).filter((u) => u.side === side && u.tier === 'base').length), [1, 1]);
  assert.deepEqual(JSON.stringify(battleOf(c).resource('TileIndex').size), JSON.stringify(world.resource('TileIndex').size), 'the same map for the same turn');
});

test('experience is the book\'s: kills by the levels, hits, and criticals taken most of all', () => {
  assert.deepEqual([[1, 1], [9, 7], [1, 2], [1, 4], [1, 5], [1, 30]].map(([foe, own]) => killXp(foe, own)), [200, 300, 150, 110, 100, 40]);
  const log = [{ actor: 0, target: 1, hits: 10, severity: 'B', melee: true }, { actor: 1, out: 'hull' }];
  // 10 hits each; a B given in melee, 5 × 2 × 2, and the rest of the 200 for the kill; a B taken, 200.
  const xp = learnt(log, () => 1);
  assert.deepEqual([xp[0], xp[1]], [210 * XP_TIMES, 210 * XP_TIMES]);
  assert.deepEqual([1, 4, 5, 9, 10, 20, 60].map(xpFor), [10000, 10000, 20000, 20000, 30000, 50000, 50000]);
});

test('a pilot passes its levels by itself, and keeps what is over', () => {
  const { pilots: [p] } = newCampaign(2);
  assert.deepEqual([learnFrom(p, 9999).level, learnFrom(p, 9999).xp], [1, 9999]);
  const two = learnFrom(p, 25000);
  assert.deepEqual([two.level, two.xp], [3, 5000]);
  assert.deepEqual(learnFrom(learnFrom(p, 12000), 13000), two, 'whatever the steps');
});

test('the shop: parts are sold for scrap, also off a frame, and scrap buys a box with one part', () => {
  const start = newCampaign(6);
  const c = { ...start, loadout: autoEquip(start) };
  const kept = (s) => s.loadout.map((o) => Object.values(o.parts).map((n) => (n === null ? null : s.parts[n])));
  const mount = Object.keys(c.loadout[0].parts).find((m) => c.parts[c.loadout[0].parts[m]]?.kind in WEAPONS);
  const n = c.loadout[0].parts[mount];
  const sold = sell(c, n);
  assert.equal(sold.scrap, WORTH[c.parts[n].bonus]);
  assert.equal(sold.parts.length, c.parts.length - 1);
  const want = kept(c);
  want[0][Object.keys(c.loadout[0].parts).indexOf(mount)] = null;
  assert.deepEqual(kept(sold), want, 'the others stay where they were');
  assert.throws(() => buyBox({ ...c, scrap: BOX_PRICE - 1 }), /scrap/);
  const rich = { ...c, scrap: 3 * BOX_PRICE };
  const one = buyBox(rich);
  assert.deepEqual([one.parts.length, one.scrap, one.boxes], [c.parts.length + 1, 2 * BOX_PRICE, 1]);
  assert.deepEqual(buyBox(rich), one);
  // Selling what a box gives does not pay for the next, on average.
  let s = { ...c, scrap: 6000 };
  while (s.scrap >= BOX_PRICE) s = buyBox(s);
  const worth = s.parts.slice(c.parts.length).reduce((sum, p) => sum + WORTH[p.bonus], 0) / 1000;
  assert.ok(worth > 3.5 && worth < 5.3, `${worth}`);
});

test('a campaign goes on from battle to battle, and is kept as plain data', () => {
  let c = newCampaign(9);
  const shelf = new Map();
  const storage = { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => shelf.set(k, v) };
  assert.equal(load(storage), null);
  for (let n = 0; n < 2; n++) {
    c = { ...c, loadout: autoEquip(c) };
    const enemy = nextEnemy(c);
    assert.equal(enemy.pilots.length, 3);
    assert.equal(enemy.frames, c.frames);
    const b = battleOf(c);
    // The first battle is won, the second lost: the loser's units are gone. The enemy's first robot was put out twice, repaired in between.
    const loser = n === 0 ? 1 : 0;
    for (const u of snapshot(b)) if (u.side === loser) removeUnit(b, u.entity);
    const { called } = rosterOf(b, 1)[0].spec;
    for (let i = 0; i < 2; i++) b.resource('EventLog').push({ type: 'Defeated', side: 1, name: called });
    assert.equal(outcome(b), n === 0 ? 'won' : 'lost');
    const { state, report } = afterBattle(c, b);
    assert.equal(state.battles, n + 1);
    assert.equal(report.winner, n);
    assert.equal(state.scrap, c.scrap + report.scrap);
    assert.ok(report.scrap >= 0 && Number.isInteger(report.scrap) && MINERALS_A_SCRAP === 10);
    assert.equal(report.loot.length, n === 0 ? 1 : 0, 'a part off each robot put out, once, and only for a win');
    assert.equal(state.parts.length, c.parts.length + report.loot.length);
    assert.equal(state.pilots.length + state.fallen.length - c.fallen.length, c.pilots.length);
    assert.equal(state.turn, c.turn + 1);
    assert.ok(state.loadout.every((o) => o.pilot === null || fit(state.pilots[o.pilot])));
    save(state, storage);
    assert.deepEqual(load(storage), state);
    c = state;
  }
  assert.deepEqual(newCampaign(9).loadout, bare());
});

test('a skill goes on giving, each step further off', () => {
  assert.deepEqual([-1, 0, 14, 15, 30, 59, 60, 100, 150, 210].map(step), [-1, 0, 0, 1, 2, 2, 3, 4, 5, 6]);
});

test('injuries weigh on every skill, lessen turn by turn at the base, and always heal', () => {
  const { pilots: [p] } = newCampaign(2);
  assert.deepEqual([woundsOf(p), turnsToHeal(p), fit(p)], [0, 0, true]);
  const hurt = injure(new Mulberry32(4), p, [{ kind: 'Head', grade: 'E' }, { kind: 'Bone', grade: 'B' }]);
  assert.deepEqual(hurt.injuries.map((i) => [i.name, i.wounds]), [['a lost eye', 5], ['a cracked rib', 2]]);
  assert.equal(woundsOf(hurt), 7);
  // The worst injury and half of the other.
  const [eye, rib] = hurt.injuries;
  assert.equal(turnsToHeal(hurt), Math.ceil((eye.days + rib.days / 2) / DAYS_A_TURN));
  let q = { ...hurt, injuries: [{ ...eye, days: 130, of: 130 }] };
  for (let n = turnsToHeal(q); n > 0; n--) { assert.equal(turnsToHeal(q), n); const next = heal(q); assert.ok(woundsOf(next) < woundsOf(q) || n > 1); q = next; }
  assert.deepEqual(q.injuries, []);
  // Too many wounds to fight: it does not go in, and who does goes in as hurt as it is.
  const c = newCampaign(2);
  const out = { ...c, pilots: [injure(new Mulberry32(1), p, Array(4).fill({ kind: 'Organ', grade: 'E' })), injure(new Mulberry32(1), c.pilots[1], [{ kind: 'Bone', grade: 'A' }]), c.pilots[2]] };
  assert.ok(!fit(out.pilots[0]));
  const loadout = autoEquip(out);
  assert.deepEqual(loadout.map((o) => o.pilot).filter((n) => n !== null).sort(), [1, 2]);
  const b = battleOf({ ...out, loadout });
  assert.equal(rosterOf(b, 0).length, 2);
  assert.deepEqual(rosterOf(b, 0).map((r) => r.spec.wounds).sort(), [0, 1]);
});

test('a pilot dies only in a blast; the dead are gone, the hurt stay hurt and the seats of the others stay theirs', () => {
  let c = newCampaign(5);
  c = { ...c, loadout: autoEquip(c), pilots: c.pilots.map((p) => ({ ...p, level: 1 })) };
  const b = battleOf(c);
  const pool = rosterOf(b, 0);
  const [r, o, u] = pool.map((x) => x.spec);
  // The game takes the dead off the pool (sim/roster.js comeHome); the hurt come back hurt.
  pool.splice(0, 1);
  pool[0].spec = seat(o, injure(new Mulberry32(3), o.pilot, [{ kind: 'Bone', grade: 'C' }]));
  const { state, report } = afterBattle(c, b);
  assert.deepEqual(state.fallen, [{ name: r.pilot.name, level: 1, battle: 1 }]);
  assert.equal(report.grown.filter((g) => g.dead).length, 1);
  assert.deepEqual(state.loadout.map((l) => (l.pilot === null ? null : state.pilots[l.pilot].name)), [null, o.pilot.name, u.pilot.name]);
  assert.equal(state.pilots.find((p) => p.name === o.pilot.name).injuries.length, 1);
});

test('pilots for hire are new every turn, cost by level, and bring a weapon; a rest heals and costs scrap', () => {
  const c = newCampaign(7);
  assert.equal(c.recruits.length, RECRUITS);
  assert.throws(() => hire(c, 0), /scrap/);
  const [p] = c.recruits;
  const rich = { ...c, scrap: 50 };
  const with4 = hire(rich, 0);
  assert.deepEqual([with4.scrap, with4.pilots.length, with4.recruits.length, with4.parts.length], [50 - pilotPrice(p), 4, RECRUITS - 1, c.parts.length + 1]);
  assert.equal(with4.pilots[3].name, p.name);
  const next = rest(with4);
  assert.deepEqual([next.scrap, next.turn, next.battles, next.recruits.length], [with4.scrap - REST_PRICE, 1, 0, RECRUITS]);
  assert.notDeepEqual(next.recruits, c.recruits);
  assert.ok(next.recruits.every((r) => !next.pilots.some((q) => q.name === r.name)));
  // With three of four, whoever is best sits; with nobody left, there is still a loadout.
  assert.equal(new Set(autoEquip(with4).map((o) => o.pilot)).size, 3);
  assert.ok(autoEquip({ ...c, pilots: [] }).every((o) => o.pilot === null));
  assert.ok(autoEquip({ ...c, parts: [] }).every((o) => o.pilot !== null && Object.values(o.parts).every((n) => n === null)));
});

test('a frame always keeps a core: the last ones cannot be sold', () => {
  let c = newCampaign(6);
  const cores = () => c.parts.map((p, i) => i).filter((i) => c.parts[i].slot === 'core');
  while (cores().length > c.frames) c = sell(c, cores()[0]);
  assert.throws(() => sell(c, cores()[0]), /core/);
});

/** The frames of a hangar before version 10: which of the six robots each was. */
const OLD_FRAMES = [4, 0, 2];
/** A part as a hangar of before cores had sizes has it now: a core with no bonus is a light one. */
const sized = (p) => (p.slot === 'core' ? { ...p, kind: 'light' } : p);
/** Parts as a hangar kept them before version 3. */
const OLD_PARTS = [['weapon', 10, 'saber'], ['off', 5, 'shield'], ['off', 10, 'knife'], ['legs', 15, 'Athletic • Brawn'], ['core', 5, 'Self Control'], ['sensor', 20, null], ['feet', 10, null], ['torso', 10, null], ['arm', 5, null], ['waist', 5, null], ['head', 5, null]].map(([slot, bonus, kind]) => ({ slot, bonus, kind }));

test('a hangar kept from before attachments has its parts made into those of now, and can fight', () => {
  const { pilots, ...rest } = newCampaign(3);
  const state = load({ getItem: () => JSON.stringify({ ...rest, frames: OLD_FRAMES, pilots, version: 2, parts: OLD_PARTS, loadout: [{ pilot: 0, parts: { weapon: 0 } }] }) });
  assert.deepEqual(state.parts.map((p) => p.slot), ['attachment', 'attachment', 'attachment', 'core', 'core', 'attachment', 'legR', 'legL', 'chest', 'armR', 'waist', 'head', 'core', 'core', 'core']);
  assert.deepEqual(state.parts.filter((p) => p.slot === 'core').map((p) => [p.kind, p.bonus]), [['heavy', 0], ['light', 0], ['light', 0], ['light', 0], ['light', 0]]);
  assert.equal(matchOf(state).filter((s) => s.side === 0).length, 3);
  assert.deepEqual(state.pilots, pilots);
});

test('a hangar kept from before weapons were attachments has them mounted', () => {
  const now = newCampaign(3);
  const parts = now.parts.map((p) => (p.kind in WEAPONS ? { ...p, slot: 'weapon' } : p));
  const state = load({ getItem: () => JSON.stringify({ ...now, frames: OLD_FRAMES, version: 3, parts }) });
  assert.deepEqual(state.parts, now.parts.map(sized));
  assert.ok(matchOf(state).every((s) => s.main !== 'ram'));
});

/** A loadout as hangars kept it before version 7: the heavy mount on the chest. */
const onChests = (loadout) => loadout.map(({ parts: { onBack, ...parts }, ...o }) => ({ ...o, parts: { ...parts, onChest: onBack } }));

test('a hangar kept from before mounts took only their own size loses what no longer fits, and nothing else', () => {
  const start = newCampaign(6);
  const now = { ...start, parts: [...start.parts, { slot: 'attachment', bonus: 5, kind: 'sensor', make: null }, { slot: 'attachment', bonus: 5, kind: 'antenna', make: null }] };
  // The chest had no medium mount then.
  const loadout = autoEquip(start).map((o) => ({ ...o, parts: { ...o.parts, onChest: null } }));
  const old = { ...now, version: 4, loadout: loadout.map((o, i) => (i === 0 ? { ...o, parts: { ...o.parts, onHead: now.parts.length - 1, onLegL: now.parts.length - 2 } } : o)) };
  const state = load({ getItem: () => JSON.stringify({ ...old, frames: OLD_FRAMES, loadout: onChests(old.loadout) }) });
  assert.deepEqual(state.parts, now.parts.map(sized));
  assert.deepEqual(state.loadout, old.loadout.map((o, i) => (i === 0 ? { ...o, parts: { ...o.parts, onLegL: null } } : o)));
});

test('a hangar kept from when the axe was medium has it moved to the back, if that is free', () => {
  const now = { ...newCampaign(6), version: 5, parts: [{ slot: 'attachment', bonus: 5, kind: 'axe', make: null }, { slot: 'attachment', bonus: 5, kind: 'plating', make: null }] };
  const mounted = (onBack) => load({ getItem: () => JSON.stringify({ ...now, frames: OLD_FRAMES, loadout: onChests(put(put(bare(), 0, 'onArmR', 0), 0, 'onBack', onBack)) }) }).loadout[0].parts;
  assert.deepEqual([mounted(null).onArmR, mounted(null).onBack], [null, 0]);
  assert.deepEqual([mounted(1).onArmR, mounted(1).onBack], [null, 1]);
});

test('a hangar kept with the designs of the frames has sets in their place, and nothing else changed', () => {
  const now = newCampaign(6);
  const old = { ...now, frames: OLD_FRAMES, version: 7, parts: now.parts.map((p) => (p.make ? { ...p, make: 'Titan' } : p)) };
  const state = load({ getItem: () => JSON.stringify(old) });
  assert.ok(state.parts.every((p) => p.make !== 'Titan'));
  assert.deepEqual(state.parts.map(({ make, ...p }) => [p, Boolean(make)]), now.parts.map(sized).map(({ make, ...p }) => [p, Boolean(make)]));
  assert.deepEqual(state.loadout, now.loadout);
});

test('a hangar kept from before pilots could be hurt still opens', () => {
  const { recruits, turn, fallen, ...now } = newCampaign(3);
  const old = { ...now, parts: OLD_PARTS };
  const state = load({ getItem: () => JSON.stringify({ ...old, frames: OLD_FRAMES, version: 1, battles: 4 }) });
  assert.deepEqual([state.turn, state.fallen, state.recruits.length], [4, [], RECRUITS]);
  assert.deepEqual(state.pilots, old.pilots);
});

test('a hangar kept from when frames were six robots and cores helped skills has plain frames, sized cores, the mount on the chest and weapons of the right sets', () => {
  const now = newCampaign(6);
  const cores = [[0, 'light'], [10, 'medium'], [25, 'heavy']];
  const parts = [...cores.map(([bonus]) => ({ slot: 'core', bonus, kind: 'Self Control', make: null })), { slot: 'attachment', bonus: 10, kind: 'knife', make: 'Gemini' }, { slot: 'attachment', bonus: 0, kind: 'knife', make: null }];
  const loadout = put(bare(), 1, 'core', 2).map(({ parts: { onChest, ...p }, ...o }) => ({ ...o, parts: p }));
  const state = load({ getItem: () => JSON.stringify({ ...now, frames: OLD_FRAMES, version: 9, parts, loadout }) });
  assert.equal(state.frames, 3);
  assert.deepEqual(state.parts, [...cores.map(([, kind]) => ({ slot: 'core', bonus: 0, kind, make: null })), { slot: 'attachment', bonus: 10, kind: 'knife', make: 'Scorpio' }, { slot: 'attachment', bonus: 0, kind: 'knife', make: null }]);
  assert.deepEqual(state.loadout.map((o) => o.parts.core), [null, 2, null]);
  assert.ok(state.loadout.every((o) => o.parts.onChest === null));
});
