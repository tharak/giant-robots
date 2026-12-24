// Robots that lie still, off or wrecked: who repairs them (sim/economy.js mending), who takes them (sim/salvage.js), the
// scavengers (sim/scavengers.js), and what the parasites take (sim/zombies.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, unitSnapshot, deploySpots, spawnHauntedBase } from '../js/sim/rules.js';
import { strike, aimOf, endFighting, targetsOf } from '../js/sim/combat.js';
import { upkeepPhase, REPAIR_ENERGY, BASE_MENDS } from '../js/sim/economy.js';
import { sources, PER_MINERAL } from '../js/sim/energy.js';
import { setEnergy, wreck, mend, WRECK_LASTS } from '../js/sim/robots.js';
import { salvage } from '../js/sim/salvage.js';
import { scavengerActs, scavengerComes, COMES_FROM } from '../js/sim/scavengers.js';
import { zombiesAct, bestStep } from '../js/sim/zombies.js';
import { rosterOf, reserves, armyPool, REBUILD_ENERGY, MENDERS, RELAYS } from '../js/sim/roster.js';
import { unitsPerFaction } from '../js/sim/world.js';
import { FACTIONS, SCAVENGERS, ZOMBIES } from '../js/sim/constants.js';
import { carryOut } from '../js/sim/round.js';
import { nextCommand } from '../js/sim/ai.js';
import { GROUNDS } from '../js/map/ground.js';
import { startWorld } from '../js/sim/scenario.js';
import { ISLANDS } from '../js/map/islands.js';
import { unitOf } from '../js/game/targets.js';
import { emojiHexes } from '../js/ascii/view.js';
import { viewSession } from '../js/game/sample.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import { fromOffset, distance, sameHex } from '../js/core/hex.js';
import { putRobot, pool, steadySpec, loaded, MAKES } from './robots.js';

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

/** Your robot on (3,3) and a wreck of the rival's on (4,3). */
function besideWreck() {
  const f = field();
  const mine = putRobot(f.w, 0, H(3, 3));
  const theirs = putRobot(f.w, 1, H(4, 3));
  down(f.w, theirs);
  return { ...f, mine, theirs };
}

test('a robot put out by its hull leaves a wreck', () => {
  const { w } = field();
  const mine = putRobot(w, 0, H(3, 3));
  const foe = putRobot(w, 1, H(4, 3));
  robotOf(w, foe).taken = robotOf(w, foe).build.hull - 1;
  w.setResource('Dice', loaded(MAKES));
  strike(w, mine, foe);
  assert.ok(robotOf(w, foe).wreck);
});

test('a wreck does nothing', () => {
  const { w, theirs } = besideWreck();
  const u = unitSnapshot(w, theirs);
  assert.deepEqual([u.wreck, u.off, u.armed, u.moveAmount, u.uses, u.hull], [true, true, false, 0, 0, 0]);
});

test('no one shoots at a wreck', () => {
  const { w, mine } = besideWreck();
  assert.equal(targetsOf(w, unitSnapshot(w, mine), snapshot(w)).length, 0);
});

test('a wreck does not count as a unit of its side', () => {
  const { w } = besideWreck();
  assert.equal(unitsPerFaction(w)[1], 1, 'the mothership');
});

test('a wreck does not take up its hex: a robot walks onto it', () => {
  const { w, mine, theirs } = besideWreck();
  carryOut(w, { type: 'Move', side: 0, unit: mine, to: H(4, 3) });
  assert.ok(sameHex(unitSnapshot(w, mine).hex, unitSnapshot(w, theirs).hex));
});

test('the player picks up the robot that stands on a wreck, not the wreck', () => {
  const { w, mine } = besideWreck();
  down(w, putRobot(w, 0, H(4, 4)));
  w.get(mine, 'HexPos').hex = H(4, 4);
  assert.equal(unitOf(w, H(4, 4), 0).entity, mine);
});

/** The cell of the map on (4,3), where the rival's wreck is, after `change(field)`. */
function wreckCell(change = () => {}) {
  const f = besideWreck();
  change(f);
  return { ...f, cell: emojiHexes(viewSession(f.w)).cells.find((c) => sameHex(c.h, H(4, 3))) };
}

test('the map shows a wreck as its parts', () => {
  const { cell, theirs } = wreckCell();
  assert.deepEqual(cell.wrecks.map((x) => x.entity), [theirs]);
});

