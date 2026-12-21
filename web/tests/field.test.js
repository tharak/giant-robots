// Battles on a map (battle.html) and the campaign around them: field.js and campaign.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { key, distance, neighbors } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';
import { WEAPONS, DESTROYED, hurtPart } from '../js/combat/robots.js';
import { step } from '../js/combat/skills.js';
import { current } from '../js/lab/battle.js';
import { xpFor, learnFrom, rollStart, autoEquip, squad, bare, injure, heal, fit, woundsOf, turnsToHeal, DAYS_A_TURN } from '../js/combat/hangar.js';
import { fieldMap, createField, moves, targets, sees, oddsAt, play, playAi, choose, experience } from '../js/lab/field.js';
import { canParry, killXp, XP_TIMES } from '../js/combat/aim.js';
import { Mulberry32 } from '../js/core/rng.js';
import { RECRUITS, REST_PRICE, pilotPrice, hire, rest, WORTH, BOX_PRICE, newCampaign, sell, buyBox, nextEnemy, battleSeed, matchOf, afterBattle, load, save } from '../js/lab/campaign.js';

const specs = (seed, level = 1) => { const s = rollStart(seed, level); return [...squad(s.player, autoEquip(s.player)), ...squad(s.enemy, autoEquip(s.enemy), 1)]; };
const land = (battle) => battle.map.tiles.filter((t) => t.terrain === TERRAIN.LAND && !battle.map.shadow.has(key(t.hex))).map((t) => t.hex);

test('a field is mostly land, with both squads on land that is joined, and the same for a seed', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const map = fieldMap(seed);
    const isLand = (h) => map.index.get(key(h))?.terrain === TERRAIN.LAND;
    assert.ok(map.tiles.filter((t) => isLand(t.hex)).length >= 0.6 * map.tiles.length);
    const starts = map.starts.flat();
    assert.equal(new Set(starts.map(key)).size, 6);
    const seen = new Set([key(starts[0])]);
    const queue = [starts[0]];
    for (const h of queue) for (const n of neighbors(h)) if (isLand(n) && !seen.has(key(n))) { seen.add(key(n)); queue.push(n); }
    assert.ok(starts.every((h) => seen.has(key(h))), `seed ${seed}`);
  }
});

test('a robot walks as far as its pilot runs, never through an enemy nor onto another robot', () => {
  const b = createField(3, specs(3));
  const r = current(b);
  const reach = moves(b, r);
  assert.ok(reach.size > 1);
  const foe = b.robots.find((t) => t.spec.side !== r.spec.side);
  const next = [...reach.values()].find((v) => v.cost === 1 && v.free);
  foe.hex = next.hex;
  assert.equal(moves(b, r).get(key(next.hex)), undefined);
  const ally = b.robots.find((t) => t !== r && t.spec.side === r.spec.side);
  foe.hex = b.map.starts[1][0];
  ally.hex = next.hex;
  assert.equal(moves(b, r).get(key(next.hex)).free, false);
  assert.throws(() => play(b, { to: next.hex }));
});

test('melee reaches the next hex and guns their range; far, or too close, a gun hits less', () => {
  const b = createField(3, specs(3));
  const [r, t] = [b.robots[0], b.robots[3]];
  const open = land(b);
  const pairAt = (d) => { for (const a of open) for (const c of open) if (distance(a, c) === d) { r.hex = a; t.hex = c; if (targets(b, r).includes(t)) return true; } return false; };
  for (const o of b.robots) if (o !== r && o !== t) o.out = 'hull';
  r.spec = { ...r.spec, main: 'saber' };
  assert.ok(pairAt(1));
  assert.ok(!pairAt(2));
  r.spec = { ...r.spec, main: 'rifle' };
  assert.ok(pairAt(WEAPONS.rifle.range));
  assert.ok(!pairAt(WEAPONS.rifle.range + 1));
  const hit = (d) => { assert.ok(pairAt(d)); return b.aim(r, t); };
  assert.deepEqual([1, 2, 3, 5].map(hit).map((x) => x + 0), [-20, 0, -10, -30]);
});

test('a pilot parries only the enemy it attacks, nothing with a gun, and shots only with a shield', () => {
  const b = createField(3, specs(3));
  const [r, other, t] = [b.robots[0], b.robots[1], b.robots[3]];
  const [x, y] = [land(b)[0], land(b).find((h) => distance(h, land(b)[0]) === 2)];
  for (const o of [r, other]) { o.hex = x; o.spec = { ...o.spec, main: 'saber' }; }
  t.hex = y;
  t.spec = { ...t.spec, main: 'axe', off: null };
  Object.assign(t, { parry: 40, parrying: r.id });
  assert.equal(b.aim(r, t), 0, 'parried');
  assert.equal(b.aim(other, t), 40, 'the parry given back');
  r.spec = { ...r.spec, main: 'rifle' };
  assert.equal(b.aim(r, t), 40, 'a shot');
  t.spec = { ...t.spec, off: 'shield' };
  assert.equal(b.aim(r, t), 0);
  assert.equal(canParry(r), Boolean(r.spec.off === 'shield'));
});

test('in the open all is seen; in shadow only by who is near enough, and past what the pilot sees only if alert', () => {
  const b = createField(3, specs(3));
  const [r, t] = [b.robots[0], b.robots[3]];
  for (const o of b.robots) if (o !== r && o !== t) o.out = 'hull';
  t.hex = land(b)[0];
  assert.ok(sees(b, 0, t));
  const shade = b.map.tiles.filter((x) => x.terrain === TERRAIN.LAND && b.map.shadow.has(key(x.hex))).map((x) => x.hex);
  t.hex = shade[0];
  r.hex = b.map.tiles.map((x) => x.hex).find((h) => distance(h, t.hex) > 9);
  assert.ok(!sees(b, 0, t));
  r.hex = neighbors(t.hex).find((h) => b.map.index.has(key(h)));
  assert.ok(sees(b, 0, t), 'beside it');
});

