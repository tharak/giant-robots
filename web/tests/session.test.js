// The player's actions on a live game: deploying, moving, undo and the rivals' orders.
// These run the same code as the page, without the page.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  newSession as startSession,
  callRecruit,
  act,
  click,
  hoverAt,
  endTurn,
  undoLast,
  undoAt,
  aiStep,
  startReplay,
  clearSelection,
  playerTurn,
  held,
  heldTargets,
  heldPreview,
  floating,
  selectionMarks,
  covered,
} from '../js/game/session.js';
import { placementSpots, reachTargets } from '../js/game/targets.js';
import { snapshot, unitMight } from '../js/sim/rules.js';
import { skirmish } from '../js/sim/scenario.js';
import { reserves } from '../js/sim/roster.js';
import { robotPrice } from '../js/sim/robots.js';
import * as territory from '../js/sim/territory.js';
import { treasuryOf } from '../js/sim/treasury.js';
import { neighbors } from '../js/core/hex.js';
import { putRobot, pool, steadySpec } from './robots.js';

/** A game on the random map of `seed`, your pool of four plain robots (p0 to p3) and two more of yours out beside your mothership. */
function build(seed) {
  const w = skirmish(seed);
  pool(w, 0, 4);
  const base = w.get(w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0), 'HexPos').hex;
  for (const h of neighbors(base).filter((n) => territory.isLand(w, n) && territory.ownerAt(w, n) === 0).slice(0, 2)) putRobot(w, 0, h);
  return w;
}
const newSession = (seed) => startSession(seed, { build: () => build(seed) });
const PRICE = robotPrice(steadySpec());
const spotsOf = (s, id = 'p0') => placementSpots(s.world, s.me, id);

const coinsOf = (s) => treasuryOf(s.world, territory.provinces(s.world, 0)[0]);

test('a new game starts on the player turn with the record empty', () => {
  const s = newSession(1);
  assert.equal(playerTurn(s), true);
  assert.equal(s.history.length, 0);
  assert.equal(s.outcome, 'ongoing');
});

test('calling a recruit holds it until it is placed on a ringed tile', () => {
  const s = newSession(1);
  const before = coinsOf(s);
  callRecruit(s, 'p0');
  assert.equal(s.recruit, 'p0', 'the robot is held');
  assert.equal(coinsOf(s), before, 'no coins are spent while it is held');
  const spot = spotsOf(s)[0];
  click(s, spot);
  assert.equal(s.recruit, null);
  assert.equal(coinsOf(s), before - PRICE);
  assert.equal(s.history.length, 1);
  assert.ok(snapshot(s.world).some((u) => u.side === 0 && u.tier === 'robot' && u.hex.q === spot.q && u.hex.r === spot.r));
});

test('clicking a hex a recruit cannot go to lets it go, like a picked-up unit, and deploys nothing', () => {
  const s = newSession(1);
  const before = coinsOf(s);
  callRecruit(s, 'p0');
  const spots = spotsOf(s);
  const busy = snapshot(s.world).map((u) => u.hex);
  const lands = s.world.query('HexPos', 'TileTerrain');
  const water = lands
    .map((id) => s.world.get(id, 'HexPos').hex)
    .find((h) => !spots.some((x) => x.q === h.q && x.r === h.r) && !busy.some((b) => b.q === h.q && b.r === h.r));
  click(s, water);
  assert.equal(s.recruit, null);
  assert.equal(s.selected, null);
  assert.equal(s.history.length, 0);
  assert.equal(coinsOf(s), before);
});

test('a recruit and a picked-up unit are held the same way: rings on their targets, floating under the pointer', () => {
  const s = newSession(1);
  callRecruit(s, 'p0');
  const h1 = held(s);
  assert.deepEqual([h1.unit, h1.recruit, h1.from], [null, 'p0', null]);
  assert.deepEqual(heldTargets(s), spotsOf(s));
  assert.deepEqual(selectionMarks(s).rings, spotsOf(s));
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
  callRecruit(s, 'p0');
  // A unit on a hex the recruit can't go to.
  const spots = heldTargets(s);
  const mine = snapshot(s.world).find((u) => u.side === 0 && !spots.some((h) => h.q === u.hex.q && h.r === u.hex.r));
  assert.ok(mine);
  click(s, mine.hex);
  assert.equal(s.recruit, null);
  assert.equal(s.history.length, 0);
  assert.equal(s.selected, mine.entity);
});

