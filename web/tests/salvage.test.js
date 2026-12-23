// Robots that lie still, off or wrecked: who repairs them (sim/economy.js mending), who takes them (sim/salvage.js), the
// scavengers (sim/scavengers.js), and what the parasites take (sim/zombies.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, unitSnapshot, spawnHauntedBase, checkMove } from '../js/sim/rules.js';
import { attackPhase, damagePhase, targetsOf } from '../js/sim/combat.js';
import { upkeepPhase, REPAIR_ENERGY, BASE_MENDS } from '../js/sim/economy.js';
import { sources, PER_MINERAL } from '../js/sim/energy.js';
import { setEnergy, wreck, mend, isDamaged, WRECK_LASTS } from '../js/sim/robots.js';
import { salvage } from '../js/sim/salvage.js';
import { scavengersAct, COMES_FROM } from '../js/sim/scavengers.js';
import { zombiesAct, bestStep } from '../js/sim/zombies.js';
import { rosterOf, reserves, armyPool, robotsOf, robotCap, capFor, LEAST_CAP, HEXES_A_ROBOT, REBUILD_ENERGY, MENDERS, RELAYS } from '../js/sim/roster.js';
import { unitsPerFaction } from '../js/sim/world.js';
import { FACTIONS, SCAVENGERS, ZOMBIES } from '../js/sim/constants.js';
import { hasWorking } from '../js/combat/robots.js';
import { projection, aiOrders, carryOut } from '../js/sim/orders.js';
import { GROUNDS } from '../js/map/ground.js';
import { startWorld } from '../js/sim/scenario.js';
import { ISLANDS } from '../js/map/islands.js';
import { unitOf } from '../js/game/targets.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import { fromOffset, distance, sameHex } from '../js/core/hex.js';
import { putRobot, nearlyOut, pool, steadySpec } from './robots.js';

const H = (c, r) => fromOffset(c, r);

/** A mothership of yours with 20 minerals on (1,3), the land round it yours; the rival's on (7,3). */
function field() {
  const w = blankWorld();
  for (const c of [0, 1, 2, 3]) for (const r of [2, 3, 4]) territory.setOwner(w, H(c, r), 0);
  territory.setOwner(w, H(7, 3), 1);
  w.setResource('Roster', Array.from({ length: FACTIONS }, () => []));
  return { w, base: spawnBase(w, 0, H(1, 3), 20), theirs: spawnBase(w, 1, H(7, 3), 20) };
}
const robotOf = (w, id) => w.get(id, 'Robot');
const round = (w) => { w.resource('Turn').round += 1; return upkeepPhase(w, 0); };
/** Puts the unit `id` out at once, by its hull. */
function down(w, id) {
  robotOf(w, id).taken = robotOf(w, id).build.hull;
  wreck(w, id);
}
/** Puts the pool's recruit `n` of `side` on `h`. */
function out(w, side, n, h) {
  const recruit = rosterOf(w, side)[n];
  const id = spawnUnit(w, side, h, 'robot', false, 0, { spec: recruit.spec });
  w.insert(id, 'Recruit', { id: recruit.id });
  recruit.out = true;
  return id;
}

test('a robot put out stays on its hex, a wreck: it lies on the ground, holds nothing, does nothing, and no one shoots at it', () => {
  const { w } = field();
  const mine = putRobot(w, 0, H(3, 3));
  const foe = putRobot(w, 1, H(4, 3));
  let e = null;
  for (let i = 0; i < 40 && !e; i++) {
    nearlyOut(w, foe);
    Object.assign(robotOf(w, mine), { taken: 0, stun: 0 });
    attackPhase(w);
    e = damagePhase(w).find((x) => x.type === 'Defeated' && x.side === 1);
  }
  assert.ok(e.wreck);
  const u = unitSnapshot(w, foe);
  assert.deepEqual([u.wreck, u.off, u.armed, u.moveAmount, u.uses, u.hull], [true, true, false, 0, 0, 0]);
  assert.equal(targetsOf(w, unitSnapshot(w, mine), snapshot(w)).length, 0);
  assert.ok(checkMove(w, mine, H(4, 3)).path, 'units walk onto its hex');
  assert.equal(unitsPerFaction(w)[1], 1, 'only the mothership counts');
});

