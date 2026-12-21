// Perks, ranks and rosters (sim/perks.js, sim/roster.js): each perk breaks the one rule it names,
// a unit's record earns it ranks and each rank a choice of perks, and a faction calls in the
// recruits of its roster instead of buying new units.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_GAME } from './ai-games.js';

import { applyCommand, playOut } from '../js/sim/world.js';
import { blankWorld } from '../js/sim/examples.js';
import { spawnUnit, spawnBase, snapshot, unitSnapshot, moveReach, checkMove, isStranded, shieldOf, settle } from '../js/sim/rules.js';
import { projection, aiOrders } from '../js/sim/orders.js';
import { visionRange, seenBy, refreshSight } from '../js/sim/vision.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { grantPerk, hasPerk, earn, noteKill, rankOf, serviceOf, offerOf, drawOffer, RANKS, RANK_UPKEEP, PERKS, isPerk, perkName } from '../js/sim/perks.js';
import { newRoster, rosterRng, recruitPrice, debrief, reserves, gameRosters, armyPool, POOL_SIZE } from '../js/sim/roster.js';
import { skirmish, withRosters, withPools, startWorld } from '../js/sim/scenario.js';
import { KONKR_ISLANDS } from '../js/map/konkr-islands.js';
import { STARTER_SEED } from '../js/map/starter.js';
import { LADDER, priceOf } from '../js/sim/tier.js';
import { beginFaction } from '../js/sim/economy.js';
import { holderOf } from '../js/sim/treasury.js';
import { isFenced } from '../js/sim/territory.js';
import { regard } from '../js/sim/relations.js';
import { Mulberry32 } from '../js/core/rng.js';
import * as territory from '../js/sim/territory.js';
import { fromOffset, key } from '../js/core/hex.js';
import { TERRAIN } from '../js/map/mapgen.js';

const H = (c, r) => fromOffset(c, r);
const own = (w, c, r, side) => territory.setOwner(w, H(c, r), side);
const at = (w, id) => w.get(id, 'HexPos').hex;
const same = (a, b) => a.q === b.q && a.r === b.r;
const terrain = (w, c, r, t) => (w.get(territory.tileEntity(w, H(c, r)), 'TileTerrain').terrain = t);

/** Plays the given orders of each faction, then the move, attack and damage phases. */
function playRound(w, ordersBySide) {
  for (const [side, orders] of Object.entries(ordersBySide)) {
    for (const order of orders) applyCommand(w, { type: 'Order', side: Number(side), order });
    applyCommand(w, { type: 'Ready', side: Number(side) });
  }
  while (w.resource('Turn').phase !== 'income') applyCommand(w, { type: 'Step' });
}

/** Two bases, far apart on row 0, so neither guards the middle. */
function field() {
  const w = blankWorld();
  spawnBase(w, 0, H(0, 0), 50);
  spawnBase(w, 1, H(11, 0), 50);
  own(w, 0, 0, 0);
  own(w, 11, 0, 1);
  return w;
}

/** Puts every unit's shots of an attack phase into a damage phase, and returns the events. */
/** Sets the HP (and its most) of the unit `id`. */
function hp(w, id, n) {
  w.get(id, 'Health').hp = n;
  w.get(id, 'Health').max = Math.max(n, w.get(id, 'Health').max);
}

function fight(w) {
  attackPhase(w);
  return damagePhase(w);
}

test('every perk has a name and a text, and an offer holds three perks the unit lacks', () => {
  for (const id of Object.keys(PERKS)) assert.ok(PERKS[id].name && PERKS[id].text, id);
  const offer = drawOffer(new Mulberry32(7), ['swift', 'blink']);
  assert.equal(offer.length, 3);
  assert.equal(new Set(offer).size, 3);
  for (const p of offer) assert.ok(isPerk(p) && !['swift', 'blink'].includes(p), p);
  assert.equal(perkName('immunity:siege'), 'Immunity to siege');
});

