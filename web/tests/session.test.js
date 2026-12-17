// The player's actions on a live game: buying, placing, moving, undo and the rival turn.
// These run the same code as the page, without the page.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  newSession as startSession,
  buyTier,
  placeAt,
  act,
  click,
  hoverAt,
  endTurn,
  undoLast,
  aiStep,
  startReplay,
  clearSelection,
  playerTurn,
  held,
  heldTargets,
  heldPreview,
  floating,
  selectionMarks,
  sight,
} from '../js/game/session.js';
import { placementSpots, reachTargets } from '../js/game/targets.js';
import { snapshot, checkMove, defendersOf, spawnUnit } from '../js/sim/rules.js';
import * as territory from '../js/sim/territory.js';
import { treasuryOf } from '../js/sim/treasury.js';

// These tests play the unit mechanics with units bought, as the tutorial does: no pools (sim/roster.js).
const newSession = (seed, island = null, players = 1, mine = null) => startSession(seed, island, players, mine, { pools: false });

const coinsOf = (s) => treasuryOf(s.world, territory.provinces(s.world, 0)[0]);

test('a new game starts on the player turn with the record empty', () => {
  const s = newSession(1);
  assert.equal(playerTurn(s), true);
  assert.equal(s.history.length, 0);
  assert.equal(s.outcome, 'ongoing');
});

test('pressing a buy key holds the unit until it is placed on a ringed tile', () => {
  const s = newSession(1);
  const before = coinsOf(s);
  buyTier(s, 'villager');
  assert.equal(s.placing, 'villager', 'the unit is held');
  assert.equal(coinsOf(s), before, 'no coins are spent while it is held');
  const spot = placementSpots(s.world, 'villager')[0];
  placeAt(s, spot);
  assert.equal(s.placing, null);
  assert.equal(coinsOf(s), before - 10);
  assert.equal(s.history.length, 1);
  assert.ok(snapshot(s.world).some((u) => u.side === 0 && u.tier === 'villager' && u.hex.q === spot.q && u.hex.r === spot.r));
});

test('clicking a hex a bought unit cannot go to lets it go, like a picked-up unit, and buys nothing', () => {
  const s = newSession(1);
  const before = coinsOf(s);
  buyTier(s, 'villager');
  const spots = placementSpots(s.world, 'villager');
  const busy = snapshot(s.world).map((u) => u.hex);
  const lands = s.world.query('HexPos', 'TileTerrain');
  const water = lands
    .map((id) => s.world.get(id, 'HexPos').hex)
    .find((h) => !spots.some((x) => x.q === h.q && x.r === h.r) && !busy.some((b) => b.q === h.q && b.r === h.r));
  click(s, water);
  assert.equal(s.placing, null);
  assert.equal(s.selected, null);
  assert.equal(s.history.length, 0);
  assert.equal(coinsOf(s), before);
});

test('a bought unit and a picked-up unit are held the same way: rings on their targets, floating under the pointer', () => {
  const s = newSession(1);
  buyTier(s, 'villager');
  const h1 = held(s);
  assert.deepEqual([h1.unit, h1.tier, h1.from], [null, 'villager', null]);
  assert.deepEqual(heldTargets(s), placementSpots(s.world, 'villager'));
  assert.deepEqual(selectionMarks(s).rings, placementSpots(s.world, 'villager'));
  s.hover = heldTargets(s)[0];
  assert.deepEqual(floating(s), h1);
  assert.equal(heldPreview(s), null, 'it floats, not snapped to the hex');

  clearSelection(s);
  const mine = snapshot(s.world).find((u) => u.side === 0 && u.tier !== 'base');
  click(s, mine.hex);
  assert.equal(held(s).unit, mine.entity);
  assert.deepEqual(heldTargets(s), reachTargets(s.world, mine.entity));
  // It floats wherever the pointer is, on its targets or off them.
  s.hover = heldTargets(s)[0];
  assert.deepEqual(floating(s), { unit: mine.entity, tier: mine.tier, from: mine.hex });
  s.hover = { q: 999, r: 999 };
  assert.deepEqual(floating(s), { unit: mine.entity, tier: mine.tier, from: mine.hex });
});

