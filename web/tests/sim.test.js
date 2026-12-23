// The rules, checked on small hand-built worlds so each rule stands alone.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { generate, TERRAIN } from '../js/map/mapgen.js';
import { openWorld, applyCommand, outcome } from '../js/sim/world.js';
import { skirmish } from '../js/sim/scenario.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { snapshot, spawnUnit, spawnBase, checkMove, unitSnapshot } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import * as economy from '../js/sim/economy.js';
import { hides } from '../js/sim/vision.js';
import * as relations from '../js/sim/relations.js';
import { carryOut, factionsPlaying, planning, step } from '../js/sim/orders.js';
import { zombieCanEnter, zombieEnter } from '../js/sim/zombies.js';
import { reserves } from '../js/sim/roster.js';
import { UnitType } from '../js/sim/tier.js';
import { build } from '../js/combat/percentile.js';
import { CommandError } from '../js/sim/errors.js';
import { reachTargets } from '../js/game/targets.js';
import { neighbors, sameHex, within, distance } from '../js/core/hex.js';
import { ZOMBIES, START_REGARD, ENERGY_REACH } from '../js/sim/constants.js';
import { PER_MINERAL, provinceUse } from '../js/sim/energy.js';
import { setEnergy, sync } from '../js/sim/robots.js';
import { nearlyOut, pool, putRobot, steadySpec, loaded, MAKES } from './robots.js';

function emptyWorld() {
  const map = generate(3, 24, 16);
  return openWorld(map.tiles, 3);
}

const isLand = (world, h) => territory.isLand(world, h);

/** Two adjacent land hexes, so a test has a home tile and a tile beside it. */
function landPair(world) {
  const hexes = [...world.resource('TileIndex').keys()]
    .map((k) => world.get(world.resource('TileIndex').get(k), 'HexPos').hex)
    .sort((a, b) => a.q - b.q || a.r - b.r);
  for (const h of hexes) {
    if (!isLand(world, h)) continue;
    const n = neighbors(h).find((x) => isLand(world, x));
    if (n) return [h, n];
  }
  throw new Error('the map has adjacent land');
}

const owned = (world, h, owner) => territory.setOwner(world, h, owner);

function base(world, h, owner, coins) {
  owned(world, h, owner);
  spawnBase(world, owner, h, coins);
}

const unit = (world, side, h, tier) => spawnUnit(world, side, h, tier);
/** A robot of `side` on `h`: the tests' steady one, or one rolled with a pilot of `level`. */
const robot = (world, side, h, level = 1) => (level === 1 ? putRobot(world, side, h) : spawnUnit(world, side, h, 'robot', false, 0, { level }));
/** Carries out the move of the unit `id` to `to`, as the move phase does. */
const move = (world, id, to) => carryOut(world, { type: 'Move', side: world.get(id, 'Side')?.side, unit: id, to });
/** Deploys the first robot of your pool from the mothership on `from`, on `at`. */
const deploy = (world, from, at) => carryOut(world, { type: 'Deploy', side: 0, from, at, recruit: 'p0' });

/** The units that make up the army: every unit but the base, which is a unit too. */
const army = (world) => snapshot(world).filter((u) => !world.has(u.entity, 'Base'));

/** The coins of the province holding `h`: every unit of its side in it holds some. */
const coins = (world, h) => treasury.treasuryOf(world, territory.provinceOf(world, h));

/** A land neighbour of `h` that is not `avoid` or `skip`. */
const landNeighbour = (world, h, avoid, skip) =>
  neighbors(h).find((n) => !sameHex(n, avoid) && !sameHex(n, skip) && isLand(world, n));

/**
 * Your base on a land hex beside `home`, away from `away`, with `home` owned too: a hex holds one
 * unit, the base included, so a test's unit stands on `home` and the base beside it.
 */
function baseBeside(world, home, away, coins) {
  const h = landNeighbour(world, home, away, away);
  base(world, h, 0, coins);
  owned(world, home, 0);
  return h;
}

