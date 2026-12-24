// One live game and everything the players can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.
//
// Players. The world says which factions people play (its Players resource, sim/players.js); the
// session says which of those sit at this screen (`local`) and through whose eyes it is shown
// (`me`). Every other faction is the AI's, and aiStep plays it. People at one screen are all local. In a game
// with friends (onlineSession) only this browser's seat is: the host's table (net/table.js) takes everyone's orders,
// plans for the AI, and sends each round's commands to all, who apply them through the same applyCommand.
//
// Rounds. Every faction plans at once (sim/orders.js). `game` is the game itself; `world` is what
// the screen shows: while you plan, your own plan (the game with your orders so far played out),
// else the game. Your clicks give orders; ending the turn says you are ready. When every faction
// is, the orders play out a robot at a time, by initiative (aiStep), and the next round's planning begins. With
// several people at one screen, the screen is handed over (`handover`) between their plans, so no
// one sees another's orders, nor who hides from them (covered).

import { applyCommand, outcome, inGame } from '../sim/world.js';
import { reserveRecruit, hasRoom, robotCap } from '../sim/roster.js';
import { fit, turnsToHeal } from '../combat/hangar.js';
import { projection, planning, isReady, factionsPlaying, aiOrders } from '../sim/orders.js';
import { humans, setHumans, personAt } from '../sim/players.js';
import { canMoveAtAll, snapshot, unitSnapshot, rebuildPrice, basesOf } from '../sim/rules.js';
import { treasuryOf } from '../sim/treasury.js';
import { provinceOf } from '../sim/territory.js';
import { startWorld } from '../sim/scenario.js';
import { CommandError } from '../sim/errors.js';
import { UnitType } from '../sim/tier.js';
import { sameHex, toPixel } from '../core/hex.js';
import { describe, explain } from './text.js';
import { placementSpots, placementFrom, unitOf, reachTargets, takeableHexes, wayTo, weakestTaker } from './targets.js';
import { turnOrder, worldAt } from './turn-order.js';
import { hides } from '../sim/vision.js';
import { sumOf } from '../net/save.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';
import { freeLandHexes } from '../sim/sample.js';

/** Milliseconds between the steps of a round, so the player can follow them. */
export const AI_STEP_MS = 350;
/** How long a walking unit takes to cross one hex, in ms, while few walk. */
export const GLIDE_MS_PER_HEX = 160;
/** About how long all the walks of a move phase may take, in ms: with more to show they go faster, down to MIN_GLIDE_MS a hex. */
const WALKS_MS = 8000;
const MIN_GLIDE_MS = 60;
/** The pause after a walk, before the next robot sets out, in ms. */
const WALK_PAUSE_MS = 90;
/** How long a step that shows a strike stays on screen: its floating text has to be read. */
export const STRIKE_MS = 1000;

/**
 * A new game on `island` when it is given (see sim/scenario.js startWorld; or the world its `build` makes, for the
 * hangar's battle), else on the map of `seed`, for `players` people at this screen: they take the first factions of the map, in turn
 * order, and the AI plays the rest. A map with fewer factions seats fewer people.
 */
export function newSession(seed, island = null, players = 1) {
  const seats = players <= 1 ? [0] : factionsPlaying(openMap(seed, island)).slice(0, players);
  const game = startGame(seed, island, seats);
  const s = {
    seed,
    island,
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
    // The recruit of your pool being deployed (its id), or null.
    recruit: null,
    history: [],
    replay: null,
    hover: null,
    heldAt: null,
    scale: DEFAULT_VIEW_SCALE,
    fit: null,
    message: '',
    dirty: true,
    aiClock: 0,
    fast: null,
    outcome: 'ongoing',
    // A game with friends: { rounds, waiting, send } (onlineSession), else null.
    online: null,
  };
  keepOpening(s);
  refreshView(s);
  return s;
}

/**
 * A game with friends, at the planning of a round: `world` as the host's table sent it, seen by `side`, one of the people it seats.
 * `send(message)` reaches the table (net/table.js). Its rounds arrive in `online.rounds`; `online.waiting` names those still planning.
 */
