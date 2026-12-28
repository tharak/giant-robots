// The hangar's campaign (campaign.js), whose battles are games (sim/scenario.js fieldGame, played in game.html?campaign).
import { WEAPONS } from '../js/combat/robots.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SETS } from '../js/combat/sets.js';
import { step } from '../js/combat/skills.js';
import { put, works, seat, xpFor, learnFrom, autoEquip, bare, injure, heal, fit, woundsOf, turnsToHeal, DAYS_A_TURN, BONUS_TABLE } from '../js/combat/hangar.js';
import { killXp, TAKEN_TIMES, DONE_TIMES, learnt } from '../js/combat/aim.js';
import { outcome, playOut } from '../js/sim/world.js';
import { rosterOf } from '../js/sim/roster.js';
import { snapshot, removeUnit } from '../js/sim/rules.js';
import { factionsPlaying } from '../js/sim/round.js';
import { Mulberry32 } from '../js/core/rng.js';
import { RECRUITS, REST_PRICE, pilotPrice, hire, rest, WORTH, BOX_PRICE, newCampaign, readyCampaign, sell, buyBox, nextEnemy, matchOf, afterBattle, battleOf, load, save } from '../js/lab/campaign.js';

/** A new hangar with its frames equipped. */
const ready = (seed) => { const c = newCampaign(seed); return { ...c, loadout: autoEquip(c) }; };

test('a hangar battle is between two sides', () => {
  assert.deepEqual(factionsPlaying(battleOf(ready(3))), [0, 1]);
});

test('each squad is the pool of its side', () => {
  const c = ready(3);
  const world = battleOf(c);
  const names = (side) => matchOf(c).filter((x) => x.side === side).map((x) => x.pilot.name);
  assert.deepEqual([0, 1].map((side) => rosterOf(world, side).map((r) => r.spec.pilot.name)), [names(0), names(1)]);
});

test('each side of a hangar battle has a mothership', () => {
  const units = snapshot(battleOf(ready(3)));
  assert.deepEqual([0, 1].map((side) => units.filter((u) => u.side === side && u.tier === 'base').length), [1, 1]);
});

test('the map of a hangar battle is the same for the same turn', () => {
  const map = () => [...battleOf(ready(3)).resource('TileIndex').keys()];
  assert.deepEqual(map(), map());
});

test('a kill gives experience by the levels of the two', () => {
  assert.deepEqual([[1, 1], [9, 7], [1, 2], [1, 4], [1, 5], [1, 30]].map(([foe, own]) => killXp(foe, own)), [200, 300, 150, 110, 100, 40]);
});

test('hits, criticals given and a kill make up what an attacker learns', () => {
  // 10 hits; a B given in melee, 5 × 2 × 2; and the rest of the 200 for the kill.
  const log = [{ actor: 0, target: 1, hits: 10, severity: 'B', melee: true }, { actor: 1, out: 'hull' }];
  assert.equal(learnt(log, () => 1)[0], 210 * DONE_TIMES);
});

test('whoever puts out one of its own level, alone, has the experience for level 2', () => {
  assert.ok(learnt([{ actor: 0, target: 1, hits: 1, melee: false }, { actor: 1, out: 'hull' }], () => 1)[0] >= xpFor(1));
});

test('putting out what cannot fight is worth a tenth of that', () => {
  assert.equal(killXp(0, 1), 20);
});

test('a critical taken teaches who takes it', () => {
  // 10 hits, and 200 for a B taken.
  const log = [{ actor: 0, target: 1, hits: 10, severity: 'B', melee: true }, { actor: 1, out: 'hull' }];
  assert.equal(learnt(log, () => 1)[1], 210 * TAKEN_TIMES);
});

test('higher levels take more experience', () => {
  assert.deepEqual([1, 4, 5, 9, 10, 20, 60].map(xpFor), [10000, 10000, 20000, 20000, 30000, 50000, 50000]);
});

const [learner] = newCampaign(2).pilots;

test('a pilot short of a level stays at its own', () => {
  assert.deepEqual([learnFrom(learner, 9999).level, learnFrom(learner, 9999).xp], [1, 9999]);
});

test('a pilot passes as many levels as its experience is worth, and keeps what is over', () => {
  const two = learnFrom(learner, 25000);
  assert.deepEqual([two.level, two.xp], [3, 5000]);
});

