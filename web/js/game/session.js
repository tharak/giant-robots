// One live game and everything the player can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.

import { applyCommand, outcome } from '../sim/world.js';
import { defendersOf, checkMove, checkBuy } from '../sim/rules.js';
import { startWorld } from '../sim/scenario.js';
import { nextCommand } from '../sim/ai.js';
import { CommandError } from '../sim/errors.js';
import { priceOf } from '../sim/tier.js';
import { sameHex, toPixel, neighbors } from '../core/hex.js';
import { describe, explain, unitText } from './text.js';
import { placementSpots, placementFrom, unitOn, reachTargets, takeableHexes, bestTreasury, weakestTaker } from './targets.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';
import * as territory from '../sim/territory.js';
import { freeLandHexes } from '../sim/sample.js';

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
    // The shields that blink after a refused move: { units, start } (act).
    blink: null,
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

/**
 * What the player holds, if anything: a unit of theirs they picked up (`unit` is its entity), or
 * one they are buying (`unit` is null). Both are handled the same way: the held unit follows the
 * pointer over the hexes it can go to (`targets`), and a click on one of them puts it there.
 */
export function held(s) {
  // A sandbox world (the sample map) lets any unit be held at any time.
  if (!isSandbox(s.world) && !playerTurn(s)) return null;
  if (s.placing !== null) return { unit: null, tier: s.placing, from: null };
  const id = s.selected;
  if (id === null || !s.world.has(id, 'Unit') || !s.world.has(id, 'HexPos')) return null;
  return { unit: id, tier: s.world.get(id, 'Unit').tier, from: s.world.get(id, 'HexPos').hex };
}

/** Whether `world` is a sandbox, where any unit goes to any free land hex (sim/sample.js). */
function isSandbox(world) {
  return world.resource('Sandbox') === true;
}

/** The hexes the held unit can go to: where a moved unit can go, or where a bought one can be placed. */
export function heldTargets(s) {
  const h = held(s);
  if (!h) return [];
  if (h.unit !== null && isSandbox(s.world)) return freeLandHexes(s.world);
  return h.unit === null ? placementSpots(s.world, h.tier) : reachTargets(s.world, h.unit);
}

/** The command that puts the held unit on `h`: a move, or a buy paid by a province that may place it there. */
function dropCommand(s, hold, h) {
  if (hold.unit !== null) return { type: 'Move', unit: hold.unit, to: h };
  return { type: 'Buy', from: placementFrom(s.world, h, hold.tier), tier: hold.tier, at: h };
}

/**
 * The unit floating under the pointer: one you picked up (clicked or dragged) or are buying, as
 * { tier, from } (`from` null for a buy). Null when nothing is, or the unit was picked by hovering.
 */
export function floating(s) {
  const hold = held(s);
  return hold && !s.autoSelected ? hold : null;
}

/**
 * Where a unit picked by hovering is drawn: on the hovered hex when it can go there, else nowhere
 * (it stays on its own hex). Null when nothing is held, or the held unit floats (floating).
 */
export function heldPreview(s) {
  const hold = held(s);
  if (!hold || !s.hover || floating(s)) return null;
  if (!heldTargets(s).some((t) => sameHex(t, s.hover))) return null;
  return { at: s.hover, tier: hold.tier, from: hold.from, unit: hold.unit };
}

/**
 * The hexes the map marks (`reach`: every hex the player's ready units can go to, held or not) and
 * rings (`rings`: where the held unit can go, when the player picked it up or is buying it; a unit
 * picked by hovering shows only where the pointer is).
 */
export function selectionMarks(s) {
  const reach = playerTurn(s) ? takeableHexes(s.world) : [];
  const rings = held(s) && !s.autoSelected ? heldTargets(s) : [];
  return { reach, rings };
}

/** The codes of the refusals a shield makes: the hex is guarded, or its unit resists the attack. */
const GUARDED = new Set(['Protected', 'Resists']);

/**
 * Whether putting the held unit on `h` is refused by what guards it (GUARDED). When it is, the
 * refusal shows in the message line and the guards' shields blink.
 */
function guarded(s, hold, h) {
  const side = s.world.resource('Turn').side;
  // A buy is placed from a province of yours beside the hex, if none may place it there.
  const from = hold.unit === null ? (placementFrom(s.world, h, hold.tier) ?? neighbors(h).find((n) => territory.ownerAt(s.world, n) === side) ?? null) : null;
  const cmd = hold.unit !== null ? dropCommand(s, hold, h) : { type: 'Buy', from, tier: hold.tier, at: h };
  if (cmd.type === 'Buy' && !cmd.from) return false;
  try {
    if (cmd.type === 'Move') checkMove(s.world, cmd.unit, h);
    else checkBuy(s.world, side, cmd.from, cmd.tier, h);
    return false;
  } catch (e) {
    if (!(e instanceof CommandError) || !GUARDED.has(e.code)) return false;
    s.message = `Can't do that: ${explain(e)}`;
    blinkGuards(s, cmd);
    s.dirty = true;
    return true;
  }
}

