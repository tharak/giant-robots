// One live game and everything the player can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.

import { applyCommand, outcome } from '../sim/world.js';
import { startWorld } from '../sim/scenario.js';
import { nextCommand } from '../sim/ai.js';
import { CommandError } from '../sim/errors.js';
import { priceOf } from '../sim/tier.js';
import { sameHex, toPixel, compareHex } from '../core/hex.js';
import { snapshot } from '../sim/rules.js';
import * as territory from '../sim/territory.js';
import { describe, explain, unitText } from './text.js';
import { placementSpots, placementBase, unitOn, reachTargets, bestTreasury } from './targets.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';

/** Milliseconds between rival actions, so the player can follow them. */
export const AI_STEP_MS = 350;

/** A new game on `island` when it is given (see sim/scenario.js islandGame), else on the map of `seed`. */
export function newSession(seed, island = null) {
  const world = startWorld(seed, island);
  return {
    seed,
    island,
    world,
    selected: null,
    // Whether the selection was made by hovering a hex to take (see hoverAt), not by a click.
    autoSelected: false,
    placing: null,
    history: [],
    replay: null,
    hover: null,
    heldAt: null,
    scale: DEFAULT_VIEW_SCALE,
    fit: null,
    message: '',
    dirty: true,
    aiClock: 0,
    outcome: 'ongoing',
    // In the tutorial: { index, done, failed } for the lesson being played (see game/tutorial.js).
    tutorial: null,
  };
}

/**
 * The size of the whole map in world units, with a margin of one hex on each side: the width
 * and height a view needs to show all of it.
 */
export function mapSize(world) {
  let lo = { x: Infinity, y: Infinity };
  let hi = { x: -Infinity, y: -Infinity };
  for (const id of world.query('HexPos', 'TileTerrain')) {
    const p = toPixel(world.get(id, 'HexPos').hex, HEX_SIZE);
    lo = { x: Math.min(lo.x, p.x), y: Math.min(lo.y, p.y) };
    hi = { x: Math.max(hi.x, p.x), y: Math.max(hi.y, p.y) };
  }
  const hex = HEX_SIZE * ZOOM;
  return {
    w: (hi.x - lo.x) * ZOOM + Math.sqrt(3) * hex,
    h: (hi.y - lo.y) * ZOOM + 2 * hex,
  };
}

/**
 * The scale that fits the whole map in a `W` by `H` pixel box, in world units per pixel. Every
 * map that shows the world uses this to size itself.
 */
export function fitScale(world, W, H) {
  const size = mapSize(world);
  return Math.max(size.w / W, size.h / H);
}

/**
 * The width of one hex in pixels, flat side to flat side, at `scale` world units per pixel. Every
 * map sizes its hexes with this.
 */
export function hexPixels(scale) {
  return Math.sqrt(3) * HEX_SIZE * ZOOM / scale;
}

/** Whether the player may act now: their turn, not replaying, and the game still on. */
export function playerTurn(s) {
  return s.replay === null && s.world.resource('Turn').side === 0 && s.outcome === 'ongoing';
}

/** The hexes the map lights (`reach`: where the selected unit can go) and rings (`rings`: the selection, and where a held unit can be placed). */
export function selectionMarks(s) {
  const world = s.world;
  const reach = playerTurn(s) && s.selected !== null ? reachTargets(world, s.selected) : [];
  const rings = [];
  if (playerTurn(s) && s.selected !== null) {
    const u = world.get(s.selected, 'HexPos');
    if (u) rings.push(u.hex);
  }
  if (s.placing !== null) rings.push(...placementSpots(world, s.placing));
  return { reach, rings };
}

/** Runs a command, records it, and reports refusals in the message line. */
export function act(s, cmd) {
  const side = s.world.resource('Turn').side;
  try {
    const events = applyCommand(s.world, cmd);
    s.history.push({ side, cmd, text: describe(events) });
    s.message = '';
    s.placing = null;
    s.dirty = true;
    return true;
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    s.message = `Can't do that: ${explain(e)}`;
    s.dirty = true;
    return false;
  }
}

/** Undoes the player's last action, which may be ending a turn: everything the rivals did after it is undone too. */
export function undoLast(s) {
  const idx = lastIndex(s.history, (r) => r.side === 0);
  if (idx < 0) {
    s.message = 'Nothing to undo.';
    s.dirty = true;
    return;
  }
  const undone = s.history[idx].text;
  s.history.length = idx;
  s.world = rebuild(s, s.history);
  s.selected = null;
  s.placing = null;
  s.message = `Undone: ${undone}`;
  s.dirty = true;
}

function lastIndex(list, pred) {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return i;
  return -1;
}

/** The game as it stands after `history`, rebuilt from the session's start. */
function rebuild(s, history) {
  const world = startWorld(s.seed, s.island);
  // Every command in the record was legal when it ran, and the rebuild starts from the same world.
  for (const r of history) {
    try {
      applyCommand(world, r.cmd);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
    }
  }
  return world;
}

/** Starts replaying the rivals' last turn, from the state where the player ended theirs. */
export function startReplay(s) {
  const end = lastIndex(s.history, (r) => r.side === 0 && r.cmd.type === 'EndTurn');
  if (end < 0) {
    s.message = 'Nothing to replay yet.';
    s.dirty = true;
    return;
  }
  const queue = s.history.slice(end + 1).map((r) => r.cmd);
  if (queue.length === 0) {
    s.message = 'The rivals have not moved yet.';
    s.dirty = true;
    return;
  }
  const start = rebuild(s, s.history.slice(0, end + 1));
  s.replay = { live: s.world, queue };
  s.world = start;
  s.selected = null;
  s.message = "Replaying the rivals' turn.";
  s.dirty = true;
}

