// Who plays each faction: a person or the AI. The game's own data (the Players resource), so
// the rules that depend on it (whose turns the game waits for, who has won) read it like any other
// resource, and a game sent over the network carries it with its seed. Which of the people sit
// at this screen is not here: that is the session's (game/session.js `local`).

/** The factions people play, in seat order. A world with no Players resource is played by faction 0. */
export function humans(world) {
  return world.resource('Players')?.humans ?? [0];
}

/** Whether a person plays `side` (any other faction is the AI's). */
export function isHuman(world, side) {
  return humans(world).includes(side);
}

/** Seats people at the factions `sides`; `names` has what each is called ({ side: name }), if they said. */
export function setHumans(world, sides, names = {}) {
  world.setResource('Players', { humans: [...sides], names: { ...names } });
}

/** What the person at `side` is called: by the name they gave, else "Player 2" for the second seat. Null for a faction the AI plays. */
export function personAt(world, side) {
  const seat = humans(world).indexOf(side);
  return seat < 0 ? null : world.resource('Players')?.names?.[side] ?? `Player ${seat + 1}`;
}
