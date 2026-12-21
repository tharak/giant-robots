// The rules, checked on small hand-built worlds so each rule stands alone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_GAME } from './ai-games.js';

import { generate, TERRAIN } from '../js/map/mapgen.js';
import { openWorld, applyCommand, outcome, playOut } from '../js/sim/world.js';
import { skirmish } from '../js/sim/scenario.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, protectionAt, checkMove, removeUnit, unitSnapshot } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import * as economy from '../js/sim/economy.js';
import * as relations from '../js/sim/relations.js';
import { nextCommand } from '../js/sim/ai.js';
import { priceOf, upkeepOf } from '../js/sim/tier.js';
import { CommandError } from '../js/sim/errors.js';
import { reachTargets } from '../js/game/targets.js';
import { neighbors, sameHex, within, distance } from '../js/core/hex.js';
import { REBELS, START_REGARD } from '../js/sim/constants.js';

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

const unit = (world, side, h, tier) => spawnUnit(world, side, h, tier, false);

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
  unit(world, 0, next, 'villager');
  assert.ok(!treasury.isCutOff(world, home), 'a villager is enough');
  const provinces = territory.provinces(world, 0);
  assert.equal(provinces.length, 1);
  assert.equal(provinces[0].tiles.length, 2);
});

test('income is one coin per tile, less upkeep', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 20);
  owned(world, next, 0);
  unit(world, 0, next, 'pikeman');
  economy.beginFaction(world, 0);
  assert.equal(coins(world, home), 20 + 2 - upkeepOf('pikeman'));
});

test('a province that cannot pay rebels', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  unit(world, 0, home, 'knight');
  unit(world, 0, next, 'villager');
  const events = economy.beginFaction(world, 0);
  assert.ok(events.some((e) => e.type === 'Rebelled'));
  assert.ok(army(world).every((u) => u.side !== 0), 'every unit in the province rebelled');
});

test('a villager that walks onto a guarded rival hex stops there, and the hex stays theirs until the fight', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  baseBeside(world, home, target, 0);
  const attacker = unit(world, 0, home, 'villager');
  base(world, target, 1, 0);
  applyCommand(world, { type: 'Move', unit: attacker, to: target });
  assert.ok(sameHex(world.get(attacker, 'HexPos').hex, target), 'any hex may be entered');
  assert.equal(territory.ownerAt(world, target), 1, 'the base still stands there');
});

test('a pikeman takes ground guarded by a villager', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  baseBeside(world, home, target, 0);
  const attacker = unit(world, 0, home, 'pikeman');
  owned(world, target, 1);
  const guardAt = landNeighbour(world, target, home, target);
  unit(world, 1, guardAt, 'villager');
  applyCommand(world, { type: 'Move', unit: attacker, to: target });
  assert.equal(territory.ownerAt(world, target), 0, '2 beats 1');
});

test('a free point is bought for minerals; − takes a point off a stat and + places one, and there is no next tier', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  const u = unit(world, 0, next, 'villager');
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: u, stat: 'tier' }), (e) => e.code === 'NotUpgradable');
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'armor' }), (e) => e.code === 'NoFreePoint');
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'point' });
  assert.equal(treasury.treasuryOf(world, territory.provinceOf(world, next)), 20, 'paid 10, the least a point costs');
  assert.equal(world.get(u, 'Points').free, 1);
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'armor' });
  assert.equal(world.get(u, 'Defense').value, 3);
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'lower', resist: 'melee' });
  assert.equal(world.get(u, 'Attack').melee, 1);
  assert.equal(world.get(u, 'Points').free, 1, 'the point taken off is free');
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'hp' });
  assert.deepEqual(world.get(u, 'Health'), { hp: 3, max: 3 }, 'more HP heals by as much');
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'lower', resist: 'hp' });
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'lower', resist: 'hp' });
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: u, stat: 'lower', resist: 'hp' }), (e) => e.code === 'Least');
});

