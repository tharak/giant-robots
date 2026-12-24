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
  drop,
  wayOfHeld,
  selectionMarks,
  draggable,
  skip,
  stepsLeft,
  skipDone,
  SKIP_MS,
} from '../js/game/session.js';
import { logHtml } from '../js/game/text.js';
import { emojiHexes } from '../js/ascii/view.js';
import { sampleSession } from '../js/game/sample.js';
import { moveSampleUnit, freeLandHexes } from '../js/sim/sample.js';
import { placementSpots, reachTargets } from '../js/game/targets.js';
import { snapshot } from '../js/sim/rules.js';
import { skirmish } from '../js/sim/scenario.js';
import { board } from '../js/sim/robots.js';
import { reserves, POOL_SIZE } from '../js/sim/roster.js';
import * as territory from '../js/sim/territory.js';
import { treasuryOf } from '../js/sim/treasury.js';
import { neighbors, distance } from '../js/core/hex.js';
import { putRobot, pool, steadySpec } from './robots.js';

/** A game on the random map of `seed`, your pool of four plain robots (p0 to p3) and two more of yours out beside your mothership. */
function build(seed) {
  const w = skirmish(seed);
  pool(w, 0, 4);
  const base = w.get(w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 0), 'HexPos').hex;
  for (const h of neighbors(base).filter((n) => territory.isLand(w, n) && territory.ownerAt(w, n) === 0).slice(0, 2)) putRobot(w, 0, h);
  return w;
}
const made = new Map();
/** A copy of the game of `seed`, which is made once. */
const gameOf = (seed) => (made.get(seed) ?? made.set(seed, build(seed)).get(seed)).clone();
const newSession = (seed) => startSession(seed, { build: () => gameOf(seed) });
const spotsOf = (s, id = 'p0') => placementSpots(s.world, s.me, id);

const coinsOf = (s) => treasuryOf(s.world, territory.provinces(s.world, 0)[0]);

const same = (a, b) => a.q === b.q && a.r === b.r;
/** The unit that stands on `h` in the plan of `s`. */
const on = (s, h) => snapshot(s.world).find((u) => same(u.hex, h));
/** Your robots on the plan of `s`. */
const robots = (s) => snapshot(s.world).filter((u) => u.side === s.me && u.canMove.length > 0 && !s.world.has(u.entity, 'Base'));
/** Your mothership's hex. */
const homeOf = (s) => snapshot(s.world).find((u) => u.side === s.me && s.world.has(u.entity, 'Base')).hex;
/** Free hexes of your own the recruit `id` may be put on. */
const ownSpots = (s, id = 'p0') => spotsOf(s, id).filter((h) => territory.ownerAt(s.world, h) === s.me && !on(s, h));
/** Calls the recruit `id` and clicks `h`. */
function place(s, h, id = 'p0') {
  callRecruit(s, id);
  click(s, h);
  return s;
}
/** The orders you have given. */
const ordersIn = (s) => s.game.resource('Orders')[s.me];
/** A game with a recruit held. */
function holding() {
  const s = newSession(1);
  callRecruit(s, 'p0');
  return s;
}
/** A game with one of your robots picked up. */
function carrying() {
  const s = newSession(1);
  const [mine] = robots(s);
  click(s, mine.hex);
  return { s, mine };
}

test('a new game starts on the player turn', () => {
  assert.equal(playerTurn(newSession(1)), true);
});

test('a new game has nothing on record', () => {
  assert.equal(newSession(1).history.length, 0);
});

test('calling a recruit holds it', () => {
  assert.equal(holding().recruit, 'p0');
});

test('a recruit placed on a ringed tile is on the plan there', () => {
  const s = newSession(1);
  const [spot] = ownSpots(s);
  place(s, spot);
  assert.deepEqual([on(s, spot).side, on(s, spot).tier], [0, 'robot']);
});

