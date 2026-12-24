// One live game and everything the players can do in it. The session holds the sim
// world and the record of commands; the view reads it, and the input handlers call the
// functions here. Nothing in this file touches the page.
//
// Players. The world says which factions people play (its Players resource, sim/players.js); the
// session says which of those sit at this screen (`local`) and through whose eyes it is shown
// (`me`). Every other faction is the AI's, and aiStep plays it. People at one screen are all local, and the screen
// shows each their own side while one of their units has its turn. In a game
// with friends (onlineSession) only this browser's seat is local: the host's table (net/table.js) keeps the game that counts, and
// sends every command to all, who apply it through the same applyCommand.
//
// Turns. The units take their turns one at a time, by initiative (sim/round.js). When one of yours has its turn it is
// picked up by itself: a click on a lit hex sends it there at once, one on an enemy it can reach strikes it, and
// "End turn" ends its turn. In your mothership's turn a robot of the pool is picked and put down beside it.
// Everything else plays by itself, a step at a time (aiStep). `game` is the game itself; `world` is what the screen shows: the
// game, or the last round when that is replayed.

import { applyCommand, outcome, inGame, playNext } from '../sim/world.js';
import { reserveRecruit } from '../sim/roster.js';
import { fit, turnsToHeal } from '../combat/hangar.js';
import { factionsPlaying, turnNow, known, strikable } from '../sim/round.js';
import { FACTIONS, SCAVENGERS } from '../sim/constants.js';
import { humans, setHumans, personAt } from '../sim/players.js';
import { canMoveAtAll, snapshot, unitSnapshot, rebuildPrice } from '../sim/rules.js';
import { treasuryOf } from '../sim/treasury.js';
import { provinceOf } from '../sim/territory.js';
import { startWorld } from '../sim/scenario.js';
import { CommandError } from '../sim/errors.js';
import { UnitType } from '../sim/tier.js';
import { sameHex, toPixel } from '../core/hex.js';
import { describe, explain } from './text.js';
import { placementSpots, unitOf, reachTargets, wayTo } from './targets.js';
import { turnOrder } from './turn-order.js';
import { hides } from '../sim/vision.js';
import { sumOf } from '../net/save.js';
import { DEFAULT_VIEW_SCALE, HEX_SIZE, ZOOM } from './geometry.js';
import { freeLandHexes } from '../sim/sample.js';

/** Milliseconds a step stays on screen when nothing walks or strikes in it, so the player can follow. */
export const AI_STEP_MS = 350;
/** How long a walking unit takes to cross one hex, in ms, while few are on the map. */
export const GLIDE_MS_PER_HEX = 160;
/** About how long all the walks of a round may take, in ms: with more units they go faster, down to MIN_GLIDE_MS a hex. */
const WALKS_MS = 8000;
const MIN_GLIDE_MS = 60;
/** The hexes a unit walks in a turn, about. */
const WALK = 4;
/** The pause after a walk, before the next robot sets out, in ms. */
const WALK_PAUSE_MS = 90;
/** How long a step that shows a strike stays on screen: its floating text has to be read. */
export const STRIKE_MS = 1000;
/** How long each step takes during a Skip, in ms. */
export const SKIP_STEP_MS = 12;

/**
 * A new game on `island` when it is given (see sim/scenario.js startWorld; or the world its `build` makes, for the
 * hangar's battle), else on the map of `seed`, for `players` people at this screen: they take the first factions of the map, in turn
 * order, and the AI plays the rest. A map with fewer factions seats fewer people. `deal`: see startWorld.
 */