test('the map draws no unit for a wreck', () => {
  assert.equal(wreckCell().cell.entity, undefined);
});

test('the map shows the unit that stands on a wreck', () => {
  const { cell, mine } = wreckCell(({ w, mine: id }) => { w.get(id, 'HexPos').hex = H(4, 3); });
  assert.equal(cell.entity, mine);
});

test('two wrecks on a hex are two on the map', () => {
  assert.equal(wreckCell(({ w }) => down(w, putRobot(w, 2, H(4, 3)))).cell.wrecks.length, 2);
});

/** A robot of your pool of two, its reactor breached, its pilot sure to get out, after the round. */
function blast() {
  const { w } = field();
  pool(w, 0, 2);
  const id = out(w, 0, 0, H(3, 3));
  robotOf(w, id).breach = 1;
  robotOf(w, id).build = { ...robotOf(w, id).build, diving: 500 };
  return { w, id, events: endFighting(w) };
}

test('a reactor that blows leaves no wreck', () => {
  const { w, id } = blast();
  assert.equal(w.has(id, 'Unit'), false);
});

test('a pilot who gets out of a blast is afoot', () => {
  assert.deepEqual(rosterOf(blast().w, 0).map((r) => Boolean(r.afoot)), [true, false]);
});

/** Your mothership, and beside it a robot with 1 point of hull and an arm in condition 2. */
function hurtAtHome() {
  const { w, base } = field();
  const id = putRobot(w, 0, H(2, 3));
  robotOf(w, id).taken = robotOf(w, id).build.hull - 1;
  robotOf(w, id).parts.armL = 2;
  return { w, base, id, r: robotOf(w, id) };
}

test('a mothership gives back a share of the hull of what stands beside it each round', () => {
  const { w, r } = hurtAtHome();
  round(w);
  assert.equal(r.taken, r.build.hull - 1 - Math.ceil(BASE_MENDS * r.build.hull));
});

test('a step of repair makes a damaged part a step better', () => {
  const { w, r } = hurtAtHome();
  round(w);
  assert.equal(r.parts.armL, 1);
});

test('a mothership that was struck at repairs nothing in that round', () => {
  const { w, base, r } = hurtAtHome();
  robotOf(w, base).fought = w.resource('Turn').round + 1;
  round(w);
  assert.equal(r.taken, r.build.hull - 1);
});

test('a mothership pays minerals for a step of repair', () => {
  const spent = (hurt) => {
    const { w, base, r } = hurtAtHome();
    if (!hurt) Object.assign(r, { taken: 0, parts: Object.fromEntries(Object.keys(r.parts).map((p) => [p, 0])) });
    round(w);
    return 20 - treasury.coinsOf(w, base);
  };
  assert.equal(spent(true) - spent(false), REPAIR_ENERGY / PER_MINERAL);
});

test('a mothership with no minerals repairs nothing', () => {
  const { w, base, r } = hurtAtHome();
  w.get(base, 'Coins').coins = 0;
  round(w);
  assert.equal(r.taken, r.build.hull - 1);
});

test('a mothership whose relay is destroyed sends no energy out', () => {
  const { w, base } = field();
  robotOf(w, base).parts.armL = 4;
  assert.equal(sources(territory.provinceOf(w, H(1, 3)), snapshot(w)).length, 0);
});

test('a mothership whose repair arm is destroyed repairs nothing beside it', () => {
  const { w, base, r } = hurtAtHome();
  robotOf(w, base).parts.armR = 4;
  round(w);
  assert.equal(r.taken, r.build.hull - 1);
});

test('a mothership whose repair arm is destroyed still mends itself', () => {
  const { w, base } = field();
  robotOf(w, base).parts.armR = 4;
  round(w);
  assert.equal(robotOf(w, base).parts.armR, 3);
});

/** A robot with a repair arm beside a wreck of its side, both far from energy. */
function armAndWreck() {
  const { w } = field();
  const spec = steadySpec();
  const arm = spawnUnit(w, 0, H(5, 2), 'robot', false, 0, { spec: { ...spec, attachments: [...spec.attachments, { kind: 'repair', bonus: 0, on: 'onChest' }] } });
  const id = putRobot(w, 0, H(4, 2));
  down(w, id);
  return { w, arm, id, r: robotOf(w, id) };
}

test('a repair arm mends a wreck beside it', () => {
  const { w, arm, r } = armAndWreck();
  round(w);
  assert.equal(r.taken, r.build.hull - Math.ceil(unitSnapshot(w, arm).mends * r.build.hull));
});