test('a recruit placed is no longer held', () => {
  const s = newSession(1);
  assert.equal(place(s, ownSpots(s)[0]).recruit, null);
});

test('a recruit placed is one order on record', () => {
  const s = newSession(1);
  assert.equal(place(s, ownSpots(s)[0]).history.length, 1);
});

test('a recruit costs no coins', () => {
  const s = newSession(1);
  const before = coinsOf(s);
  assert.equal(coinsOf(place(s, ownSpots(s)[0])), before);
});

/** A game in which a held recruit was clicked onto a hex it cannot go to. */
function letGo() {
  const s = holding();
  const spots = spotsOf(s);
  click(s, s.world.query('HexPos', 'TileTerrain').map((id) => s.world.get(id, 'HexPos').hex).find((h) => !spots.some((x) => same(x, h)) && !on(s, h)));
  return s;
}

test('clicking a hex a recruit cannot go to lets it go', () => {
  assert.equal(letGo().recruit, null);
});

test('clicking a hex a recruit cannot go to deploys nothing', () => {
  assert.equal(letGo().history.length, 0);
});

test('a recruit held is told as such', () => {
  const { unit, recruit, from } = held(holding());
  assert.deepEqual([unit, recruit, from], [null, 'p0', null]);
});

test('the hexes a recruit held can go to are ringed', () => {
  const s = holding();
  assert.deepEqual(selectionMarks(s).rings, spotsOf(s));
});

test('a recruit held floats under the pointer', () => {
  const s = holding();
  s.hover = heldTargets(s)[0];
  assert.deepEqual(floating(s), held(s));
});

test('a recruit held does not snap to the hex under the pointer', () => {
  const s = holding();
  s.hover = heldTargets(s)[0];
  assert.equal(heldPreview(s), null);
});

test('clicking your unit picks it up', () => {
  const { s, mine } = carrying();
  assert.equal(held(s).unit, mine.entity);
});

test('a unit picked up can go where its moves take it', () => {
  const { s, mine } = carrying();
  assert.deepEqual(heldTargets(s), reachTargets(s.world, mine.entity));
});

test('a unit picked up floats over the hexes it can go to', () => {
  const { s, mine } = carrying();
  s.hover = heldTargets(s)[0];
  assert.deepEqual(floating(s), { unit: mine.entity, tier: mine.tier, from: mine.hex });
});

test('a unit picked up floats over other hexes too', () => {
  const { s, mine } = carrying();
  s.hover = { q: 999, r: 999 };
  assert.deepEqual(floating(s), { unit: mine.entity, tier: mine.tier, from: mine.hex });
});

/** A game in which one of your units was clicked with a recruit held. */
function switched() {
  const s = holding();
  // A unit on a hex the recruit can't go to.
  const mine = snapshot(s.world).find((u) => u.side === 0 && !heldTargets(s).some((h) => same(h, u.hex)));
  click(s, mine.hex);
  return { s, mine };
}

test('clicking another of your units while holding one picks that one up', () => {
  const { s, mine } = switched();
  assert.equal(s.selected, mine.entity);
});

test('the recruit that was held is let go for the unit clicked', () => {
  assert.equal(switched().s.recruit, null);
});

/** A game with a deployment taken back. */
function undone() {
  const s = newSession(2);
  undoLast(place(s, ownSpots(s)[0]));
  return s;
}

test('undo takes the last action off the record', () => {
  assert.equal(undone().history.length, 0);
});

test('undo rebuilds the game without the action', () => {
  assert.deepEqual(snapshot(undone().world), snapshot(newSession(2).world));
});

test('undo says what it took back', () => {
  assert.match(undone().message, /^Undone:/);
});

test('undo with nothing to undo says so', () => {
  const s = newSession(1);
  undoLast(s);
  assert.equal(s.message, 'Nothing to undo.');
});

/** A game in which one of your robots was clicked, then a hex in its reach. */
function sent() {
  const { s, mine } = carrying();
  const [to] = reachTargets(s.world, mine.entity);
  click(s, to);
  return { s, mine, to };
}