/** Two hexes side by side, `home` with your mothership and `minerals`, `next` yours too. */
function homeAndNext(minerals = 0) {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, minerals);
  owned(world, next, 0);
  return { world, home, next };
}
/** Your robot on `home` with your mothership beside it, `next` on the other side: `owner`'s, or no one's. */
function robotAtHome({ owner = null, level = 1 } = {}) {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  const ship = baseBeside(world, home, next, 0);
  if (owner !== null) owned(world, next, owner);
  return { world, home, next, ship, id: robot(world, 0, home, level) };
}

test('land with no unit is still a province', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  owned(world, home, 0);
  owned(world, next, 0);
  assert.deepEqual(territory.provinces(world, 0).map((p) => p.tiles.length), [2]);
});

test('a province with no unit of its side is cut off', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  owned(world, home, 0);
  assert.ok(treasury.isCutOff(world, home));
});

test('a robot is enough to hold a province', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  owned(world, home, 0);
  owned(world, next, 0);
  robot(world, 0, next);
  assert.ok(!treasury.isCutOff(world, home));
});

test('income is one mineral per tile', () => {
  const { world, home } = homeAndNext(20);
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 22);
});

test('a robot comes with its core full', () => {
  const { world, next } = homeAndNext();
  const u = unitSnapshot(world, robot(world, 0, next));
  assert.equal(u.energy, u.store);
});

test('a province uses the minerals that make the energy of its robots', () => {
  const { world, home, next } = homeAndNext();
  const { uses } = unitSnapshot(world, robot(world, 0, next));
  assert.equal(provinceUse(world, territory.provinceOf(world, home)), Math.ceil(uses / PER_MINERAL));
});

/** A robot of yours beside a mothership with 20 minerals, after a round's economy, and what it was before. */
function fed() {
  const f = homeAndNext(20);
  const id = robot(f.world, 0, f.next);
  const before = unitSnapshot(f.world, id);
  economy.beginFaction(f.world, 0);
  // A core takes a mineral's worth at a time, and wastes none.
  return { ...f, before, now: unitSnapshot(f.world, id), made: Math.floor(before.uses / PER_MINERAL) };
}

test('what a robot used is made again', () => {
  const { before, now, made } = fed();
  assert.equal(now.energy, before.store - before.uses + made * PER_MINERAL);
});

test('energy is made out of minerals', () => {
  const { world, home, made } = fed();
  assert.equal(coins(world, home), 20 + 2 - made);
});

/** A robot of yours with energy for `rounds` more rounds, after an upkeep of a province with `minerals`. */
function upkeepWith(rounds, minerals = 0) {
  const f = homeAndNext(minerals);
  const id = robot(f.world, 0, f.next);
  const before = unitSnapshot(f.world, id);
  setEnergy(f.world, id, rounds * before.uses);
  const events = economy.upkeepPhase(f.world, 0);
  return { ...f, id, before, events, now: unitSnapshot(f.world, id) };
}

test('with no minerals a robot runs on its core', () => {
  const { before, now } = upkeepWith(2);
  assert.deepEqual([now.energy, now.off], [before.uses, false]);
});

test('a robot whose core is empty is off', () => {
  assert.equal(upkeepWith(1).now.off, true);
});

test('a robot that goes off is told', () => {
  assert.ok(upkeepWith(1).events.some((e) => e.type === 'Energy' && e.left === 0));
});

test('a robot that is off does not strike or move', () => {
  const { now } = upkeepWith(1);
  assert.deepEqual([now.armed, now.moveAmount], [false, 0]);
});

test('an order to move is refused for a robot that is off', () => {
  const { world, id, home } = upkeepWith(1);
  assert.throws(() => move(world, id, home), (e) => e.code === 'Off');
});

test('a robot that is off stays its side\'s', () => {
  assert.equal(upkeepWith(1).now.side, 0);
});

