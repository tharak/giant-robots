// The rules, checked on small hand-built worlds so each rule stands alone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiTest } from './ai-games.js';

import { generate, TERRAIN } from '../js/map/mapgen.js';
import { openWorld, applyCommand, outcome, playOut } from '../js/sim/world.js';
import { skirmish } from '../js/sim/scenario.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, checkMove, unitSnapshot } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import * as economy from '../js/sim/economy.js';
import * as relations from '../js/sim/relations.js';
import { carryOut, aiOrders, factionsPlaying, planning } from '../js/sim/orders.js';
import { robotPrice, robotUpkeep } from '../js/sim/robots.js';
import { CommandError } from '../js/sim/errors.js';
import { reachTargets } from '../js/game/targets.js';
import { neighbors, sameHex, within, distance } from '../js/core/hex.js';
import { REBELS, START_REGARD } from '../js/sim/constants.js';
import { step } from '../js/combat/skills.js';
import { skillNow } from '../js/combat/percentile.js';
import { nearlyOut, pool, putRobot, steadySpec } from './robots.js';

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
/** Deploys the first robot of your pool, paid by the province of `from`, on `at`. */
const deploy = (world, from, at) => carryOut(world, { type: 'Buy', side: 0, from, at, recruit: 'p0' });

/** The units that make up the army: every unit but the base, which is a unit too. */
const army = (world) => snapshot(world).filter((u) => !world.has(u.entity, 'Base'));

/** The coins of the province holding `h`: every unit of its side in it holds some. */
const coins = (world, h) => treasury.treasuryOf(world, territory.provinceOf(world, h));

/** The rebel base unit on `h`, or undefined. */
const rebelBaseOn = (world, h) => world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
/** The rebels that move: every rebel unit but the rebel base. */
const rebelUnits = (world) => snapshot(world).filter((u) => u.side === REBELS && u.canMove.length > 0);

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

test('a province needs a unit of its side', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  owned(world, home, 0);
  owned(world, next, 0);
  const cut = territory.provinces(world, 0);
  assert.equal(cut.length, 1, 'land with no unit is still a province');
  assert.ok(!treasury.isAlive(world, cut[0]), 'with no unit: cut off');
  assert.ok(treasury.isCutOff(world, home));
  robot(world, 0, next);
  assert.ok(!treasury.isCutOff(world, home), 'a robot is enough');
  const provinces = territory.provinces(world, 0);
  assert.equal(provinces.length, 1);
  assert.equal(provinces[0].tiles.length, 2);
});

test('income is one coin per tile, less upkeep', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 20);
  owned(world, next, 0);
  robot(world, 0, next);
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 20 + 2 - robotUpkeep(steadySpec()));
});

test('a province with no minerals supplies none of its units: they need supply, live on their own and stay its own', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  robot(world, 0, home, 8);
  robot(world, 0, next);
  economy.incomePhase(world, 0);
  for (const id of world.query('Coins', 'Side')) if (world.get(id, 'Side').side === 0) world.get(id, 'Coins').coins = 0;
  const events = economy.upkeepPhase(world, 0);
  assert.equal(events.filter((e) => e.type === 'Unsupplied').length, 2);
  const units = army(world).filter((u) => u.tier !== 'base');
  assert.ok(units.every((u) => u.side === 0 && u.unpaid === 1), 'both stay, needing supply a round');
});

test('a robot that walks onto a guarded rival hex stops there, and the hex stays theirs until the fight', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  baseBeside(world, home, target, 0);
  const attacker = robot(world, 0, home);
  base(world, target, 1, 0);
  move(world, attacker, target);
  assert.ok(sameHex(world.get(attacker, 'HexPos').hex, target), 'any hex may be entered');
  assert.equal(territory.ownerAt(world, target), 1, 'the base still stands there');
});

test('a robot takes ground with a rival robot beside it', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  baseBeside(world, home, target, 0);
  const attacker = robot(world, 0, home, 4);
  owned(world, target, 1);
  const guardAt = landNeighbour(world, target, home, target);
  robot(world, 1, guardAt);
  move(world, attacker, target);
  assert.equal(territory.ownerAt(world, target), 0, 'nothing guards a hex but what stands on it');
});