test('a reactor that blows leaves no wreck: its pilot is afoot, and deploys no more', () => {
  const { w } = field();
  pool(w, 0, 2);
  const id = out(w, 0, 0, H(3, 3));
  robotOf(w, id).breach = 1;
  // The pilot always gets out of it.
  robotOf(w, id).build = { ...robotOf(w, id).build, diving: 500 };
  const e = damagePhase(w).find((x) => x.type === 'Defeated');
  assert.deepEqual([e.why, e.wreck, w.has(id, 'Unit')], ['breach', false, false]);
  assert.deepEqual(rosterOf(w, 0).map((r) => Boolean(r.afoot)), [true, false]);
  assert.deepEqual(reserves(w, 0).map((r) => r.id), ['p1']);
});

test('a mothership repairs what stands beside it a step a round, for minerals, in a quiet round', () => {
  const { w, base } = field();
  const id = putRobot(w, 0, H(2, 3));
  const r = () => robotOf(w, id);
  Object.assign(r(), { taken: r().build.hull - 1 });
  r().parts.armL = 2;
  robotOf(w, base).fought = w.resource('Turn').round + 1;
  round(w);
  assert.equal(r().taken, r().build.hull - 1, 'under fire it repairs nothing');
  const before = treasury.coinsOf(w, base);
  const uses = Math.ceil(unitSnapshot(w, id).uses / PER_MINERAL);
  round(w);
  assert.equal(r().taken, r().build.hull - 1 - Math.ceil(BASE_MENDS * r().build.hull));
  assert.equal(r().parts.armL, 1);
  assert.ok(before - treasury.coinsOf(w, base) >= REPAIR_ENERGY / PER_MINERAL, `and it pays, besides the ${uses} for energy`);
  for (let i = 0; i < 4; i++) round(w);
  assert.equal(isDamaged(r()), false);
  w.get(base, 'Coins').coins = 0;
  r().taken = 10;
  round(w);
  assert.equal(r().taken, 10, 'with no minerals, no repairs');
});

test("the mothership's relay and repair arm are attachments: destroyed, no energy goes out and nothing beside it is repaired", () => {
  const { w, base } = field();
  const id = putRobot(w, 0, H(2, 3));
  const from = () => sources(territory.provinceOf(w, H(1, 3)), snapshot(w)).length;
  assert.equal(from(), 1);
  assert.ok(hasWorking(robotOf(w, base), 'relay') && hasWorking(robotOf(w, base), 'repair'));
  Object.assign(robotOf(w, base).parts, { armL: 4, armR: 4 });
  assert.equal(from(), 0);
  robotOf(w, id).taken = 10;
  round(w);
  assert.equal(robotOf(w, id).taken, 10);
  assert.equal(robotOf(w, base).parts.armL, 3, 'but it mends itself');
  assert.equal(from(), 1);
});

test('a repair arm brings a wreck back for its own energy, and the pilot gets in once half the hull is back', () => {
  const { w } = field();
  const spec = steadySpec();
  const arm = spawnUnit(w, 0, H(3, 2), 'robot', false, 0, { spec: { ...spec, attachments: [...spec.attachments, { kind: 'repair', bonus: 0, on: 'onChest' }] } });
  // Out of the mothership's reach.
  const id = putRobot(w, 0, H(4, 2));
  down(w, id);
  const { mends } = unitSnapshot(w, arm);
  assert.ok(mends >= 0.2);
  // Far from energy, to see what it spends.
  w.get(arm, 'HexPos').hex = H(5, 2);
  const { energy, uses } = unitSnapshot(w, arm);
  round(w);
  assert.equal(unitSnapshot(w, arm).energy, energy - uses - REPAIR_ENERGY);
  assert.equal(robotOf(w, id).taken, robotOf(w, id).build.hull - Math.ceil(mends * robotOf(w, id).build.hull));
  assert.ok(robotOf(w, id).wreck);
  robotOf(w, id).taken = Math.floor(robotOf(w, id).build.hull / 2) + 1;
  setEnergy(w, arm, 20);
  const woke = round(w).find((e) => e.type === 'Woke');
  assert.equal(woke.unit, id);
  assert.equal(unitSnapshot(w, id).wreck, false);
  mend(w, id, 1);
  assert.equal(robotOf(w, id).taken, 0);
});