test('experience is worth the same in one step or in two', () => {
  assert.deepEqual(learnFrom(learnFrom(learner, 12000), 13000), learnFrom(learner, 25000));
});

/** A hangar, a weapon mounted on its first frame, and the hangar with that weapon sold. */
function sale() {
  const c = ready(6);
  const mount = Object.keys(c.loadout[0].parts).find((m) => c.parts[c.loadout[0].parts[m]]?.kind in WEAPONS);
  const n = c.loadout[0].parts[mount];
  return { c, mount, n, sold: sell(c, n) };
}

test('a part is sold for the scrap its bonus is worth', () => {
  const { c, n, sold } = sale();
  assert.equal(sold.scrap, WORTH[c.parts[n].bonus]);
});

test('a part sold is out of the hangar', () => {
  const { c, n, sold } = sale();
  assert.deepEqual(sold.parts, c.parts.filter((_, i) => i !== n));
});

test('a part sold comes off its frame, and the others stay where they were', () => {
  const { c, mount, sold } = sale();
  const mounted = (s) => s.loadout.map((o) => Object.fromEntries(Object.entries(o.parts).map(([m, n]) => [m, n === null ? null : s.parts[n]])));
  const want = mounted(c);
  want[0][mount] = null;
  assert.deepEqual(mounted(sold), want);
});

test('a box is not sold for too little scrap', () => {
  assert.throws(() => buyBox({ ...ready(6), scrap: BOX_PRICE - 1 }), /scrap/);
});

/** A hangar with the scrap for three boxes, and the same after one. */
function boxed() {
  const c = { ...ready(6), scrap: 3 * BOX_PRICE };
  return { c, after: buyBox(c) };
}

test('a box costs its price', () => {
  assert.equal(boxed().after.scrap, 2 * BOX_PRICE);
});

test('a box gives one part', () => {
  const { c, after } = boxed();
  assert.equal(after.parts.length, c.parts.length + 1);
});

test('the same hangar gets the same box', () => {
  const c = { ...ready(6), scrap: 3 * BOX_PRICE };
  assert.deepEqual(buyBox(c), buyBox(c));
});

test('selling what a box gives does not pay for the next, on average', () => {
  // The worth of a part by the chances of the table the boxes are rolled on.
  let from = 0;
  const worth = BONUS_TABLE.reduce((sum, [to, bonus]) => { const share = (to - from) / 100; from = to; return sum + share * WORTH[bonus]; }, 0);
  assert.ok(worth < BOX_PRICE, `${worth}`);
});

/** A battle of a hangar after its last shot: `winner` stands, and the first robot of the rival came out and was put out twice, repaired in between. */
function fought(winner) {
  const c = ready(9);
  const b = battleOf(c);
  for (const u of snapshot(b)) if (u.side !== winner) removeUnit(b, u.entity);
  const { called } = rosterOf(b, 1)[0].spec;
  for (let i = 0; i < 2; i++) b.resource('EventLog').push({ type: 'Deployed', side: 1, name: called }, { type: 'Defeated', side: 1, name: called });
  return { c, b, ...afterBattle(c, b) };
}
/** A browser's storage, empty. */
function shelf() {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
}

test('the next enemy has a robot for each of yours', () => {
  const c = ready(9);
  const enemy = nextEnemy(c);
  assert.deepEqual([enemy.pilots.length, enemy.frames], [3, c.frames]);
});

test('a hangar battle is won when the rival has nothing left', () => {
  assert.equal(outcome(fought(0).b), 'won');
});

test('a hangar battle is lost when you have nothing left', () => {
  assert.equal(outcome(fought(1).b), 'lost');
});

test('the report names the winner', () => {
  assert.deepEqual([fought(0).report.winner, fought(1).report.winner], [0, 1]);
});

test('a battle counts', () => {
  const { c, state } = fought(0);
  assert.equal(state.battles, c.battles + 1);
});

test('a battle takes a turn', () => {
  const { c, state } = fought(0);
  assert.equal(state.turn, c.turn + 1);
});

test('the scrap of a battle goes to the hangar', () => {
  const { c, state, report } = fought(0);
  assert.equal(state.scrap, c.scrap + report.scrap);
});

test('a win brings a part off each robot put out, once', () => {
  assert.equal(fought(0).report.loot.length, 1);
});

test('a loss brings no part', () => {
  assert.equal(fought(1).report.loot.length, 0);
});

