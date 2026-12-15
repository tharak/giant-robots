// Who plays each faction: a person or the AI. The game's own data (the Players resource), so
// the rules that depend on it (whose turn comes next, who has won) read it like any other
// resource, and a game sent over the network carries it with its seed. Which of the people sit
// at this screen is not here: that is the session's (game/session.js `local`).

import { FACTIONS } from './constants.js';
import { inGame } from './world.js';

/** The factions people play, in seat order. A world with no Players resource is played by faction 0. */
export function humans(world) {
  return world.resource('Players')?.humans ?? [0];
}

/** Whether a person plays `side` (any other faction is the AI's). */
export function isHuman(world, side) {
  return humans(world).includes(side);
}

/** Seats people at the factions `sides`. */
export function setHumans(world, sides) {
  world.setResource('Players', { humans: [...sides] });
}

/** The factions in the game, in turn order: those with a unit (sim/world.js inGame). */
export function factionsInGame(world) {
  const out = [];
  for (let f = 0; f < FACTIONS; f++) if (inGame(world, f)) out.push(f);
  return out;
}