test('a repair arm spends the energy of its own core', () => {
  const { w, arm } = armAndWreck();
  const { energy, uses } = unitSnapshot(w, arm);
  round(w);
  assert.equal(unitSnapshot(w, arm).energy, energy - uses - REPAIR_ENERGY);
});

/** A wreck of yours with `share` of its hull, after an upkeep. */
function mendedTo(share) {
  const { w } = field();
  const id = putRobot(w, 0, H(5, 2));
  down(w, id);
  robotOf(w, id).taken = Math.floor(robotOf(w, id).build.hull * (1 - share));
  round(w);
  return robotOf(w, id);
}

test('a wreck with half its hull works again', () => {
  assert.equal(mendedTo(0.5).wreck, false);
});

test('a wreck with less than half its hull does not work', () => {
  assert.equal(mendedTo(0.3).wreck, true);
});

test('a robot that works is not taken', () => {
  const { w } = field();
  putRobot(w, 0, H(3, 3));
  putRobot(w, 1, H(4, 3));
  assert.deepEqual(salvage(w), []);
});

test('a wreck is not taken in the round it fell', () => {
  assert.deepEqual(salvage(besideWreck().w), []);
});

test('a wreck goes to whoever stands beside it the round after', () => {
  const { w, theirs } = besideWreck();
  w.resource('Turn').round += 1;
  salvage(w);
  assert.equal(unitSnapshot(w, theirs).side, 0);
});

test('a wreck goes to whoever stands on it', () => {
  const { w, mine, theirs } = besideWreck();
  w.get(mine, 'HexPos').hex = H(4, 3);
  w.resource('Turn').round += 1;
  salvage(w);
  assert.equal(unitSnapshot(w, theirs).side, 0);
});

/** Your robot on (3,3) and one of the rival's that is off on (4,3). */
function besideOff() {
  const f = field();
  const mine = putRobot(f.w, 0, H(3, 3));
  const theirs = putRobot(f.w, 1, H(4, 3));
  setEnergy(f.w, theirs, 0);
  return { ...f, mine, theirs };
}

test('a robot that is off goes to whoever stands beside it', () => {
  const { w, theirs } = besideOff();
  salvage(w);
  assert.equal(unitSnapshot(w, theirs).side, 0);
});

test('a robot taken off is still off', () => {
  const { w, theirs } = besideOff();
  salvage(w);
  assert.equal(unitSnapshot(w, theirs).energy, 0);
});

test('the hex under a robot becomes its taker\'s', () => {
  const { w } = besideOff();
  salvage(w);
  assert.equal(territory.ownerAt(w, H(4, 3)), 0);
});

test('a working unit of its side guards a robot that is off', () => {
  const { w } = besideOff();
  putRobot(w, 1, H(5, 3));
  assert.deepEqual(salvage(w), []);
});

test('a pilot of the taker that is afoot gets into the robot', () => {
  const { w } = besideOff();
  pool(w, 0, 1);
  rosterOf(w, 0)[0].afoot = true;
  salvage(w);
  assert.deepEqual(rosterOf(w, 0).map((r) => [r.out, r.afoot]), [[true, false]]);
});

test('with no pilot afoot a new one gets into the robot', () => {
  const { w } = besideOff();
  salvage(w);
  assert.equal(rosterOf(w, 0).length, 1);
});

test('the pilot of a robot that is taken is afoot', () => {
  const { w } = field();
  pool(w, 1, 1);
  putRobot(w, 0, H(3, 3));
  setEnergy(w, out(w, 1, 0, H(4, 3)), 0);
  salvage(w);
  assert.deepEqual([rosterOf(w, 1)[0].out, rosterOf(w, 1)[0].afoot], [false, true]);
});

/** A robot of yours on (3,4), off, with no one to guard it. */
function offAlone() {
  const f = field();
  const id = putRobot(f.w, 0, H(3, 4));
  setEnergy(f.w, id, 0);
  return { ...f, id };
}

test('no scavenger comes while nothing lies still', () => {
  const { w } = field();
  putRobot(w, 0, H(3, 4));
  w.setResource('Rng', loaded(0));
  assert.deepEqual(scavengerComes(w), []);
});