test('the loot goes to the hangar', () => {
  const { c, state, report } = fought(0);
  assert.deepEqual(state.parts.slice(c.parts.length), report.loot);
});

test('with nothing kept there is no hangar to load', () => {
  assert.equal(load(shelf()), null);
});

test('a hangar is kept as it is', () => {
  const { state } = fought(0);
  const storage = shelf();
  save(state, storage);
  assert.deepEqual(load(storage), state);
});

test('a new hangar has nothing mounted', () => {
  assert.deepEqual(newCampaign(9).loadout, bare());
});

test('a skill goes on giving, each step further off', () => {
  assert.deepEqual([-1, 0, 14, 15, 30, 59, 60, 100, 150, 210].map(step), [-1, 0, 0, 1, 2, 2, 3, 4, 5, 6]);
});

const eye = { kind: 'Head', grade: 'E' };
const rib = { kind: 'Bone', grade: 'B' };
/** A pilot hurt by `criticals`. */
const hurtBy = (...criticals) => injure(new Mulberry32(4), learner, criticals);

test('a pilot with no injury is fit', () => {
  assert.deepEqual([woundsOf(learner), turnsToHeal(learner), fit(learner)], [0, 0, true]);
});

test('a critical leaves the injury of its kind and grade', () => {
  assert.deepEqual(hurtBy(eye, rib).injuries.map((i) => [i.name, i.wounds]), [['a lost eye', 5], ['a cracked rib', 2]]);
});

test('the wounds of all injuries add up', () => {
  assert.equal(woundsOf(hurtBy(eye, rib)), 7);
});

test('healing takes the worst injury and half of the others', () => {
  const p = hurtBy(eye, rib);
  const [a, b] = p.injuries;
  assert.equal(turnsToHeal(p), Math.ceil((a.days + b.days / 2) / DAYS_A_TURN));
});

/** A pilot with one injury of `days` days. */
const laidUp = (days) => { const p = hurtBy(eye); return { ...p, injuries: [{ ...p.injuries[0], days, of: days }] }; };

test('a turn at the base takes a turn off the healing', () => {
  const p = laidUp(5 * DAYS_A_TURN);
  assert.equal(turnsToHeal(heal(p)), turnsToHeal(p) - 1);
});

test('wounds lessen as an injury heals', () => {
  const p = laidUp(5 * DAYS_A_TURN);
  assert.ok(woundsOf(heal(p)) < woundsOf(p));
});

test('an injury on its last turn heals', () => {
  assert.deepEqual(heal(laidUp(DAYS_A_TURN)).injuries, []);
});

/** A hangar whose first pilot is too hurt to fight and whose second is only scratched. */
function withHurt() {
  const c = newCampaign(2);
  const out = { ...c, pilots: [injure(new Mulberry32(1), c.pilots[0], Array(4).fill({ kind: 'Organ', grade: 'E' })), injure(new Mulberry32(1), c.pilots[1], [{ kind: 'Bone', grade: 'A' }]), c.pilots[2]] };
  return { ...out, loadout: autoEquip(out) };
}

test('a pilot with too many wounds is not fit', () => {
  assert.ok(!fit(withHurt().pilots[0]));
});

test('a pilot who is not fit is not seated', () => {
  assert.deepEqual(withHurt().loadout.map((o) => o.pilot).filter((n) => n !== null).sort(), [1, 2]);
});

test('a pilot goes into battle as hurt as they are', () => {
  assert.deepEqual(rosterOf(battleOf(withHurt()), 0).map((r) => r.spec.wounds).sort(), [0, 1]);
});

/** After a battle in which your first pilot died and your second was hurt. */
function withDead() {
  const start = ready(5);
  const c = { ...start, pilots: start.pilots.map((p) => ({ ...p, level: 1 })) };
  const b = battleOf(c);
  const pool = rosterOf(b, 0);
  const [dead, hurt, whole] = pool.map((x) => x.spec);
  // The game takes the dead off the pool (sim/roster.js comeHome); the hurt come back hurt.
  pool.splice(0, 1);
  pool[0].spec = seat(hurt, injure(new Mulberry32(3), hurt.pilot, [{ kind: 'Bone', grade: 'C' }]));
  return { ...afterBattle(c, b), names: [dead, hurt, whole].map((s) => s.pilot.name) };
}