test('one that lies still goes to whoever stands beside it, unless one of its own does; a wreck only the round after', () => {
  const { w } = field();
  pool(w, 0, 1);
  pool(w, 1, 1);
  rosterOf(w, 0)[0].afoot = true;
  const theirs = out(w, 1, 0, H(4, 3));
  putRobot(w, 0, H(3, 3));
  assert.deepEqual(salvage(w), [], 'one that works is no prey');
  down(w, theirs);
  assert.deepEqual(salvage(w), [], 'its side has a round to come for it');
  w.resource('Turn').round += 1;
  const guard = putRobot(w, 1, H(5, 3));
  assert.deepEqual(salvage(w), [], 'guarded');
  setEnergy(w, guard, 0);
  w.get(guard, 'HexPos').hex = H(5, 5);
  const [e] = salvage(w);
  assert.deepEqual([e.type, e.unit, e.by, e.wreck], ['Stolen', theirs, 0, true]);
  assert.equal(unitSnapshot(w, theirs).side, 0);
  assert.deepEqual([rosterOf(w, 0)[0].out, rosterOf(w, 0)[0].afoot], [true, false], 'the pilot who had no robot has it');
  assert.deepEqual([rosterOf(w, 1)[0].out, rosterOf(w, 1)[0].afoot], [false, true], 'and the one it had has none');
  // With no pilot to spare, a new one comes.
  w.get(guard, 'HexPos').hex = H(4, 4);
  assert.equal(salvage(w)[0].unit, guard);
  assert.equal(rosterOf(w, 0).length, 2);
  assert.equal(unitSnapshot(w, guard).energy, 0, 'it still needs energy');
});

test('scavengers come for what lies still, walk to it, drive off what is off, carry off a wreck, and go when there is nothing', () => {
  const { w } = field();
  const off = putRobot(w, 0, H(3, 4));
  assert.deepEqual(scavengersAct(w), [], 'nothing lies still');
  setEnergy(w, off, 0);
  let came = null;
  for (let i = 0; i < 20 && !came; i++) came = scavengersAct(w).find((e) => e.type === 'ScavengerCame');
  assert.ok(distance(came.hex, H(3, 4)) >= COMES_FROM && territory.ownerAt(w, came.hex) === null);
  for (let i = 0; i < 5 && unitSnapshot(w, off).side === 0; i++) { scavengersAct(w); salvage(w); }
  const u = unitSnapshot(w, off);
  assert.deepEqual([u.side, u.off, u.armed, u.uses], [SCAVENGERS, false, true, 0]);
  assert.equal(w.has(came.unit, 'Unit'), false, 'it is in the robot');
  // The robot fights the factions.
  const foe = putRobot(w, 0, H(3, 3));
  w.get(off, 'HexPos').hex = H(3, 4);
  assert.ok(attackPhase(w).some((e) => e.unit === off && e.target === foe));
  down(w, foe);
  w.resource('Turn').round += 1;
  assert.equal(salvage(w)[0].type, 'Stripped');
  assert.equal(w.has(foe, 'Unit'), false);
  const one = spawnUnit(w, SCAVENGERS, H(6, 6), 'scavenger');
  assert.ok(scavengersAct(w).some((e) => e.type === 'ScavengerLeft'));
  assert.equal(w.has(one, 'Unit'), false);
});