test('clicking another of your units while holding one picks that one up instead', () => {
  const s = newSession(1);
  buyTier(s, 'villager');
  // A unit on a hex the bought one can't go to (where it could, the click places it, merging).
  const spots = heldTargets(s);
  const mine = snapshot(s.world).find((u) => u.side === 0 && !spots.some((h) => h.q === u.hex.q && h.r === u.hex.r));
  assert.ok(mine);
  click(s, mine.hex);
  assert.equal(s.placing, null);
  assert.equal(s.history.length, 0);
  assert.equal(s.selected, mine.entity);
});

test('a buy the player cannot afford is refused in the message line', () => {
  const s = newSession(1);
  buyTier(s, 'hero');
  assert.equal(s.placing, null);
  assert.match(s.message, /Not enough minerals/);
});

test('undo takes back the last action and rebuilds the game without it', () => {
  const s = newSession(2);
  const before = coinsOf(s);
  buyTier(s, 'villager');
  placeAt(s, placementSpots(s.world, 'villager')[0]);
  assert.equal(coinsOf(s), before - 10);
  undoLast(s);
  assert.equal(s.history.length, 0);
  assert.equal(coinsOf(s), before);
  assert.match(s.message, /^Undone:/);
});

test('undo with nothing to undo says so', () => {
  const s = newSession(1);
  undoLast(s);
  assert.equal(s.message, 'Nothing to undo.');
});

test('clicking a unit then a reachable tile moves it and clears the selection', () => {
  const s = newSession(1);
  const mine = snapshot(s.world).find((u) => u.side === 0 && u.tier !== 'base');
  click(s, mine.hex);
  assert.equal(s.selected, mine.entity);
  const target = reachTargets(s.world, mine.entity)[0];
  assert.ok(target, 'the unit can reach something');
  click(s, target);
  assert.equal(s.selected, null);
  // The move is an order: it waits until every side has ended its turn (sim/orders.js).
  assert.equal(s.history.at(-1).cmd.type, 'Order');
  assert.equal(s.history.at(-1).cmd.order.type, 'Move');
  // The player's plan shows it moved; the game does not move it yet.
  assert.ok(snapshot(s.world).some((u) => u.entity === mine.entity && u.hex.q === target.q && u.hex.r === target.r));
  assert.ok(snapshot(s.game).some((u) => u.entity === mine.entity && u.hex.q === mine.hex.q && u.hex.r === mine.hex.r));
});

test('clearing the selection also drops a held unit', () => {
  const s = newSession(1);
  buyTier(s, 'villager');
  clearSelection(s);
  assert.equal(s.placing, null);
});

test('ending the turn makes you ready; the rivals plan, every order plays out, and the next round begins', () => {
  const s = newSession(3);
  endTurn(s);
  assert.equal(playerTurn(s), false);
  for (let i = 0; i < 2000 && s.game.resource('Turn').round === 1; i++) aiStep(s);
  assert.equal(s.game.resource('Turn').round, 2);
  assert.equal(s.game.resource('Turn').phase, 'plan');
  assert.ok(s.history.some((r) => r.cmd.type === 'Step'), 'the orders played out in steps');
  assert.equal(playerTurn(s), true);
});

test('the last round can be replayed, step by step', () => {
  const s = newSession(4);
  endTurn(s);
  for (let i = 0; i < 2000 && s.game.resource('Turn').round === 1; i++) aiStep(s);
  startReplay(s);
  assert.notEqual(s.replay, null, 'a replay starts once a round has played out');
  for (let i = 0; i < 5000 && s.replay; i++) aiStep(s);
  assert.equal(s.replay, null);
  assert.equal(s.message, 'Replay finished.');
});