test('the dead are remembered', () => {
  const { state, names } = withDead();
  assert.deepEqual(state.fallen, [{ name: names[0], level: 1, battle: 1 }]);
});

test('the report names the dead', () => {
  assert.equal(withDead().report.grown.filter((g) => g.dead).length, 1);
});

test('the seat of the dead is empty, and the others keep theirs', () => {
  const { state, names } = withDead();
  assert.deepEqual(state.loadout.map((l) => (l.pilot === null ? null : state.pilots[l.pilot].name)), [null, names[1], names[2]]);
});

test('the hurt come home hurt', () => {
  const { state, names } = withDead();
  assert.equal(state.pilots.find((p) => p.name === names[1]).injuries.length, 1);
});

/** A hangar with 50 scrap, and the same with its first recruit hired. */
function hired() {
  const c = { ...newCampaign(7), scrap: 50 };
  return { c, recruit: c.recruits[0], after: hire(c, 0) };
}

test('there are pilots for hire', () => {
  assert.equal(newCampaign(7).recruits.length, RECRUITS);
});

test('a pilot is not hired with no scrap', () => {
  assert.throws(() => hire(newCampaign(7), 0), /scrap/);
});

test('a pilot costs by level', () => {
  const { recruit, after } = hired();
  assert.equal(after.scrap, 50 - pilotPrice(recruit));
});

test('a pilot hired is one of yours', () => {
  const { recruit, after } = hired();
  assert.equal(after.pilots.at(-1).name, recruit.name);
});

test('a pilot hired is no longer for hire', () => {
  const { c, after } = hired();
  assert.deepEqual(after.recruits, c.recruits.slice(1));
});

test('a pilot hired brings a weapon', () => {
  const { recruit, after } = hired();
  assert.equal(after.parts.at(-1).kind, recruit.trained[0]);
});

test('a rest costs scrap', () => {
  const { after } = hired();
  assert.equal(rest(after).scrap, after.scrap - REST_PRICE);
});

test('a rest takes a turn', () => {
  assert.equal(rest(hired().after).turn, 1);
});

test('a rest is no battle', () => {
  assert.equal(rest(hired().after).battles, 0);
});

test('the pilots for hire are new every turn', () => {
  const { c, after } = hired();
  assert.notDeepEqual(rest(after).recruits, c.recruits);
});

test('no pilot for hire has the name of one of yours', () => {
  const next = rest(hired().after);
  assert.ok(next.recruits.every((r) => !next.pilots.some((p) => p.name === r.name)));
});

test('with more pilots than frames, no one sits twice', () => {
  assert.equal(new Set(autoEquip(hired().after).map((o) => o.pilot)).size, 3);
});

test('with no pilots the frames are equipped with no one in them', () => {
  assert.ok(autoEquip({ ...newCampaign(7), pilots: [] }).every((o) => o.pilot === null));
});