test('clicking a unit then a reachable tile orders it there', () => {
  const { s, mine, to } = sent();
  const { type, unit, to: at } = ordersIn(s)[0];
  assert.deepEqual([type, unit, at], ['Move', mine.entity, to]);
});

test('a unit sent is no longer selected', () => {
  assert.equal(sent().s.selected, null);
});

test('the plan shows a unit where it was sent', () => {
  const { s, mine, to } = sent();
  assert.equal(on(s, to).entity, mine.entity);
});

test('the game does not move a unit until the orders play out', () => {
  const { s, mine } = sent();
  assert.deepEqual(s.game.get(mine.entity, 'HexPos').hex, mine.hex);
});

test('clearing the selection also drops a held unit', () => {
  const s = newSession(1);
  callRecruit(s, 'p0');
  clearSelection(s);
  assert.equal(s.recruit, null);
});

/** Plays the clock until the round after the first. */
function roundPlayed(seed = 3) {
  const s = newSession(seed);
  endTurn(s);
  for (let i = 0; i < 2000 && s.game.resource('Turn').round === 1; i++) aiStep(s);
  return s;
}

test('ending the turn ends your planning', () => {
  const s = newSession(3);
  endTurn(s);
  assert.equal(playerTurn(s), false);
});

test('when the round has played out it is your turn again', () => {
  assert.equal(playerTurn(roundPlayed()), true);
});

test('a round that has played out is followed by the next', () => {
  const { round, phase } = roundPlayed().game.resource('Turn');
  assert.deepEqual([round, phase], [2, 'plan']);
});

test('the last round can be replayed', () => {
  const s = roundPlayed();
  startReplay(s);
  assert.notEqual(s.replay, null);
});

test('a replay ends by itself', () => {
  const s = roundPlayed();
  startReplay(s);
  for (let i = 0; i < 5000 && s.replay; i++) aiStep(s);
  assert.equal(s.message, 'Replay finished.');
});

/** A game after an order for a unit that is not there. */
function refused() {
  const s = newSession(1);
  return { s, ok: act(s, { type: 'Move', unit: 999999, to: { q: 0, r: 0 } }) };
}

test('a refused command says so', () => {
  assert.equal(refused().ok, false);
});