test('Swift walks one hex further; Blink jumps for no move', () => {
  const w = field();
  for (const c of [1, 2, 3]) own(w, c, 2, 0);
  const u = spawnUnit(w, 0, H(1, 2), 'villager', false);
  const reach = () => moveReach(w, unitSnapshot(w, u));
  // Without perks: the province's far end (3,2) and one hex beyond it, (4,2).
  assert.ok(reach().has(key(H(4, 2))));
  assert.ok(!reach().has(key(H(5, 2))));
  grantPerk(w, u, 'swift');
  assert.ok(reach().has(key(H(5, 2))), 'Swift: a jump and two hexes walked');
  assert.ok(!reach().has(key(H(6, 2))));
  w.get(u, 'Perks').list = ['blink'];
  assert.ok(reach().has(key(H(5, 2))), 'Blink: the jump is free, two hexes walked');
  assert.ok(!reach().has(key(H(6, 2))));
  assert.equal(reach().get(key(H(5, 2))).jump, true);
});

test('a Jetpack crosses below and above land, and does not rebel hovering there', () => {
  const w = field();
  own(w, 3, 3, 0);
  terrain(w, 4, 3, TERRAIN.BELOW_LAND);
  const u = spawnUnit(w, 0, H(3, 3), 'villager', false);
  assert.throws(() => checkMove(w, u, H(4, 3)), (e) => e.code === 'Terrain');
  grantPerk(w, u, 'jetpack');
  checkMove(w, u, H(4, 3));
  playRound(w, { 0: [{ type: 'Move', unit: u, to: H(4, 3) }], 1: [] });
  assert.ok(same(at(w, u), H(4, 3)));
  applyCommand(w, { type: 'Step' });
  applyCommand(w, { type: 'Step' });
  assert.equal(w.get(u, 'Side').side, 0, 'still yours: it holds no tile to be cut off from');
});

test('Retreat: stopped short by a unit it meets, it steps back a hex', () => {
  const run = (perk) => {
    const w = field();
    own(w, 2, 3, 0);
    const u = spawnUnit(w, 0, H(2, 3), 'villager', false);
    if (perk) grantPerk(w, u, perk);
    // An enemy hidden in the fog on (4,3): the move to (5,3) runs into it.
    w.setResource('Sight', Array.from({ length: 6 }, () => []));
    const enemy = spawnUnit(w, 1, H(4, 3), 'villager', false);
    applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: u, to: H(4, 3) } });
    w.get(enemy, 'HexPos').hex = H(3, 3);
    for (const side of [0, 1]) applyCommand(w, { type: 'Ready', side });
    applyCommand(w, { type: 'Step' });
    return at(w, u);
  };
  assert.ok(same(run(null), H(3, 3)), 'it stops on the enemy');
  assert.ok(same(run('retreat'), H(2, 3)), 'it steps back to where it was');
});

test('Charge walks on through a unit its melee would kill', () => {
  const run = (perk) => {
    const w = field();
    own(w, 2, 3, 0);
    const u = spawnUnit(w, 0, H(2, 3), 'pikeman', false);
    if (perk) grantPerk(w, u, perk);
    w.setResource('Sight', Array.from({ length: 6 }, () => []));
    applyCommand(w, { type: 'Order', side: 0, order: { type: 'Move', unit: u, to: H(4, 3) } });
    // Its melee 3 through armor 2 does 1: the villager's last HP.
    hp(w, spawnUnit(w, 1, H(3, 3), 'villager', false), 1);
    for (const side of [0, 1]) applyCommand(w, { type: 'Ready', side });
    applyCommand(w, { type: 'Step' });
    return at(w, u);
  };
  assert.ok(same(run(null), H(3, 3)));
  assert.ok(same(run('charge'), H(4, 3)));
});

test('Guard trades places with the unit of yours it moves onto', () => {
  const w = field();
  for (const c of [2, 3]) own(w, c, 3, 0);
  const guard = spawnUnit(w, 0, H(2, 3), 'villager', false);
  const ally = spawnUnit(w, 0, H(3, 3), 'villager', false);
  assert.throws(() => checkMove(w, guard, H(3, 3)), (e) => e.code === 'Blocked');
  grantPerk(w, guard, 'guard');
  playRound(w, { 0: [{ type: 'Move', unit: guard, to: H(3, 3) }], 1: [] });
  assert.ok(same(at(w, guard), H(3, 3)));
  assert.ok(same(at(w, ally), H(2, 3)));
});