test('a unit never moves onto one of its own', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const mover = robot(world, 0, home);
  robot(world, 0, next, 18);
  assert.throws(() => move(world, mover, next), (e) => e.code === 'Blocked');
});

test('a unit moves once a round, even inside its province', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const u = robot(world, 0, home);
  move(world, u, next);
  assert.equal(world.get(u, 'Acted').acted, true);
  assert.throws(() => move(world, u, home), (e) => e.code === 'Acted');
});

test('a conquest spends the action: no move after it', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  const u = robot(world, 0, home);
  move(world, u, next);
  assert.equal(world.get(u, 'Acted').acted, true);
  assert.throws(() => move(world, u, home), (e) => e.code === 'Acted');
});

test('a robot deployed in its province can act in that round', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  pool(world);
  deploy(world, home, next);
  const made = army(world)[0];
  assert.equal(made.acted, false);
  assert.equal(coins(world, home), 30 - robotPrice(steadySpec()));
});

test('deploying needs the minerals', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  pool(world);
  assert.throws(() => deploy(world, home, next), (e) => e.code === 'Cannot');
});

test('losing every base loses the game', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  base(world, home, 1, 0);
  assert.equal(outcome(world), 'lost');
});

// These play as a battle does: every faction deploys from its pool (sim/roster.js).
aiTest('the same seed plays the same game', 2, () => {
  assert.deepEqual(playOut(skirmish(9)), playOut(skirmish(9)));
});

aiTest('rival games finish', 3, () => {
  // Three seeds: each whole AI game on a 32 x 22 map takes up to half a minute.
  for (let seed = 1; seed <= 3; seed++) {
    assert.notEqual(playOut(skirmish(seed)).outcome, 'ongoing');
  }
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
  while (world.resource('Turn').round <= 3) {
    if (!planning(world)) {
      give({ type: 'Step' });
      continue;
    }
    for (const side of factionsPlaying(world)) {
      for (const order of aiOrders(world, side)) give({ type: 'Order', side, order });
      give({ type: 'Ready', side });
    }
  }
  const replay = skirmish(7);
  for (const cmd of record) applyCommand(replay, cmd);
  const strip = (w) => snapshot(w).map(({ hex, side, tier, name, acted }) => ({ hex, side, tier, name, acted }));
  assert.ok(army(world).length > 0, 'robots were deployed');
  assert.deepEqual(strip(world), strip(replay));
});

test('supply goes out from the mothership: the nearest units first, each the minerals left cover', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  const far = neighbors(next).find((h) => isLand(world, h) && !sameHex(h, home) && distance(h, home) === 2);
  base(world, home, 0, 0);
  owned(world, next, 0);
  owned(world, far, 0);
  const near = robot(world, 0, next);
  const away = robot(world, 0, far);
  // After the income, minerals enough for the nearer one alone.
  economy.incomePhase(world, 0);
  for (const id of world.query('Coins', 'Side')) if (world.get(id, 'Side').side === 0) world.get(id, 'Coins').coins = 0;
  world.get(world.query('Base')[0], 'Coins').coins = unitSnapshot(world, near).upkeep + Math.floor(unitSnapshot(world, away).upkeep / 2);
  economy.upkeepPhase(world, 0);
  assert.deepEqual([unitSnapshot(world, near).unpaid, unitSnapshot(world, away).unpaid], [0, 1], 'the nearer is supplied, the further needs supply');
});

test('past a unit the minerals do not cover, a cheaper one further off is still supplied', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  const far = neighbors(next).find((h) => isLand(world, h) && !sameHex(h, home) && distance(h, home) === 2);
  base(world, home, 0, 0);
  owned(world, next, 0);
  owned(world, far, 0);
  const near = robot(world, 0, next, 8);
  const away = robot(world, 0, far);
  const [dear, cheap] = [unitSnapshot(world, near).upkeep, unitSnapshot(world, away).upkeep];
  assert.ok(dear > cheap);
  economy.incomePhase(world, 0);
  for (const id of world.query('Coins', 'Side')) if (world.get(id, 'Side').side === 0) world.get(id, 'Coins').coins = 0;
  world.get(world.query('Base')[0], 'Coins').coins = cheap;
  economy.upkeepPhase(world, 0);
  assert.deepEqual([unitSnapshot(world, near).unpaid, unitSnapshot(world, away).unpaid], [1, 0], 'the dear one near needs supply, the cheap one further off is supplied');
});