test('with minerals again a robot that was off is on', () => {
  const { now, before } = upkeepWith(0, 1);
  assert.deepEqual([now.energy, now.off, now.armed, now.moveAmount], [PER_MINERAL, false, true, before.moveAmount]);
});

test('a robot that is on again is told', () => {
  assert.ok(upkeepWith(0, 1).events.some((e) => e.type === 'Energy' && e.back));
});

test('a hex a rival stands on cannot be entered', () => {
  const { world, next, id } = robotAtHome();
  base(world, next, 1, 0);
  assert.throws(() => move(world, id, next), (e) => e.code === 'Blocked');
});

test('a robot takes ground with a rival robot beside it', () => {
  const { world, home, next, id } = robotAtHome({ owner: 1 });
  robot(world, 1, landNeighbour(world, next, home, next));
  move(world, id, next);
  assert.equal(territory.ownerAt(world, next), 0);
});

test('a unit never moves onto one of its own', () => {
  const { world, next, id } = robotAtHome({ owner: 0 });
  robot(world, 0, next);
  assert.throws(() => move(world, id, next), (e) => e.code === 'Blocked');
});

test('a unit moves once a round, even inside its province', () => {
  const { world, home, next, id } = robotAtHome({ owner: 0 });
  move(world, id, next);
  assert.throws(() => move(world, id, home), (e) => e.code === 'Acted');
});

test('a conquest spends the action: no move after it', () => {
  const { world, home, next, id } = robotAtHome();
  move(world, id, next);
  assert.throws(() => move(world, id, home), (e) => e.code === 'Acted');
});

test('a robot deployed in its province can act in that round', () => {
  const { world, home, next } = homeAndNext(30);
  pool(world);
  deploy(world, home, next);
  assert.equal(army(world)[0].acted, false);
});

test('deploying costs no minerals', () => {
  const { world, home, next } = homeAndNext(30);
  pool(world);
  deploy(world, home, next);
  assert.equal(coins(world, home), 30);
});

test('losing every base loses the game', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  base(world, home, 1, 0);
  assert.equal(outcome(world), 'lost');
});

test('water is never entered by a robot whose pilot cannot fly or glide', () => {
  const world = emptyWorld();
  const map = generate(3, 24, 16);
  const water = map.tiles.find((t) => t.terrain === TERRAIN.BELOW_LAND);
  const [home, away] = landPair(world);
  baseBeside(world, home, away, 0);
  const u = robot(world, 0, home, 18);
  world.get(u, 'Move').terrains = [TERRAIN.LAND];
  assert.throws(() => checkMove(world, u, water.hex), (e) => e.code === 'Terrain');
});

test('replaying the record rebuilds the same game', () => {
  // Undo works by replaying the record from the seed, so the replay must give the same units.
  const world = skirmish(7);
  const record = [];
  const give = (cmd) => {
    applyCommand(world, cmd);
    record.push(cmd);
  };
  const from = snapshot(world).find((u) => u.side === 0).hex;
  const at = neighbors(from).find((h) => isLand(world, h));
  give({ type: 'Order', side: 0, order: { type: 'Deploy', from, at, recruit: reserves(world, 0)[0].id } });
  for (const side of factionsPlaying(world)) give({ type: 'Ready', side });
  while (!planning(world)) give({ type: 'Step' });
  const replay = skirmish(7);
  for (const cmd of record) applyCommand(replay, cmd);
  assert.deepEqual(snapshot(replay), snapshot(world));
});

/** A straight row of `n` land hexes of yours, your mothership with `minerals` on the first. */
function row(world, n, minerals) {
  const hexes = Array.from({ length: n }, (_, i) => ({ q: 6 + i, r: 6 }));
  for (const h of hexes) {
    world.get(territory.tileEntity(world, h), 'TileTerrain').terrain = TERRAIN.LAND;
    owned(world, h, 0);
  }
  base(world, hexes[0], 0, minerals);
  return hexes;
}