test('a robot the player cannot afford is refused in the message line', () => {
  const s = newSession(1);
  for (const id of s.world.query('Coins', 'Side')) if (s.world.get(id, 'Side').side === 0) s.world.get(id, 'Coins').coins = 1;
  callRecruit(s, 'p0');
  assert.equal(s.recruit, null);
  assert.match(s.message, /Not enough minerals/);
});

test('undo takes back the last action and rebuilds the game without it', () => {
  const s = newSession(2);
  const before = coinsOf(s);
  callRecruit(s, 'p0');
  click(s, spotsOf(s)[0]);
  assert.equal(coinsOf(s), before - PRICE);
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
  callRecruit(s, 'p0');
  clearSelection(s);
  assert.equal(s.recruit, null);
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

test('a robot can be deployed on a hex next to your province, and the plan shows the province grown', () => {
  const s = newSession(1);
  const province = territory.provinces(s.world, 0)[0];
  const spots = spotsOf(s);
  const outside = spots.find((h) => territory.ownerAt(s.world, h) === null);
  assert.ok(outside, 'a neutral hex next to the province is ringed');
  callRecruit(s, 'p0');
  click(s, outside);
  assert.equal(s.history.length, 1);
  assert.equal(territory.ownerAt(s.world, outside), 0, 'the plan shows the hex yours');
  const u = snapshot(s.world).find((x) => x.hex.q === outside.q && x.hex.r === outside.r);
  assert.equal(u.name, steadySpec().called);
  assert.equal(u.acted, true, 'it has used its action');
  assert.ok(province.tiles.length < territory.provinces(s.world, 0)[0].tiles.length, 'the province grew');
});

test('hovering a neutral hex selects your weakest unit that can take it, and leaving lets it go', () => {
  const s = newSession(1);
  const units = snapshot(s.world).filter((u) => u.side === 0 && u.armed && u.canMove.length > 0).map((u) => ({ ...u, ...unitMight(s.world, u.entity) }));
  // A neutral hex one of your units can take.
  const target = units
    .flatMap((u) => reachTargets(s.world, u.entity))
    .find((h) => territory.ownerAt(s.world, h) === null);
  assert.ok(target);
  hoverAt(s, target);
  const takers = units.filter((u) => reachTargets(s.world, u.entity).some((t) => t.q === target.q && t.r === target.r));
  const weakest = Math.min(...takers.map((u) => u.power));
  assert.equal(unitMight(s.world, s.selected).power, weakest);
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

/** A session with a level 1 and a level 8 robot of yours out, both with 2 moves, and a rival's hex beside your land. */
function mixed() {
  const make = () => {
    const w = build(1);
    const [weak, strong] = snapshot(w).filter((u) => u.side === 0 && u.canMove.length > 0);
    w.get(strong.entity, 'Robot').spec.pilot.level = 8;
    const edge = territory.provinces(w, 0)[0].tiles.flatMap((h) => neighbors(h)).find((h) => territory.isLand(w, h) && territory.ownerAt(w, h) === null);
    territory.setOwner(w, edge, 1);
    return { w, weak: weak.entity, strong: strong.entity, edge };
  };
  const { weak, strong, edge } = make();
  return { s: startSession(1, { build: () => make().w }), weak, strong, edge };
}

test('hovering any hex, a rival\'s too, selects the weakest unit that can go there, but not a hex with your own unit', () => {
  const { s, weak, strong, edge } = mixed();
  const might = (id) => unitMight(s.world, id).power;
  const weakest = might(weak) <= might(strong) ? weak : strong;
  hoverAt(s, edge);
  assert.equal(might(s.selected), might(weakest), 'a rival hex');
  assert.equal(s.autoSelected, true);
  const busy = snapshot(s.world).map((u) => u.hex);
  hoverAt(s, territory.provinces(s.world, 0)[0].tiles.find((h) => !busy.some((b) => b.q === h.q && b.r === h.r)));
  assert.equal(might(s.selected), might(weakest), 'a hex of your own');
  // A hex with your own unit: nothing is picked, so a click there selects that unit.
  hoverAt(s, s.world.get(weak, 'HexPos').hex);
  assert.equal(s.selected, null);
});

test("the log keeps a rival's income, failed orders and hidden robots' moves to itself, and says who you noticed", async () => {
  const { logHtml } = await import('../js/game/text.js');
  const s = newSession(1);
  const events = s.game.resource('EventLog');
  events.push({ type: 'Income', faction: 0, coins: 7 }, { type: 'Income', faction: 1, coins: 9 });
  events.push({ type: 'OrderSkipped', side: 1, order: {} }, { type: 'OrderSkipped', side: 0, order: {} });
  events.push({ type: 'Moved', side: 1, to: { q: 5, r: 5 }, hidden: true }, { type: 'Moved', side: 1, to: { q: 6, r: 6 }, hidden: false });
  events.push({ type: 'Noticed', side: 0, name: 'A', what: 'B', hex: { q: 1, r: 2 } }, { type: 'Sensed', side: 1, name: 'C', hex: { q: 3, r: 4 } });
  const plain = (html) => html.replace(/<[^>]*>/g, '');
  const text = plain(logHtml(s.game, [0]));
  assert.match(text, /collects 7/);
  assert.doesNotMatch(text, /collects 9/);
  assert.equal(text.split('\n').filter((l) => /no longer be carried out/.test(l)).length, 1, 'only your own failed order');
  assert.doesNotMatch(text, /5,5/, 'a hidden robot walks unseen');
  assert.match(text, /6,6/);
  assert.match(text, /A sees B, which was hiding at 1,2/);
  assert.doesNotMatch(text, /3,4/, "the rival's own notice");
  assert.match(plain(logHtml(s.game)), /collects 9/, 'with no one watching (a finished game), everything shows');
});

test('an enemy that hides is not drawn, until one of yours notices it; the map is covered while the screen is handed over', async () => {
  const { emojiHexes } = await import('../js/ascii/view.js');
  const at = { hex: null };
  const make = () => {
    const w = build(1);
    const base = w.get(w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 1), 'HexPos').hex;
    at.hex = neighbors(base).find((n) => territory.isLand(w, n) && !snapshot(w).some((u) => u.hex.q === n.q && u.hex.r === n.r));
    w.get(putRobot(w, 1, at.hex), 'Robot').hidden = true;
    return w;
  };
  const s = startSession(1, { build: make });
  const there = (x) => emojiHexes(x).cells.find((c) => c.h.q === at.hex.q && c.h.r === at.hex.r);
  assert.equal(there(s).entity, undefined, 'hidden');
  assert.equal(there(s).owner, 1, 'its hex shows whose it is');
  const id = snapshot(s.game).find((u) => u.hidden).entity;
  s.game.get(id, 'Robot').seenBy = [0];
  s.world = s.game;
  assert.equal(there(s).entity, id, 'noticed');
  const two = startSession(1, { build: make }, 2);
  assert.equal(covered(two), true);
  assert.ok(emojiHexes(two).cells.every((c) => c.entity === undefined && c.owner === null));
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

test('while planning, a unit is drawn where it is, and a placeholder where its order sends it', async () => {
  const { emojiHexes } = await import('../js/ascii/view.js');
  const s = newSession(1);
  const unit = snapshot(s.world).find((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
  const to = reachTargets(s.world, unit.entity).find((h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r));
  assert.ok(act(s, { type: 'Move', unit: unit.entity, to }));
  const cellAt = (h) => emojiHexes(s).cells.find((c) => c.h.q === h.q && c.h.r === h.r);
  assert.equal(cellAt(unit.hex).entity, unit.entity, 'the unit still shows where it stands');
  assert.ok(!cellAt(unit.hex).lifted);
  assert.equal(cellAt(to).lifted, true, 'a placeholder where it will go');
  assert.equal(cellAt(to).planned, true);
});

test('right-clicking a planned move takes that order back, not the last one', () => {
  const s = newSession(1);
  const [a, b] = snapshot(s.world).filter((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
  const free = (h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r);
  const toA = reachTargets(s.world, a.entity).find(free);
  assert.ok(act(s, { type: 'Move', unit: a.entity, to: toA }));
  // A hex of the province as it is in the game, not as a's walk grows it in the plan.
  const toB = reachTargets(s.world, b.entity).find((h) => free(h) && !(h.q === a.hex.q && h.r === a.hex.r) && territory.ownerAt(s.game, h) === s.me);
  assert.ok(act(s, { type: 'Move', unit: b.entity, to: toB }));
  undoAt(s, toA);
  const orders = s.game.resource('Orders')[s.me];
  assert.deepEqual(orders.map((o) => o.unit), [b.entity], "a's move is gone, b's kept");
  assert.match(s.message, /^Undone/);
});

test('taking back a deployment takes back the orders for its robot', () => {
  const s = newSession(1);
  const spots = spotsOf(s).filter((h) => territory.ownerAt(s.world, h) === s.me && !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r));
  assert.ok(spots.length >= 2);
  const [one, two] = spots;
  callRecruit(s, 'p0');
  click(s, one);
  const first = snapshot(s.world).find((u) => u.hex.q === one.q && u.hex.r === one.r).entity;
  const away = reachTargets(s.world, first).find((h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r) && !(h.q === two.q && h.r === two.r));
  assert.ok(act(s, { type: 'Move', unit: first, to: away }));
  assert.equal(s.game.resource('Orders')[s.me].length, 2);
  undoAt(s, one);
  assert.equal(s.game.resource('Orders')[s.me].length, 0, 'the deployment and its robot\'s move are gone');
  assert.match(s.message, /1 later order no longer possible/);
});

test('taking back an earlier deployment keeps a later one, and the orders for its robot follow it', () => {
  const s = newSession(1);
  const free = (h) => !snapshot(s.world).some((u) => u.hex.q === h.q && u.hex.r === h.r);
  const spots = spotsOf(s).filter((h) => territory.ownerAt(s.world, h) === s.me && free(h));
  const [one, two] = spots;
  callRecruit(s, 'p0');
  click(s, one);
  callRecruit(s, 'p1');
  click(s, two);
  if (s.game.resource('Orders')[s.me].length < 2) return; // not enough minerals on this map for two
  const second = snapshot(s.world).find((u) => u.hex.q === two.q && u.hex.r === two.r).entity;
  // A move within its own land, which the plan shows at once (a conquest waits for the round).
  const away = reachTargets(s.world, second).find((h) => free(h) && territory.ownerAt(s.world, h) === s.me);
  if (!away) return;
  assert.ok(act(s, { type: 'Move', unit: second, to: away }));
  undoAt(s, one);
  const orders = s.game.resource('Orders')[s.me];
  assert.deepEqual(orders.map((o) => o.type), ['Buy', 'Move'], 'the later deployment and its move are kept');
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

test('a battle starts with no robots out: the number keys deploy the recruits of your pool', () => {
  const s = startSession(9);
  assert.equal(snapshot(s.world).filter((u) => u.side === s.me && !s.world.has(u.entity, 'Base')).length, 0);
  assert.equal(reserves(s.world, s.me).length, 12);
  const r = reserves(s.world, s.me)[0];
  callRecruit(s, r.id);
  const spot = spotsOf(s, r.id).find((h) => territory.ownerAt(s.world, h) === s.me);
  click(s, spot);
  assert.equal(reserves(s.world, s.me).length, 11, 'deployed');
  assert.ok(snapshot(s.world).some((u) => u.side === s.me && u.hex.q === spot.q && u.hex.r === spot.r));
});