test('a parasite goes to the nearest unit, robot or mothership, and to no wreck', () => {
  const { w } = field();
  const id = putRobot(w, 0, H(5, 6));
  spawnUnit(w, ZOMBIES, H(7, 6), 'zombie');
  assert.ok(sameHex(bestStep(w, H(7, 6), false), H(6, 6)), 'the robot is nearer than either mothership');
  down(w, id);
  assert.ok(!sameHex(bestStep(w, H(7, 6), false), H(6, 6)));
});

test('a rival crosses water to a mothership no one defends', () => {
  const { w, theirs } = field();
  for (const c of [4, 5]) for (let r = 0; r < 7; r++) Object.assign(w.get(territory.tileEntity(w, H(c, r)), 'TileTerrain'), { terrain: GROUNDS.water.terrain, ground: 'water' });
  const ids = [putRobot(w, 0, H(3, 3)), putRobot(w, 0, H(3, 2))];
  // Nothing left to take on this side, and pilots who swim well.
  for (const c of [0, 1, 2, 3]) for (let r = 0; r < 7; r++) territory.setOwner(w, H(c, r), 0);
  for (const id of ids) Object.assign(w.get(id, 'Move'), { odds: { sprint: 0.9, above: 0.9, below: 0.9, water: 0.9 } });
  const before = ids.map((id) => distance(w.get(id, 'HexPos').hex, w.get(theirs, 'HexPos').hex));
  const view = projection(w, 0, aiOrders(w, 0));
  assert.ok(ids.some((id, i) => distance(view.get(id, 'HexPos').hex, w.get(theirs, 'HexPos').hex) < before[i]));
});

test('a mothership the parasites take gives them its robots, one a round: those inside first, then the nearest', () => {
  const { w } = field();
  pool(w, 0, 2);
  const near = out(w, 0, 0, H(5, 5));
  const far = putRobot(w, 0, H(8, 0));
  spawnHauntedBase(w, H(4, 5), 0, 0);
  const hosts = () => snapshot(w).filter((u) => u.tier === 'host').length;
  zombiesAct(w);
  assert.equal(hosts(), 1);
  assert.equal(reserves(w, 0).length, 0, 'the one inside is out, and theirs');
  assert.deepEqual([near, far].map((id) => unitSnapshot(w, id).side), [0, 0]);
  // Only the nest, not the host it made.
  for (const u of snapshot(w)) if (u.tier === 'host') w.despawn(u.entity);
  zombiesAct(w);
  assert.deepEqual([near, far].map((id) => unitSnapshot(w, id).side), [ZOMBIES, 0]);
});

test('the mothership builds a new robot for a pilot with none, for a lot of energy', () => {
  const { w, base } = field();
  pool(w, 0, 1);
  const [one] = rosterOf(w, 0);
  one.afoot = true;
  const order = { type: 'Deploy', side: 0, from: H(1, 3), at: H(2, 3), recruit: one.id };
  assert.equal(reserves(w, 0).length, 0);
  assert.throws(() => carryOut(w, order), (x) => x.code === 'Minerals');
  const price = REBUILD_ENERGY / PER_MINERAL;
  w.get(base, 'Coins').coins = price + 5;
  const events = carryOut(w, order);
  assert.ok(events.some((e) => e.type === 'Deployed' && e.rebuilt));
  assert.equal(w.get(base, 'Coins').coins, 5);
  const [u] = snapshot(w).filter((x) => x.side === 0 && x.tier === 'robot');
  assert.deepEqual([u.hull, u.name, one.out, one.afoot], [u.maxHull, one.spec.called, true, false]);
});