/** Two robots of yours, one near the mothership and one further off, with energy for the round just played, after an upkeep with the minerals of `robots` robots and `more`. */
function shared(robots, more = 0) {
  const world = emptyWorld();
  const hexes = row(world, 5, 0);
  const ids = [robot(world, 0, hexes[1]), robot(world, 0, hexes[3])];
  const { uses } = unitSnapshot(world, ids[0]);
  const enough = Math.ceil(uses / PER_MINERAL);
  for (const id of ids) setEnergy(world, id, uses);
  world.get(world.query('Base')[0], 'Coins').coins = robots * enough + more;
  economy.upkeepPhase(world, 0);
  return { got: ids.map((id) => unitSnapshot(world, id).energy / PER_MINERAL), enough };
}

test('energy goes to the nearest units first', () => {
  const { got, enough } = shared(1);
  assert.deepEqual(got, [enough, 0]);
});

test('each unit gets enough for the round before any core is filled', () => {
  const { got, enough } = shared(2);
  assert.deepEqual(got, [enough, enough]);
});

test('what is left over fills the cores, the nearest first', () => {
  const { got, enough } = shared(2, 1);
  assert.deepEqual(got, [enough + 1, enough]);
});

/** What a robot two hexes past the reach of energy has after a round, over what its core alone would leave it, `change` made to the world with a relay at the edge of the reach. */
function pastReach(change = () => {}, attachment = 'relay') {
  const world = emptyWorld();
  const hexes = row(world, ENERGY_REACH + 3, 100);
  const spec = steadySpec();
  const relay = spawnUnit(world, 0, hexes[ENERGY_REACH], 'robot', false, 0, { spec: { ...spec, attachments: [...spec.attachments, ...(attachment ? [{ kind: attachment, bonus: 0, on: 'onChest' }] : [])] } });
  const far = robot(world, 0, hexes[ENERGY_REACH + 2]);
  const { uses, store } = unitSnapshot(world, far);
  change(world, { hexes, relay });
  economy.beginFaction(world, 0);
  return unitSnapshot(world, far).energy - (store - uses);
}

test('energy reaches no further than it goes', () => {
  assert.equal(pastReach(() => {}, null), 0);
});

test('energy goes on from a relay it reaches', () => {
  assert.ok(pastReach() > 0);
});

test('energy never goes into another province', () => {
  assert.equal(pastReach((world, { hexes }) => owned(world, hexes[ENERGY_REACH + 1], null)), 0);
});

test('a relay that is destroyed sends nothing on', () => {
  assert.equal(pastReach((world, { relay }) => {
    world.get(relay, 'Robot').parts.chest = 4;
    sync(world, relay);
  }), 0);
});

test('a medium attachment uses 1 energy', () => {
  const { world, home, next } = homeAndNext();
  const spec = steadySpec();
  const uses = (h, attachments) => unitSnapshot(world, spawnUnit(world, 0, h, 'robot', false, 0, { spec: { ...spec, attachments } })).uses;
  const free = landNeighbour(world, home, next, next);
  assert.equal(uses(next, [...spec.attachments, { kind: 'relay', bonus: 0, on: 'onChest' }]), uses(free, spec.attachments) + 1);
});

/** Your robot beside a rival's, before and after its energy is gone. */
function goneOff() {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  const id = robot(world, 0, home);
  const other = robot(world, 1, next);
  const before = unitSnapshot(world, id);
  setEnergy(world, id, 0);
  return { world, id, other, before, now: unitSnapshot(world, id) };
}

test('a robot that is off keeps its robot and pilot', () => {
  const { before, now } = goneOff();
  assert.equal(now.robot.spec, before.robot.spec);
});

test('a robot that is off does not attack', () => {
  const { now } = goneOff();
  assert.deepEqual([now.ob, now.reach], [0, 0]);
});

test('a robot that is off defends worse', () => {
  const { before, now } = goneOff();
  assert.ok(now.db < before.db);
});

test('a robot that is off does not find one that hides beside it', () => {
  const { world, other } = goneOff();
  world.get(other, 'Robot').hidden = true;
  assert.ok(hides(world, 0, unitSnapshot(world, other), snapshot(world)));
});