test('a unit cut off from its base needs supply, and keeps its side, robot and pilot', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  owned(world, next, 0);
  const id = robot(world, 0, next);
  const spec = world.get(id, 'Robot').spec;
  const events = economy.beginFaction(world, 0);
  assert.ok(events.some((e) => e.type === 'Unsupplied'));
  const units = snapshot(world);
  assert.equal(units.length, 1);
  assert.equal(units[0].side, 0);
  assert.equal(units[0].robot.spec, spec, 'the same robot and pilot');
});

test('a unit that needs supply longer than its own last (Survival) moves but cannot attack, until it is supplied again', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const id = robot(world, 0, next, 8);
  const u = () => unitSnapshot(world, id);
  assert.equal(u().supplies, 1 + Math.max(0, step(skillNow(world.get(id, 'Robot'), 'Survival'))));
  for (let i = 0; i < u().supplies; i++) economy.beginFaction(world, 0);
  assert.ok(u().armed, 'on its supplies it still attacks');
  economy.beginFaction(world, 0);
  assert.ok(!u().armed && u().moveAmount === unitSnapshot(world, id).moveAmount, 'past them, it cannot attack');
  assert.equal(u().side, 0);
  // With minerals again, it is supplied.
  world.get(world.query('Base').find((b) => sameHex(world.get(b, 'HexPos').hex, home)), 'Coins').coins = 1000;
  economy.beginFaction(world, 0);
  assert.deepEqual([u().unpaid, u().armed], [0, true]);
});

test('a rebel creates a base when there is none, and the base starts empty', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  unit(world, REBELS, next, 'rebel');
  const events = economy.beginFaction(world, 0);
  const created = events.find((e) => e.type === 'RebelBaseCreated');
  assert.ok(created);
  assert.ok(neighbors(next).some((n) => sameHex(n, created.hex)), 'a hex holds one unit, so the rebel base goes beside the rebel');
  assert.equal(world.get(rebelBaseOn(world, created.hex), 'Coins').coins, 0);
});

test('a tower its province cannot supply stays, and needs supply', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const tower = unit(world, 0, next, 'tower');
  robot(world, 0, home, 18);
  economy.incomePhase(world, 0);
  for (const id of world.query('Coins', 'Side')) if (world.get(id, 'Side').side === 0) world.get(id, 'Coins').coins = 0;
  economy.upkeepPhase(world, 0);
  assert.ok(world.has(tower, 'Unit'), 'the tower stays');
  assert.deepEqual([unitSnapshot(world, tower).side, unitSnapshot(world, tower).unpaid], [0, 1]);
});

test('a tower cut off from its province stays its side\'s: cut off, nothing rebels', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  const tower = unit(world, 0, next, 'tower');
  economy.beginFaction(world, 0);
  assert.equal(world.get(tower, 'Side').side, 0);
  assert.equal(rebelBaseOn(world, next), undefined);
});

test('every hex lists the sides that fence it: a fencing unit or rebel base fences the hexes it defends', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  unit(world, 0, next, 'tower');
  for (const tile of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(tile, 'HexPos').hex;
    // The tower and the base both defend at range 1, so each fences its hex and the six beside it.
    // Only the hexes the faction owns: a fence stands only on its owner's hexes.
    const inside = (distance(h, next) <= 1 || distance(h, home) <= 1) && territory.ownerAt(world, h) === 0;
    assert.deepEqual(territory.fenceSides(world, h), inside ? [0] : [], `hex ${h.q},${h.r}`);
  }
  const rebelBaseHex = within(next, 5).find((h) => distance(h, next) === 5 && isLand(world, h));
  spawnRebelBase(world, rebelBaseHex, 0);
  assert.equal(territory.isFenced(world, rebelBaseHex, 0), true, 'a rebel base fences its hex against a faction');
  assert.equal(territory.isFenced(world, rebelBaseHex, REBELS), false, 'but not against the rebels: a fence keeps out other sides only');
  assert.equal(territory.isFenced(world, next, 0), false, 'a faction is not fenced by its own tower');
  assert.equal(territory.isFenced(world, next, REBELS), true, 'but the rebels are');
  const outside = neighbors(rebelBaseHex).find((h) => distance(h, next) > 1 && distance(h, home) > 1);
  assert.equal(territory.isFenced(world, outside), false, 'a rebel base fences only its own hex: its defence range is 0');
});