/** The shields that kept `cmd` off its hex blink: the units whose defence guards it, or that resist. */
function blinkGuards(s, cmd) {
  const to = cmd.type === 'Move' ? cmd.to : cmd.type === 'Buy' ? cmd.at : null;
  if (!to) return;
  const guards = defendersOf(s.world, to);
  const resister = unitOn(s.world, to);
  const units = guards.map((u) => u.entity);
  if (!units.length && resister) units.push(resister.entity);
  if (units.length) s.blink = { units, start: Date.now() };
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
    blinkGuards(s, cmd);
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

/** Presses a buy key: the bought unit is held like a picked-up one, until a click places it on a ringed hex. */
export function buyTier(s, tier) {
  const name = unitText(tier);
  const price = priceOf(tier);
  if (bestTreasury(s.world) < price) {
    s.message = `Not enough minerals for a ${name} (${price} needed).`;
  } else if (placementSpots(s.world, tier).length === 0) {
    s.message = `Nowhere to place a ${name}: no free tile or hex it can take in reach of a province that can pay.`;
  } else {
    s.selected = null;
    s.autoSelected = false;
    s.placing = tier;
    s.message = `Click a ringed hex to place the ${name}: in your province, or a hex in reach it takes. Esc cancels.`;
  }
  s.dirty = true;
}

/**
 * A click on the map. With a unit held (picked up or being bought), a ringed hex puts it there:
 * a move, or a buy from the base that may place it there. Otherwise the click picks up the unit of
 * yours on `h`, if any, and lets go of whatever was held.
 */
export function click(s, h) {
  const hold = held(s);
  if (hold && heldTargets(s).some((t) => sameHex(t, h))) {
    // A refused command keeps the unit held.
    if (act(s, dropCommand(s, hold, h))) clearSelection(s);
  } else if (hold && guarded(s, hold, h)) {
    // A hex its shields keep the held unit out of: they blink, and the unit stays held.
  } else {
    const here = unitOn(s.world, h);
    const pick = here && here.side === 0 && here.entity !== hold?.unit ? here.entity : null;
    clearSelection(s);
    // Any unit of yours, the base included: a fixed one is picked up but has nowhere to go.
    s.selected = pick;
  }
  s.autoSelected = false;
  s.dirty = true;
}

/** Whether the unit on `h` can be dragged: one of yours, on your turn, that can still move. */
export function draggable(s, h) {
  if (!playerTurn(s) || !h) return false;
  const u = unitOn(s.world, h);
  return Boolean(u && u.side === 0 && !u.acted && u.canMove.length > 0);
}

/**
 * A drag of the unit on `h` has begun: it is picked up as a click would pick it up, and kept if
 * it is already held. Dropping it on a hex is then a click there (click).
 */
export function grab(s, h) {
  const here = unitOn(s.world, h);
  if (!here || here.side !== 0) return;
  if (s.selected === here.entity && !s.autoSelected && s.placing === null) return;
  clearSelection(s);
  s.selected = here.entity;
  s.autoSelected = false;
  s.dirty = true;
}

/** A click while a bought unit is held: the same as any click. */
export const placeAt = click;

/**
 * The pointer is over `h` (null when off the map). Over any hex, the ready unit of the side playing
 * with the lowest attack that can go there (move, merge or take it) is selected, so a click sends it
 * there. A hex holding one of that side's units is skipped: a click there selects that unit. A unit
 * you clicked yourself stays selected; one picked by hovering is let go when the pointer leaves for
 * a hex it can't use.
 */
export function hoverAt(s, h) {
  if (!playerTurn(s) || s.placing !== null) return;
  if (s.selected !== null && !s.autoSelected) return;
  const side = s.world.resource('Turn').side;
  const own = h && unitOn(s.world, h)?.side === side;
  const taker = h && !own ? weakestTaker(s.world, h, side) : null;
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

/** Buys one point of `stat` (or the immunity `resist`) for the unit you clicked. It stays selected. */
export function upgradeStat(s, stat, resist = null) {
  if (!playerTurn(s) || s.selected === null) return;
  act(s, { type: 'Upgrade', unit: s.selected, stat, resist });
}

/** Clears the selection and any unit being placed. */
export function clearSelection(s) {
  s.selected = null;
  s.autoSelected = false;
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
