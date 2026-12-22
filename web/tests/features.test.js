// What Konkr's maps bring besides land and units: hex features (nebulas, gold mines, derelicts),
// coins lying loose, nature's things, bandits drawn to treasure, and the necromancers' mana.

import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { generate } from '../js/map/mapgen.js';
import { openWorld, applyCommand } from '../js/sim/world.js';
import { islandGame } from '../js/sim/scenario.js';
import { ISLANDS } from '../js/map/islands.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, necromancy, isUndead, MANA_TO_SUMMON } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import * as economy from '../js/sim/economy.js';
import { nextCommand } from '../js/sim/ai.js';
import { zombiesAct } from '../js/sim/zombies.js';
import { UnitType } from '../js/sim/tier.js';
import { neighbors, sameHex, key } from '../js/core/hex.js';
import { NATURE, REBELS, ZOMBIES } from '../js/sim/constants.js';

/** A world and a land hex whose ring of six, and theirs, are all land: room for a small scene. */
function scene() {
  for (let seed = 1; seed < 40; seed++) {
    const map = generate(seed, 24, 16);
    const world = openWorld(map.tiles, seed);
    const land = (h) => territory.isLand(world, h);
    for (const k of world.resource('TileIndex').keys()) {
      const h = world.get(world.resource('TileIndex').get(k), 'HexPos').hex;
      if (land(h) && neighbors(h).every((n) => land(n) && neighbors(n).every(land))) return { world, centre: h };
    }
  }
  throw new Error('no map with room for a scene');
}

const own = (world, hexes, side) => hexes.forEach((h) => territory.setOwner(world, h, side));
const unitAt = (world, h) => snapshot(world).find((u) => sameHex(u.hex, h));
const coinsOf = (world, h) => treasury.treasuryOf(world, territory.provinceOf(world, h));

test('a unit that steps on loose coins picks them up', () => {
  const { world, centre } = scene();
  const [a, b] = neighbors(centre);
  own(world, [centre, a, b], 0);
  spawnBase(world, 0, centre, 0);
  const v = spawnUnit(world, 0, a, UnitType.VILLAGER, false);
  territory.setLoot(world, b, 10);
  applyCommand(world, { type: 'Move', unit: v, to: b });
  assert.equal(territory.lootAt(world, b), 0);
  assert.equal(world.get(v, 'Coins').coins, 10);
});

test('a gold mine makes 8 coins a turn, a nebula none', () => {
  const { world, centre } = scene();
  const [a, b] = neighbors(centre);
  territory.setFeature(world, a, 'mine');
  territory.setFeature(world, b, 'nebula');
  assert.equal(territory.tileIncome(world, centre), 1);
  assert.equal(territory.tileIncome(world, a), territory.MINE_INCOME);
  assert.equal(territory.tileIncome(world, b), 0);
});

test('a derelict is restored as a mothership only once captured', () => {
  const { world, centre } = scene();
  const ring = neighbors(centre);
  own(world, [centre, ...ring], 0);
  spawnBase(world, 0, centre, 20);
  // One on our own land from the start stays a wreck.
  territory.setFeature(world, ring[0], 'derelict', 7);
  economy.beginFaction(world, 0);
  assert.equal(unitAt(world, ring[0]), undefined);
  // Taken by a conquest, it is restored at the start of our next turn once nothing stands there.
  const far = neighbors(ring[3]).find((n) => !sameHex(n, centre) && !ring.some((r) => sameHex(r, n)));
  own(world, [far], null);
  territory.setFeature(world, far, 'derelict', 5);
  const v = spawnUnit(world, 0, ring[3], UnitType.VILLAGER, false);
  applyCommand(world, { type: 'Move', unit: v, to: far });
  assert.ok(territory.isCaptured(world, far));
  economy.beginFaction(world, 0);
  assert.equal(unitAt(world, far).tier, UnitType.VILLAGER, 'the unit still stands on it');
  applyCommand(world, { type: 'Move', unit: v, to: ring[3] });
  const events = economy.beginFaction(world, 0);
  assert.ok(events.some((e) => e.type === 'Restored'));
  assert.equal(unitAt(world, far).tier, UnitType.BASE);
  // Its 5 coins, and the turn's income on top.
  assert.ok(world.get(unitAt(world, far).entity, 'Coins').coins >= 5);
});

test('a bandit goes for a chest beside it and its coins go to the rebel bases', () => {
  const { world, centre } = scene();
  const ring = neighbors(centre);
  spawnRebelBase(world, ring[0], 0);
  spawnUnit(world, REBELS, centre, UnitType.REBEL, false);
  spawnUnit(world, NATURE, ring[3], UnitType.CHEST, false, 12);
  const events = economy.rebelsAct(world);
  assert.ok(events.some((e) => e.type === 'Looted'));
  assert.equal(unitAt(world, ring[3]).side, REBELS);
  // The base spends the coins at once on a rebel beside it.
  assert.ok(events.some((e) => e.type === 'RebelSpawned' || e.type === 'Spawned') || world.get(world.query('RebelBase')[0], 'Coins').coins >= 12);
});