test('a scavenger comes for a robot that lies still, some way off, on land no one holds', () => {
  const { w } = offAlone();
  w.setResource('Rng', loaded(0));
  const [came] = scavengerComes(w);
  assert.ok(distance(came.hex, H(3, 4)) >= COMES_FROM && territory.ownerAt(w, came.hex) === null);
});

test('a scavenger walks up to a robot that lies still', () => {
  const { w } = offAlone();
  const one = spawnUnit(w, SCAVENGERS, H(6, 4), 'scavenger');
  scavengerActs(w, one);
  assert.equal(distance(w.get(one, 'HexPos').hex, H(3, 4)), 1);
});

/** The same, a scavenger having got into it. */
function drivenOff() {
  const f = offAlone();
  const by = spawnUnit(f.w, SCAVENGERS, H(4, 4), 'scavenger');
  salvage(f.w);
  return { ...f, by };
}

test('a scavenger drives a robot that is off, with no need of energy', () => {
  const { w, id } = drivenOff();
  const u = unitSnapshot(w, id);
  assert.deepEqual([u.side, u.off, u.uses], [SCAVENGERS, false, 0]);
});

test('the scavenger who gets into a robot is no longer on foot', () => {
  const { w, by } = drivenOff();
  assert.equal(w.has(by, 'Unit'), false);
});

test('a robot scavengers drive strikes the factions', () => {
  const { w, id } = drivenOff();
  const foe = putRobot(w, 0, H(3, 3));
  assert.equal(aimOf(w, id), foe);
});

test('a scavenger carries off a wreck', () => {
  const { w } = field();
  const id = putRobot(w, 0, H(3, 4));
  down(w, id);
  spawnUnit(w, SCAVENGERS, H(4, 4), 'scavenger');
  w.resource('Turn').round += 1;
  salvage(w);
  assert.equal(w.has(id, 'Unit'), false);
});

test('a scavenger leaves when nothing lies still', () => {
  const { w } = field();
  const one = spawnUnit(w, SCAVENGERS, H(6, 6), 'scavenger');
  scavengerActs(w, one);
  assert.equal(w.has(one, 'Unit'), false);
});

test('a parasite goes to the nearest unit, be it a robot or a mothership', () => {
  const { w } = field();
  putRobot(w, 0, H(5, 6));
  spawnUnit(w, ZOMBIES, H(7, 6), 'zombie');
  assert.ok(sameHex(bestStep(w, H(7, 6), false), H(6, 6)));
});

test('a parasite does not go for a wreck', () => {
  const { w } = field();
  down(w, putRobot(w, 0, H(5, 6)));
  spawnUnit(w, ZOMBIES, H(7, 6), 'zombie');
  assert.ok(!sameHex(bestStep(w, H(7, 6), false), H(6, 6)));
});

test('a rival crosses water to a mothership no one defends', () => {
  const { w, theirs } = field();
  for (const c of [4, 5]) for (let r = 0; r < 7; r++) Object.assign(w.get(territory.tileEntity(w, H(c, r)), 'TileTerrain'), { terrain: GROUNDS.water.terrain, ground: 'water' });
  const ids = [putRobot(w, 0, H(3, 3)), putRobot(w, 0, H(3, 2))];
  // Nothing left to take on this side, and pilots who swim well.
  for (const c of [0, 1, 2, 3]) for (let r = 0; r < 7; r++) territory.setOwner(w, H(c, r), 0);
  for (const id of ids) Object.assign(w.get(id, 'Move'), { odds: { sprint: 0.9, above: 0.9, below: 0.9, water: 0.9 } });
  const off = (h) => distance(h, w.get(theirs, 'HexPos').hex);
  const cmd = nextCommand(w, 0);
  assert.ok(off(cmd.to) < off(w.get(cmd.unit, 'HexPos').hex));
});

/** Your mothership that parasites took, on (4,5), a pool of two with one inside, and two robots on the map: `near` and `far`. */
function infested(inside) {
  const { w } = field();
  pool(w, 0, inside ? 2 : 1);
  const near = out(w, 0, 0, H(5, 5));
  const far = putRobot(w, 0, H(8, 0));
  spawnHauntedBase(w, H(4, 5), 0, 0);
  zombiesAct(w);
  return { w, sides: [near, far].map((id) => unitSnapshot(w, id).side) };
}

test('an infested mothership takes a robot still inside first', () => {
  const { w, sides } = infested(true);
  assert.deepEqual([reserves(w, 0).length, ...sides], [0, 0, 0]);
});