test('Double shot and Ambush: a unit that held its ground shoots twice, and harder', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(4, 3), 'villager', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'pikeman', false);
  w.get(theirs, 'Defense').value = 1;
  grantPerk(w, mine, 'doubleShot');
  const shots = attackPhase(w).filter((e) => e.type === 'Attacked' && e.unit === mine);
  assert.equal(shots.length, 2);
  // Two shots of 2 through armor 1 do 1 each: 1 of its 3 HP is left. With Ambush each does 2: dead.
  damagePhase(w);
  assert.equal(unitSnapshot(w, theirs).hp, 1);
  hp(w, theirs, 3);
  grantPerk(w, mine, 'ambush');
  fight(w);
  assert.equal(unitSnapshot(w, theirs), null);
});

test('Marksman shoots the strongest enemy it can kill, not the nearest', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(4, 3), 'knight', false);
  const near = spawnUnit(w, 1, H(5, 3), 'villager', false);
  const strong = spawnUnit(w, 1, H(6, 3), 'pikeman', false);
  hp(w, strong, 1);
  assert.equal(attackPhase(w).find((e) => e.unit === mine).target, near);
  grantPerk(w, mine, 'marksman');
  assert.equal(attackPhase(w).find((e) => e.unit === mine).target, strong);
});

test('Artillery shoots past higher ground when an ally sees the target', () => {
  const w = field();
  terrain(w, 5, 3, TERRAIN.ABOVE_LAND);
  const gun = spawnUnit(w, 0, H(4, 3), 'villager', false);
  spawnUnit(w, 0, H(6, 2), 'villager', false);
  const target = spawnUnit(w, 1, H(6, 3), 'villager', false);
  const aimed = () => attackPhase(w).some((e) => e.unit === gun && e.target === target);
  assert.equal(aimed(), false, 'the hill blocks its sight');
  grantPerk(w, gun, 'artillery');
  assert.equal(aimed(), true);
});

test('Sneak attack: a unit it kills fires no shot', () => {
  const run = (perk) => {
    const w = field();
    const mine = spawnUnit(w, 0, H(4, 3), 'pikeman', false);
    w.get(mine, 'Defense').value = 0;
    hp(w, mine, 2);
    w.get(mine, 'Health').max = 2;
    hp(w, spawnUnit(w, 1, H(5, 3), 'villager', false), 1);
    if (perk) grantPerk(w, mine, perk);
    fight(w);
    return unitSnapshot(w, mine);
  };
  assert.equal(run(null), null, 'they kill each other');
  assert.ok(run('sneakAttack'), 'its shot lands first');
});

test('Last stand and Evasive cheat death once; Armored ignores the smallest shot', () => {
  const setup = (perk) => {
    const w = field();
    const mine = spawnUnit(w, 0, H(4, 3), 'villager', false);
    hp(w, mine, 1);
    spawnUnit(w, 1, H(5, 3), 'pikeman', false);
    if (perk) grantPerk(w, mine, perk);
    return { w, mine };
  };
  {
    const { w, mine } = setup('lastStand');
    assert.ok(fight(w).some((e) => e.type === 'LastStand'));
    assert.equal(unitSnapshot(w, mine).hp, 1, 'it lives on with 1 HP');
    fight(w);
    assert.equal(unitSnapshot(w, mine), null, 'only once a game');
  }
  {
    const { w, mine } = setup('evasive');
    assert.ok(fight(w).some((e) => e.type === 'Evaded'));
    assert.ok(unitSnapshot(w, mine) && !same(at(w, mine), H(4, 3)));
  }
  {
    const { w, mine } = setup('armored');
    fight(w);
    assert.ok(unitSnapshot(w, mine), 'its one shot does nothing');
  }
});