test('a refused command reports why, and records nothing', () => {
  const s = newSession(1);
  const ok = act(s, { type: 'Move', unit: 999999, to: { q: 0, r: 0 } });
  assert.equal(ok, false);
  assert.match(s.message, /Can't do that: that unit is gone/);
  assert.equal(s.history.length, 0);
});

test('a bought unit can be placed on a hex next to your province, and the plan shows the province grown', () => {
  const s = newSession(1);
  const province = territory.provinces(s.world, 0)[0];
  const spots = placementSpots(s.world, 'villager');
  const outside = spots.find((h) => territory.ownerAt(s.world, h) === null);
  assert.ok(outside, 'a neutral hex next to the province is ringed');
  buyTier(s, 'villager');
  placeAt(s, outside);
  assert.equal(s.history.length, 1);
  assert.equal(territory.ownerAt(s.world, outside), 0, 'the plan shows the hex yours');
  const u = snapshot(s.world).find((x) => x.hex.q === outside.q && x.hex.r === outside.r);
  assert.equal(u.tier, 'villager');
  assert.equal(u.acted, true, 'it has used its action');
  assert.ok(province.tiles.length < territory.provinces(s.world, 0)[0].tiles.length, 'the province grew');
});

test('hovering a neutral hex selects your weakest unit that can take it, and leaving lets it go', () => {
  const s = newSession(1);
  const units = snapshot(s.world).filter((u) => u.side === 0 && u.attack > 0);
  // A neutral hex one of your units can take.
  const target = units
    .flatMap((u) => reachTargets(s.world, u.entity))
    .find((h) => territory.ownerAt(s.world, h) === null);
  assert.ok(target);
  hoverAt(s, target);
  const takers = units.filter((u) => reachTargets(s.world, u.entity).some((t) => t.q === target.q && t.r === target.r));
  const weakest = Math.min(...takers.map((u) => u.attack));
  const picked = snapshot(s.world).find((u) => u.entity === s.selected);
  assert.equal(picked.attack, weakest);
  assert.equal(s.autoSelected, true);
  // Off to one of your own tiles: the hover selection is let go.
  hoverAt(s, s.world.get(s.world.query('Base', 'Side').find((id) => s.world.get(id, 'Side').side === 0), 'HexPos').hex);
  assert.equal(s.selected, null);
  // A unit you clicked stays selected whatever you hover.
  click(s, takers[0].hex);
  hoverAt(s, target);
  assert.equal(s.selected, takers[0].entity);
  assert.equal(s.autoSelected, false);
});

test('hovering a rival hex selects your weakest unit that can go there', async () => {
  const { lessonIsland, LESSONS } = await import('../js/game/tutorial.js');
  // The attack lesson: your villager (1) and pikeman (2) beside red hexes of defence 1.
  const s = newSession(1, lessonIsland(LESSONS.findIndex((l) => l.id === 'attack')));
  const red = s.world
    .query('HexPos', 'Owner')
    .filter((id) => s.world.get(id, 'Owner').owner === 1)
    .map((id) => s.world.get(id, 'HexPos').hex)
    .find((h) => snapshot(s.world).filter((u) => u.side === 0 && u.attack > 0).every((u) => reachTargets(s.world, u.entity).some((t) => t.q === h.q && t.r === h.r)));
  assert.ok(red, 'a red hex both units reach');
  hoverAt(s, red);
  const picked = snapshot(s.world).find((u) => u.entity === s.selected);
  assert.equal(picked.tier, 'villager', 'any unit may enter any hex: the weakest goes');
  assert.equal(s.autoSelected, true);
});

test('hovering any hex selects the weakest unit that can go there, but not a hex with your own unit', async () => {
  const { lessonIsland, LESSONS } = await import('../js/game/tutorial.js');
  // The attack lesson: your villager and pikeman, your base, red beside you.
  const s = newSession(1, lessonIsland(LESSONS.findIndex((l) => l.id === 'attack')));
  const mine = snapshot(s.world).filter((u) => u.side === 0 && u.canMove.length > 0);
  const busy = snapshot(s.world).map((u) => u.hex);
  // An empty hex of your own province: both units can move there, the villager is weaker.
  const home = territory
    .provinces(s.world, 0)[0]
    .tiles.find((h) => !busy.some((b) => b.q === h.q && b.r === h.r));
  hoverAt(s, home);
  assert.equal(snapshot(s.world).find((u) => u.entity === s.selected).tier, 'villager');
  // A hex with your own unit: nothing is picked, so a click there selects that unit.
  hoverAt(s, mine[0].hex);
  assert.equal(s.selected, null);
});

test('the weakest unit is found for whichever side is playing', async () => {
  const { lessonWorld, LESSONS } = await import('../js/game/tutorial.js');
  const { weakestTaker } = await import('../js/game/targets.js');
  const { applyCommand } = await import('../js/sim/world.js');
  const world = lessonWorld(LESSONS.find((l) => l.id === 'tower'));
  applyCommand(world, { type: 'EndTurn' });
  // Red's turn: its pikeman can take your border hex beside it.
  const pikeman = snapshot(world).find((u) => u.side === 1 && u.tier === 'pikeman');
  const target = reachTargets(world, pikeman.entity).find((h) => territory.ownerAt(world, h) === 0);
  assert.ok(target);
  assert.equal(weakestTaker(world, target, 1), pikeman.entity);
  assert.equal(weakestTaker(world, target), pikeman.entity, 'the side playing is the default');
});

test('the upgrade panel offers stats for a clicked unit, and a button buys one', async () => {
  const { upgradeHtml } = await import('../js/game/upgrade.js');
  const { upgradeStat } = await import('../js/game/session.js');
  const s = newSession(1);
  const mine = snapshot(s.world).find((u) => u.side === 0 && u.canMove.length > 0);
  assert.ok(mine, 'the player starts with a unit that can move');
  assert.equal(upgradeHtml(s), '', 'nothing selected: no panel');
  s.selected = mine.entity;
  const html = upgradeHtml(s);
  for (const p of ['melee', 'ranged', 'range', 'armor', 'hp', 'move', 'vision']) assert.match(html, new RegExp(`data-stat="raise" data-resist="${p}"`));
  assert.match(html, /data-stat="point"/);
  assert.match(html, /data-stat="resist" data-resist="zombie"/);
  const province = territory.provinceOf(s.world, mine.hex);
  const before = treasuryOf(s.world, province);
  upgradeStat(s, 'point');
  if (before >= 10) {
    assert.equal(snapshot(s.world).find((u) => u.entity === mine.entity).free, 1, s.message);
    assert.equal(treasuryOf(s.world, province), before - 10);
    assert.equal(s.selected, mine.entity, 'the unit stays selected');
    upgradeStat(s, 'raise', 'armor');
    assert.equal(snapshot(s.world).find((u) => u.entity === mine.entity).defense, mine.defense + 1, s.message);
  } else {
    assert.match(s.message, /needs 10 minerals/);
  }
});

const world_has_base = (s, u) => s.world.has(u.entity, 'Base');
const unitOn = (s, h) => snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r);