test('a unit never moves onto one of its own, and a hero has no upgrade', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const mover = unit(world, 0, home, 'villager');
  const hero = unit(world, 0, next, 'hero');
  assert.throws(() => applyCommand(world, { type: 'Move', unit: mover, to: next }), (e) => e.code === 'Blocked');
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: hero, stat: 'tier' }), (e) => e.code === 'NotUpgradable');
});

test('a unit moves once a round, even inside its province', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const u = unit(world, 0, home, 'villager');
  applyCommand(world, { type: 'Move', unit: u, to: next });
  assert.equal(world.get(u, 'Acted').acted, true);
  assert.throws(() => applyCommand(world, { type: 'Move', unit: u, to: home }), (e) => e.code === 'Acted');
});

test('a conquest spends the action: no move after it', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  const u = unit(world, 0, home, 'villager');
  applyCommand(world, { type: 'Move', unit: u, to: next });
  assert.equal(world.get(u, 'Acted').acted, true);
  assert.throws(() => applyCommand(world, { type: 'Move', unit: u, to: home }), (e) => e.code === 'Acted');
});

test('placing a point takes one of the unit\'s moves this round, and none after it has moved', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  const third = landNeighbour(world, next, home, home);
  owned(world, third, 0);
  const u = unit(world, 0, next, 'villager');
  world.insert(u, 'Points', { free: 3 });
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'ranged' });
  assert.equal(unitSnapshot(world, u).moveAmount, 1, 'one of its 2 moves is spent');
  applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'ranged' });
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'ranged' }), (e) => e.code === 'NoMoveLeft');
  assert.throws(() => applyCommand(world, { type: 'Move', unit: u, to: third }), (e) => ['TooFar', 'CantMove'].includes(e.code));
  economy.beginFaction(world, 0);
  applyCommand(world, { type: 'Move', unit: u, to: third });
  assert.throws(() => applyCommand(world, { type: 'Upgrade', unit: u, stat: 'raise', resist: 'ranged' }), (e) => e.code === 'NoMoveLeft', 'not after it has moved');
});

test('a bought unit can act in the round it is created', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  applyCommand(world, { type: 'Buy', from: home, tier: 'pikeman', at: next });
  const bought = snapshot(world)[0];
  assert.equal(bought.acted, false, 'a new unit can act on the turn it is bought');
  assert.equal(coins(world, home), 30 - priceOf('pikeman'));
});

test('buying needs the coins', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 5);
  owned(world, next, 0);
  assert.throws(() => applyCommand(world, { type: 'Buy', from: home, tier: 'villager', at: next }), (e) => e.code === 'Cannot');
});

test('losing every base loses the game', () => {
  const world = emptyWorld();
  const [home] = landPair(world);
  base(world, home, 1, 0);
  assert.equal(outcome(world), 'lost');
});

test('the same seed plays the same game', AI_GAME, () => {
  assert.deepEqual(playOut(skirmish(9)), playOut(skirmish(9)));
});

test('rival games finish', AI_GAME, () => {
  // Three seeds: each whole AI game on a 32 x 22 map takes about a minute and a half.
  for (let seed = 1; seed <= 3; seed++) {
    assert.notEqual(playOut(skirmish(seed)).outcome, 'ongoing');
  }
});

test('water is never taken', () => {
  const world = emptyWorld();
  const map = generate(3, 24, 16);
  const water = map.tiles.find((t) => t.terrain === TERRAIN.BELOW_LAND);
  const [home, away] = landPair(world);
  baseBeside(world, home, away, 0);
  const u = unit(world, 0, home, 'hero');
  assert.throws(() => checkMove(world, u, water.hex), (e) => e.code === 'Terrain');
});