test('Bulwark adds the shield over it to its armor; a Guardian shields a hex further', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(4, 3), 'villager', false);
  const friend = spawnUnit(w, 0, H(6, 3), 'pikeman', false);
  const me = () => unitSnapshot(w, mine);
  assert.equal(shieldOf(w, me(), me().hex), 2, 'the pikeman two hexes off does not reach');
  grantPerk(w, friend, 'guardian');
  assert.equal(shieldOf(w, me(), me().hex), 3);
  grantPerk(w, mine, 'bulwark');
  assert.equal(shieldOf(w, me(), me().hex), 5);
});

test('Salvager takes the minerals of a unit it helped kill', () => {
  const w = field();
  const first = spawnUnit(w, 0, H(4, 3), 'villager', false);
  const helper = spawnUnit(w, 0, H(4, 4), 'villager', false);
  const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false, 9);
  // Each does 1 through armor 1: the two shots take its 2 HP.
  w.get(theirs, 'Defense').value = 1;
  grantPerk(w, helper, 'salvager');
  fight(w);
  assert.equal(unitSnapshot(w, theirs), null);
  assert.equal(w.get(helper, 'Coins').coins, 9);
  assert.equal(w.get(first, 'Coins').coins, 0);
});

test('Eagle eye sees further; a Sensor array sees over higher ground', () => {
  const w = field();
  const u = spawnUnit(w, 0, H(4, 3), 'villager', false);
  const range = visionRange(w, u);
  grantPerk(w, u, 'eagleEye');
  assert.equal(visionRange(w, u), range + 1);
  terrain(w, 5, 3, TERRAIN.ABOVE_LAND);
  assert.ok(!seenBy(w, u).has(key(H(6, 3))));
  grantPerk(w, u, 'sensorArray');
  assert.ok(seenBy(w, u).has(key(H(6, 3))));
});

test('a Cloaked unit is seen, and shot, only from beside it', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(3, 3), 'villager', false);
  const ghost = spawnUnit(w, 1, H(5, 3), 'villager', false);
  refreshSight(w);
  assert.ok(projection(w, 0).has(ghost, 'Unit'));
  grantPerk(w, ghost, 'cloak');
  assert.ok(!projection(w, 0).has(ghost, 'Unit'), 'off your plan');
  assert.ok(!attackPhase(w).some((e) => e.unit === mine && e.target === ghost), 'and out of your fire');
  w.get(mine, 'HexPos').hex = H(4, 3);
  assert.ok(attackPhase(w).some((e) => e.unit === mine && e.target === ghost));
});

test('a Banner takes a contested hex; an Occupier keeps it making minerals', () => {
  const w = field();
  own(w, 4, 3, 1);
  spawnUnit(w, 1, H(4, 3), 'knight', false);
  const mine = spawnUnit(w, 0, H(4, 2), 'knight', false);
  w.get(mine, 'HexPos').hex = H(4, 3);
  settle(w, H(4, 3));
  assert.equal(territory.ownerAt(w, H(4, 3)), 1);
  grantPerk(w, mine, 'banner');
  assert.equal(settle(w, H(4, 3))[0].banner, 0);
  assert.equal(territory.ownerAt(w, H(4, 3)), 0);
  assert.equal(holderOf(w, H(4, 3)), null, 'contested: no one collects it');
  grantPerk(w, mine, 'occupier');
  assert.equal(holderOf(w, H(4, 3)), mine);
});

test('Collector collects further; Prospector makes its hex a mineral more', () => {
  const w = field();
  for (const c of [3, 4, 5, 6]) own(w, c, 3, 0);
  const u = spawnUnit(w, 0, H(4, 3), 'villager', false);
  assert.equal(holderOf(w, H(6, 3)), null);
  grantPerk(w, u, 'collector');
  assert.equal(holderOf(w, H(6, 3)), u);
  grantPerk(w, u, 'prospector');
  const before = w.get(u, 'Coins').coins;
  beginFaction(w, 0);
  // Four hexes collected (3..6 on row 3), one of them making two, less its upkeep of 2.
  assert.equal(w.get(u, 'Coins').coins, before + 5 - 2);
});