test('AI squads fight to the end, the same way for a seed, and with no level too high', () => {
  for (const level of [1, 6, 25]) for (let seed = 1; seed <= 6; seed++) {
    const run = () => {
      const b = createField(seed, specs(seed, level));
      for (let n = 0; b.winner === null; n++) { assert.ok(n < 400); playAi(b); }
      return b;
    };
    const b = run();
    assert.deepEqual(run().log, b.log);
    assert.ok(experience(b).some((x) => x > 0));
  }
});

test('an order is checked, and picks up scrap on the way', () => {
  const b = createField(4, specs(4));
  const r = current(b);
  const far = b.robots.find((t) => t.spec.side !== r.spec.side);
  assert.throws(() => play(b, { target: far.id }), /cannot attack/);
  const to = [...moves(b, r).values()].find((v) => v.free && v.cost > 0).hex;
  b.scrap.set(key(to), 1);
  const before = b.gathered[r.spec.side];
  play(b, { to });
  assert.ok(b.gathered[r.spec.side] > before);
  assert.ok(!b.scrap.has(key(to)));
  assert.deepEqual(r.hex, to);
  const o = choose(b);
  if (o.target !== undefined) assert.ok(oddsAt(b, current(b), o).hit > 0);
});

test('experience is the book\'s: kills by the levels, hits, and criticals taken most of all', () => {
  assert.deepEqual([[1, 1], [9, 7], [1, 2], [1, 4], [1, 5], [1, 30]].map(([foe, own]) => killXp(foe, own)), [200, 300, 150, 110, 100, 40]);
  const robots = [0, 1].map((side) => ({ spec: { side, pilot: { level: 1 } } }));
  const log = [{ actor: 0, target: 1, hits: 10, severity: 'B', melee: true }, { actor: 1, out: 'hull' }];
  // 10 hits each; a B given in melee, 5 × 2 × 2, and the rest of the 200 for the kill; a B taken, 200.
  assert.deepEqual(experience({ robots, log }), [210 * XP_TIMES, 210 * XP_TIMES]);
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
  const n = c.loadout[0].parts.weapon;
  const sold = sell(c, n);
  assert.equal(sold.scrap, WORTH[c.parts[n].bonus]);
  assert.equal(sold.parts.length, c.parts.length - 1);
  const want = kept(c);
  want[0][0] = null;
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
  for (let n = 0; n < 4; n++) {
    c = { ...c, loadout: autoEquip(c) };
    const enemy = nextEnemy(c);
    assert.equal(enemy.pilots.length, 3);
    assert.equal(new Set([...enemy.frames, ...c.frames]).size, 6);
    const b = createField(battleSeed(c), matchOf(c));
    if (n === 0) hurtPart(b.robots[3], 'head', DESTROYED);
    while (b.winner === null) playAi(b);
    const { state, report } = afterBattle(c, b);
    assert.equal(state.battles, n + 1);
    assert.equal(state.scrap, c.scrap + b.gathered[0]);
    assert.equal(report.loot.length > 0, b.winner === 0);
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

test('a map skill goes on giving, each step further off', () => {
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
  const b = createField(1, matchOf({ ...out, loadout }));
  assert.equal(b.robots.length, 5);
  assert.deepEqual(b.robots.filter((r) => r.spec.side === 0).map((r) => r.wounds).sort(), [0, 1]);
});

test('a pilot dies only in a blast; the dead are gone and the seats of the others stay theirs', () => {
  let c = newCampaign(5);
  c = { ...c, loadout: autoEquip(c), pilots: c.pilots.map((p) => ({ ...p, level: 1 })) };
  const b = createField(battleSeed(c), matchOf(c));
  const [r, o, u] = b.robots;
  Object.assign(b, { winner: 1, log: [] });
  Object.assign(r, { out: 'breach', fate: 'lost' });
  Object.assign(o, { out: 'hull', fate: 'hurt', injuries: [{ kind: 'Bone', grade: 'C' }] });
  const { state, report } = afterBattle(c, b);
  assert.deepEqual(state.fallen, [{ name: r.spec.pilot.name, level: 1, battle: 1 }]);
  assert.equal(report.grown.filter((g) => g.dead).length, 1);
  assert.deepEqual(state.loadout.map((l) => (l.pilot === null ? null : state.pilots[l.pilot].name)), [null, o.spec.pilot.name, u.spec.pilot.name]);
  assert.equal(state.pilots.find((p) => p.name === o.spec.pilot.name).injuries.length, 1);
  // Over many battles, nobody is lost but in a breach.
  for (let seed = 1; seed <= 25; seed++) {
    const f = createField(seed, specs(seed, 8));
    while (f.winner === null) playAi(f);
    assert.ok(f.robots.every((x) => x.fate !== 'lost' || x.out === 'breach'));
  }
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
  assert.ok(autoEquip({ ...c, parts: [] }).every((o) => o.pilot !== null && o.parts.weapon === null));
});

test('a hangar kept from before pilots could be hurt still opens', () => {
  const { recruits, turn, fallen, ...old } = newCampaign(3);
  const state = load({ getItem: () => JSON.stringify({ ...old, version: 1, battles: 4 }) });
  assert.deepEqual([state.turn, state.fallen, state.recruits.length], [4, [], RECRUITS]);
  assert.deepEqual(state.pilots, old.pilots);
});