test("the log keeps a rival's income and failed orders to itself", async () => {
  const { log } = await import('../js/game/text.js');
  const s = newSession(1);
  const events = s.game.resource('EventLog');
  events.push({ type: 'Income', faction: 0, coins: 7 }, { type: 'Income', faction: 1, coins: 9 });
  events.push({ type: 'OrderSkipped', side: 1, order: {} }, { type: 'OrderSkipped', side: 0, order: {} });
  const text = log(s.game, () => true, [0]);
  assert.match(text, /collects 7/);
  assert.doesNotMatch(text, /collects 9/);
  assert.equal(text.split('\n').filter((l) => /no longer be carried out/.test(l)).length, 1, 'only your own failed order');
  assert.match(log(s.game), /collects 9/, 'with no one watching (a finished game), everything shows');
});

test('a move planned into the fog is allowed, and the hex stays fogged until the unit arrives', async () => {
  const { emojiHexes } = await import('../js/ascii/view.js');
  const { key } = await import('../js/core/hex.js');
  const s = newSession(1);
  const unit = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
  const to = reachTargets(s.world, unit.entity).find((h) => territory.ownerAt(s.world, h) !== s.me);
  assert.ok(to, 'a hex beyond the province');
  // Fog it: take it out of what the player saw at the last damage phase.
  const sights = s.game.resource('Sight');
  sights[s.me] = sights[s.me].filter((k) => k !== key(to));
  assert.ok(!sight(s).has(key(to)), 'the hex is in the fog');
  assert.ok(act(s, { type: 'Move', unit: unit.entity, to }), 'moving into the fog is allowed while planning');
  assert.ok(!sight(s).has(key(to)), 'planning the move gives no sight of the hex');
  const cell = emojiHexes(s).cells.find((c) => c.h.q === to.q && c.h.r === to.r);
  assert.equal(cell.fog, true);
  assert.equal(cell.attack, unit.attack, 'your planned unit is still drawn there');
});