export function onlineSession(world, side, send) {
  const s = newSession(world.resource('Seed'), { build: () => world });
  Object.assign(s, { local: [side], me: side, online: { rounds: [], waiting: [], send } });
  refreshView(s);
  return s;
}

/** Says who the people of the game with friends `s` are now: they come and go. `names` as in setHumans. */
export function seatPeople(s, sides, names) {
  for (const world of new Set([s.game, s.opening.world])) setHumans(world, sides, names);
  s.dirty = true;
}

/** Keeps the game as it is when the planning of a round begins, and where its record goes on from there: undo and a round from the table start again there. */
function keepOpening(s) {
  s.opening = { world: s.game.clone(), at: s.history.length };
}

const openMap = (seed, island) => (island?.build ? island.build() : startWorld(seed, island));

/** The world at the start of a game: the map of `seed` or `island`, people at the factions `seats`. */
function startGame(seed, island, seats) {
  const world = openMap(seed, island);
  // A world from the host's table says itself who plays.
  if (!world.resource('Players')) setHumans(world, seats);
  return world;
}

/** Whether `side` is played at this screen. */
export function isLocal(s, side) {
  return (s.local ?? [0]).includes(side);
}

/**
 * Points the screen at what it shows: while a player here plans, their plan (the game with their
 * orders so far played out, sim/orders.js projection, less the units hidden from them); else the game itself.
 */
function refreshView(s) {
  const plan = planning(s.game) && isLocal(s, s.me) && s.outcome === 'ongoing' && s.replay === null;
  s.world = plan ? projection(s.game, s.me) : s.game;
  s.dirty = true;
}

/** The next person at this screen still to plan this round, or null. */
function nextPlanner(s) {
  return s.local.find((side) => inGame(s.game, side) && !isReady(s.game, side)) ?? null;
}

/**
 * Gives the screen to `side` to plan. With several people here it is handed over first: the map is
 * hidden until they take it (takeOver), so no one sees another's plan.
 */
function handTo(s, side) {
  s.me = side;
  s.selected = null;
  s.autoSelected = false;
  s.recruit = null;
  if (s.local.length > 1) s.handover = side;
  refreshView(s);
}

/** The player the screen was handed to takes it: the map shows. */
export function takeOver(s) {
  if (s.handover === null) return;
  s.handover = null;
  s.message = `${seatName(s, s.me)}: give your orders, then end your turn.`;
  refreshView(s);
}

/**
 * The factions whose view the screen shows (whose hidden robots it draws, and whose private news it tells): while planning the player's own; while orders play
 * out, every player at this screen still in the game.
 */
export function watchers(s) {
  const watching = planning(s.game) && s.replay === null ? [s.me] : s.local.filter((f) => inGame(s.game, f));
  return watching.length ? watching : [s.me];
}

/** Says of a unit (a snapshot) whether it hides from everyone watching (sim/vision.js): the screen then tells nothing of it. A finished game, the sample map and the examples show all. */
export function unseenBy(s) {
  const ours = s.game && s.outcome === 'ongoing' ? watchers(s) : [];
  if (!ours.length) return () => false;
  const now = s.replay ? s.world : s.game;
  const units = snapshot(now).filter((u) => ours.includes(u.side));
  return (u) => !ours.includes(u.side) && ours.every((f) => hides(now, f, u, units));
}

/** The order of the round, of the robots the player sees (turn-order.js turnOrder): while it is planned and until its strikes are done. */
export function roundOrder(s) {
  if (covered(s) || !s.game || s.outcome !== 'ongoing' || ['income', 'upkeep'].includes(s.world.resource('Turn').phase)) return [];
  return turnOrder(s.world, unseenBy(s));
}

/** The walk or the strike the last step showed: the entity of the robot that acted, or null. */
export function acting(s) {
  if (!s.replay && (!s.game || planning(s.game))) return null;
  const e = (s.lastEvents ?? []).find((x) => ['Moved', 'Stopped', 'Fought', 'Deployed'].includes(x.type));
  const id = e ? (e.unit ?? null) : null;
  return id !== null && s.world.has(id, 'Unit') && !unseenBy(s)(unitSnapshot(s.world, id)) ? id : null;
}