export function newSession(seed, island = null, players = 1, deal = null) {
  const seats = players <= 1 ? [0] : factionsPlaying(openMap(seed, island)).slice(0, players);
  const s = {
    seed,
    island,
    game: null,
    world: null,
    // The factions people play here (all of them, one screen shared), and the one whose turn
    // it is or was last: the side the screen shows money, units and the pool for.
    local: [...seats],
    me: seats[0],
    // The unit whose card shows: the one whose turn it is, or another of yours you clicked. Its entity, or null.
    selected: null,
    // The unit of yours you clicked to see its card, or null.
    looks: null,
    // The recruit of your pool being deployed (its id), or null.
    recruit: null,
    // Whether the unit whose turn it is is being dragged.
    carried: false,
    history: [],
    replay: null,
    hover: null,
    scale: DEFAULT_VIEW_SCALE,
    fit: null,
    message: '',
    dirty: true,
    aiClock: 0,
    fast: false,
    outcome: 'ongoing',
    // A game with friends: { n, queue, send, apart } (onlineSession), else null.
    online: null,
  };
  begin(s, startGame(seed, island, seats, deal));
  return s;
}

/**
 * A game with friends: `world` as the host's table sent it, after `n` commands, seen by `side`, one of the people it seats.
 * `send(message)` reaches the table (net/table.js). The commands it sends wait in `online.queue`, each { n, cmd, sum }: `n` how many came before it, and `sum`
 * the number of the game after it (net/save.js sumOf), if the table told it. `online.n` counts the commands played here, and `online.apart` is set
 * once this game has turned out not to be the table's.
 */
export function onlineSession(world, side, send, n = 0) {
  const s = newSession(world.resource('Seed'), { build: () => world });
  Object.assign(s, { local: [side], me: side, online: { n, queue: [], send, apart: false } });
  refresh(s);
  return s;
}

/** Says who the people of the game with friends `s` are now: they come and go. `names` as in setHumans. */
export function seatPeople(s, sides, names) {
  setHumans(s.game, sides, names);
  s.dirty = true;
}

const openMap = (seed, island, deal = null) => (island?.build ? island.build() : startWorld(seed, island, deal));

/** The world at the start of a game: the map of `seed` or `island`, its robots from `deal`, people at the factions `seats`. */
function startGame(seed, island, seats, deal) {
  const world = openMap(seed, island, deal);
  // A world from the host's table says itself who plays.
  if (!world.resource('Players')) setHumans(world, seats);
  return world;
}

/** The session begins with the game `world`. */
function begin(s, world) {
  Object.assign(s, { game: world, history: [], replay: null, recruit: null, outcome: 'ongoing', aiClock: 0, fast: false, lastEvents: [], round: null });
  keepRound(s);
  refresh(s);
}

/** Keeps the game as it is when a round begins, and where its record goes on from there: a replay starts from the round before. */
function keepRound(s) {
  s.round = { world: s.game.clone(), at: s.history.length, before: s.round ? { world: s.round.world, at: s.round.at, to: s.history.length } : null };
}

/** Whether `side` is played at this screen. */
export function isLocal(s, side) {
  return (s.local ?? [0]).includes(side);
}

/** Points the screen at the game, after anything changed in it: when a unit of a player here has its turn, that player sees it picked up. */
function refresh(s) {
  s.world = s.game;
  s.recruit = null;
  s.looks = null;
  s.carried = false;
  const now = turnNow(s.game);
  if (now && isLocal(s, now.side)) s.me = now.side;
  s.selected = null;
  if (playerTurn(s)) s.selected = now.unit;
  s.dirty = true;
}

/**
 * The factions whose view the screen shows (whose hidden robots it draws, and whose private news it tells): in the turn of a unit of theirs the
 * player's own; else every player at this screen still in the game.
 */
export function watchers(s) {
  const watching = playerTurn(s) ? [s.me] : s.local.filter((f) => inGame(s.game, f));
  return watching.length ? watching : [s.me];
}

/** Says of a unit (a snapshot) whether it hides from everyone watching (sim/vision.js): the screen then tells nothing of it. A finished game, the sample map and the examples show all. */
export function unseenBy(s) {
  const ours = s.game && s.outcome === 'ongoing' ? watchers(s) : [];
  if (!ours.length) return () => false;
  const units = snapshot(s.world).filter((u) => ours.includes(u.side));
  return (u) => !ours.includes(u.side) && ours.every((f) => hides(s.world, f, u, units));
}

