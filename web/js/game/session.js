// One live game and everything the players can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.
//
// Players. The world says which factions people play (its Players resource, sim/players.js); the
// session says which of those sit at this screen (`local`) and through whose eyes it is shown
// (`me`). Every other faction is the AI's, and aiStep plays it. Today every person is local (one
// screen passed round); a network game would give `local` only this browser's seat, send each
// command it records (record) to the others, and apply theirs through the same applyCommand: the
// seed, the Players resource and the command list are the whole game.
//
// Rounds. Every faction plans at once (sim/orders.js). `game` is the game itself; `world` is what
// the screen shows: while you plan, your own plan (the game with your orders so far played out),
// else the game. Your clicks give orders; ending the turn says you are ready. When every faction
// is, the orders play out a step at a time (aiStep), and the next round's planning begins. With
// several people at one screen, the screen is handed over (`handover`) between their plans, so no
// one sees through another's fog of war (sight).

import { applyCommand, outcome, inGame } from '../sim/world.js';
import { gameRosters, debrief, isRostered, reserveRecruit, recruitPrice } from '../sim/roster.js';
import { offerOf } from '../sim/perks.js';
import { projection, planView, fogged, planning, isReady, factionsPlaying, aiOrders, scoutSight } from '../sim/orders.js';
import { sightOf } from '../sim/vision.js';
import { humans, setHumans, factionsInGame } from '../sim/players.js';
import { defendersOf, checkMove, checkBuy, canMoveAtAll, unitSnapshot } from '../sim/rules.js';
import { startWorld, withRosters } from '../sim/scenario.js';
import { offerStartPerks, aiChooseStartPerks, startOffer, picksOf, startersOf } from '../sim/start-perks.js';
import { CommandError } from '../sim/errors.js';
import { priceOf, TIERS } from '../sim/tier.js';
import { sameHex, toPixel, neighbors, key } from '../core/hex.js';
import { describe, explain, unitText } from './text.js';
import { placementSpots, placementFrom, unitOn, unitOf, reachTargets, takeableHexes, bestTreasury, weakestTaker } from './targets.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';
import * as territory from '../sim/territory.js';
import { freeLandHexes } from '../sim/sample.js';

/** Milliseconds between rival actions, so the player can follow them. */
export const AI_STEP_MS = 350;

/**
 * A new game on `island` when it is given (see sim/scenario.js islandGame), else on the map of
 * `seed`, for `players` people at this screen: they take the first factions of the map, in turn
 * order, and the AI plays the rest. A map with fewer factions seats fewer people.
 */
export function newSession(seed, island = null, players = 1, mine = null) {
  const seats = players <= 1 ? [0] : factionsInGame(startWorld(seed, island)).slice(0, players);
  // With rosters (sim/roster.js): `mine[i]` is the kept roster of the person at seats[i]; every unit
  // bought joins its faction's roster, and a faction calls in its recruits. A lesson has none.
  const rosters = mine && !island?.build ? gameRosters(seats, mine) : null;
  const game = startGame(seed, island, seats, rosters);
  const s = {
    seed,
    island,
    // The rosters the game started with, and whether the people's have been updated after it (debriefSession).
    rosters,
    debriefed: false,
    game,
    world: game,
    // With several people at this screen: the one the screen waits to be handed to (takeOver).
    handover: seats.length > 1 ? seats[0] : null,
    // The factions people play here (all of them, one screen passed round), and the one whose turn
    // it is or was last: the side the screen shows money, units and undo for.
    local: [...seats],
    me: seats[0],
    selected: null,
    // Whether the selection was made by hovering a hex to take (see hoverAt), not by a click.
    autoSelected: false,
    placing: null,
    // The recruit of your roster being called in (placing is its tier), or null.
    recruit: null,
    // The units whose perk choice you put off this round (choosePerkLater), and that round.
    perkLater: new Set(),
    perkLaterRound: null,
    // The unit whose details are open (app.js), or null.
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
    fast: null,
    outcome: 'ongoing',
    // In the tutorial: { index, done, failed } for the lesson being played (see game/tutorial.js).
    tutorial: null,
  };
  refreshView(s);
  return s;
}