test('the map caps the robots of a side: none is deployed, taken or back to work over it, and wrecks do not count', () => {
  const { w } = field();
  pool(w, 0, 3);
  w.setResource('RobotCap', 2);
  const deploy = (n, c, r) => carryOut(w, { type: 'Deploy', side: 0, from: H(1, 3), at: H(c, r), recruit: rosterOf(w, 0)[n].id });
  deploy(0, 1, 2);
  deploy(1, 1, 4);
  assert.throws(() => deploy(2, 2, 3), (x) => x.code === 'Full');
  // One off beside yours stays the rival's.
  territory.setOwner(w, H(3, 3), 0);
  const mine = snapshot(w).find((u) => u.side === 0 && u.tier === 'robot').entity;
  Object.assign(w.get(mine, 'HexPos'), { hex: H(3, 3) });
  const off = putRobot(w, 1, H(4, 3));
  setEnergy(w, off, 0);
  assert.deepEqual(salvage(w), []);
  // A wreck makes room; mended, it waits until there is some again.
  const wrecked = snapshot(w).find((u) => u.side === 0 && u.tier === 'robot' && u.entity !== mine).entity;
  down(w, wrecked);
  assert.equal(robotsOf(w, 0), 1);
  deploy(2, 2, 3);
  mend(w, wrecked, 1);
  round(w);
  assert.ok(robotOf(w, wrecked).wreck);
  w.setResource('RobotCap', 3);
  round(w);
  assert.ok(!robotOf(w, wrecked).wreck);
});

test('a robot stands on a wreck, takes it from there, and it does not work again until its hex is free', () => {
  const { w } = field();
  const over = putRobot(w, 0, H(3, 3));
  const wrecked = putRobot(w, 1, H(4, 3));
  down(w, wrecked);
  carryOut(w, { type: 'Move', side: 0, unit: over, to: H(4, 3) });
  assert.ok(sameHex(unitSnapshot(w, over).hex, unitSnapshot(w, wrecked).hex));
  assert.equal(unitOf(w, H(4, 3), 0).entity, over);
  w.resource('Turn').round += 1;
  salvage(w);
  assert.equal(unitSnapshot(w, wrecked).side, 0);
  mend(w, wrecked, 1);
  round(w);
  assert.ok(robotOf(w, wrecked).wreck, 'one stands on it');
  Object.assign(w.get(over, 'HexPos'), { hex: H(3, 3) });
  round(w);
  assert.ok(!robotOf(w, wrecked).wreck);
});

test('a wreck no one mends falls apart in five rounds, and its pilot is afoot', () => {
  const { w } = field();
  pool(w, 0, 2);
  const [left, mended] = [out(w, 0, 0, H(3, 2)), out(w, 0, 1, H(3, 4))];
  for (const id of [left, mended]) down(w, id);
  for (let i = 0; i < WRECK_LASTS; i++) {
    assert.ok(w.has(left, 'Unit'), `round ${i}`);
    w.resource('Turn').round += 1;
    if (i === 2) mend(w, mended, 0.1);
    salvage(w);
  }
  assert.deepEqual([w.has(left, 'Unit'), w.has(mended, 'Unit')], [false, true]);
  assert.deepEqual(rosterOf(w, 0).map((r) => Boolean(r.afoot)), [true, false]);
});

test('energy reaches a robot on water, which no side holds', () => {
  const { w } = field();
  Object.assign(w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain'), { terrain: GROUNDS.water.terrain, ground: 'water' });
  const id = putRobot(w, 0, H(4, 3));
  setEnergy(w, id, 0);
  round(w);
  assert.ok(robotOf(w, id).energy > 0);
});

test('the bigger the map, the more robots a side may have', () => {
  assert.equal(capFor(30, 3), LEAST_CAP);
  assert.equal(capFor(3 * 12 * HEXES_A_ROBOT, 3), 12);
  assert.ok(robotCap(startWorld(1)) > robotCap(startWorld(1, ISLANDS[1])));
});

test('every pool has robots with a repair arm, and with a relay', () => {
  const carry = (seed, kind) => armyPool(seed, 0).filter((r) => r.spec.attachments.some((a) => a.kind === kind)).length;
  for (let seed = 1; seed <= 10; seed++) assert.ok(carry(seed, 'repair') >= MENDERS && carry(seed, 'relay') >= RELAYS, `${seed}`);
});