/** The order of the round, of the units the player sees (turn-order.js turnOrder), while their turns last. */
export function roundOrder(s) {
  if (!s.game || s.outcome !== 'ongoing' || s.world.resource('Turn').phase !== 'turns') return [];
  return turnOrder(s.world, unseenBy(s));
}

/** The unit whose turn it is, or that the last step showed walking or striking: its entity, or null when there is none the player sees. */
export function acting(s) {
  if (!s.game) return null;
  const e = (s.lastEvents ?? []).find((x) => ['Moved', 'Stopped', 'Fought', 'Deployed', 'ZombieMoved'].includes(x.type));
  const id = turnNow(s.world)?.unit ?? e?.unit ?? null;
  return id !== null && s.world.has(id, 'Unit') && !unseenBy(s)(unitSnapshot(s.world, id)) ? id : null;
}

/** How long a walking unit takes to cross a hex now, in ms: less with many on the map. */
export function glideTime(s) {
  return Math.max(MIN_GLIDE_MS, Math.min(GLIDE_MS_PER_HEX, WALKS_MS / WALK / Math.max(1, s.world.query('Unit').length)));
}

/** How long the last step stays on screen before the next, in ms: a strike's text has to be read, and that of parts put on, a walk has to end, and a step the player sees nothing of takes no time. */
export function stepTime(s) {
  if (s.fast) return SKIP_STEP_MS;
  if (playerTurn(s)) return AI_STEP_MS;
  const events = s.lastEvents ?? [];
  if (events.some((e) => e.type === 'Fought' && e.target !== null)) return STRIKE_MS;
  if (events.every((e) => e.type === 'Turn')) return 0;
  const walk = events.find((e) => ['Moved', 'Stopped', 'ZombieMoved'].includes(e.type));
  if (!walk) return AI_STEP_MS;
  if (walk.hidden && acting(s) === null) return 0;
  // What it puts on where it stops is told once it is there (ascii/view.js).
  return walk.path.length * glideTime(s) + (events.some((e) => e.type === 'PickedUp') ? STRIKE_MS : WALK_PAUSE_MS);
}

