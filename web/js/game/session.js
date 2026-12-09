// One live game and everything the player can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.

import { applyCommand, outcome } from '../sim/world.js';
import { skirmish } from '../sim/scenario.js';
import { nextCommand } from '../sim/ai.js';
import { CommandError } from '../sim/errors.js';
import { priceOf } from '../sim/tier.js';
import * as territory from '../sim/territory.js';
import { sameHex, toPixel } from '../core/hex.js';
import { describe, explain, unitText } from './text.js';
import { placementSpots, canPlace, unitOn, reachTargets } from './targets.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';

/** Milliseconds between rival actions, so the player can follow them. */
export const AI_STEP_MS = 350;

/** A new game on `seed`. */
export function newSession(seed) {
  const world = skirmish(seed);
  return {
    seed,
    world,
    selected: null,
    town: null,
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
    mapCenter: mapCentre(world),
    outcome: 'ongoing',
  };
}

/**
 * The size of the whole map in world units, with a margin of one hex on each side: the width
 * and height a view needs to show all of it.
 */
export function mapSize(world) {
  let lo = { x: Infinity, y: Infinity };
  let hi = { x: -Infinity, y: -Infinity };
  for (const id of world.query('HexPos')) {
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
 * The width of one hex in pixels, flat side to flat side, at `scale` world units per pixel. The
 * canvas hexes and the emoji hexes are both sized with this, so they come out the same size.
 */
export function hexPixels(scale) {
  return Math.sqrt(3) * HEX_SIZE * ZOOM / scale;
}

/** The centre of the map's pixel bounds, in world units. */
export function mapCentre(world) {
  let lo = { x: Infinity, y: Infinity };
  let hi = { x: -Infinity, y: -Infinity };
  for (const id of world.query('HexPos')) {
    const p = toPixel(world.get(id, 'HexPos').hex, HEX_SIZE);
    lo = { x: Math.min(lo.x, p.x), y: Math.min(lo.y, p.y) };
    hi = { x: Math.max(hi.x, p.x), y: Math.max(hi.y, p.y) };
  }
  return { x: ((lo.x + hi.x) / 2) * ZOOM, y: ((lo.y + hi.y) / 2) * ZOOM };
}

/** Whether the player may act now: their turn, not replaying, and the game still on. */
export function playerTurn(s) {
  return s.replay === null && s.world.resource('Turn').side === 0 && s.outcome === 'ongoing';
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
  s.world = rebuild(s.seed, s.history);
  s.selected = null;
  s.town = null;
  s.placing = null;
  s.message = `Undone: ${undone}`;
  s.dirty = true;
}

function lastIndex(list, pred) {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return i;
  return -1;
}

/** The game as it stands after `history`, rebuilt from the seed. */
function rebuild(seed, history) {
  const world = skirmish(seed);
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
  const start = rebuild(s.seed, s.history.slice(0, end + 1));
  s.replay = { live: s.world, queue };
  s.world = start;
  s.selected = null;
  s.town = null;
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
  if (s.outcome !== 'ongoing' || s.replay) return false;
  const result = outcome(s.world);
  if (result === 'ongoing') return false;
  s.outcome = result;
  return true;
}

/** The most coins any one of your provinces holds. */
export function bestTreasury(world) {
  return Math.max(0, ...territory.provinces(world, 0).map((p) => territory.coinsIn(world, p.towns)));
}

/** Presses a buy key: the unit is held until the player places it on a ringed tile. */
export function buyTier(s, tier) {
  const name = unitText(tier);
  const price = priceOf(tier);
  if (bestTreasury(s.world) < price) {
    s.message = `Not enough coins for a ${name} (${price} needed).`;
  } else if (placementSpots(s.world, tier).length === 0) {
    s.message = `No free tile in a province that can pay for a ${name}.`;
  } else {
    s.selected = null;
    s.town = null;
    s.placing = tier;
    s.message = `Click a ringed tile to place the ${name}. Esc cancels.`;
  }
  s.dirty = true;
}

/** Places the held unit on `h`, bought from the first town of the province it is in. */
export function placeAt(s, h) {
  const tier = s.placing;
  if (tier === null || !canPlace(s.world, h, tier)) {
    s.message = 'Pick a free tile inside one of your provinces that can pay.';
    s.dirty = true;
    return;
  }
  const province = territory.provinceOf(s.world, h);
  if (province && province.towns.length > 0) {
    act(s, { type: 'Buy', town: province.towns[0], tier, at: h });
  } else {
    s.message = 'Pick a free tile inside one of your provinces that can pay.';
  }
  s.dirty = true;
}

/** A click on the map when nothing is being placed: select, move, or look at a town. */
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
    s.selected = here.entity;
    s.town = null;
  } else if (territory.isTown(s.world, h) && territory.ownerAt(s.world, h) === 0) {
    s.town = h;
  } else {
    s.town = null;
  }
  s.dirty = true;
}

/** Clears the selection, the town view and any unit being placed. */
export function clearSelection(s) {
  s.selected = null;
  s.town = null;
  s.placing = null;
  s.dirty = true;
}

/** Starts the same map again from its seed. */
export function restart(s) {
  s.world = skirmish(s.seed);
  s.history = [];
  s.replay = null;
  s.placing = null;
  s.selected = null;
  s.town = null;
  s.outcome = 'ongoing';
  s.aiClock = 0;
  s.message = 'New game.';
  s.dirty = true;
}

/** Ends the player's turn. */
export function endTurn(s) {
  clearSelection(s);
  act(s, { type: 'EndTurn' });
}