/** The world at the start of a game: the map of `seed` or `island`, people at the factions `seats`. */
function startGame(seed, island, seats, rosters = null) {
  const world = startWorld(seed, island);
  setHumans(world, seats);
  if (rosters) withRosters(world, rosters);
  // Every faction picks the perks of its first units (sim/start-perks.js): the AI's at once, the
  // people's on the start view. Not in a lesson.
  if (!island?.build) {
    offerStartPerks(world, factionsInGame(world));
    aiChooseStartPerks(world);
  }
  return world;
}

/**
 * The start view's choice for you, or null: the perks you are offered and how many to pick, while
 * you have not picked them and may act.
 */
export function startPerksToPick(s) {
  if (!playerTurn(s) || s.replay !== null) return null;
  const offer = startOffer(s.game, s.me);
  return offer ? { offer, picks: picksOf(s.game, s.me), starters: startersOf(s.game, s.me) } : null;
}

/** You pick `perks` on the start view: one for each of your first units, in order. */
export function pickStartPerks(s, perks) {
  if (!startPerksToPick(s)) return false;
  return act(s, { type: 'StartPerks', side: s.me, perks });
}

/**
 * Each person's roster after this game (sim/roster.js debrief): every unit of theirs still standing,
 * as it is now (bought this game or called in), with the recruits never called in; less the fallen.
 * Once per game, and only once the game has been played (a round has
 * played out) or is over. Returns a list in seat order of {roster, fallen}, or null.
 */
export function debriefSession(s) {
  if (!s.rosters || s.debriefed || s.tutorial) return null;
  const played = s.outcome !== 'ongoing' || s.history.some((r) => r.cmd.type === 'Step');
  if (!played) return null;
  s.debriefed = true;
  return humans(s.game).map((side) => debrief(s.game, side));
}

/** Whether `side` is played at this screen. */
export function isLocal(s, side) {
  return (s.local ?? [0]).includes(side);
}

/**
 * Points the screen at what it shows: while a player here plans, their plan (the game with their
 * orders so far played out, sim/orders.js projection, less what the fog hides); else the game itself.
 */
function refreshView(s) {
  const plan = planning(s.game) && isLocal(s, s.me) && s.outcome === 'ongoing' && s.replay === null;
  // The plan as the player knows it: the units the fog hides are not on it, so what the screen
  // offers (the rings, the hover) is worked out from what they can see.
  s.world = plan ? planView(s.game, s.me) : s.game;
  s.dirty = true;
}

/** The next person at this screen still to plan this round, or null. */
function nextPlanner(s) {
  return s.local.find((side) => inGame(s.game, side) && !isReady(s.game, side)) ?? null;
}

/**
 * Gives the screen to `side` to plan. With several people here it is handed over first: the map is
 * hidden until they take it (takeOver), so no one sees another's side of the fog.
 */
function handTo(s, side) {
  s.me = side;
  s.selected = null;
  s.autoSelected = false;
  s.placing = null;
  s.recruit = null;
  if (s.local.length > 1) s.handover = side;
  refreshView(s);
}

/** The player the screen was handed to takes it: the map shows, through their fog. */
export function takeOver(s) {
  if (s.handover === null) return;
  s.handover = null;
  s.message = `${seatName(s, s.me)}: give your orders, then end your turn.`;
  refreshView(s);
}

/**
 * The factions whose view the screen shows: while planning the player's own; while orders play
 * out, every player at this screen still in the game.
 */
export function watchers(s) {
  const watching = planning(s.game) && s.replay === null ? [s.me] : s.local.filter((f) => inGame(s.game, f));
  return watching.length ? watching : [s.me];
}

/**
 * The hexes the screen shows what stands on, as keys, or null for all of them: a session that is
 * only a view (the sample map, the rule examples) or a finished game shows all. While planning it is
 * the player's own sight; while orders play out, that of every player at this screen; while the
 * screen is being handed over, nothing. Sight is what the fog lifted from at the last damage phase
 * (sim/vision.js sightOf), and wherever the watching sides' own units really stand: not where a
 * plan puts them.
 */