test('fences are the connected groups of fenced hexes, as provinces are of owned ones', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  unit(world, 0, next, 'tower');
  const far = within(next, 6).find((h) => distance(h, next) === 6 && isLand(world, h));
  spawnRebelBase(world, far, 0);
  const groups = territory.fences(world);
  assert.equal(groups.length, 2, 'the base and the tower beside it make one fence, the far rebel base another');
  assert.deepEqual(groups.map((g) => g.side), [0, REBELS], 'each fence belongs to a side');
  for (const g of groups) assert.ok(g.hexes.every((h) => distance(h, next) <= 1 || distance(h, home) <= 1 || sameHex(h, far)));
  // A second tower beside the first joins its fence: still two.
  const beside = neighbors(next).find((h) => isLand(world, h) && !sameHex(h, home));
  owned(world, beside, 0);
  unit(world, 0, beside, 'tower');
  assert.equal(territory.fences(world).length, 2);
});

test('a rebel never steps onto a fenced hex', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  // A tower two hexes away fences some of the rebel's neighbours.
  const far = within(next, 2).find((h) => distance(h, next) === 2 && isLand(world, h));
  unit(world, 0, far, 'tower');
  const rebelBaseHex = within(next, 5).find((h) => distance(h, next) === 5 && isLand(world, h));
  spawnRebelBase(world, rebelBaseHex, 0);
  const rebel = unit(world, REBELS, next, 'rebel');
  // The base beside it fences the rebel's own hex: a rebel may already stand on a fenced hex.
  economy.rebelsAct(world);
  const after = snapshot(world).find((u) => u.entity === rebel).hex;
  assert.ok(sameHex(after, next) || !territory.isFenced(world, after, REBELS), 'the rebel stayed, or moved onto an unfenced hex');
});

test('after the upkeep a rebel steals its hex\'s coin for the nearest rebel base, and takes none from bases', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  unit(world, REBELS, next, 'rebel');
  const rebelBaseHex = within(next, 3).find((h) => distance(h, next) === 3 && isLand(world, h));
  spawnRebelBase(world, rebelBaseHex, 0);
  const events = economy.beginFaction(world, 0);
  assert.ok(events.some((e) => e.type === 'Stole' && e.coins === 1));
  assert.equal(coins(world, home), 6, 'the base collects only its own hex');
  assert.equal(world.get(rebelBaseOn(world, rebelBaseHex), 'Coins').coins, 1);
  assert.equal(treasury.hexCoinsAt(world, next), 0, 'the hex is empty');
});

test('no hex holds coins after the upkeep, and a hex with a zombie makes none', async () => {
  const { ZOMBIES } = await import('../js/sim/constants.js');
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const far = within(next, 4).find((h) => distance(h, home) >= 3 && isLand(world, h));
  owned(world, far, 0);
  unit(world, ZOMBIES, next, 'zombie');
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 1, 'the base collects only its own hex: the zombie hex made none');
  for (const h of [home, next, far]) assert.equal(treasury.hexCoinsAt(world, h), 0, `${h.q},${h.r} is empty`);
});

test('a tile with a rebel on it earns no income', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  unit(world, REBELS, next, 'rebel');
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 1);
});

test('a rebel base with three coins spawns one rebel beside it', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  owned(world, next, 0);
  const id = spawnRebelBase(world, next, 3);
  economy.rebelsAct(world);
  const rebels = rebelUnits(world);
  assert.equal(rebels.length, 1);
  assert.ok(neighbors(next).some((n) => sameHex(n, rebels[0].hex)), 'the new rebel stands beside its base');
  assert.equal(world.get(id, 'Coins').coins, 0);
});