test('a tower its province cannot feed goes off when its core is empty', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  owned(world, next, 0);
  const tower = unit(world, 0, next, 'tower');
  setEnergy(world, tower, unitSnapshot(world, tower).uses);
  world.get(tower, 'Coins').coins = 0;
  economy.upkeepPhase(world, 0);
  assert.equal(unitSnapshot(world, tower).off, true);
});

test('a tower cut off from its province stays its side\'s: it does not desert', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  const tower = unit(world, 0, next, 'tower');
  economy.beginFaction(world, 0);
  assert.equal(world.get(tower, 'Side').side, 0);
});

/** Your mothership on one hex and your tower on the next. */
function fenced() {
  const f = homeAndNext(5);
  unit(f.world, 0, f.next, 'tower');
  return f;
}

test('a fencing unit fences its hex and those beside it that its side owns', () => {
  const { world, home, next } = fenced();
  for (const tile of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(tile, 'HexPos').hex;
    const inside = (distance(h, next) <= 1 || distance(h, home) <= 1) && territory.ownerAt(world, h) === 0;
    assert.deepEqual(territory.fenceSides(world, h), inside ? [0] : [], `hex ${h.q},${h.r}`);
  }
});

test('a faction is not fenced by its own tower', () => {
  const { world, next } = fenced();
  assert.equal(territory.isFenced(world, next, 0), false);
});

test('a tower fences the parasites out', () => {
  const { world, next } = fenced();
  assert.equal(territory.isFenced(world, next, ZOMBIES), true);
});

test('a tower beside the mothership joins its fence', () => {
  assert.equal(territory.fences(fenced().world).length, 1);
});

test('a rival tower far off makes a fence of its own side', () => {
  const { world, next } = fenced();
  const far = within(next, 6).find((h) => distance(h, next) === 6 && isLand(world, h));
  owned(world, far, 1);
  unit(world, 1, far, 'tower');
  assert.deepEqual(territory.fences(world).map((g) => g.side), [0, 1]);
});

test('no hex holds coins after the upkeep', () => {
  const { world, home, next } = homeAndNext();
  economy.beginFaction(world, 0);
  assert.deepEqual([home, next].map((h) => treasury.hexCoinsAt(world, h)), [0, 0]);
});

test('a hex with a zombie makes no coins', () => {
  const { world, home, next } = homeAndNext();
  unit(world, ZOMBIES, next, 'zombie');
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 1, 'only the hex of the base');
});

/** What the third faction and the victim think after faction 2 takes a coin of land from faction 1. */
function robbed() {
  const world = emptyWorld();
  const rel = world.resource('Relations');
  rel[1][2] = 80;
  rel[0][2] = 70;
  relations.penalise(world, 1, 2, 1);
  return world;
}

test('the victim thinks worse of the attacker', () => {
  assert.equal(relations.regard(robbed(), 1, 2), 79);
});

test('a third faction thinks a little better of the attacker', () => {
  // Half of what the victim loses, rounded up.
  assert.equal(relations.regard(robbed(), 0, 2), 71);
});

test('regard never goes below zero', () => {
  const world = emptyWorld();
  relations.penalise(world, 1, 0, 500);
  assert.equal(relations.regard(world, 1, 0), 0);
});

test('the attacker thinks no worse of the victim', () => {
  const world = emptyWorld();
  relations.penalise(world, 1, 0, 500);
  assert.equal(relations.regard(world, 0, 1), START_REGARD);
});

test('taking a rival tile lowers the rival regard for the attacker', () => {
  const { world, next, id } = robotAtHome({ owner: 1 });
  move(world, id, next);
  assert.ok(relations.regard(world, 1, 0) < START_REGARD);
});

test('deploying onto your own unit is refused', () => {
  const { world, home, next } = homeAndNext(30);
  robot(world, 0, next);
  pool(world);
  assert.throws(() => deploy(world, home, next), (e) => e.code === 'Occupied');
});