/** How long a walking unit takes to cross a hex now, in ms: less when many are to walk this round. */
export function glideTime(s) {
  const hexes = (s.world.resource('Moves') ?? []).reduce((sum, o) => sum + (o.path?.length ?? 0), 0);
  return Math.max(MIN_GLIDE_MS, Math.min(GLIDE_MS_PER_HEX, WALKS_MS / Math.max(1, hexes)));
}

/** How long the last step stays on screen before the next, in ms: a strike's text has to be read, a walk has to end, and a step the player sees nothing of takes no time. */
export function stepTime(s) {
  if (s.fast) return s.fast.stepMs;
  const events = s.lastEvents ?? [];
  if (events.some((e) => e.type === 'Fought' && e.target !== null)) return STRIKE_MS;
  if (events[0]?.type !== 'Step' || s.world.resource('Turn').phase !== 'move') return AI_STEP_MS;
  if (acting(s) === null) return 0;
  const walk = events.find((e) => e.type === 'Moved' || e.type === 'Stopped');
  return walk?.path.length ? walk.path.length * glideTime(s) + WALK_PAUSE_MS : AI_STEP_MS;
}

/** Whether the map is covered: the screen is being handed over, so it shows no more than the ground. */
export const covered = (s) => s.outcome === 'ongoing' && (s.handover ?? null) !== null;