test('a rebel moves to a random hex beside it, or stays and takes its hex from its owner', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  // A base far away, so the rebel doesn't make one under itself, which would fence its neighbours.
  const rebelBaseHex = within(next, 5).find((h) => distance(h, next) === 5 && isLand(world, h));
  spawnRebelBase(world, rebelBaseHex, 0);
  const far = unit(world, REBELS, next, 'rebel');
  economy.rebelsAct(world);
  const after = snapshot(world).find((u) => u.entity === far).hex;
  if (sameHex(after, next)) {
    // It picked its own hex or one it can't enter: it stays, and the hex loses its owner.
    assert.equal(territory.ownerAt(world, next), null, 'a rebel that stays takes its hex from its owner');
  } else {
    assert.ok(neighbors(next).some((n) => sameHex(n, after)), 'the rebel stepped to a neighbouring hex');
    assert.ok(isLand(world, after), 'onto land');
  }
});

test('a third faction thinks a little better of the attacker', () => {
  // C takes a coin of land from B. B drops by 1, and A rises by half a coin, rounded up.
  const world = emptyWorld();
  const [home] = landPair(world);
  base(world, home, 0, 0);
  const rel = world.resource('Relations');
  rel[1][2] = 80;
  rel[0][2] = 70;
  relations.penalise(world, 1, 2, 1);
  assert.equal(relations.regard(world, 1, 2), 79);
  assert.equal(relations.regard(world, 0, 2), 71);
});

test('regard never goes below zero, and only the victim loses it', () => {
  const world = emptyWorld();
  relations.penalise(world, 1, 0, 500);
  assert.equal(relations.regard(world, 1, 0), 0);
  assert.equal(relations.regard(world, 0, 1), START_REGARD);
});

test('taking a rival tile lowers the rival regard for the attacker', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 1);
  const u = robot(world, 0, home, 18);
  move(world, u, next);
  assert.ok(relations.regard(world, 1, 0) < START_REGARD);
});

test('a robot may walk onto a hex a rival stands on', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 1);
  robot(world, 1, next, 18);
  const u = robot(world, 0, home, 18);
  move(world, u, next);
  assert.equal(army(world).filter((x) => sameHex(x.hex, next)).length, 2, 'both stand there');
});

test('deploying onto your own unit is refused', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  const standing = robot(world, 0, next);
  pool(world);
  assert.throws(() => deploy(world, home, next), (e) => e.code === 'Occupied');
  assert.ok(world.has(standing, 'Unit'));
});

test('a tower cannot move', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const tower = unit(world, 0, next, 'tower');
  assert.throws(() => move(world, tower, home), (e) => e.code === 'CantMove');
});

test('a refused command throws a CommandError with a code', () => {
  const world = emptyWorld();
  assert.throws(() => carryOut(world, { type: 'Move', side: 0, unit: 999999, to: { q: 0, r: 0 } }), (e) => e instanceof CommandError && e.code === 'NoSuchUnit');
});

test('Sprinting walks further, but only on land', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const walker = robot(world, 0, next);
  const move = world.get(walker, 'Move');
  move.terrains = [...new Set([...move.terrains, TERRAIN.LAND, TERRAIN.BELOW_LAND])];
  move.costs = { ...move.costs, [TERRAIN.BELOW_LAND]: 1 };
  Object.assign(move, { amount: 1, sprint: 0 });
  const walk = reachTargets(world, walker);
  move.sprint = 1;
  const sprint = reachTargets(world, walker);
  const more = sprint.filter((h) => !walk.some((w) => sameHex(w, h)));
  assert.ok(walk.every((h) => sprint.some((x) => sameHex(x, h))), 'it reaches all it did');
  assert.ok(more.length > 0, 'and more');
  assert.ok(more.every((h) => isLand(world, h)), 'only on land');
});

test('the reach the player is shown is what 2 moves pay for, for a robot with 2: the province (a jump) and a hex beyond, or two hexes walked', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const walker = robot(world, 0, next);
  Object.assign(world.get(walker, 'Move'), { amount: 2, sprint: 0 });
  const reach = reachTargets(world, walker);
  const tiles = [home, next];
  assert.ok(reach.length > 0);
  assert.ok(reach.every((h) => tiles.some((t) => distance(t, h) <= 1) || distance(next, h) <= 2), 'a jump and a hex, or two hexes from where it stands');
  assert.ok(reach.some((h) => distance(next, h) === 2 && tiles.every((t) => distance(t, h) > 1)), 'two hexes walked from where it stands');
  assert.ok(reach.some((h) => territory.ownerAt(world, h) === null), 'unowned land beside it is in reach');
  assert.ok(!reach.some((h) => sameHex(h, home)), 'nothing moves onto its own base');
});