test('an infested mothership with none inside takes the nearest robot', () => {
  assert.deepEqual(infested(false).sides, [ZOMBIES, 0]);
});

/** Your mothership with `minerals`, a pilot afoot, and the order to deploy them. */
function toRebuild(minerals) {
  const { w, base } = field();
  pool(w, 0, 1);
  const [one] = rosterOf(w, 0);
  one.afoot = true;
  w.get(base, 'Coins').coins = minerals;
  return { w, base, one, order: { type: 'Deploy', side: 0, from: H(1, 3), at: H(2, 3), recruit: one.id } };
}
const PRICE = REBUILD_ENERGY / PER_MINERAL;

test('the mothership builds the same robot again for a pilot who is afoot', () => {
  const { w, one, order } = toRebuild(PRICE);
  carryOut(w, order);
  const [u] = snapshot(w).filter((x) => x.side === 0 && x.tier === 'robot');
  assert.deepEqual([u.hull, u.name], [u.maxHull, one.spec.called]);
});

test('a new robot takes its price in minerals', () => {
  const { w, base, order } = toRebuild(PRICE + 5);
  carryOut(w, order);
  assert.equal(w.get(base, 'Coins').coins, 5);
});

test('a new robot is refused with too few minerals', () => {
  const { w, order } = toRebuild(PRICE - 1);
  assert.throws(() => carryOut(w, order), (e) => e.code === 'Minerals');
});

test('a pilot with a new robot is no longer afoot', () => {
  const { w, one, order } = toRebuild(PRICE);
  carryOut(w, order);
  assert.deepEqual([one.out, one.afoot], [true, false]);
});

test('a mended wreck waits while a unit stands on it', () => {
  const { w } = field();
  const id = putRobot(w, 0, H(3, 3));
  down(w, id);
  mend(w, id, 1);
  putRobot(w, 0, H(3, 3));
  round(w);
  assert.ok(robotOf(w, id).wreck);
});

/** A robot of your pool, a wreck, `rounds` rounds after it fell; mended in round `mendedAt`, if any. */
function after(rounds, mendedAt = null) {
  const { w } = field();
  pool(w, 0, 1);
  const id = out(w, 0, 0, H(3, 2));
  down(w, id);
  for (let i = 1; i <= rounds; i++) {
    w.resource('Turn').round += 1;
    if (i === mendedAt) mend(w, id, 0.1);
    salvage(w);
  }
  return { w, id };
}

test('a wreck lasts as long as it should with no repair', () => {
  const { w, id } = after(WRECK_LASTS - 1);
  assert.ok(w.has(id, 'Unit'));
});

test('a wreck no one mends falls apart', () => {
  const { w, id } = after(WRECK_LASTS);
  assert.ok(!w.has(id, 'Unit'));
});

test('a step of repair makes a wreck last longer', () => {
  const { w, id } = after(WRECK_LASTS, 2);
  assert.ok(w.has(id, 'Unit'));
});

test('the pilot of a wreck that fell apart is afoot', () => {
  assert.ok(rosterOf(after(WRECK_LASTS).w, 0)[0].afoot);
});

test('energy reaches a robot on water, which no side holds', () => {
  const { w } = field();
  Object.assign(w.get(territory.tileEntity(w, H(4, 3)), 'TileTerrain'), { terrain: GROUNDS.water.terrain, ground: 'water' });
  const id = putRobot(w, 0, H(4, 3));
  setEnergy(w, id, 0);
  round(w);
  assert.ok(robotOf(w, id).energy > 0);
});

test('on a small map as many robots come out as there are free hexes', () => {
  const w = startWorld(1, ISLANDS[1]);
  const from = snapshot(w).find((u) => u.side === 0 && u.tier === 'base').hex;
  const beside = deploySpots(w, 0, from, reserves(w, 0)[0]);
  beside.forEach((at, i) => carryOut(w, { type: 'Deploy', side: 0, from, at, recruit: reserves(w, 0)[0].id }));
  assert.equal(snapshot(w).filter((u) => u.side === 0 && u.tier === 'robot').length, beside.length);
});

/** How many robots of the first pool carry an attachment `kind`. */
const carrying = (kind) => armyPool(1, 0).filter((r) => r.spec.attachments.some((a) => a.kind === kind)).length;

test('every pool has robots with a repair arm', () => {
  assert.ok(carrying('repair') >= MENDERS);
});

test('every pool has robots with a relay', () => {
  assert.ok(carrying('relay') >= RELAYS);
});
