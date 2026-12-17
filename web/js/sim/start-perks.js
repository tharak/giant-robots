// Start perks: at the start of a game each faction is offered START_OFFER perks and picks
// START_PICKS of them, one for each of its first units (the Starters resource, scenario.js), in
// order: the first perk to its first unit, and so on. A person picks on the start view (app.js);
// the AI takes the ones it values most (perks.js perkValue). The offers are drawn from a generator
// of their own, one for each faction, so they leave the game's other chances as they were.
//
// The StartPerks resource: { offers: [side] -> perks, chosen: [side] -> perks or null }.

import { Mulberry32 } from '../core/rng.js';
import { CommandError } from './errors.js';
import { PERKS, grantPerk, perkValue } from './perks.js';
import { ATTACK_TYPES } from './tier.js';
import { humans } from './players.js';

/** How many perks a faction is offered at the start, and how many it picks. */
export const START_OFFER = 9;
export const START_PICKS = 3;

/**
 * `count` different perks drawn with `rng`: an immunity is drawn as one perk, with an attack type
 * of its own (so two immunities to the same type are never offered).
 */
export function drawPerks(rng, count) {
  const pool = Object.keys(PERKS);
  const types = [...ATTACK_TYPES];
  const out = [];
  while (out.length < count && pool.length > 0) {
    const [pick] = pool.splice(rng.range(0, pool.length), 1);
    if (pick !== 'immunity') out.push(pick);
    else {
      const [type] = types.splice(rng.range(0, types.length), 1);
      out.push(`immunity:${type}`);
      if (types.length) pool.push('immunity');
    }
  }
  return out;
}

/** The first units of `side`, in the order they get their start perks. */
export function startersOf(world, side) {
  return (world.resource('Starters') ?? []).filter((id) => world.has(id, 'Unit') && world.get(id, 'Side')?.side === side);
}

/**
 * Offers every faction with first units its START_OFFER perks, drawn from the map's seed and the
 * faction. Changes `world` and returns it.
 */
export function offerStartPerks(world, factions) {
  const seed = world.resource('Seed') ?? 1;
  const offers = [];
  const chosen = [];
  for (const side of factions) {
    if (!startersOf(world, side).length) continue;
    offers[side] = drawPerks(new Mulberry32(Math.imul(seed + 1, 2246822519) + side * 374761393 + 7), START_OFFER);
    chosen[side] = null;
  }
  world.setResource('StartPerks', { offers, chosen });
  return world;
}

/** The perks `side` is offered at the start, or null when it has none to pick (or picked them). */
export function startOffer(world, side) {
  const s = world.resource('StartPerks');
  return s?.offers[side] && !s.chosen[side] ? s.offers[side] : null;
}

/** How many perks `side` picks: one for each of its first units, at most START_PICKS. */
export function picksOf(world, side) {
  return Math.min(START_PICKS, startersOf(world, side).length);
}

/** The perks `side` picked at the start, or null. */
export function startChosen(world, side) {
  return world.resource('StartPerks')?.chosen[side] ?? null;
}

/**
 * The StartPerks command: `side` picks `perks` from its offer, different ones, as many as picksOf,
 * and each goes to one of its first units, in order. Only before the first round plays out.
 */
export function chooseStartPerks(world, side, perks) {
  const offer = startOffer(world, side);
  if (!offer) throw new CommandError('NoStartPerks');
  if ((world.resource('Turn')?.round ?? 1) > 1) throw new CommandError('TooLate');
  if (!Array.isArray(perks) || perks.length !== picksOf(world, side) || new Set(perks).size !== perks.length || !perks.every((p) => offer.includes(p))) {
    throw new CommandError('BadStartPerks');
  }
  startersOf(world, side).forEach((id, i) => {
    if (perks[i]) grantPerk(world, id, perks[i]);
  });
  world.resource('StartPerks').chosen[side] = [...perks];
  return [{ type: 'StartPerks', side, perks: [...perks] }];
}

/** The perks the AI picks from `offer`: the `n` it values most, the first offered on a tie. */
export function aiStartPicks(offer, n) {
  return [...offer].sort((a, b) => perkValue(b) - perkValue(a) || offer.indexOf(a) - offer.indexOf(b)).slice(0, n);
}

/**
 * Every faction still to pick, but the people's (or every one, with `all`), picks as the AI would.
 * Returns the events.
 */
export function aiChooseStartPerks(world, all = false) {
  const people = all ? [] : humans(world);
  const events = [];
  (world.resource('StartPerks')?.offers ?? []).forEach((offer, side) => {
    if (!offer || people.includes(side) || !startOffer(world, side)) return;
    events.push(...chooseStartPerks(world, side, aiStartPicks(offer, picksOf(world, side))));
  });
  return events;
}