test('replaying the record rebuilds the same game', () => {
  // Undo works by replaying the record from the seed, so the replay must give the same units.
  const world = skirmish(7);
  const record = [];
  for (let turn = 0; turn < 3; turn++) {
    const side = world.resource('Turn').side;
    for (let i = 0; i < 64; i++) {
      const cmd = nextCommand(world, side);
      if (!cmd) break;
      applyCommand(world, cmd);
      record.push(cmd);
    }
    applyCommand(world, { type: 'EndTurn' });
    record.push({ type: 'EndTurn' });
  }
  const replay = skirmish(7);
  for (const cmd of record) applyCommand(replay, cmd);
  const strip = (w) => snapshot(w).map(({ hex, side, tier, acted }) => ({ hex, side, tier, acted }));
  assert.deepEqual(strip(world), strip(replay));
});

test('a unit cut off from its base turns rebel but is kept', () => {
  const world = emptyWorld();
  const [, next] = landPair(world);
  owned(world, next, 0);
  unit(world, 0, next, 'villager');
  const events = economy.beginFaction(world, 0);
  assert.ok(events.some((e) => e.type === 'Rebelled'));
  const units = snapshot(world);
  assert.equal(units.length, 1, 'the unit is kept, not deleted');
  assert.equal(units[0].side, REBELS);
  assert.equal(units[0].attack, 1, 'a rebel attacks for 1');
  assert.equal(units[0].defense, 0, 'and has no defence');
});

test('a unit in a province that cannot pay turns the same 1/0 rebel', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  unit(world, 0, next, 'knight');
  economy.beginFaction(world, 0);
  const rebel = army(world)[0];
  assert.equal(rebel.side, REBELS);
  assert.equal(rebel.attack, 1);
  assert.equal(rebel.defense, 0);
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

test('a tower becomes a rebel base when its province cannot pay', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 0);
  const tower = unit(world, 0, next, 'tower');
  unit(world, 0, home, 'hero'); // upkeep 54 the province cannot pay
  economy.beginFaction(world, 0);
  assert.equal(world.has(tower, 'Unit'), false, 'the tower is gone');
  assert.ok(rebelBaseOn(world, next) !== undefined);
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
  assert.ok(sameHex(after, next) || !economy.fenced(world, after), 'the rebel stayed, or moved onto an unfenced hex');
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

const distanceOf = distance;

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
  const u = unit(world, 0, home, 'hero');
  applyCommand(world, { type: 'Move', unit: u, to: next });
  assert.ok(relations.regard(world, 1, 0) < START_REGARD);
});

test('a hero can attack a hero', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  baseBeside(world, home, next, 0);
  owned(world, next, 1);
  unit(world, 1, next, 'hero');
  const u = unit(world, 0, home, 'hero');
  applyCommand(world, { type: 'Move', unit: u, to: next });
});


test('buying onto your own unit is refused', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 30);
  owned(world, next, 0);
  const standing = unit(world, 0, next, 'villager');
  assert.throws(() => applyCommand(world, { type: 'Buy', from: home, tier: 'villager', at: next }), (e) => e.code === 'Occupied');
  assert.equal(world.get(standing, 'Unit').tier, 'villager');
});

test('a tower cannot move', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const tower = unit(world, 0, next, 'tower');
  assert.throws(() => applyCommand(world, { type: 'Move', unit: tower, to: home }), (e) => e.code === 'CantMove');
});

test('a rival unit two steps away does not protect a tile', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  owned(world, target, 1);
  const far = within(target, 2).find((h) => distance(h, target) === 2 && isLand(world, h));
  assert.ok(far, 'land two steps from the target');
  unit(world, 1, far, 'hero');
  assert.equal(protectionAt(world, target), 0);
  assert.ok(home);
})

test('a base protects the tiles beside it', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  assert.equal(protectionAt(world, next), 1, 'a base protects the owned tile beside it');
  assert.equal(protectionAt(world, home), 1, 'and the tile it stands on');
})

test('a refused command throws a CommandError with a code', () => {
  const world = emptyWorld();
  assert.throws(() => applyCommand(world, { type: 'Move', unit: 999999, to: { q: 0, r: 0 } }), (e) => e instanceof CommandError && e.code === 'NoSuchUnit');
})