/** What a side is called: "You" with no other person in the game, a person's name or "Player 2" for the second one, "Faction 3" for one the AI plays. */
export function seatName(s, side) {
  const world = s.game ?? s.world;
  const seats = humans(world);
  if (seats.length === 1 && seats[0] === side) return 'You';
  return personAt(world, side) ?? `Faction ${side}`;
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
 * one they are deploying (`unit` is null). Both are handled the same way: the held unit follows the
 * pointer over the hexes it can go to (`targets`), and a click on one of them puts it there.
 */
export function held(s) {
  // A sandbox world (the sample map) lets any unit be held at any time.
  if (!isSandbox(s.world) && !playerTurn(s)) return null;
  if (s.recruit !== null) return { unit: null, tier: UnitType.ROBOT, from: null, recruit: s.recruit };
  const id = s.selected;
  if (id === null || !s.world.has(id, 'Unit') || !s.world.has(id, 'HexPos')) return null;
  return { unit: id, tier: s.world.get(id, 'Unit').tier, from: s.world.get(id, 'HexPos').hex };
}

/** Whether `world` is a sandbox, where any unit goes to any free land hex (sim/sample.js). */
function isSandbox(world) {
  return world.resource('Sandbox') === true;
}

/** The hexes the held unit can go to: where a moved unit can go, or where a deployed one can be placed. */
export function heldTargets(s) {
  const h = held(s);
  if (!h) return [];
  if (h.unit !== null && isSandbox(s.world)) return canMoveAtAll(unitSnapshot(s.world, h.unit)) ? freeLandHexes(s.world) : [];
  const world = worldAt(s, h.unit, h.recruit);
  return h.unit === null ? placementSpots(world, s.me, h.recruit) : reachTargets(world, h.unit);
}

/** The way the held unit would go to `h`, for the map to draw (render.js drawWay): { points, sure, side }, or null. */
export function wayOfHeld(s, h) {
  const hold = h && held(s);
  if (!hold || isSandbox(s.world)) return null;
  const way = wayTo(worldAt(s, hold.unit, hold.recruit), hold.unit, s.me, hold.recruit, h);
  return way && { ...way, side: s.me };
}

/**
 * The unit of the player's the map shows on `h`, as it is in their plan, or null. While they plan, a unit with an order is
 * drawn where it stands, not where it is going; one they deploy, and the one they hold, where the plan has it.
 */
export function shownUnit(s, h) {
  const planned = unitOf(s.world, h, s.me);
  if (!s.game || s.world === s.game) return planned;
  const real = unitOf(s.game, h, s.me);
  const here = real && s.world.has(real.entity, 'Unit') ? unitSnapshot(s.world, real.entity) : null;
  if (here && !here.wreck) return here;
  if (planned && (planned.entity === s.selected || !s.game.has(planned.entity, 'Unit'))) return planned;
  return here;
}

/** The command that puts the held unit on `h`: a move, or a deployment from a province that may place it there. */
function dropCommand(s, hold, h) {
  if (hold.unit !== null) return { type: 'Move', unit: hold.unit, to: h };
  return { type: 'Deploy', from: placementFrom(worldAt(s, null, hold.recruit), h, s.me, hold.recruit), at: h, recruit: hold.recruit };
}

/**
 * The unit floating under the pointer: one you picked up (clicked or dragged) or are deploying, as
 * { tier, from } (`from` null for a deployment). Null when nothing is, or the unit was picked by hovering.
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
 * rings (`rings`: where the held unit can go, when the player picked it up or is deploying it; a unit
 * picked by hovering shows only where the pointer is).
 */
export function selectionMarks(s) {
  const reach = playerTurn(s) ? takeableHexes(s.world, s.me, (unit) => worldAt(s, unit)) : [];
  const rings = held(s) && !s.autoSelected ? heldTargets(s) : [];
  return { reach, rings };
}

/** The kinds of command a player's click gives: each becomes an order of theirs (sim/orders.js). */
const ORDERS = ['Move', 'Deploy'];

/**
 * Gives the order `cmd` (a Move or Deploy) for the player at this screen, records it, and
 * reports a refusal in the message line. Returns whether it was given.
 */
export function act(s, cmd) {
  const command = ORDERS.includes(cmd.type) ? { type: 'Order', side: s.me, order: cmd } : cmd;
  try {
    record(s, command);
    s.message = '';
    s.recruit = null;
    s.dirty = true;
    return true;
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    s.message = `Can't do that: ${explain(e)}`;
    s.dirty = true;
    return false;
  }
}

/** Applies the command `cmd` to the game and adds it to the record, and shows what it did. */
function record(s, cmd) {
  const events = play(s, cmd);
  refreshView(s);
  return events;
}

/** Applies the command `cmd` to the game and adds it to the record: the one way the game changes. */
function play(s, cmd) {
  const planned = planning(s.game);
  const events = applyCommand(s.game, cmd);
  // What the last command did, for the map to show.
  s.lastEvents = events;
  s.history.push({ side: cmd.side ?? null, cmd, text: describe(events, (f) => seatName(s, f)) });
  // The orders begin to play out: a replay starts here. The next planning opens: undo goes back no further.
  if (planned && !planning(s.game)) s.rolled = { world: s.game.clone(), at: s.history.length };
  if (!planned && planning(s.game)) keepOpening(s);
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
  s.online?.send({ t: 'plan', round: s.game.resource('Turn').round });
  const undone = s.history[idx].text;
  s.history.splice(idx, 1);
  s.game = reopened(s);
  s.selected = null;
  s.recruit = null;
  s.message = `Undone: ${undone}`;
  refreshView(s);
}

/**
 * Takes back the player's order this round for the hex `h`: the latest whose move ends there or
 * starts there (from where its unit really stands), or whose deployment is placed there. With none,
 * their last order (undoLast). The orders given after it are checked again (withdraw).
 */
export function undoAt(s, h) {
  if (!h || !planning(s.game) || isReady(s.game, s.me)) return undoLast(s);
  const orders = s.game.resource('Orders')[s.me] ?? [];
  const at = (x) => x && x.q === h.q && x.r === h.r;
  let k = -1;
  for (let i = orders.length - 1; i >= 0 && k < 0; i--) {
    const o = orders[i];
    // A move matches where it ends, and where it starts when its unit really stands there (a unit
    // deployed in the plan stands nowhere yet: its deployment matches that hex).
    const startsHere = o.type === 'Move' && at(o.from) && s.game.has(o.unit, 'Unit');
    if ((o.type === 'Move' && (at(o.to) || startsHere)) || (o.type === 'Deploy' && at(o.at))) k = i;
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
 * one the rules now refuse is taken back too. A unit deployed in the plan is known by the entity it
 * has there, which changes when an earlier deployment is taken back: its orders follow it to its new one,
 * and are taken back with it when it is no longer deployed.
 */
function withdraw(s, idx) {
  const mine = myOrderEntries(s);
  const before = s.game.resource('Orders')[s.me] ?? [];
  const planOf = new Map(mine.map((i, k) => [i, before[k]]));
  const world = s.opening.world.clone();
  const remap = new Map(); // a deployed unit's entity in the old plan -> its entity now, or null
  const kept = s.history.slice(0, s.opening.at);
  const dropped = [];
  const lose = (r, old) => {
    dropped.push(r);
    if (old?.type === 'Deploy' && old.makes !== undefined) remap.set(old.makes, null);
  };
  s.history.forEach((r, i) => {
    if (i < s.opening.at) return;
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
    if (old?.type === 'Deploy' && old.makes !== undefined) remap.set(old.makes, world.resource('Orders')[s.me].at(-1).makes ?? null);
    kept.push({ ...r, cmd });
  });
  s.history = kept;
  s.game = world;
  s.selected = null;
  s.recruit = null;
  const [first, ...rest] = dropped;
  s.message = `Undone: ${first.text}${rest.length ? `, and ${rest.length} later order${rest.length > 1 ? 's' : ''} no longer possible` : ''}`;
  refreshView(s);
}

function lastIndex(list, pred) {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return i;
  return -1;
}

/** The game with the record of this round's planning played on it again, from where that began. */
function reopened(s) {
  const world = s.opening.world.clone();
  // Every command in the record was legal when it ran, and this starts from the same world.
  for (const r of s.history.slice(s.opening.at)) {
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
  if (!s.rolled) {
    s.message = 'Nothing to replay yet.';
    s.dirty = true;
    return;
  }
  const queue = [];
  for (const { cmd } of s.history.slice(s.rolled.at)) {
    if (cmd.type !== 'Step') break;
    queue.push(cmd);
  }
  s.replay = { queue };
  s.world = s.rolled.world.clone();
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
  if (s.outcome !== 'ongoing') return;
  if (planning(s.game)) {
    if (s.online) return playRound(s);
    // A person's side waits for them.
    const side = factionsPlaying(s.game).find((f) => !isReady(s.game, f) && !humans(s.game).includes(f));
    if (side === undefined) return;
    for (const order of aiOrders(s.game, side)) {
      try {
        play(s, { type: 'Order', side, order });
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

/** The next round of a game with friends, once the host's table has sent it: everyone's orders, in the order the table gave them, in place of those given here. */
function playRound(s) {
  const commands = s.online.rounds.shift();
  if (!commands) return;
  s.history.length = s.opening.at;
  s.game = s.opening.world.clone();
  for (const cmd of commands) play(s, cmd);
  s.message = 'The orders play out.';
  clearSelection(s);
  refreshView(s);
}

/** In a game with friends, sends the orders the player here has given this round, as they gave them, to the host's table. */
export function sendOrders(s) {
  s.online?.send({ t: 'ready', round: s.game.resource('Turn').round, orders: myOrderEntries(s).map((i) => s.history[i].cmd.order), sum: sumOf(s.opening.world) });
}

/** Whether the player here waits for friends to give their orders (their own are given, or they are out). */
export const waitsForFriends = (s) => Boolean(s.online) && s.outcome === 'ongoing' && !s.replay && planning(s.game) && !playerTurn(s);

/** Whether the player has something to take back (undoLast): an order this round, or, while friends still plan, the end of their turn. */
export const canUndo = (s) => (playerTurn(s) || waitsForFriends(s)) && s.history.slice(s.opening.at).some((r) => r.side === s.me);

/** How long a Skip takes to play out everything until the player's turn, in ms. */
export const SKIP_MS = 1000;

/**
 * How many steps (aiStep) are left before it is a person's turn again: the replay's commands, or
 * the rival factions' plans and the round's steps, counted by playing them out on a copy.
 */
export function stepsLeft(s) {
  if (s.replay) return s.replay.queue.length + 1;
  if (s.outcome !== 'ongoing') return 0;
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
  if (s.outcome !== 'ongoing' || s.replay) return false;
  const result = outcome(s.game);
  if (result === 'ongoing') return false;
  s.outcome = result;
  return true;
}

/**
 * Deploys the recruit `id` of your pool (sim/roster.js): it is held like a picked-up unit, until a
 * click places it on a lit hex. Only a new robot, for a pilot with none, costs minerals.
 */
export function callRecruit(s, id) {
  const r = reserveRecruit(s.world, s.me, id);
  const price = r ? rebuildPrice(r) : 0;
  if (!r) {
    s.message = 'That robot is already on the map.';
  } else if (!fit(r.spec.pilot)) {
    const turns = turnsToHeal(r.spec.pilot);
    s.message = `${r.spec.pilot.name} is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}.`;
  } else if (!hasRoom(s.world, s.me)) {
    s.message = `You have ${robotCap(s.world)} robots, as many as this map allows.`;
  } else if (price > 0 && !basesOf(s.world, s.me).some((h) => treasuryOf(s.world, provinceOf(s.world, h)) >= price)) {
    s.message = `A new robot for ${r.spec.pilot.name} takes ${price} minerals.`;
  } else if (placementSpots(worldAt(s, null, id), s.me, id).length === 0) {
    s.message = `Nowhere to place ${r.spec.called}: no free tile or hex it can take in reach of a province of yours.`;
  } else {
    s.selected = null;
    s.autoSelected = false;
    s.recruit = id;
    s.message = `Click a lit hex to deploy ${r.spec.called}: in your province, or a hex in reach it takes.${price ? ` It is built for ${price} minerals.` : ''} Esc cancels.`;
  }
  s.dirty = true;
}

/**
 * A click on the map. On another unit of yours it picks that one up, whatever was held. Else, with a unit held (picked
 * up or being deployed), a lit hex puts it there: a move, or a deployment from the base that may place it there.
 * Anywhere else it lets go of whatever was held.
 */
export function click(s, h) {
  const here = shownUnit(s, h);
  if (here && !here.wreck && here.entity !== held(s)?.unit) {
    clearSelection(s);
    s.selected = here.entity;
  } else drop(s, h);
}

/**
 * The held unit is let go over `h`, at the end of a drag: as a click there, but it goes to a lit hex even where a unit of
 * yours still stands, one that has its order to leave.
 */
export function drop(s, h) {
  const hold = held(s);
  if (hold && heldTargets(s).some((t) => sameHex(t, h))) {
    // A refused command keeps the unit held.
    const cmd = dropCommand(s, hold, h);
    if (act(s, cmd)) clearSelection(s);
  } else {
    const here = shownUnit(s, h);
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
  const u = shownUnit(s, h);
  return Boolean(u && !u.acted && canMoveAtAll(u));
}

/**
 * A drag of the unit on `h` has begun: it is picked up as a click would pick it up, and kept if
 * it is already held. Letting go of it over a hex puts it there (drop).
 */
export function grab(s, h) {
  const here = shownUnit(s, h);
  if (!here) return;
  if (s.selected === here.entity && !s.autoSelected && s.recruit === null) return;
  clearSelection(s);
  s.selected = here.entity;
  s.autoSelected = false;
  s.dirty = true;
}

/**
 * The pointer is over `h` (null when off the map). Over any hex, the weakest ready unit of the side
 * playing that can go there is selected, so a click sends it
 * there. A hex holding one of that side's units is skipped: a click there selects that unit. A unit
 * you clicked yourself stays selected; one picked by hovering is let go when the pointer leaves for
 * a hex it can't use.
 */
export function hoverAt(s, h) {
  if (!playerTurn(s) || s.recruit !== null) return;
  if (s.selected !== null && !s.autoSelected) return;
  const side = s.me;
  const own = h && shownUnit(s, h) !== null;
  const taker = h && !own ? weakestTaker(s.world, h, side, (unit) => worldAt(s, unit)) : null;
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
  s.autoSelected = false;
  s.recruit = null;
  s.dirty = true;
}

/** Starts the same map again from its seed, with the same pools. */
export function restart(s) {
  s.game = startGame(s.seed, s.island, humans(s.game));
  s.history = [];
  s.replay = null;
  s.recruit = null;
  s.selected = null;
  s.outcome = 'ongoing';
  s.aiClock = 0;
  s.rolled = null;
  keepOpening(s);
  s.me = s.local[0];
  s.handover = s.local.length > 1 ? s.me : null;
  s.message = 'New game.';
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
  sendOrders(s);
  const planner = nextPlanner(s);
  if (planner !== null) handTo(s, planner);
  else s.message = planning(s.game) ? 'Waiting for the others.' : 'The orders play out.';
}
