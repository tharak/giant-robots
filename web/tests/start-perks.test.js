import { test } from 'node:test';
import assert from 'node:assert/strict';

import { newSession, startPerksToPick, pickStartPerks, endTurn, undoLast } from '../js/game/session.js';
import { drawPerks, START_OFFER, START_PICKS, startChosen, aiStartPicks } from '../js/sim/start-perks.js';
import { perksOf, perkValue } from '../js/sim/perks.js';
import { Mulberry32 } from '../js/core/rng.js';

test('an offer is START_OFFER different perks, two immunities never to the same attack', () => {
  for (let seed = 1; seed < 200; seed++) {
    const offer = drawPerks(new Mulberry32(seed), START_OFFER);
    assert.equal(offer.length, START_OFFER);
    assert.equal(new Set(offer).size, offer.length, `seed ${seed}: ${offer}`);
  }
});

test('you pick START_PICKS of your offer, one for each first unit, and every AI picks the ones it values most', () => {
  const s = newSession(9);
  const pick = startPerksToPick(s);
  assert.equal(pick.offer.length, START_OFFER);
  assert.equal(pick.picks, START_PICKS);
  assert.equal(pick.starters.length, START_PICKS);
  // Not a perk of the offer, too few, or the same twice: refused.
  assert.equal(pickStartPerks(s, ['notAPerk', ...pick.offer.slice(0, 2)]), false);
  assert.equal(pickStartPerks(s, pick.offer.slice(0, 2)), false);
  assert.equal(pickStartPerks(s, [pick.offer[0], pick.offer[0], pick.offer[1]]), false);
  const mine = [pick.offer[4], pick.offer[0], pick.offer[8]];
  assert.ok(pickStartPerks(s, mine));
  pick.starters.forEach((id, i) => assert.deepEqual(perksOf(s.game, id), [mine[i]]));
  assert.equal(startPerksToPick(s), null, 'picked once');
  for (const side of [1, 2]) {
    const { offers } = s.game.resource('StartPerks');
    assert.deepEqual(startChosen(s.game, side), aiStartPicks(offers[side], START_PICKS));
    assert.ok(perkValue(startChosen(s.game, side)[0]) >= perkValue(startChosen(s.game, side)[2]));
  }
});

test('the picks survive an undo that rebuilds the game; ending the turn without picking gives you the AI\'s', async () => {
  const { buyTier, placeAt } = await import('../js/game/session.js');
  const { placementSpots } = await import('../js/game/targets.js');
  const territory = await import('../js/sim/territory.js');
  const s = newSession(21);
  const pick = startPerksToPick(s);
  assert.ok(pickStartPerks(s, pick.offer.slice(0, 3)));
  buyTier(s, 'villager');
  placeAt(s, placementSpots(s.world, 'villager').find((h) => territory.ownerAt(s.world, h) === s.me));
  undoLast(s);
  pick.starters.forEach((id, i) => assert.deepEqual(perksOf(s.game, id), [pick.offer[i]]));
  assert.equal(startPerksToPick(s), null);

  const t = newSession(22);
  const offer = startPerksToPick(t).offer;
  endTurn(t);
  const { aiStep } = await import('../js/game/session.js');
  for (let i = 0; i < 200 && t.game.resource('Turn').round === 1; i++) aiStep(t);
  assert.deepEqual(startChosen(t.game, t.me), aiStartPicks(offer, START_PICKS));
});

test('a lesson has no start perks', async () => {
  const { lessonIsland } = await import('../js/game/tutorial.js');
  const s = newSession(1, lessonIsland(0));
  assert.equal(startPerksToPick(s), null);
});