test('with no parts the pilots still sit', () => {
  assert.ok(autoEquip({ ...newCampaign(7), parts: [] }).every((o) => o.pilot !== null));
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

/** What the hangar makes of `state`, kept by an older version. */
const opened = (state) => load({ getItem: () => JSON.stringify({ frames: OLD_FRAMES, ...state }) });
/** A hangar of version 2, from before attachments. */
function beforeAttachments() {
  const { frames, ...rest } = newCampaign(3);
  return { now: rest, state: opened({ ...rest, version: 2, parts: OLD_PARTS, loadout: [{ pilot: 0, parts: { weapon: 0 } }] }) };
}

test('a hangar kept from before attachments has its parts made into those of now', () => {
  assert.deepEqual(beforeAttachments().state.parts.map((p) => p.slot), ['attachment', 'attachment', 'attachment', 'core', 'core', 'attachment', 'legR', 'legL', 'chest', 'armR', 'waist', 'head', 'core', 'core', 'core']);
});

test('a hangar kept from before attachments has a core for each frame', () => {
  assert.deepEqual(beforeAttachments().state.parts.filter((p) => p.slot === 'core').map((p) => [p.kind, p.bonus]), [['heavy', 0], ['light', 0], ['light', 0], ['light', 0], ['light', 0]]);
});

test('a hangar kept from before attachments can fight', () => {
  assert.equal(matchOf(beforeAttachments().state).filter((s) => s.side === 0).length, 3);
});

test('a hangar kept from before attachments keeps its pilots', () => {
  const { now, state } = beforeAttachments();
  assert.deepEqual(state.pilots, now.pilots);
});

/** A hangar of version 3, from before weapons were attachments. */
function beforeMountedWeapons() {
  const { frames, ...now } = newCampaign(3);
  return { now, state: opened({ ...now, version: 3, parts: now.parts.map((p) => (p.kind in WEAPONS ? { ...p, slot: 'weapon' } : p)) }) };
}

test('a hangar kept from before weapons were attachments has them made attachments', () => {
  const { now, state } = beforeMountedWeapons();
  assert.deepEqual(state.parts, now.parts.map(sized));
});

test('a hangar kept from before weapons were attachments has them mounted', () => {
  assert.ok(matchOf(beforeMountedWeapons().state).every((s) => s.main !== 'ram'));
});

/** A loadout as hangars kept it before version 7: the heavy mount on the chest. */
const onChests = (loadout) => loadout.map(({ parts: { onBack, ...parts }, ...o }) => ({ ...o, parts: { ...parts, onChest: onBack } }));

/** A hangar of version 4, when any mount took any attachment, with a medium one on a leg and a light one on the head. */
function beforeSizes() {
  const start = newCampaign(6);
  const parts = [...start.parts, { slot: 'attachment', bonus: 5, kind: 'sensor', make: null }, { slot: 'attachment', bonus: 5, kind: 'antenna', make: null }];
  // The chest had no medium mount then.
  const loadout = autoEquip(start).map((o, i) => ({ ...o, parts: { ...o.parts, onChest: null, ...(i === 0 ? { onHead: parts.length - 1, onLegL: parts.length - 2 } : {}) } }));
  return { parts, loadout, state: opened({ ...start, frames: OLD_FRAMES, version: 4, parts, loadout: onChests(loadout) }) };
}

test('a hangar kept from before mounts had sizes keeps its parts', () => {
  const { parts, state } = beforeSizes();
  assert.deepEqual(state.parts, parts.map(sized));
});

test('a hangar kept from before mounts had sizes loses what no longer fits its mount, and nothing else', () => {
  const { loadout, state } = beforeSizes();
  assert.deepEqual(state.loadout, loadout.map((o, i) => (i === 0 ? { ...o, parts: { ...o.parts, onLegL: null } } : o)));
});

/** The arm and the back of a frame of version 5, when the axe was medium: the axe (part 0) on the arm, `onBack` on the back. */
function axeMoved(onBack) {
  const parts = [{ slot: 'attachment', bonus: 5, kind: 'axe', make: null }, { slot: 'attachment', bonus: 5, kind: 'plating', make: null }];
  const now = opened({ ...newCampaign(6), frames: OLD_FRAMES, version: 5, parts, loadout: onChests(put(put(bare(), 0, 'onArmR', 0), 0, 'onBack', onBack)) }).loadout[0].parts;
  return [now.onArmR, now.onBack];
}

test('a hangar kept from when the axe was medium has it moved to the back', () => {
  assert.deepEqual(axeMoved(null), [null, 0]);
});

test('an axe that was medium is taken off when the back is not free', () => {
  assert.deepEqual(axeMoved(1), [null, 1]);
});

/** A hangar of version 7, when parts were of the six old robots. */
function beforeSets() {
  const now = newCampaign(6);
  return { now, state: opened({ ...now, frames: OLD_FRAMES, version: 7, parts: now.parts.map((p) => (p.make ? { ...p, make: 'Titan' } : p)) }) };
}

test('a hangar kept with the designs of the six robots has sets in their place', () => {
  assert.ok(beforeSets().state.parts.every((p) => p.make === null || p.make in SETS));
});

test('the parts that become a set\'s stay the same otherwise', () => {
  const { now, state } = beforeSets();
  const bare = (parts) => parts.map(({ make, ...p }) => [p, Boolean(make)]);
  assert.deepEqual(bare(state.parts), bare(now.parts.map(sized)));
});

/** A hangar of version 1, from before pilots could be hurt, four battles on. */
function beforeInjuries() {
  const { recruits, turn, fallen, ...now } = newCampaign(3);
  return { now, state: opened({ ...now, frames: OLD_FRAMES, parts: OLD_PARTS, version: 1, battles: 4 }) };
}

test('a hangar kept from before pilots could be hurt has the turn of its battles', () => {
  assert.equal(beforeInjuries().state.turn, 4);
});

test('a hangar kept from before pilots could be hurt has none fallen', () => {
  assert.deepEqual(beforeInjuries().state.fallen, []);
});

test('a hangar kept from before pilots could be hurt gets pilots for hire', () => {
  assert.equal(beforeInjuries().state.recruits.length, RECRUITS);
});

test('a hangar kept from before pilots could be hurt keeps its pilots', () => {
  const { now, state } = beforeInjuries();
  assert.deepEqual(state.pilots, now.pilots);
});

/** A hangar of version 9, when frames were six robots and cores helped skills: three cores and two knives, the second core in the second frame. */
function beforePlainFrames() {
  const parts = [...[0, 10, 25].map((bonus) => ({ slot: 'core', bonus, kind: 'Self Control', make: null })), { slot: 'attachment', bonus: 10, kind: 'knife', make: 'Gemini' }, { slot: 'attachment', bonus: 0, kind: 'knife', make: null }];
  const loadout = put(bare(), 1, 'core', 2).map(({ parts: { onChest, ...p }, ...o }) => ({ ...o, parts: p }));
  return opened({ ...newCampaign(6), frames: OLD_FRAMES, version: 9, parts, loadout });
}

test('frames that were six robots become plain ones', () => {
  assert.equal(beforePlainFrames().frames, 3);
});

test('a core that helped a skill becomes one of a size by its bonus', () => {
  assert.deepEqual(beforePlainFrames().parts.slice(0, 3), ['light', 'medium', 'heavy'].map((kind) => ({ slot: 'core', bonus: 0, kind, make: null })));
});

/** The pilots of a hangar of version 10, when weapons were of several categories: the first preferred one of them and hiding, the second foraging. */
function beforeOneCategory() {
  const now = newCampaign(6);
  const likes = [['Pole Arms', 'Hiding'], ['Foraging', 'Hiding']];
  return opened({ ...now, version: 10, pilots: now.pilots.map((p, i) => ({ ...p, likes: { ...p.likes, skills: likes[i] ?? [] } })) }).pilots.map((p) => p.likes.skills);
}

test('a pilot who preferred a kind of weapon prefers them all', () => {
  assert.deepEqual(beforeOneCategory()[0], ['Weapons', 'Hiding']);
});

test('a pilot who preferred no weapon prefers them too', () => {
  assert.deepEqual(beforeOneCategory()[1], ['Weapons', 'Foraging', 'Hiding']);
});

test('a weapon of a set that no longer has it goes to the set that does', () => {
  assert.deepEqual(beforePlainFrames().parts.slice(3).map((p) => p.make), ['Scorpio', null]);
});

test('the cores stay in their frames', () => {
  assert.deepEqual(beforePlainFrames().loadout.map((o) => o.parts.core), [null, 2, null]);
});

test('frames from before the chest had a mount get it, free', () => {
  assert.ok(beforePlainFrames().loadout.every((o) => o.parts.onChest === null));
});

test('a new hangar can go to battle at once', () => {
  for (const seed of [1, 2, 3]) {
    const c = readyCampaign(seed);
    assert.equal(c.loadout.filter(works).length, c.frames);
    assert.deepEqual({ ...c, loadout: null }, { ...newCampaign(seed), loadout: null });
  }
});

test('the hangar remembers what the last battle did, until the squad rests', () => {
  const c = readyCampaign(5);
  const b = battleOf(c, 1);
  playOut(b);
  const { state, report } = afterBattle(c, b);
  assert.deepEqual(JSON.parse(JSON.stringify(state.last)), state.last);
  assert.equal(state.last.winner, report.winner);
  assert.deepEqual(state.last.grown.map((g) => [g.name, g.dead]), report.grown.map((g) => [g.name, Boolean(g.dead)]));
  assert.equal(rest(state).last, null);
});

test('a hangar battle past its last round goes to the side that lost fewer robots', () => {
  const b = battleOf(readyCampaign(5));
  b.resource('Turn').round = 30;
  assert.equal(outcome(b), 'ongoing');
  b.resource('Turn').round = 31;
  assert.equal(outcome(b), 'draw');
  b.resource('EventLog').push({ type: 'Defeated', side: 7 }, { type: 'Defeated', side: 1 });
  assert.equal(outcome(b), 'won');
  b.resource('EventLog').push({ type: 'Defeated', side: 0 }, { type: 'Defeated', side: 0 });
  assert.equal(outcome(b), 'lost');
});