test('a mothership put out in the damage phase is destroyed, and the unit on its hex takes it', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  base(world, home, 0, 0);
  base(world, target, 1, 7);
  nearlyOut(world, treasury.baseAt(world, target));
  // The attacker stands on another tile of the home province, beside the base it will take.
  const from = landNeighbour(world, home, target, target);
  owned(world, from, 0);
  const attacker = robot(world, 0, from, 4);
  move(world, attacker, target);
  attackPhase(world);
  const events = damagePhase(world);
  assert.ok(events.some((e) => e.type === 'BaseDestroyed'));
  assert.equal(treasury.baseAt(world, target), undefined, 'the base is gone');
  assert.ok(sameHex(world.get(attacker, 'HexPos').hex, target), 'the attacker stands where the base was');
  assert.equal(territory.ownerAt(world, target), 0);
  assert.equal(world.get(attacker, 'Coins').coins, 7, "the destroyed base's coins go to the attacker");
});

test('tiles with none of their side\'s units keep their owner but earn nothing', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  owned(world, home, 0);
  owned(world, next, 0);
  economy.beginFaction(world, 0);
  assert.equal(territory.ownerAt(world, home), 0, 'the tile stays yours');
  assert.ok(treasury.isCutOff(world, home), 'but its province has no unit');
  assert.equal(economy.provinceIncome(world, territory.provinceOf(world, home)), 0, 'so it earns nothing');
});

test("each tile's coin goes to the nearest unit of its province, ties in hex order", () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  base(world, home, 0, 0);
  const from = landNeighbour(world, home, target, target);
  owned(world, from, 0);
  base(world, target, 1, 0);
  nearlyOut(world, treasury.baseAt(world, target));
  const rivalTile = landNeighbour(world, target, home, from);
  owned(world, rivalTile, 1);
  assert.equal(treasury.holderOf(world, from), treasury.baseAt(world, home), 'your tile is held by your base');
  assert.equal(treasury.holderOf(world, rivalTile), treasury.baseAt(world, target), "the rival's tile by theirs");
  const attacker = robot(world, 0, from, 4);
  assert.equal(treasury.holderOf(world, home), treasury.baseAt(world, home), 'a unit holds the hex it stands on');
  move(world, attacker, target);
  attackPhase(world);
  damagePhase(world);
  assert.equal(treasury.holderOf(world, target), attacker, 'the taken hex is held by the unit on it');
  assert.equal(territory.ownerAt(world, rivalTile), 1, 'the cut-off rival tile keeps its faction');
  assert.equal(treasury.holderOf(world, rivalTile), null, 'but no unit holds it');
});

aiTest('a game with zombies on the map is decided, and the same seed plays the same', 2, async () => {
  const { ZOMBIES } = await import('../js/sim/constants.js');
  const withZombies = () => {
    const world = skirmish(9);
    const busy = new Set(snapshot(world).map((u) => `${u.hex.q},${u.hex.r}`));
    const spots = [...world.resource('TileIndex').values()]
      .map((t) => world.get(t, 'HexPos').hex)
      .filter((h) => isLand(world, h) && territory.ownerAt(world, h) === null && !busy.has(`${h.q},${h.r}`))
      .sort((a, b) => a.q - b.q || a.r - b.r);
    for (const h of spots.filter((_, i) => i % 40 === 0)) spawnUnit(world, ZOMBIES, h, 'zombie');
    return world;
  };
  const a = playOut(withZombies());
  assert.notEqual(a.outcome, 'ongoing');
  assert.deepEqual(playOut(withZombies()), a);
});

test("a zombie never steps onto its own side's zombie, but may onto another side's", async () => {
  const { ZOMBIES } = await import('../js/sim/constants.js');
  const { zombieCanEnter } = await import('../js/sim/zombies.js');
  const world = skirmish(9);
  const busy = new Set(snapshot(world).map((u) => `${u.hex.q},${u.hex.r}`));
  const free = (h) => isLand(world, h) && territory.ownerAt(world, h) === null && !busy.has(`${h.q},${h.r}`);
  const from = [...world.resource('TileIndex').values()]
    .map((t) => world.get(t, 'HexPos').hex)
    .find((h) => free(h) && neighbors(h).filter(free).length >= 2);
  const [ours, theirs] = neighbors(from).filter(free);
  spawnUnit(world, ZOMBIES, from, 'zombie');
  spawnUnit(world, ZOMBIES, ours, 'zombie');
  spawnUnit(world, 1, theirs, 'zombie');
  assert.equal(zombieCanEnter(world, from, ours, false), false, 'same side');
  assert.equal(zombieCanEnter(world, from, theirs, false), true, 'another side');
});