test('a bandit on a gold mine stays there', () => {
  const { world, centre } = scene();
  territory.setFeature(world, centre, 'mine');
  const r = spawnUnit(world, REBELS, centre, UnitType.REBEL, false);
  for (let i = 0; i < 5; i++) economy.rebelsAct(world);
  assert.ok(sameHex(world.get(r, 'HexPos').hex, centre));
});

/** An undead faction 1 with a lair on `centre`, its land the ring round it. */
function necromancers() {
  const { world, centre } = scene();
  world.resource('Undead').add(1);
  const ring = neighbors(centre);
  own(world, [centre, ...ring], 1);
  const lair = spawnBase(world, 1, centre, 0);
  return { world, centre, ring, lair };
}

test('an undead faction earns nothing and pays nothing', () => {
  const { world, centre, ring } = necromancers();
  spawnUnit(world, 1, ring[0], UnitType.DREAD_KNIGHT, false);
  economy.beginFaction(world, 1);
  assert.ok(isUndead(world, 1));
  assert.equal(coinsOf(world, centre), 0);
  assert.equal(snapshot(world).filter((u) => u.side === REBELS).length, 0, 'nothing rebels unpaid');
});

test('zombies shot down on undead ground gather mana; six summon a dread knight bound to the lair', () => {
  const { world, centre, ring, lair } = necromancers();
  world.setResource('Turn', { side: 1, round: 1 });
  for (let i = 0; i < MANA_TO_SUMMON; i++) {
    const z = spawnUnit(world, ZOMBIES, ring[1], UnitType.ZOMBIE, false);
    const k = spawnUnit(world, 1, ring[0], UnitType.KNIGHT, false);
    // The knight beside it shoots until it is down.
    let gathered = false;
    for (let tries = 0; tries < 12 && !gathered; tries++) {
      attackPhase(world);
      gathered = damagePhase(world).some((e) => e.type === 'ManaGathered');
    }
    assert.ok(gathered, `mana ${i + 1}`);
    world.despawn(k);
    assert.equal(world.has(z, 'Unit'), false);
  }
  assert.equal(world.get(lair, 'Mana').count, MANA_TO_SUMMON);
  const events = necromancy(world, 1);
  assert.ok(events.some((e) => e.type === 'Summoned'));
  const knight = snapshot(world).find((u) => u.tier === UnitType.DREAD_KNIGHT);
  assert.equal(world.get(knight.entity, 'Lair').base, lair);
  // Its lair destroyed, the knight turns into a zombie.
  world.despawn(lair);
  necromancy(world, 0);
  assert.equal(world.get(knight.entity, 'Side').side, ZOMBIES);
  assert.equal(world.get(knight.entity, 'Unit').tier, UnitType.ZOMBIE);
});

test("zombies don't turn on the undead", () => {
  const { world, ring } = necromancers();
  spawnUnit(world, ZOMBIES, ring[0], UnitType.ZOMBIE, false);
  const v = spawnUnit(world, 1, ring[1], UnitType.VILLAGER, false);
  for (let i = 0; i < 4; i++) zombiesAct(world);
  assert.equal(world.get(v, 'Side').side, 1);
});

test('the AI takes a gold mine before a bare hex, and steps off a derelict it captured', () => {
  const { world, centre } = scene();
  const ring = neighbors(centre);
  own(world, [centre, ring[0]], 0);
  spawnBase(world, 0, centre, 30);
  const v = spawnUnit(world, 0, ring[0], UnitType.VILLAGER, false);
  const outside = neighbors(ring[0]).filter((n) => territory.ownerAt(world, n) === null);
  territory.setFeature(world, outside.at(-1), 'mine');
  const cmd = nextCommand(world, 0);
  assert.equal(cmd.type, 'Move');
  assert.ok(sameHex(cmd.to, outside.at(-1)), 'it goes for the mine');
  // Standing on a derelict it captured, it moves off.
  territory.setFeature(world, ring[0], 'derelict');
  territory.markCaptured(world, ring[0]);
  territory.setFeature(world, outside.at(-1), null);
  own(world, outside, 0);
  const off = nextCommand(world, 0);
  assert.equal(off.unit, v);
  assert.ok(!sameHex(off.to, ring[0]));
});

test("Konkr's City of the Dead has its necromancers, their mana and their dread knights bound", () => {
  const island = ISLANDS.find((i) => i.name === 'City of the Dead');
  assert.ok(island?.undead?.length);
  const world = islandGame(island);
  const undead = [...world.resource('Undead')];
  assert.equal(undead.length, 1);
  const lairs = world.query('Mana');
  assert.ok(lairs.length > 0);
  assert.ok(lairs.every((id) => world.get(id, 'Side').side === undead[0]));
  for (const k of snapshot(world).filter((u) => u.tier === UnitType.DREAD_KNIGHT && u.side === undead[0])) {
    assert.ok(world.has(k.entity, 'Lair'));
  }
});

test("Konkr's Insomnia keeps the coins on its gold mine", () => {
  const island = ISLANDS.find((i) => i.loot?.length);
  assert.ok(island);
  const world = islandGame(island);
  const loose = world.query('Loot').map((id) => world.get(id, 'Loot').coins);
  assert.deepEqual(loose, [10]);
  const tile = world.query('Loot')[0];
  assert.equal(world.get(tile, 'Feature')?.kind, 'mine');
  assert.ok(key(world.get(tile, 'HexPos').hex));
});