test('a unit with move 0 cannot be dragged, on the battle map or the sample', async () => {
  const { draggable } = await import('../js/game/session.js');
  const { sampleSession } = await import('../js/game/sample.js');
  const { moveSampleUnit } = await import('../js/sim/sample.js');
  const s = newSession(1);
  const base = snapshot(s.world).find((u) => u.side === s.me && s.world.has(u.entity, 'Base'));
  const ship = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0);
  assert.equal(draggable(s, base.hex), false, 'the mothership stays put');
  assert.equal(draggable(s, ship.hex), true);
  const sample = sampleSession();
  const tower = snapshot(sample.world).find((u) => u.canMove.length === 0 && u.side < 6);
  assert.ok(tower);
  const free = [...sample.world.resource('TileIndex').values()].map((t) => sample.world.get(t, 'HexPos').hex).find((h) => territory.isLand(sample.world, h) && !snapshot(sample.world).some((u) => u.hex.q === h.q && u.hex.r === h.r));
  assert.equal(moveSampleUnit(sample.world, tower.entity, free), false, 'the sample will not move it either');
});

test('a hidden hex (in shadow, out of sight) shows only its terrain: not who holds it', async () => {
  const { emojiHexes } = await import('../js/ascii/view.js');
  const { panel } = await import('../js/game/text.js');
  const s = newSession(1);
  const rival = s.world
    .query('HexPos', 'Owner')
    .map((id) => ({ h: s.world.get(id, 'HexPos').hex, owner: s.world.get(id, 'Owner').owner }))
    .find(({ owner }) => owner !== null && owner !== s.me);
  assert.ok(rival, 'a rival hex');
  // Hide it: take it out of what the player saw at the last damage phase.
  const sights = s.game.resource('Sight');
  sights[s.me] = sights[s.me].filter((k) => k !== `${rival.h.q},${rival.h.r}`);
  const seen = sight(s);
  assert.ok(!seen.has(`${rival.h.q},${rival.h.r}`));
  const cell = emojiHexes(s).cells.find((c) => c.h.q === rival.h.q && c.h.r === rival.h.r);
  assert.equal(cell.fog, true);
  assert.equal(cell.owner, null, 'its owner is not drawn');
  s.hover = rival.h;
  const text = panel(s, seen);
  assert.match(text, /hidden from you/);
  assert.doesNotMatch(text.split('\n')[0], /faction/);
});

test('while planning, a unit is drawn where it is, and a placeholder where its order sends it', async () => {
  const { emojiHexes } = await import('../js/ascii/view.js');
  const s = newSession(1);
  const unit = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
  const to = reachTargets(s.world, unit.entity).find((h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r));
  assert.ok(act(s, { type: 'Move', unit: unit.entity, to }));
  const cellAt = (h) => emojiHexes(s).cells.find((c) => c.h.q === h.q && c.h.r === h.r);
  assert.equal(cellAt(unit.hex).attack, unit.attack, 'the unit still shows where it stands');
  assert.ok(!cellAt(unit.hex).lifted);
  assert.equal(cellAt(to).lifted, true, 'a placeholder where it will go');
  assert.equal(cellAt(to).planned, true);
});