test('Frugal halves upkeep; each rank adds to it', () => {
  const w = field();
  const u = spawnUnit(w, 0, H(4, 3), 'pikeman', false);
  assert.equal(unitSnapshot(w, u).upkeep, 6);
  earn(w, u, RANKS[2].xp);
  assert.equal(rankOf(w, u), 2);
  assert.equal(unitSnapshot(w, u).upkeep, 6 + 2 * RANK_UPKEEP);
  grantPerk(w, u, 'frugal');
  assert.equal(unitSnapshot(w, u).upkeep, Math.ceil((6 + 2 * RANK_UPKEEP) / 2));
});

test('Loyal stays when its province cannot pay', () => {
  const w = field();
  for (const c of [3, 4]) own(w, c, 3, 0);
  const loyal = spawnUnit(w, 0, H(3, 3), 'knight', false);
  const other = spawnUnit(w, 0, H(4, 3), 'knight', false);
  grantPerk(w, loyal, 'loyal');
  beginFaction(w, 0);
  assert.equal(w.get(other, 'Side').side, 6, 'the other rebels');
  assert.equal(w.get(loyal, 'Side').side, 0);
});

test('a cut-off unit loses communication: it stays its side\'s but cannot move, unless it is a Relay', () => {
  const w = field();
  own(w, 3, 3, 0);
  const cut = spawnUnit(w, 0, H(8, 3), 'villager', false);
  const relay = spawnUnit(w, 0, H(8, 5), 'villager', false);
  grantPerk(w, relay, 'relay');
  beginFaction(w, 0);
  assert.equal(w.get(cut, 'Side').side, 0, 'it no longer rebels');
  assert.equal(isStranded(w, unitSnapshot(w, cut)), true);
  assert.equal(moveReach(w, unitSnapshot(w, cut)).size, 0, 'it cannot be moved');
  assert.throws(() => checkMove(w, cut, H(9, 3)), /Stranded/);
  assert.equal(isStranded(w, unitSnapshot(w, relay)), false);
  assert.ok(moveReach(w, unitSnapshot(w, relay)).size > 0, 'the Relay keeps communication');
});

test('a Warden fences the hexes it defends', () => {
  const w = field();
  for (const c of [3, 4, 5]) own(w, c, 3, 0);
  const u = spawnUnit(w, 0, H(4, 3), 'villager', false);
  assert.equal(isFenced(w, H(5, 3), 6), false);
  grantPerk(w, u, 'warden');
  applyCommand(w, { type: 'Move', unit: u, to: H(3, 3) });
  assert.equal(isFenced(w, H(4, 3), 6), true);
});

test('an Immunity perk makes its unit take no damage from that attack', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(4, 3), 'villager', false);
  w.get(mine, 'Attack').value = 0;
  spawnUnit(w, 1, H(5, 3), 'pikeman', false);
  grantPerk(w, mine, 'immunity:slash');
  fight(w);
  assert.ok(unitSnapshot(w, mine));
});

test('Discreet kills cost no regard; a ranked unit\'s death costs more', () => {
  const run = (perk, rank) => {
    const w = field();
    const mine = spawnUnit(w, 0, H(4, 3), 'knight', false);
    const theirs = spawnUnit(w, 1, H(5, 3), 'villager', false);
    if (perk) grantPerk(w, mine, perk);
    if (rank) earn(w, theirs, RANKS[rank].xp);
    fight(w);
    return 100 - regard(w, 1, 0);
  };
  const plain = run(null, 0);
  assert.ok(plain > 0);
  // Each rank costs 20 regard more, and its free point adds to what the unit is worth.
  assert.ok(run(null, 2) >= plain + 20);
  assert.equal(run('discreet', 0), 0);
});