/** One step of the AI: a rival command, or one step of a replay. */
export function aiStep(s) {
  if (s.replay) {
    const cmd = s.replay.queue.shift();
    if (cmd) {
      try {
        applyCommand(s.world, cmd);
      } catch (e) {
        if (!(e instanceof CommandError)) throw e;
      }
    } else {
      s.world = s.replay.live;
      s.replay = null;
      s.message = 'Replay finished.';
    }
    s.dirty = true;
    return;
  }
  const side = s.world.resource('Turn').side;
  if (s.outcome !== 'ongoing' || side === 0) return;
  act(s, nextCommand(s.world, side) ?? { type: 'EndTurn' });
}

/** Records the game's result once it is decided. Returns true when the game has just ended. */
export function checkOutcome(s) {
  // A lesson ends on its own goal (see game/tutorial.js checkLesson), not on the game's outcome.
  if (s.outcome !== 'ongoing' || s.replay || s.tutorial) return false;
  const result = outcome(s.world);
  if (result === 'ongoing') return false;
  s.outcome = result;
  return true;
}

/** Presses a buy key: the unit is held until the player places it on a ringed tile. */
export function buyTier(s, tier) {
  const name = unitText(tier);
  const price = priceOf(tier);
  if (bestTreasury(s.world) < price) {
    s.message = `Not enough coins for a ${name} (${price} needed).`;
  } else if (placementSpots(s.world, tier).length === 0) {
    s.message = `Nowhere to place a ${name}: no free tile or hex it can take in reach of a province that can pay.`;
  } else {
    s.selected = null;
      s.placing = tier;
    s.message = `Click a ringed hex to place the ${name}: in your province, or a hex in reach it takes. Esc cancels.`;
  }
  s.dirty = true;
}

/**
 * Places the held unit on `h`, bought from the base that may place it there: the province's own,
 * or for a hex in reach outside it, the first province beside it that can pay.
 */
export function placeAt(s, h) {
  const tier = s.placing;
  const base = tier === null ? null : placementBase(s.world, h, tier);
  if (base === null) {
    s.message = 'Pick a ringed hex: a free tile of a province that can pay, or a hex in reach it can take.';
    s.dirty = true;
    return;
  }
  act(s, { type: 'Buy', base, tier, at: h });
  s.dirty = true;
}

/** A click on the map when nothing is being placed: select a unit of yours, or move the selected one. */
export function click(s, h) {
  const here = unitOn(s.world, h);
  if (s.selected !== null) {
    if (reachTargets(s.world, s.selected).some((t) => sameHex(t, h))) {
      act(s, { type: 'Move', unit: s.selected, to: h });
      // A unit that moved is done for the turn; a refused move keeps it selected.
      if (s.message === '') s.selected = null;
    } else {
      s.selected = null;
    }
  } else if (here && here.side === 0) {
    // Any unit of yours, the base included: a fixed one is selected but has nowhere to go.
    s.selected = here.entity;
  }
  s.autoSelected = false;
  s.dirty = true;
}

/**
 * Your unit with the lowest attack that can take `h`, a neutral or rival hex, this turn, or null. Ties go to
 * the unit whose hex comes first.
 */
export function weakestTaker(world, h) {
  if (territory.ownerAt(world, h) === 0) return null;
  const takers = snapshot(world)
    .filter((u) => u.side === 0 && !u.acted && u.attack > 0)
    .filter((u) => reachTargets(world, u.entity).some((t) => sameHex(t, h)))
    .sort((a, b) => a.attack - b.attack || compareHex(a.hex, b.hex));
  return takers[0]?.entity ?? null;
}

/**
 * The pointer is over `h` (null when off the map). Over a neutral or rival hex, your unit with the lowest
 * attack that can take it is selected, so a click sends it there. A unit you clicked yourself stays
 * selected; one picked by hovering is let go when the pointer leaves for a hex it can't use.
 */
export function hoverAt(s, h) {
  if (!playerTurn(s) || s.placing !== null) return;
  if (s.selected !== null && !s.autoSelected) return;
  const taker = h ? weakestTaker(s.world, h) : null;
  if (taker !== null) {
    if (s.selected !== taker) s.dirty = true;
    s.selected = taker;
    s.autoSelected = true;
  } else if (s.autoSelected) {
    s.selected = null;
    s.autoSelected = false;
    s.dirty = true;
  }
}

/** Clears the selection and any unit being placed. */
export function clearSelection(s) {
  s.selected = null;
  s.placing = null;
  s.dirty = true;
}

/** Starts the same map again from its seed. */
export function restart(s) {
  s.world = startWorld(s.seed, s.island);
  s.history = [];
  s.replay = null;
  s.placing = null;
  s.selected = null;
  s.outcome = 'ongoing';
  s.aiClock = 0;
  s.message = s.tutorial ? 'Lesson restarted.' : 'New game.';
  if (s.tutorial) {
    s.tutorial.done = false;
    s.tutorial.failed = false;
  }
  s.dirty = true;
}

/** Ends the player's turn. */
export function endTurn(s) {
  clearSelection(s);
  act(s, { type: 'EndTurn' });
}