/** What a side is called: "You" with no other person in the game, a person's name or "Player 2" for the second one, "Faction 3" for one the AI plays; the aliens and the scavengers by what they are. */
export function seatName(s, side) {
  if (side >= FACTIONS) return side === SCAVENGERS ? 'Scavengers' : 'Parasites';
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
 * Whether a unit of a player at this screen has its turn and waits for them: nothing is replaying, the game is on, and no command of a friend's table
 * waits to be played.
 */
export function playerTurn(s) {
  if (!s.game || s.replay !== null || s.outcome !== 'ongoing' || s.online?.queue.length || s.online?.apart) return false;
  const now = turnNow(s.game);
  return now !== null && isLocal(s, now.side) && humans(s.game).includes(now.side);
}

/** Whether it is the turn of the player's mothership: they may deploy. */
export const deploying = (s) => playerTurn(s) && s.game.has(turnNow(s.game).unit, 'Base');

/** The game as the player knows it: what they can do is asked of this one, so that nothing hidden from them is told (sim/round.js known). Kept until the next command. */
export function knownTo(s) {
  if (!s.game || s.replay) return s.world;
  const at = `${s.history.length} ${s.me}`;
  if (s.knows?.at !== at || s.knows.game !== s.game) s.knows = { at, game: s.game, world: known(s.game, s.me) };
  return s.knows.world;
}

/**
 * What the player can put somewhere, if anything: the unit whose turn it is (`unit` is its entity), or
 * a robot they are deploying (`unit` is null). While another unit of theirs is selected, to look at it, none is.
 */
export function held(s) {
  // A sandbox world (the sample map) lets any unit be held at any time.
  if (isSandbox(s.world)) {
    const id = s.selected;
    return id !== null && s.world.has(id, 'Unit') ? { unit: id, tier: s.world.get(id, 'Unit').tier, from: s.world.get(id, 'HexPos').hex } : null;
  }
  if (!playerTurn(s)) return null;
  if (s.recruit !== null) return { unit: null, tier: UnitType.ROBOT, from: null, recruit: s.recruit };
  const { unit } = turnNow(s.game);
  return s.selected === unit ? { unit, tier: s.world.get(unit, 'Unit').tier, from: s.world.get(unit, 'HexPos').hex } : null;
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
  return h.unit === null ? placementSpots(knownTo(s), s.me, h.recruit) : reachTargets(knownTo(s), h.unit);
}

/**
 * The enemies the unit held could strike (sim/round.js strikable), as snapshots: from the hex under the pointer when it can go there, else from where it
 * stands.
 */
export function heldPrey(s) {
  const hold = held(s);
  if (!hold || hold.unit === null || isSandbox(s.world)) return [];
  const there = s.hover && heldTargets(s).some((t) => sameHex(t, s.hover)) ? s.hover : undefined;
  return strikable(knownTo(s), there);
}

/** The enemies the unit held can strike from where it stands. */
export function preyNow(s) {
  const hold = held(s);
  return !hold || hold.unit === null || isSandbox(s.world) ? [] : strikable(knownTo(s));
}

/** The enemy on `h` the unit held can strike now, or null. */
export function preyAt(s, h) {
  return h ? preyNow(s).find((t) => sameHex(t.hex, h)) ?? null : null;
}

/** The way the held unit would go to `h`, for the map to draw (render.js drawWay): { points, sure, side }, or null. */
export function wayOfHeld(s, h) {
  const hold = h && held(s);
  if (!hold || hold.unit === null || isSandbox(s.world)) return null;
  const way = wayTo(knownTo(s), hold.unit, h);
  return way && { ...way, side: s.me };
}

/** The unit of the player's on `h`, or null. */
export const shownUnit = (s, h) => unitOf(s.world, h, s.me);

/**
 * The unit floating under the pointer: the one being dragged, or the robot being deployed, as
 * { tier, from } (`from` null for a deployment). Null when none is.
 */
export function floating(s) {
  const hold = held(s);
  return hold && (hold.unit === null || s.carried || isSandbox(s.world)) ? hold : null;
}

/** The unit held as it would stand on the hovered hex, when it can go there: { at, tier, from, unit }. Null when it can't, or it floats (floating). */
export function heldPreview(s) {
  const hold = held(s);
  if (!hold || !s.hover || floating(s)) return null;
  if (!heldTargets(s).some((t) => sameHex(t, s.hover))) return null;
  return { at: s.hover, tier: hold.tier, from: hold.from, unit: hold.unit };
}

/**
 * Carries out `cmd` (a Move, Strike, Deploy or Pass) for the player whose unit has its turn, records it, and
 * reports a refusal in the message line. Returns whether it was done.
 */
export function act(s, cmd) {
  const command = { ...cmd, side: s.me };
  try {
    s.message = '';
    play(s, (world) => ({ cmd: command, events: applyCommand(world, command) }));
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    s.message = `Can't do that: ${explain(e)}`;
    s.dirty = true;
    return false;
  }
  // The table hears of it, and tells the others.
  s.online?.send({ t: 'act', n: s.online.n - 1, cmd: command });
  return true;
}

/** `next(world)` applies a command to the game and returns it with its events: they are recorded and shown. The one way the game changes. */
function play(s, next) {
  const { round } = s.game.resource('Turn');
  const { cmd, events } = next(s.game);
  // What the last command did, for the map to show.
  s.lastEvents = events;
  s.history.push({ side: cmd.side ?? null, cmd, text: describe(events, (f) => seatName(s, f)) });
  if (s.online) s.online.n += 1;
  if (s.game.resource('Turn').round !== round) keepRound(s);
  refresh(s);
}

/** Replays the last round, step by step, from the state it started in. */
export function startReplay(s) {
  if (!s.round.before) {
    s.message = 'Nothing to replay yet.';
    s.dirty = true;
    return;
  }
  const { world, at, to } = s.round.before;
  s.replay = { queue: s.history.slice(at, to).map((r) => r.cmd) };
  s.lastEvents = [];
  clearSelection(s);
  s.world = world.clone();
  s.message = 'Replaying the last round.';
}

/** The next step of the replay, or its end. */
function replayStep(s) {
  const cmd = s.replay.queue.shift();
  if (cmd) {
    s.lastEvents = applyCommand(s.world, cmd);
    s.dirty = true;
    return;
  }
  s.replay = null;
  s.lastEvents = [];
  s.message = 'Replay finished.';
  refresh(s);
}

/**
 * One tick of the game's clock: a step of a replay; else the next command from the friends' table; else the next piece of the round, with what the
 * AI does for the factions it plays (sim/world.js playNext). In the turn of a person's unit nothing happens: it waits for them.
 */
export function aiStep(s) {
  if (s.replay) replayStep(s);
  else if (s.outcome !== 'ongoing') return;
  else if (s.online) playSent(s);
  else if (!playerTurn(s)) play(s, playNext);
}

/** What the friends' table sent: `commands`, the first of them the `n`th of the game, and `sum`, the number of the game after them. Those done here already, the player's own, are left out. */
export function hear(s, { n, commands, sum }) {
  if (s.online.apart) return;
  commands.forEach((cmd, i) => {
    if (n + i >= s.online.n) s.online.queue.push({ n: n + i, cmd, sum: i === commands.length - 1 ? sum : undefined });
  });
}

/** Plays the next command the friends' table sent, if any. If this browser's game is not the table's, it asks for that again, and plays nothing until it comes. */
function playSent(s) {
  const next = s.online.queue.shift();
  if (!next) return;
  let same = next.n === s.online.n;
  try {
    if (same) play(s, (world) => ({ cmd: next.cmd, events: applyCommand(world, next.cmd) }));
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    same = false;
  }
  if (same && (next.sum === undefined || next.sum === sumOf(s.game))) return;
  s.online.queue = [];
  s.online.apart = true;
  s.online.send({ t: 'apart' });
}

/** The commands of the player's own that a table that has played `n` has not heard of. */
export const unheard = (s, n) => s.history.slice(s.history.length - Math.max(0, s.online.n - n)).map((r) => r.cmd);

/** Whether the player here waits for a friend: it is the turn of a unit of theirs. */
export function waitsForFriend(s) {
  const now = s.online && !s.replay && s.outcome === 'ongoing' ? turnNow(s.game) : null;
  return Boolean(now) && !isLocal(s, now.side) && humans(s.game).includes(now.side) && !s.online.queue.length;
}

/** Whether there is anything to skip (skip): something plays by itself. */
export const canSkip = (s) => !playerTurn(s) && !waitsForFriend(s) && !s.fast && (s.outcome === 'ongoing' || Boolean(s.replay));

/** Skip: everything that plays by itself before the turn of the player's next unit (or the end of a replay) is played at once, a step each SKIP_STEP_MS. */
export function skip(s) {
  if (!canSkip(s)) return;
  s.fast = { replay: Boolean(s.replay) };
  s.dirty = true;
}

/** Whether a Skip has played everything out: a unit of the player's has its turn, the game is over, or the replay ended. */
export function skipDone(s) {
  return Boolean(s.fast) && (playerTurn(s) || waitsForFriend(s) || s.outcome !== 'ongoing' || (s.fast.replay && !s.replay));
}

/** Records the game's result once it is decided. Returns true when the game has just ended. */
export function checkOutcome(s) {
  if (s.outcome !== 'ongoing' || s.replay) return false;
  const result = outcome(s.game);
  if (result === 'ongoing') return false;
  s.outcome = result;
  s.dirty = true;
  return true;
}

/**
 * Deploys the recruit `id` of your pool (sim/roster.js), in your mothership's turn: it is held, until a
 * click puts it on a lit hex. Only a new robot, for a pilot with none, costs minerals.
 */
export function callRecruit(s, id) {
  const r = reserveRecruit(s.world, s.me, id);
  const price = r ? rebuildPrice(r) : 0;
  s.dirty = true;
  if (!deploying(s)) {
    s.message = "Robots come out in your mothership's turn, at the start of each round.";
    return;
  }
  const from = s.game.get(turnNow(s.game).unit, 'HexPos').hex;
  if (!r) {
    s.message = 'That robot is already on the map.';
  } else if (!fit(r.spec.pilot)) {
    const turns = turnsToHeal(r.spec.pilot);
    s.message = `${r.spec.pilot.name} is too badly hurt to fight: whole in ${turns} round${turns === 1 ? '' : 's'}.`;
  } else if (price > treasuryOf(s.world, provinceOf(s.world, from))) {
    s.message = `A new robot for ${r.spec.pilot.name} takes ${price} minerals.`;
  } else if (placementSpots(knownTo(s), s.me, id).length === 0) {
    s.message = `Nowhere to place ${r.spec.called}: every hex beside your mothership is taken.`;
  } else {
    clearSelection(s);
    s.recruit = id;
    s.message = `Click a lit hex beside your mothership to send ${r.spec.called} out.${price ? ` It is built for ${price} minerals.` : ''} Esc cancels.`;
  }
}

/**
 * A click on the map in the player's turn: on an enemy the unit whose turn it is can reach, it strikes it; on a lit hex, that unit goes there, or the
 * robot being deployed comes out there. On another unit of yours, that one's card shows. Anywhere else, back to the unit whose turn it is.
 */
export function click(s, h) {
  const prey = preyAt(s, h);
  if (prey) act(s, { type: 'Strike', unit: held(s).unit, target: prey.entity });
  else if (heldTargets(s).some((t) => sameHex(t, h))) put(s, h);
  else {
    clearSelection(s);
    s.looks = shownUnit(s, h)?.entity ?? null;
    s.selected = s.looks ?? s.selected;
  }
}

/** What is held goes to `h`, one of its heldTargets. A refused command keeps it held. */
function put(s, h) {
  const { unit, recruit } = held(s);
  if (unit !== null) act(s, { type: 'Move', unit, to: h });
  else act(s, { type: 'Deploy', from: s.game.get(turnNow(s.game).unit, 'HexPos').hex, at: h, recruit });
}

/** The unit dragged is let go over `h`: as a click there, but it stays held where it can do nothing. */
export function drop(s, h) {
  s.carried = false;
  if (preyAt(s, h) || heldTargets(s).some((t) => sameHex(t, h))) click(s, h);
  s.dirty = true;
}

/** Whether the unit on `h` can be dragged: the one whose turn it is, a player's, while it can still move. */
export function draggable(s, h) {
  if (!playerTurn(s) || !h) return false;
  const u = unitSnapshot(s.world, turnNow(s.game).unit);
  return sameHex(u.hex, h) && !u.acted && canMoveAtAll(u);
}

/** A drag of the unit whose turn it is has begun: it is held, whatever was. Letting go of it over a hex puts it there (drop). */
export const grab = (s) => clearSelection(s);

/** Lets go of whatever was held or selected: in the player's turn, the unit whose turn it is stays picked up. */
export function clearSelection(s) {
  s.recruit = null;
  s.looks = null;
  s.carried = false;
  s.selected = playerTurn(s) ? turnNow(s.game).unit : null;
  s.dirty = true;
}

/** Starts the same map again from its seed, with the robots of `deal` (startWorld). */
export function restart(s, deal = null) {
  s.me = s.local[0];
  begin(s, startGame(s.seed, s.island, humans(s.game), deal));
  s.message = 'New game.';
}

/** The player ends the turn of their unit. */
export function endTurn(s) {
  if (playerTurn(s)) act(s, { type: 'Pass', unit: turnNow(s.game).unit });
}