test('a fight earns experience; a rank offers perks, taken by an order', () => {
  const w = field();
  const mine = spawnUnit(w, 0, H(4, 3), 'knight', false);
  hp(w, spawnUnit(w, 1, H(5, 3), 'pikeman', false), 1);
  w.setResource('PerkRng', new Mulberry32(3));
  const events = fight(w);
  const s = serviceOf(w, mine);
  assert.equal(s.battles, 1);
  assert.equal(s.kills, 1);
  assert.equal(s.killsOf.pikeman, 1);
  // A battle (1), under fire and lived (1), and a kill of might 3 (3): 5 XP, a Private, with a free point.
  assert.equal(s.survived, 1);
  assert.equal(s.xp, 5);
  assert.equal(rankOf(w, mine), 1);
  assert.equal(unitSnapshot(w, mine).free, 1);
  assert.ok(events.some((e) => e.type === 'RankedUp' && e.unit === mine));
  const offer = offerOf(w, mine);
  assert.equal(offer.length, 3);
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Upgrade', unit: mine, stat: 'perk', resist: 'nope' } }), (e) => e.code === 'NoOffer');
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Upgrade', unit: mine, stat: 'perk', resist: offer[1] } });
  assert.ok(hasPerk(projection(w, 0), mine, offer[1]), 'the plan has it');
  playRound(w, { 0: [], 1: [] });
  assert.ok(hasPerk(w, mine, offer[1]));
  assert.equal(offerOf(w, mine).length, 0);
});

test('the AI takes the perk it values most', () => {
  const w = field();
  const theirs = spawnUnit(w, 1, H(8, 3), 'villager', false);
  own(w, 8, 3, 1);
  w.get(theirs, 'Service') ?? earn(w, theirs, 0);
  w.get(theirs, 'Service').offers = [['discreet', 'swift', 'occupier']];
  const orders = aiOrders(w, 1);
  assert.deepEqual(orders[0], { type: 'Upgrade', unit: theirs, stat: 'perk', resist: 'swift', side: 1 });
});

/** A game on `seed` with rosters: `mine` for you, empty ones for the rivals. */
function rosterGame(seed, mine = []) {
  return withRosters(skirmish(seed), gameRosters([0], [mine]));
}

/** Your base, the hex it stands on, and a free hex of its province. */
function home(w) {
  const base = w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0);
  const from = at(w, base);
  const spot = territory.provinceOf(w, from).tiles.find((t) => !snapshot(w).some((u) => same(u.hex, t)));
  return { base, from, spot };
}

test('a roster game starts with the motherships alone, holding the price of the first units', () => {
  const plain = skirmish(9);
  const w = rosterGame(9);
  for (let f = 0; f < 3; f++) {
    assert.equal(snapshot(w).filter((u) => u.side === f && !w.has(u.entity, 'Base')).length, 0);
    const coins = (world) => world.get(world.query('Base', 'Side').find((id) => world.get(id, 'Side').side === f), 'Coins').coins;
    const firstUnits = snapshot(plain).filter((u) => u.side === f && !plain.has(u.entity, 'Base')).length;
    assert.equal(coins(w), coins(plain) + 10 * firstUnits);
  }
});

test('on a Konkr island every first unit the map gives, one or several, turns into its price; towers stay', () => {
  const island = KONKR_ISLANDS.find((i) => i.name === 'Reckoning');
  const plain = startWorld(STARTER_SEED, island);
  const w = withRosters(startWorld(STARTER_SEED, island), gameRosters([0], [[]]));
  for (let f = 0; f < 6; f++) {
    const bases = (world) => world.query('Base', 'Side').filter((id) => world.get(id, 'Side').side === f);
    if (!bases(plain).length) continue;
    const coins = (world) => bases(world).reduce((sum, id) => sum + world.get(id, 'Coins').coins, 0);
    const ladder = snapshot(plain).filter((u) => u.side === f && LADDER.includes(u.tier));
    const towers = snapshot(plain).filter((u) => u.side === f && u.tier === 'tower').length;
    assert.equal(coins(w), coins(plain) + ladder.reduce((sum, u) => sum + priceOf(u.tier), 0), `faction ${f}`);
    assert.equal(snapshot(w).filter((u) => u.side === f && LADDER.includes(u.tier)).length, 0);
    assert.equal(snapshot(w).filter((u) => u.side === f && u.tier === 'tower').length, towers);
  }
});