export function sight(s) {
  if (!s.game || s.outcome !== 'ongoing') return null;
  if (s.handover !== null) return new Set();
  const sides = watchers(s);
  const real = s.replay ? s.world : s.game;
  const seen = sightOf(real, sides);
  // While you plan, your Scouts see round the hexes they are ordered to (sim/perks.js).
  if (planning(s.game) && !s.replay) for (const k of scoutSight(s.game, s.me)) seen.add(k);
  // Where the watching sides' units really stand: a move planned into the fog does not lift it,
  // only the unit's arrival in the move phase does (the planned unit still shows, emojiHexes).
  for (const id of real.query('HexPos', 'Unit', 'Side')) {
    if (sides.includes(real.get(id, 'Side').side)) seen.add(key(real.get(id, 'HexPos').hex));
  }
  return seen;
}

/** What a side is called: "You" alone at the screen, "Player 2" for the second person, "Faction 3" for one the AI plays. */
export function seatName(s, side) {
  const seats = humans(s.game ?? s.world);
  if (seats.length === 1 && seats[0] === side) return 'You';
  return seats.includes(side) ? `Player ${seats.indexOf(side) + 1}` : `Faction ${side}`;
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

/**
 * Whether the player at this screen may give orders now: the round is being planned, they are
 * still in the game and not yet ready, the screen is theirs, nothing is replaying and the game is on.
 */
export function playerTurn(s) {
  if (!s.game) return false;
  return s.replay === null && s.handover === null && s.outcome === 'ongoing' && planning(s.game) && isLocal(s, s.me) && inGame(s.game, s.me) && !isReady(s.game, s.me);
}

/**
 * What the player holds, if anything: a unit of theirs they picked up (`unit` is its entity), or
 * one they are buying (`unit` is null). Both are handled the same way: the held unit follows the
 * pointer over the hexes it can go to (`targets`), and a click on one of them puts it there.
 */
export function held(s) {
  // A sandbox world (the sample map) lets any unit be held at any time.
  if (!isSandbox(s.world) && !playerTurn(s)) return null;
  if (s.placing !== null) return { unit: null, tier: s.placing, from: null, recruit: s.recruit };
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
  if (h.unit !== null && isSandbox(s.world)) return canMoveAtAll(unitSnapshot(s.world, h.unit)) ? freeLandHexes(s.world) : [];
  return h.unit === null ? placementSpots(s.world, h.tier, s.me, h.recruit) : reachTargets(s.world, h.unit);
}

/** The command that puts the held unit on `h`: a move, or a buy paid by a province that may place it there. */
function dropCommand(s, hold, h) {
  if (hold.unit !== null) return { type: 'Move', unit: hold.unit, to: h };
  const recruit = hold.recruit ? { recruit: hold.recruit } : {};
  return { type: 'Buy', from: placementFrom(s.world, h, hold.tier, s.me, hold.recruit), tier: hold.tier, at: h, ...recruit };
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
  const reach = playerTurn(s) ? takeableHexes(s.world, s.me) : [];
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
  const side = s.me;
  // A buy is placed from a province of yours beside the hex, if none may place it there.
  const from = hold.unit === null ? (placementFrom(s.world, h, hold.tier, side, hold.recruit) ?? neighbors(h).find((n) => territory.ownerAt(s.world, n) === side) ?? null) : null;
  const cmd = hold.unit !== null ? dropCommand(s, hold, h) : { type: 'Buy', from, tier: hold.tier, at: h };
  if (cmd.type === 'Buy' && !cmd.from) return false;
  try {
    if (cmd.type === 'Move') checkMove(s.world, cmd.unit, h);
    else checkBuy(s.world, side, cmd.from, cmd.tier, h, hold.recruit ?? null);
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

/** The kinds of command a player's click gives: each becomes an order of theirs (sim/orders.js). */
const ORDERS = ['Move', 'Buy', 'Upgrade'];

/**
 * Gives the order `cmd` (a Move, Buy or Upgrade) for the player at this screen, records it, and
 * reports a refusal in the message line. Returns whether it was given.
 */
export function act(s, cmd) {
  const command = ORDERS.includes(cmd.type) ? { type: 'Order', side: s.me, order: cmd } : cmd;
  try {
    record(s, command);
    // A move whose path crosses an earlier one of yours: its unit will be held back.
    const given = command.type === 'Order' ? s.game.resource('Orders')[s.me]?.at(-1) : null;
    s.message = given?.crosses ? "Warning: this unit would collide with one of yours on the way, so it will not move. Undo to plan it another way." : "";
    s.placing = null;
    s.recruit = null;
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

/**
 * Applies the command `cmd` to the game and adds it to the record: the one way the game changes.
 * A network game would send each command recorded here to the other players.
 */
function record(s, cmd) {
  const events = applyCommand(s.game, cmd);
  // What the last command did, for the map to show: the units that jumped (a hyperjump).
  s.lastEvents = events;
  s.history.push({ side: cmd.side ?? null, cmd, text: describe(events, (f) => seatName(s, f)) });
  refreshView(s);
  return events;
}

/**
 * Takes back the player's last order this round, or their end of turn while the others still plan.
 * Nothing that has played out can be taken back.
 */
export function undoLast(s) {
  const lastStep = lastIndex(s.history, (r) => r.cmd.type === 'Step');
  const kind = isReady(s.game, s.me) ? 'Ready' : 'Order';
  const idx = lastIndex(s.history, (r) => r.side === s.me && r.cmd.type === kind);
  if (idx < 0 || idx < lastStep || !planning(s.game)) {
    s.message = 'Nothing to undo.';
    s.dirty = true;
    return;
  }
  if (kind === 'Order') return withdraw(s, idx);
  const undone = s.history[idx].text;
  s.history.splice(idx, 1);
  s.game = rebuild(s, s.history);
  s.selected = null;
  s.placing = null;
  s.message = `Undone: ${undone}`;
  refreshView(s);
}

/**
 * Takes back the player's order this round for the hex `h`: the latest whose move ends there or
 * starts there (from where its unit really stands), whose buy is placed there, or whose upgrade is
 * for the unit planned there. With none,
 * their last order (undoLast). The orders given after it are checked again (withdraw).
 */
export function undoAt(s, h) {
  if (!h || !planning(s.game) || isReady(s.game, s.me)) return undoLast(s);
  const orders = s.game.resource('Orders')[s.me] ?? [];
  const at = (x) => x && x.q === h.q && x.r === h.r;
  const unitHex = (o) => (s.world.has(o.unit, 'HexPos') ? s.world.get(o.unit, 'HexPos').hex : null);
  let k = -1;
  for (let i = orders.length - 1; i >= 0 && k < 0; i--) {
    const o = orders[i];
    // A move matches where it ends, and where it starts when its unit really stands there (a unit
    // bought in the plan stands nowhere yet: its buy matches that hex).
    const startsHere = o.type === 'Move' && at(o.from) && s.game.has(o.unit, 'Unit');
    if ((o.type === 'Move' && (at(o.to) || startsHere)) || (o.type === 'Buy' && at(o.at)) || (o.type === 'Upgrade' && at(unitHex(o)))) k = i;
  }
  if (k < 0) return undoLast(s);
  const mine = myOrderEntries(s);
  return withdraw(s, mine[k]);
}

/** The places in the record of the player's orders this round, in the order they were given. */
function myOrderEntries(s) {
  const lastStep = lastIndex(s.history, (r) => r.cmd.type === 'Step');
  const out = [];
  s.history.forEach((r, i) => {
    if (i > lastStep && r.side === s.me && r.cmd.type === 'Order') out.push(i);
  });
  return out;
}

/**
 * Takes back the order recorded at `idx` in the record, and checks again every order of the
 * player's given after it: the game is rebuilt without it, and each later order is given again;
 * one the rules now refuse is taken back too. A unit bought in the plan is known by the entity it
 * has there, which changes when an earlier buy is taken back: its orders follow it to its new one,
 * and are taken back with it when it is no longer bought.
 */
function withdraw(s, idx) {
  const mine = myOrderEntries(s);
  const before = s.game.resource('Orders')[s.me] ?? [];
  const planOf = new Map(mine.map((i, k) => [i, before[k]]));
  const world = startGame(s.seed, s.island, humans(s.game), s.rosters);
  const remap = new Map(); // a bought unit's entity in the old plan -> its entity now, or null
  const kept = [];
  const dropped = [];
  const lose = (r, old) => {
    dropped.push(r);
    if (old?.type === 'Buy' && old.makes !== undefined) remap.set(old.makes, null);
  };
  s.history.forEach((r, i) => {
    if (!planOf.has(i)) {
      try {
        applyCommand(world, r.cmd);
      } catch (e) {
        if (!(e instanceof CommandError)) throw e;
      }
      kept.push(r);
      return;
    }
    const old = planOf.get(i);
    if (i === idx) return lose(r, old);
    let cmd = r.cmd;
    const unit = cmd.order.unit;
    if (unit !== undefined && remap.has(unit)) {
      if (remap.get(unit) === null) return lose(r, old);
      cmd = { ...cmd, order: { ...cmd.order, unit: remap.get(unit) } };
    }
    try {
      applyCommand(world, cmd);
    } catch (e) {
      if (!(e instanceof CommandError)) throw e;
      return lose(r, old);
    }
    if (old?.type === 'Buy' && old.makes !== undefined) remap.set(old.makes, world.resource('Orders')[s.me].at(-1).makes ?? null);
    kept.push({ ...r, cmd });
  });
  s.history = kept;
  s.game = world;
  s.selected = null;
  s.placing = null;
  const [first, ...rest] = dropped;
  s.message = `Undone: ${first.text}${rest.length ? `, and ${rest.length} later order${rest.length > 1 ? 's' : ''} no longer possible` : ''}`;
  refreshView(s);
}

function lastIndex(list, pred) {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return i;
  return -1;
}

/** The game as it stands after `history`, rebuilt from the session's start. */
function rebuild(s, history) {
  const world = startGame(s.seed, s.island, humans(s.game), s.rosters);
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

/** Replays how the last round's orders played out, step by step, from the state they started in. */
export function startReplay(s) {
  const end = lastIndex(s.history, (r) => r.cmd.type === 'Step');
  if (end < 0) {
    s.message = 'Nothing to replay yet.';
    s.dirty = true;
    return;
  }
  let start = end;
  while (start > 0 && s.history[start - 1].cmd.type === 'Step') start -= 1;
  const queue = s.history.slice(start, end + 1).map((r) => r.cmd);
  s.replay = { queue };
  s.world = rebuild(s, s.history.slice(0, start));
  s.selected = null;
  s.message = 'Replaying the last round.';
  s.dirty = true;
}

/**
 * One tick of the game's clock: a step of a replay; else, while planning, the AI gives the orders
 * of one faction it plays; else the next step of the orders playing out. When a round ends, the
 * screen goes to the first player here to plan the next.
 */
export function aiStep(s) {
  if (s.replay) {
    const cmd = s.replay.queue.shift();
    if (cmd) {
      try {
        s.lastEvents = applyCommand(s.world, cmd);
      } catch (e) {
        if (!(e instanceof CommandError)) throw e;
      }
      s.dirty = true;
    } else {
      s.replay = null;
      s.message = 'Replay finished.';
      refreshView(s);
    }
    return;
  }
  if (s.outcome !== 'ongoing' || s.tutorial?.done) return;
  if (planning(s.game)) {
    // A person's side waits for them: here, or (in a network game) their orders arriving.
    const side = factionsPlaying(s.game).find((f) => !isReady(s.game, f) && !humans(s.game).includes(f));
    if (side === undefined) return;
    for (const order of aiOrders(s.game, side)) {
      try {
        record(s, { type: 'Order', side, order });
      } catch (e) {
        if (!(e instanceof CommandError)) throw e;
      }
    }
    record(s, { type: 'Ready', side });
    return;
  }
  record(s, { type: 'Step' });
  if (planning(s.game)) {
    s.message = `Round ${s.game.resource('Turn').round}: give your orders.`;
    const planner = nextPlanner(s);
    if (planner !== null) handTo(s, planner);
  }
}

/** How long a Skip takes to play out everything until the player's turn, in ms. */
export const SKIP_MS = 1000;

/**
 * How many steps (aiStep) are left before it is a person's turn again: the replay's commands, or
 * the rival factions' plans and the round's steps, counted by playing them out on a copy.
 */
export function stepsLeft(s) {
  if (s.replay) return s.replay.queue.length + 1;
  if (s.outcome !== 'ongoing' || s.tutorial?.done) return 0;
  const w = s.game.clone();
  let n = 0;
  while (n < 500 && outcome(w) === 'ongoing') {
    if (planning(w)) {
      // A person has orders to give: their turn (the rivals plan meanwhile).
      if (humans(w).some((h) => factionsPlaying(w).includes(h) && !isReady(w, h))) break;
      const side = factionsPlaying(w).find((f) => !isReady(w, f) && !humans(w).includes(f));
      if (side === undefined) break;
      for (const order of aiOrders(w, side)) {
        try {
          applyCommand(w, { type: 'Order', side, order });
        } catch (e) {
          if (!(e instanceof CommandError)) throw e;
        }
      }
      applyCommand(w, { type: 'Ready', side });
    } else applyCommand(w, { type: 'Step' });
    n += 1;
  }
  return n;
}

/**
 * Skip: everything still to play out before the player's turn (the rivals' plans and the round's
 * steps, or a replay) is sped up to finish in SKIP_MS. Until then each step takes `s.fast.stepMs`.
 */
export function skip(s) {
  if (playerTurn(s) || s.fast) return;
  const n = stepsLeft(s);
  if (n === 0) return;
  s.fast = { stepMs: SKIP_MS / n, replay: Boolean(s.replay) };
  s.aiClock = s.fast.stepMs;
  s.dirty = true;
}

/** Whether a Skip has played everything out: it is the player's turn, the game is over, or the replay ended. */
export function skipDone(s) {
  return Boolean(s.fast) && (playerTurn(s) || s.outcome !== 'ongoing' || (s.fast.replay && !s.replay) || Boolean(s.handover));
}

/** Records the game's result once it is decided. Returns true when the game has just ended. */
export function checkOutcome(s) {
  // A lesson ends on its own goal (see game/tutorial.js checkLesson), not on the game's outcome.
  if (s.outcome !== 'ongoing' || s.replay || s.tutorial) return false;
  const result = outcome(s.game);
  if (result === 'ongoing') return false;
  s.outcome = result;
  return true;
}

/** Presses a buy key: the bought unit is held like a picked-up one, until a click places it on a ringed hex. */
export function buyTier(s, tier) {
  const name = unitText(tier);
  const price = priceOf(tier);
  if (bestTreasury(s.world, s.me) < price) {
    s.message = `Not enough minerals for a ${name} (${price} needed).`;
  } else if (placementSpots(s.world, tier, s.me).length === 0) {
    s.message = `Nowhere to place a ${name}: no free tile or hex it can take in reach of a province that can pay.`;
  } else {
    s.selected = null;
    s.autoSelected = false;
    s.placing = tier;
    s.recruit = null;
    const joins = isRostered(s.world, s.me) && TIERS[tier]?.move.terrains.length > 0 ? ' It joins your roster, and picks its first perk.' : '';
    s.message = `Click a ringed hex to place the ${name}: in your province, or a hex in reach it takes.${joins} Esc cancels.`;
  }
  s.dirty = true;
}

/**
 * Calls in the recruit `id` of your roster (sim/roster.js): it is held like a bought unit, at the
 * price of its stats, until a click places it on a ringed hex.
 */
export function callRecruit(s, id) {
  const r = reserveRecruit(s.world, s.me, id);
  if (!r) {
    s.message = 'That recruit is already in the field.';
  } else if (bestTreasury(s.world, s.me) < recruitPrice(r)) {
    s.message = `Not enough minerals to call in ${r.name} (${recruitPrice(r)} needed).`;
  } else if (placementSpots(s.world, r.tier, s.me, id).length === 0) {
    s.message = `Nowhere to place ${r.name}: no free tile or hex it can take in reach of a province that can pay.`;
  } else {
    s.selected = null;
    s.autoSelected = false;
    s.placing = r.tier;
    s.recruit = id;
    s.message = `Click a ringed hex to call in ${r.name}: in your province, or a hex in reach it takes. Esc cancels.`;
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
    const cmd = dropCommand(s, hold, h);
    if (act(s, cmd)) {
      clearSelection(s);
      if (cmd.type === 'Buy') pickPerkOf(s);
    }
  } else if (hold && guarded(s, hold, h)) {
    // A hex its shields keep the held unit out of: they blink, and the unit stays held.
  } else {
    const here = unitOf(s.world, h, s.me);
    const pick = here && here.entity !== hold?.unit ? here.entity : null;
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
  const u = unitOf(s.world, h, s.me);
  return Boolean(u && !u.acted && canMoveAtAll(u));
}

/**
 * A drag of the unit on `h` has begun: it is picked up as a click would pick it up, and kept if
 * it is already held. Dropping it on a hex is then a click there (click).
 */
export function grab(s, h) {
  const here = unitOf(s.world, h, s.me);
  if (!here) return;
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
  const side = s.me;
  const own = h && unitOf(s.world, h, side) !== null;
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

/**
 * A new recruit just bought picks its first perk: it is selected, and the perk pop-up (app.js)
 * shows the three it may pick from.
 */
function pickPerkOf(s) {
  const made = s.game.resource('Orders')[s.me]?.at(-1)?.makes;
  if (made !== undefined && offerOf(s.world, made).length) {
    s.selected = made;
    s.perkLater.delete(made);
    s.message = 'A new recruit: pick its first perk.';
  }
}

/** Unit `unit` of yours picks `perk`, one of those its rank (or its enlisting) offers it. */
export function pickPerk(s, unit, perk) {
  if (!playerTurn(s)) return;
  act(s, { type: 'Upgrade', unit, stat: 'perk', resist: perk });
}

/**
 * The unit of yours whose perk choice the pop-up shows now, or null: when you may act and hold
 * nothing, the one selected if it has a choice to make, else the first that has one and was not
 * put off (`later`) this round.
 */
export function perkToChoose(s) {
  if (!playerTurn(s) || s.placing !== null) return null;
  const round = s.game.resource('Turn')?.round ?? 0;
  if (s.perkLaterRound !== round) {
    s.perkLater.clear();
    s.perkLaterRound = round;
  }
  const waiting = s.world
    .query('Service', 'Side')
    .filter((id) => s.world.get(id, 'Side').side === s.me && offerOf(s.world, id).length > 0 && !s.perkLater.has(id));
  if (s.selected !== null && waiting.includes(s.selected)) return s.selected;
  return waiting[0] ?? null;
}

/** Puts off unit `unit`'s perk choice until the next round (or until it is chosen in its details). */
export function choosePerkLater(s, unit) {
  s.perkLater.add(unit);
  s.dirty = true;
}

/** Clears the selection and any unit being placed. */
export function clearSelection(s) {
  s.selected = null;
  s.autoSelected = false;
  s.placing = null;
  s.recruit = null;
  s.dirty = true;
}

/**
 * Starts the same map again from its seed. With a roster, the game left counts as played
 * (debriefSession: its fallen stay fallen), and the new one starts from the roster as it now is,
 * `roster` when given.
 */
export function restart(s, mine = null) {
  if (s.rosters && mine) {
    s.rosters = gameRosters(humans(s.game), mine);
    s.debriefed = false;
  }
  s.perkLater.clear();
  s.game = startGame(s.seed, s.island, humans(s.game), s.rosters);
  s.history = [];
  s.replay = null;
  s.placing = null;
  s.selected = null;
  s.outcome = 'ongoing';
  s.aiClock = 0;
  s.me = s.local[0];
  s.handover = s.local.length > 1 ? s.me : null;
  s.message = s.tutorial ? 'Lesson restarted.' : 'New game.';
  if (s.tutorial) {
    s.tutorial.done = false;
    s.tutorial.failed = false;
  }
  refreshView(s);
}

/**
 * The player at this screen has given their orders: they are ready. The next person here still to
 * plan gets the screen; when everyone is ready the orders play out (aiStep).
 */
export function endTurn(s) {
  clearSelection(s);
  if (!playerTurn(s)) return;
  act(s, { type: 'Ready', side: s.me });
  const planner = nextPlanner(s);
  if (planner !== null) handTo(s, planner);
  else s.message = planning(s.game) ? 'Waiting for the others.' : 'The orders play out.';
}