test('right-clicking a planned move takes that order back, not the last one', async () => {
  const { undoAt } = await import('../js/game/session.js');
  const s = newSession(1);
  const [a, b] = snapshot(s.world).filter((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
  const free = (h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r);
  const toA = reachTargets(s.world, a.entity).find(free);
  assert.ok(act(s, { type: 'Move', unit: a.entity, to: toA }));
  const toB = reachTargets(s.world, b.entity).find((h) => free(h) && !(h.q === a.hex.q && h.r === a.hex.r));
  assert.ok(act(s, { type: 'Move', unit: b.entity, to: toB }));
  undoAt(s, toA);
  const orders = s.game.resource('Orders')[s.me];
  assert.deepEqual(orders.map((o) => o.unit), [b.entity], "a's move is gone, b's kept");
  assert.match(s.message, /^Undone/);
});

test('taking back a buy takes back the orders for the unit it bought, and a later buy keeps its orders', async () => {
  const { undoAt } = await import('../js/game/session.js');
  const s = newSession(1);
  const spots = placementSpots(s.world, 'villager').filter((h) => territory.ownerAt(s.world, h) === s.me && !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r));
  assert.ok(spots.length >= 2);
  const [one, two] = spots;
  buyTier(s, 'villager');
  placeAt(s, one);
  const first = snapshot(s.world).find((u) => u.hex.q === one.q && u.hex.r === one.r).entity;
  const away = reachTargets(s.world, first).find((h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r) && !(h.q === two.q && h.r === two.r));
  assert.ok(act(s, { type: 'Move', unit: first, to: away }));
  assert.equal(s.game.resource('Orders')[s.me].length, 2);
  undoAt(s, one);
  assert.equal(s.game.resource('Orders')[s.me].length, 0, 'the buy and the move of the unit it bought are gone');
  assert.match(s.message, /1 later order no longer possible/);
});

test('taking back an earlier buy keeps a later buy, and the orders for the unit it bought follow it', async () => {
  const { undoAt } = await import('../js/game/session.js');
  const s = newSession(1);
  const free = (h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r);
  const spots = placementSpots(s.world, 'villager').filter((h) => territory.ownerAt(s.world, h) === s.me && free(h));
  const [one, two] = spots;
  buyTier(s, 'villager');
  placeAt(s, one);
  buyTier(s, 'villager');
  placeAt(s, two);
  if (s.game.resource('Orders')[s.me].length < 2) return; // not enough minerals on this map for two
  const second = snapshot(s.world).find((u) => u.hex.q === two.q && u.hex.r === two.r).entity;
  // A move within its own land, which the plan shows at once (a conquest waits for the round).
  const away = reachTargets(s.world, second).find((h) => free(h) && territory.ownerAt(s.world, h) === s.me);
  if (!away) return;
  assert.ok(act(s, { type: 'Move', unit: second, to: away }));
  undoAt(s, one);
  const orders = s.game.resource('Orders')[s.me];
  assert.deepEqual(orders.map((o) => o.type), ['Buy', 'Move'], 'the later buy and its move are kept');
  assert.ok(snapshot(s.world).some((u) => u.side === s.me && u.hex.q === away.q && u.hex.r === away.r), 'its unit still goes where it was sent');
});

test('skip plays everything out until the player\'s turn within a second', async () => {
  const { skip, stepsLeft, skipDone, SKIP_MS } = await import('../js/game/session.js');
  const s = newSession(1);
  // Let the rivals plan, then end the turn: the round is to play out.
  while (!playerTurn(s)) aiStep(s);
  endTurn(s);
  const n = stepsLeft(s);
  assert.ok(n > 4, `the rivals plan and the round has steps left: ${n} ${JSON.stringify(s.game.resource('Turn'))}`);
  skip(s);
  assert.ok(Math.abs(s.fast.stepMs * n - SKIP_MS) < 1e-6, 'its steps share the second');
  let steps = 0;
  while (!skipDone(s) && steps < 1000) {
    aiStep(s);
    steps++;
  }
  assert.equal(steps, n, 'it takes exactly the steps counted');
  assert.ok(playerTurn(s), "then it is the player's turn");
});

test('a battle starts with no units out: the number keys deploy the recruits of your pool', async () => {
  const { reserves } = await import('../js/sim/roster.js');
  const { buyTier, callRecruit } = await import('../js/game/session.js');
  const s = startSession(9);
  assert.equal(snapshot(s.world).filter((u) => u.side === s.me && !s.world.has(u.entity, 'Base')).length, 0);
  assert.equal(reserves(s.world, s.me).length, 12);
  buyTier(s, 'villager');
  assert.equal(held(s), null, 'a plain unit is not bought');
  assert.match(s.message, /deploy one of your pool/);
  const r = reserves(s.world, s.me)[0];
  callRecruit(s, r.id);
  const spot = placementSpots(s.world, r.tier, s.me, r.id).find((h) => territory.ownerAt(s.world, h) === s.me);
  click(s, spot);
  assert.equal(reserves(s.world, s.me).length, 11, 'deployed');
  assert.ok(snapshot(s.world).some((u) => u.side === s.me && u.hex.q === spot.q && u.hex.r === spot.r));
});