test('with a pool, units are not bought: only its recruits are deployed', () => {
  const w = rosterGame(9);
  const { from, spot } = home(w);
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Buy', from, tier: 'villager', at: spot } }), /NoBuying/);
});

test('every faction starts a battle with a pool of 12 recruits, each with one perk, and no units out', () => {
  const w = withPools(skirmish(9));
  for (let f = 0; f < 3; f++) {
    const pool = reserves(w, f);
    assert.equal(pool.length, POOL_SIZE);
    assert.ok(pool.every((r) => r.perks.length === 1 && isPerk(r.perks[0])));
    assert.equal(new Set(pool.map((r) => r.name)).size, POOL_SIZE, 'each with a name of its own');
    assert.equal(snapshot(w).filter((u) => u.side === f && !w.has(u.entity, 'Base')).length, 0);
  }
  assert.deepEqual(armyPool(9, 0), armyPool(9, 0), 'the same seed, the same pool');
});

test('a recruit of your roster is called in at the price of its stats, once', () => {
  const vet = { ...newRoster(rosterRng(4), 1)[0], tier: 'pikeman', perks: ['swift'] };
  const w = rosterGame(9, [vet]);
  const { from, spot } = home(w);
  assert.equal(reserves(w, 0).length, 1);
  assert.equal(recruitPrice(vet), 20);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Buy', from, tier: 'villager', at: spot, recruit: vet.id } });
  const plan = projection(w, 0);
  const called = plan.query('Recruit').find((id) => plan.get(id, 'Recruit').id === vet.id);
  assert.equal(plan.get(called, 'Unit').tier, 'pikeman');
  assert.ok(hasPerk(plan, called, 'swift'));
  assert.equal(offerOf(plan, called).length, 0, 'a veteran comes as it is');
  assert.equal(reserves(plan, 0).length, 0);
  assert.throws(() => applyCommand(w, { type: 'Order', side: 0, order: { type: 'Buy', from, tier: 'villager', at: spot, recruit: vet.id } }), (e) => ['NoRecruit', 'Occupied'].includes(e.code));
});

test('after a game every unit of yours comes back as it is; the fallen are gone for good', () => {
  const kept = newRoster(rosterRng(4), 2);
  const w = rosterGame(9, kept);
  const { from, spot } = home(w);
  const other = territory.provinceOf(w, from).tiles.find((t) => !same(t, spot) && !snapshot(w).some((u) => same(u.hex, t)));
  const kept3 = [...kept, newRoster(rosterRng(5), 1)[0]];
  w.resource('Roster')[0].push(kept3[2]);
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Buy', from, tier: 'villager', at: spot, recruit: kept3[2].id } });
  applyCommand(w, { type: 'Order', side: 0, order: { type: 'Buy', from, tier: 'villager', at: other, recruit: kept[0].id } });
  playRound(w, { 0: [], 1: [], 2: [] });
  const units = w.query('Recruit', 'Side').filter((id) => w.get(id, 'Side').side === 0);
  const fresh = units.find((id) => w.get(id, 'Recruit').id === kept3[2].id);
  const vet = units.find((id) => w.get(id, 'Recruit').id === kept[0].id);
  if (vet !== undefined) w.despawn(vet);
  earn(w, fresh, 5);
  const { roster, fallen } = debrief(w, 0);
  assert.deepEqual(fallen, vet === undefined ? [] : [kept[0].name]);
  assert.ok(roster.some((r) => r.id === kept[1].id), 'never called in: as it was');
  const back = roster.find((r) => r.id === w.get(fresh, 'Recruit').id);
  assert.equal(back.service.xp, 5, 'a recruit deployed, with its record');
  assert.ok(!('out' in back));
});

test('an AI battle from the pools plays to its end, the AI deploying its recruits', AI_GAME, () => {
  const w = withPools(skirmish(21));
  const result = playOut(w);
  assert.notEqual(result.outcome, 'ongoing');
  for (let f = 0; f < 3; f++) assert.ok(reserves(w, f).length < POOL_SIZE, `faction ${f} deployed recruits`);
});