test('the reach the player is shown is what 2 moves pay for: the province (a jump) and a hex beyond, or two hexes walked', () => {
  const world = emptyWorld();
  const [home, next] = landPair(world);
  base(world, home, 0, 0);
  owned(world, next, 0);
  const archer = unit(world, 0, next, 'archer');
  const reach = reachTargets(world, archer);
  const tiles = [home, next];
  assert.ok(reach.length > 0);
  assert.ok(reach.every((h) => tiles.some((t) => distance(t, h) <= 1) || distance(next, h) <= 2), 'a jump and a hex, or two hexes from where it stands');
  assert.ok(reach.some((h) => distance(next, h) === 2 && tiles.every((t) => distance(t, h) > 1)), 'two hexes walked from where it stands');
  assert.ok(reach.some((h) => territory.ownerAt(world, h) === null), 'unowned land beside it is in reach');
  assert.ok(!reach.some((h) => sameHex(h, home)), 'nothing moves onto its own base');
});

test('a base shot down in the damage phase is destroyed, and the unit on its hex takes it', () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  base(world, home, 0, 0);
  base(world, target, 1, 7);
  world.get(treasury.baseAt(world, target), 'Health').hp = 1;
  // The pikeman stands on another tile of the home province, beside the base it will take.
  const from = landNeighbour(world, home, target, target);
  owned(world, from, 0);
  const attacker = unit(world, 0, from, 'pikeman');
  applyCommand(world, { type: 'Move', unit: attacker, to: target });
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

test("each tile's coin goes to the nearest unit of its province, ties to the higher defence", () => {
  const world = emptyWorld();
  const [home, target] = landPair(world);
  base(world, home, 0, 0);
  const from = landNeighbour(world, home, target, target);
  owned(world, from, 0);
  base(world, target, 1, 0);
  world.get(treasury.baseAt(world, target), 'Health').hp = 1;
  const rivalTile = landNeighbour(world, target, home, from);
  owned(world, rivalTile, 1);
  assert.equal(treasury.holderOf(world, from), treasury.baseAt(world, home), 'your tile is held by your base');
  assert.equal(treasury.holderOf(world, rivalTile), treasury.baseAt(world, target), "the rival's tile by theirs");
  const attacker = unit(world, 0, from, 'pikeman');
  assert.equal(treasury.holderOf(world, home), treasury.baseAt(world, home), 'a unit holds the hex it stands on');
  applyCommand(world, { type: 'Move', unit: attacker, to: target });
  attackPhase(world);
  damagePhase(world);
  assert.equal(treasury.holderOf(world, target), attacker, 'the taken hex is held by the unit on it');
  assert.equal(territory.ownerAt(world, rivalTile), 1, 'the cut-off rival tile keeps its faction');
  assert.equal(treasury.holderOf(world, rivalTile), null, 'but no unit holds it');
});


test('a game with zombies on the map is decided, and the same seed plays the same', AI_GAME, async () => {
  const { ZOMBIES } = await import('../js/sim/constants.js');
  const withZombies = () => {
    const world = skirmish(9);
    const busy = new Set(snapshot(world).map((u) => `${u.hex.q},${u.hex.r}`));
    const spots = [...world.resource('TileIndex').values()]
      .map((t) => world.get(t, 'HexPos').hex)
      .filter((h) => isLand(world, h) && territory.ownerAt(world, h) === null && !busy.has(`${h.q},${h.r}`))
      .sort((a, b) => a.q - b.q || a.r - b.r);
    for (const h of spots.filter((_, i) => i % 40 === 0)) spawnUnit(world, ZOMBIES, h, 'zombie', false);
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
  spawnUnit(world, ZOMBIES, from, 'zombie', false);
  spawnUnit(world, ZOMBIES, ours, 'zombie', false);
  spawnUnit(world, 1, theirs, 'zombie', false);
  assert.equal(zombieCanEnter(world, from, ours, false), false, 'same side');
  assert.equal(zombieCanEnter(world, from, theirs, false), true, 'another side');
});