test('a refused command reports why', () => {
  assert.match(refused().s.message, /Can't do that: that unit is gone/);
});

test('a refused command is not on record', () => {
  assert.equal(refused().s.history.length, 0);
});

/** A game in which a recruit was put on a neutral hex next to your province. */
function deployedOutside() {
  const s = newSession(1);
  const { tiles } = territory.provinces(s.world, 0)[0];
  const outside = spotsOf(s).find((h) => territory.ownerAt(s.world, h) === null && tiles.some((t) => distance(t, h) === 1));
  return { s: place(s, outside), outside };
}

test('a robot can be deployed on a hex next to your province', () => {
  const { s, outside } = deployedOutside();
  assert.equal(on(s, outside).name, steadySpec().called);
});

test('the plan shows the hex a robot is deployed on as yours', () => {
  const { s, outside } = deployedOutside();
  assert.equal(territory.ownerAt(s.world, outside), 0);
});

test('a robot deployed outside the province has used its action', () => {
  const { s, outside } = deployedOutside();
  assert.equal(on(s, outside).acted, true);
});

/** A session with a level 1 and a level 8 robot of yours out, both with 2 moves, and a rival's hex beside your land. */
function mixed() {
  const make = () => {
    const w = gameOf(1);
    const [weak, strong] = snapshot(w).filter((u) => u.side === 0 && u.canMove.length > 0);
    board(w, strong.entity, { ...w.get(strong.entity, 'Robot').spec.pilot, level: 8 });
    const beside = territory.provinces(w, 0)[0].tiles.flatMap((h) => neighbors(h)).filter((h) => territory.isLand(w, h) && territory.ownerAt(w, h) === null);
    const [edge] = beside;
    territory.setOwner(w, edge, 1);
    return { w, weak: weak.entity, strong: strong.entity, edge, neutral: beside.find((h) => !same(h, edge)) };
  };
  const { weak, strong, edge, neutral } = make();
  const s = startSession(1, { build: () => make().w });
  return { s, strong, edge, neutral, weakest: weak, own: territory.provinces(s.world, 0)[0].tiles.find((h) => !on(s, h)) };
}

test('hovering a neutral hex selects your weakest unit that can go there', () => {
  const { s, neutral, weakest } = mixed();
  hoverAt(s, neutral);
  assert.equal(s.selected, weakest);
});

test('a unit selected by hovering is marked so', () => {
  const { s, neutral } = mixed();
  hoverAt(s, neutral);
  assert.equal(s.autoSelected, true);
});

test('a unit selected by hovering is let go over your mothership', () => {
  const { s, neutral } = mixed();
  hoverAt(s, neutral);
  hoverAt(s, homeOf(s));
  assert.equal(s.selected, null);
});

test('a unit you clicked stays selected whatever you hover', () => {
  const { s, neutral, strong } = mixed();
  click(s, s.world.get(strong, 'HexPos').hex);
  hoverAt(s, neutral);
  assert.deepEqual([s.selected, s.autoSelected], [strong, false]);
});

test('hovering a rival\'s hex selects your weakest unit that can go there', () => {
  const { s, edge, weakest } = mixed();
  hoverAt(s, edge);
  assert.equal(s.selected, weakest);
});

test('hovering a free hex of your own selects your weakest unit that can go there', () => {
  const { s, own, weakest } = mixed();
  hoverAt(s, own);
  assert.equal(s.selected, weakest);
});

test('hovering a hex with your own unit selects nothing, so a click there picks that unit', () => {
  const { s, strong } = mixed();
  hoverAt(s, s.world.get(strong, 'HexPos').hex);
  assert.equal(s.selected, null);
});

/** The log of a game in which `events` happened, as you read it, or as anyone does with `all`. */
function logOf(events, all = false) {
  const s = newSession(1);
  s.game.resource('EventLog').push(...events);
  return logHtml(s.game, ...(all ? [] : [[0]])).replace(/<[^>]*>/g, '');
}
const INCOMES = [{ type: 'Income', faction: 0, coins: 7 }, { type: 'Income', faction: 1, coins: 9 }];
const skipped = (side) => logOf([{ type: 'OrderSkipped', side, order: {} }]);
const walked = (hidden) => logOf([{ type: 'Moved', side: 1, to: { q: 5, r: 5 }, hidden }]);

test('the log tells your income', () => {
  assert.match(logOf(INCOMES), /collects 7/);
});

test('the log keeps a rival\'s income to itself', () => {
  assert.doesNotMatch(logOf(INCOMES), /collects 9/);
});

test('the log tells your orders that failed', () => {
  assert.match(skipped(0), /no longer be carried out/);
});

test('the log keeps a rival\'s orders that failed to itself', () => {
  assert.doesNotMatch(skipped(1), /no longer be carried out/);
});

test('the log tells a rival\'s move', () => {
  assert.match(walked(false), /5,5/);
});

test('the log keeps the move of a hidden robot to itself', () => {
  assert.doesNotMatch(walked(true), /5,5/);
});

test('the log says whom you noticed', () => {
  assert.match(logOf([{ type: 'Noticed', side: 0, name: 'A', what: 'B', hex: { q: 1, r: 2 } }]), /A sees B, which was hiding at 1,2/);
});

test('the log keeps what a rival noticed to itself', () => {
  assert.doesNotMatch(logOf([{ type: 'Sensed', side: 1, name: 'C', hex: { q: 3, r: 4 } }]), /3,4/);
});

test('the log of a finished game, with no one watching, tells everything', () => {
  assert.match(logOf(INCOMES, true), /collects 9/);
});

/** A game with a hidden robot of a rival's beside its mothership, noticed by `seenBy`, and how its hex is drawn. */
function ambush({ seenBy = [], players = 1 } = {}) {
  let hex;
  const make = () => {
    const w = gameOf(1);
    const base = w.get(w.query('Base', 'Side').find((id) => w.get(id, 'Side').side === 1), 'HexPos').hex;
    hex = neighbors(base).find((n) => territory.isLand(w, n) && !snapshot(w).some((u) => same(u.hex, n)));
    Object.assign(w.get(putRobot(w, 1, hex), 'Robot'), { hidden: true, seenBy });
    return w;
  };
  const s = startSession(1, { build: make }, players);
  const { cells } = emojiHexes(s);
  return { s, cells, cell: cells.find((c) => same(c.h, hex)), id: snapshot(s.game).find((u) => u.hidden).entity };
}

test('an enemy that hides is not drawn', () => {
  assert.equal(ambush().cell.entity, undefined);
});

test('the hex of an enemy that hides shows whose it is', () => {
  assert.equal(ambush().cell.owner, 1);
});

test('an enemy that hides is drawn once you noticed it', () => {
  const { cell, id } = ambush({ seenBy: [0] });
  assert.equal(cell.entity, id);
});

test('nothing is drawn on the map while the screen is handed over', () => {
  assert.ok(ambush({ players: 2 }).cells.every((c) => c.entity === undefined && c.owner === null));
});

test('a unit that cannot move cannot be dragged', () => {
  const s = newSession(1);
  assert.equal(draggable(s, homeOf(s)), false);
});

test('a unit that can move can be dragged', () => {
  const s = newSession(1);
  assert.equal(draggable(s, robots(s)[0].hex), true);
});

test('the sample does not move a unit that cannot move', () => {
  const { world } = sampleSession();
  const tower = snapshot(world).find((u) => u.canMove.length === 0 && u.side < 6);
  assert.equal(moveSampleUnit(world, tower.entity, freeLandHexes(world)[0]), false);
});

/** A game with a robot of yours ordered to a free hex, and how a hex of it is drawn. */
function planned() {
  const s = newSession(1);
  const [unit] = robots(s);
  const to = reachTargets(s.world, unit.entity).find((h) => !on(s, h));
  act(s, { type: 'Move', unit: unit.entity, to });
  return { s, unit, to, cellAt: (h) => emojiHexes(s).cells.find((c) => same(c.h, h)) };
}

test('while planning, a unit with an order is drawn where it stands', () => {
  const { unit, cellAt } = planned();
  const { entity, lifted } = cellAt(unit.hex);
  assert.deepEqual([entity, Boolean(lifted)], [unit.entity, false]);
});

test('while planning, nothing is drawn where an order sends a unit you do not hold', () => {
  const { to, cellAt } = planned();
  assert.equal(cellAt(to).entity, undefined);
});

test('while planning, a placeholder is drawn where an order sends the unit you hold', () => {
  const { s, unit, to, cellAt } = planned();
  click(s, unit.hex);
  const { lifted, planned: plan } = cellAt(to);
  assert.deepEqual([lifted, plan], [true, true]);
});

test('while planning, the paths of units you do not hold are not drawn', () => {
  assert.deepEqual(emojiHexes(planned().s).paths, []);
});

test('while planning, the path of the unit you hold is drawn to where it goes', () => {
  const { s, unit, to } = planned();
  click(s, unit.hex);
  assert.deepEqual(emojiHexes(s).paths.map((p) => p.points.at(-1)), [to]);
});

test('while planning, a unit whose order leaves it nothing to do is dimmed', () => {
  const { unit, cellAt } = planned();
  assert.equal(cellAt(unit.hex).acted, true);
});

test('a robot deployed in the plan is drawn there though you do not hold it', () => {
  const s = newSession(1);
  const [spot] = ownSpots(s);
  place(s, spot);
  assert.equal(emojiHexes(s).cells.find((c) => same(c.h, spot)).planned, true);
});

test('a click on a unit with an order, where it stands, picks it up', () => {
  const { s, unit } = planned();
  click(s, unit.hex);
  assert.equal(s.selected, unit.entity);
});

test('a click on where an order sends a unit does not pick it up', () => {
  const { s, to } = planned();
  click(s, to);
  assert.equal(s.selected, null);
});

test('with a unit held, a click on another picks that one up', () => {
  const s = newSession(1);
  const [a, b] = robots(s);
  click(s, a.hex);
  click(s, b.hex);
  assert.equal(s.selected, b.entity);
});

/** A game with a robot ordered away, and another held that can go to the hex it leaves. */
function vacated() {
  const s = newSession(1);
  const [a, b] = robots(s);
  const to = reachTargets(s.world, a.entity).find((h) => !on(s, h) && !same(h, b.hex));
  act(s, { type: 'Move', unit: a.entity, to });
  click(s, b.hex);
  assert.ok(reachTargets(s.world, b.entity).some((h) => same(h, a.hex)));
  return { s, a, b };
}

test('with a unit held, a click on one that has its order picks that one up', () => {
  const { s, a } = vacated();
  click(s, a.hex);
  assert.equal(s.selected, a.entity);
});

test('a unit dropped on one that has its order to leave goes there', () => {
  const { s, a, b } = vacated();
  drop(s, a.hex);
  assert.equal(ordersIn(s).at(-1).unit, b.entity);
});

test('the way of the held unit goes from its hex to the one asked for', () => {
  const s = newSession(1);
  const [a] = robots(s);
  const to = reachTargets(s.world, a.entity)[0];
  click(s, a.hex);
  const { points } = wayOfHeld(s, to);
  assert.deepEqual([points[0], points.at(-1)], [a.hex, to]);
});

test('the way of a robot being deployed goes from the mothership', () => {
  const s = holding();
  const [spot] = ownSpots(s);
  assert.deepEqual(wayOfHeld(s, spot).points[0], homeOf(s));
});

test('there is no way where the held unit cannot go', () => {
  const s = newSession(1);
  const [a, b] = robots(s);
  click(s, a.hex);
  assert.equal(wayOfHeld(s, b.hex), null);
});

test('right-clicking a planned move takes that order back, not the last one', () => {
  const s = newSession(1);
  const [a, b] = robots(s);
  const free = (h) => !on(s, h);
  const toA = reachTargets(s.world, a.entity).find(free);
  act(s, { type: 'Move', unit: a.entity, to: toA });
  // A hex of the province as it is in the game, not as a's walk grows it in the plan.
  act(s, { type: 'Move', unit: b.entity, to: reachTargets(s.world, b.entity).find((h) => free(h) && !same(h, a.hex) && territory.ownerAt(s.game, h) === s.me) });
  undoAt(s, toA);
  assert.deepEqual(ordersIn(s).map((o) => o.unit), [b.entity]);
});

/** A game in which a robot was deployed and sent on, then its deployment taken back. */
function recalled() {
  const s = newSession(1);
  const [one] = ownSpots(s);
  place(s, one);
  const { entity } = on(s, one);
  act(s, { type: 'Move', unit: entity, to: reachTargets(s.world, entity).find((h) => !on(s, h)) });
  const given = ordersIn(s).length;
  undoAt(s, one);
  return { s, given };
}

test('taking back a deployment takes back the orders for its robot', () => {
  const { s, given } = recalled();
  assert.deepEqual([given, ordersIn(s).length], [2, 0]);
});

test('taking back a deployment says how many later orders went with it', () => {
  assert.match(recalled().s.message, /1 later order no longer possible/);
});

/** A game in which two robots were deployed and the second sent on, then the first deployment taken back. */
function firstRecalled() {
  const s = newSession(1);
  const [one, two] = ownSpots(s);
  place(place(s, one), two, 'p1');
  const { entity } = on(s, two);
  const away = reachTargets(s.world, entity).find((h) => !on(s, h));
  act(s, { type: 'Move', unit: entity, to: away });
  undoAt(s, one);
  return { s, away };
}

test('taking back an earlier deployment keeps a later one and the orders for its robot', () => {
  assert.deepEqual(ordersIn(firstRecalled().s).map((o) => o.type), ['Deploy', 'Move']);
});

test('the robot of a deployment that is kept still goes where it was sent', () => {
  const { s, away } = firstRecalled();
  assert.equal(on(s, away)?.side, s.me);
});

/** A game whose round is about to play out, skipped, with the steps it had left. */
function skipping() {
  const s = newSession(1);
  while (!playerTurn(s)) aiStep(s);
  endTurn(s);
  const n = stepsLeft(s);
  skip(s);
  return { s, n };
}

test('the steps of a skip share a second', () => {
  const { s, n } = skipping();
  assert.ok(Math.abs(s.fast.stepMs * n - SKIP_MS) < 1e-6);
});

test('a skip takes exactly the steps counted', () => {
  const { s, n } = skipping();
  let steps = 0;
  while (!skipDone(s) && steps < 1000) {
    aiStep(s);
    steps++;
  }
  assert.equal(steps, n);
});

test('a skip ends on the player\'s turn', () => {
  const { s, n } = skipping();
  for (let i = 0; i < n; i++) aiStep(s);
  assert.ok(playerTurn(s));
});

test('a battle starts with no robots out', () => {
  assert.equal(robots(startSession(9)).length, 0);
});

test('a battle starts with the whole pool in the mothership', () => {
  const s = startSession(9);
  assert.equal(reserves(s.world, s.me).length, POOL_SIZE);
});

test('a robot deployed is out of the pool', () => {
  const s = startSession(9);
  const [r] = reserves(s.world, s.me);
  place(s, ownSpots(s, r.id)[0], r.id);
  assert.ok(!reserves(s.world, s.me).some((x) => x.id === r.id));
});

/** Your robot beside a rival's, and the hex map after the first has struck the second: `event` adds to what the log says of it. */
function struck(event = {}, robot = () => {}) {
  const s = newSession(1);
  const mine = s.world.query('Unit', 'Side', 'HexPos').find((id) => s.world.get(id, 'Side').side === 0 && !s.world.has(id, 'Base'));
  const from = s.world.get(mine, 'HexPos').hex;
  const to = neighbors(from).find((h) => territory.isLand(s.world, h) && !s.world.query('Unit', 'HexPos').some((id) => distance(s.world.get(id, 'HexPos').hex, h) === 0));
  const foe = putRobot(s.world, 1, to);
  robot(s.world, mine);
  s.lastEvents = [{ type: 'Fought', unit: mine, target: foe, hex: to, tone: 'hit', ...event }];
  return { mine, foe, from, to, strikes: emojiHexes(s).strikes };
}

test('a blow is shown from the one who strikes to the one struck', () => {
  const { mine, foe, from, to, strikes } = struck();
  assert.deepEqual(strikes.map(({ unit, target, from: a, to: b }) => [unit, target, a, b]), [[mine, foe, from, to]]);
});

test('a blow is shown with the weapon of the one who strikes', () => {
  assert.equal(struck({}, (w, id) => { w.get(id, 'Robot').spec = steadySpec('Aquarius'); }).strikes[0].weapon, 'cannon');
});

test('a blow that misses is shown as a miss', () => {
  assert.equal(struck({ tone: 'miss' }).strikes[0].miss, true);
});

test('a map where no one has struck shows no blow', () => {
  assert.deepEqual(emojiHexes(newSession(1)).strikes, []);
});