test('a tower cannot move', () => {
  const { world, home, next } = homeAndNext();
  const tower = unit(world, 0, next, 'tower');
  assert.throws(() => move(world, tower, home), (e) => e.code === 'CantMove');
});

test('a refused command throws a CommandError with a code', () => {
  const world = emptyWorld();
  assert.throws(() => carryOut(world, { type: 'Move', side: 0, unit: 999999, to: { q: 0, r: 0 } }), (e) => e instanceof CommandError && e.code === 'NoSuchUnit');
});

/** Where a robot of yours beside your mothership can go with `amount` moves and `sprint` hexes of sprint. */
function goes(amount, sprint) {
  const { world, home, next } = homeAndNext();
  const id = robot(world, 0, next);
  Object.assign(world.get(id, 'Move'), { amount, sprint });
  return { world, home, next, reach: reachTargets(world, id) };
}
/** The hexes a sprint of 2 adds to a walk of 1. */
function sprinted() {
  const { world, reach } = goes(1, 2);
  const walk = goes(1, 0).reach;
  return { world, walk, reach, more: reach.filter((h) => !walk.some((w) => sameHex(w, h))) };
}

test('sprinting takes a robot further over land', () => {
  const { world, more } = sprinted();
  assert.ok(more.some((h) => isLand(world, h)));
});

test('sprinting takes a robot further above and below land too', () => {
  const { world, more } = sprinted();
  assert.ok(more.some((h) => !isLand(world, h)));
});

test('a robot that sprints still reaches all it did', () => {
  const { walk, reach, more } = sprinted();
  assert.equal(reach.length, walk.length + more.length);
});

test('the reach the player is shown is what the moves pay for', () => {
  const { next, reach } = goes(2, 0);
  assert.equal(Math.max(...reach.map((h) => distance(next, h))), 2);
});

test('unowned land is in reach', () => {
  const { world, reach } = goes(2, 0);
  assert.ok(reach.some((h) => territory.ownerAt(world, h) === null));
});

test('the hex of your own mothership is not in reach', () => {
  const { home, reach } = goes(2, 0);
  assert.ok(!reach.some((h) => sameHex(h, home)));
});

/** Your robot, its mothership behind it, just after it put out a rival mothership with 7 minerals beside it. */
function besieged() {
  const f = robotAtHome({ level: 4 });
  base(f.world, f.next, 1, 7);
  nearlyOut(f.world, treasury.baseAt(f.world, f.next));
  const beyond = landNeighbour(f.world, f.next, f.home, f.ship);
  owned(f.world, beyond, 1);
  f.world.setResource('Dice', loaded(MAKES));
  attackPhase(f.world);
  return { ...f, beyond, events: damagePhase(f.world) };
}

test('a mothership put out is destroyed', () => {
  assert.ok(besieged().events.some((e) => e.type === 'BaseDestroyed'));
});

test('a mothership destroyed leaves its hex free to walk onto', () => {
  const { world, next, id } = besieged();
  move(world, id, next);
  assert.equal(territory.ownerAt(world, next), 0);
});

test('the coins of a mothership destroyed go to who put it out', () => {
  const { world, id } = besieged();
  assert.equal(world.get(id, 'Coins').coins, 7);
});

test('a tile cut off keeps its owner', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  owned(world, home, 0);
  economy.beginFaction(world, 0);
  assert.equal(territory.ownerAt(world, home), 0);
});

test('a tile cut off earns nothing', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  owned(world, home, 0);
  assert.equal(economy.provinceIncome(world, territory.provinceOf(world, home)), 0);
});

test("a tile's coin goes to the nearest unit of its province", () => {
  const { world, home, next } = homeAndNext();
  assert.equal(treasury.holderOf(world, next), treasury.baseAt(world, home));
});

test('a unit holds the hex it stands on', () => {
  const { world, home, id } = robotAtHome();
  assert.equal(treasury.holderOf(world, home), id);
});