test('the alien parasite takes over a robot and its pilot: dead in the assimilation, the robot has nothing of the pilot; alive, it fights as it did, for the parasite', async () => {
  const { ZOMBIES } = await import('../js/sim/constants.js');
  const { zombieEnter } = await import('../js/sim/zombies.js');
  const { build } = await import('../js/combat/percentile.js');
  const { UnitType } = await import('../js/sim/tier.js');
  const seen = { dead: 0, turned: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    const world = skirmish(seed);
    const busy = new Set(snapshot(world).map((u) => `${u.hex.q},${u.hex.r}`));
    const free = (h) => isLand(world, h) && territory.ownerAt(world, h) === null && !busy.has(`${h.q},${h.r}`);
    const from = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex).find((h) => free(h) && neighbors(h).some(free));
    const to = neighbors(from).find(free);
    const parasite = spawnUnit(world, ZOMBIES, from, 'zombie');
    const taken = robot(world, 0, to);
    const before = world.get(taken, 'Robot').spec;
    const [e] = zombieEnter(world, parasite, from, to);
    assert.equal(e.type, 'Zombified');
    seen[e.pilot]++;
    const host = unitSnapshot(world, taken);
    assert.deepEqual([host.side, host.tier], [ZOMBIES, UnitType.HOST]);
    const spec = world.get(taken, 'Robot').spec;
    assert.equal(spec.name, before.name, 'the same frame');
    assert.deepEqual(spec.items, before.items, 'and parts');
    if (e.pilot === 'dead') {
      assert.equal(spec.crew, false);
      assert.ok(Object.values(spec.pilot.learnt.skills).length === 0 && Object.values(spec.stats).every((v) => v === 50), 'nothing of the pilot');
    } else {
      assert.equal(spec.pilot, before.pilot, 'the same pilot');
      assert.deepEqual(build(spec), build(before), 'fights as it did');
    }
    // The host strikes the factions' robots in reach.
    const beside = neighbors(to).find((h) => isLand(world, h) && !snapshot(world).some((u) => sameHex(u.hex, h)));
    if (!beside) continue;
    robot(world, 1, beside);
    const attacks = attackPhase(world).filter((a) => a.unit === taken);
    if (unitSnapshot(world, taken).armed && unitSnapshot(world, taken).reach >= 1) {
      assert.equal(attacks.length, 1, 'it strikes');
      assert.ok(unitSnapshot(world, attacks[0].target).side < ZOMBIES, 'a faction\'s robot');
    }
  }
  assert.ok(seen.dead > 0 && seen.turned > 0, JSON.stringify(seen));
});

test('the robots strike one a step, so each can be shown, and the damage phase ends as it did', async () => {
  const { step } = await import('../js/sim/orders.js');
  const world = emptyWorld();
  const hexes = [...world.resource('TileIndex').values()].map((t) => world.get(t, 'HexPos').hex);
  const a = hexes.find((h) => isLand(world, h) && neighbors(h).filter((n) => isLand(world, n)).length >= 2);
  const [b, c] = neighbors(a).filter((n) => isLand(world, n));
  robot(world, 0, a);
  robot(world, 1, b);
  robot(world, 2, c);
  attackPhase(world);
  world.resource('Turn').phase = 'damage';
  const strikes = [];
  for (let i = 0; i < 20 && world.resource('Turn').phase === 'damage'; i++) {
    const events = step(world);
    const struck = events.filter((e) => e.type === 'Fought' && ['hit', 'critical', 'miss'].includes(e.tone));
    if (struck.length) strikes.push(new Set(struck.map((e) => e.unit)).size);
  }
  assert.equal(world.resource('Turn').phase, 'income', 'the phase ends');
  assert.ok(strikes.length >= 2, 'several steps strike');
  assert.ok(strikes.every((n) => n === 1), 'one robot strikes in a step');
});