test('no unit holds a tile cut off by the loss of its mothership', () => {
  const { world, beyond } = besieged();
  assert.equal(treasury.holderOf(world, beyond), null);
});

/** A free land hex with two free ones beside it. */
function openGround(world) {
  const free = (h) => isLand(world, h) && !snapshot(world).some((u) => sameHex(u.hex, h));
  const from = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex).find((h) => free(h) && neighbors(h).filter(free).length >= 2);
  return [from, ...neighbors(from).filter(free)];
}
/** Whether a zombie of the parasites' may step onto a hex with a zombie of `side`. */
function stepsOnto(side) {
  const world = emptyWorld();
  const [from, to] = openGround(world);
  spawnUnit(world, ZOMBIES, from, 'zombie');
  spawnUnit(world, side, to, 'zombie');
  return zombieCanEnter(world, from, to, false);
}

test("a zombie never steps onto its own side's zombie", () => {
  assert.equal(stepsOnto(ZOMBIES), false);
});

test("a zombie may step onto another side's zombie", () => {
  assert.equal(stepsOnto(1), true);
});

/** A robot of yours the parasite took, its pilot alive after it or not. */
function assimilated(lives) {
  const world = emptyWorld();
  const [from, to] = openGround(world);
  const parasite = spawnUnit(world, ZOMBIES, from, 'zombie');
  const id = robot(world, 0, to);
  const before = world.get(id, 'Robot').spec;
  world.setResource('Rng', loaded(lives ? 100 : 1));
  const [e] = zombieEnter(world, parasite, from, to);
  return { world, id, to, before, e, spec: world.get(id, 'Robot').spec };
}

test('a robot the parasite takes is a host of its side', () => {
  const { world, id } = assimilated(true);
  const { side, tier } = unitSnapshot(world, id);
  assert.deepEqual([side, tier], [ZOMBIES, UnitType.HOST]);
});

test('a host is the same frame with the same parts', () => {
  const { spec, before } = assimilated(false);
  assert.deepEqual([spec.name, spec.items], [before.name, before.items]);
});

test('a low roll kills the pilot in the assimilation', () => {
  assert.equal(assimilated(false).e.pilot, 'dead');
});

test('a high roll leaves the pilot alive, turned', () => {
  assert.equal(assimilated(true).e.pilot, 'turned');
});

test('a host whose pilot died has nothing of the pilot', () => {
  const { spec } = assimilated(false);
  assert.deepEqual([spec.crew, spec.pilot.level, [...new Set(Object.values(spec.stats))]], [false, 0, [50]]);
});

test('a host whose pilot lives fights as it did', () => {
  const { spec, before } = assimilated(true);
  assert.deepEqual(build(spec), build(before));
});

test('a host strikes a robot of the factions beside it', () => {
  const { world, id, to } = assimilated(true);
  const foe = robot(world, 1, neighbors(to).find((h) => isLand(world, h) && !snapshot(world).some((u) => sameHex(u.hex, h))));
  assert.deepEqual(attackPhase(world).filter((a) => a.unit === id).map((a) => a.target), [foe]);
});

/** Three robots, each of its own side, side by side, stepped through the damage phase: how many struck in each step, and the phase after. */
function strikes() {
  const world = emptyWorld();
  openGround(world).slice(0, 3).forEach((h, side) => robot(world, side, h));
  attackPhase(world);
  world.resource('Turn').phase = 'damage';
  const struck = [];
  for (let i = 0; i < 20 && world.resource('Turn').phase === 'damage'; i++) {
    const by = new Set(step(world).filter((e) => e.type === 'Fought' && ['hit', 'critical', 'miss'].includes(e.tone)).map((e) => e.unit));
    if (by.size) struck.push(by.size);
  }
  return { struck, phase: world.resource('Turn').phase };
}

test('the robots strike one a step, so each can be shown', () => {
  assert.deepEqual([...new Set(strikes().struck)], [1]);
});

test('the damage phase ends when every robot has struck', () => {
  assert.equal(strikes().phase, 'income');
});
