// The turn structure and the one entry point the game uses to change the simulation:
// applyCommand. Everything the player or the AI does goes through it.

import { World } from '../ecs/world.js';
import { key } from '../core/hex.js';
import { Mulberry32 } from '../core/rng.js';
import { FACTIONS, MAX_ROUNDS } from './constants.js';
import { CommandError } from './errors.js';
import { moveUnit, buy, upgrade, spawnersAct } from './rules.js';
import { beginFaction, rebelsAct } from './economy.js';
import { zombiesAct } from './zombies.js';
import { nextCommand } from './ai.js';
import { newRelations } from './relations.js';
import { isHuman } from './players.js';

/**
 * A world holding the map's tiles and the resources every system needs. Callers place
 * factions and units on top.
 */
export function openWorld(tiles, seed) {
  const world = new World();
  world.setResource('Rng', new Mulberry32(Math.imul(seed >>> 0, 2654435761) + 1));
  world.setResource('Turn', { side: 0, round: 1 });
  world.setResource('EventLog', []);
  world.setResource('Relations', newRelations());
  // The undead factions (Konkr's necromancers): their motherships gather mana (rules.js).
  world.setResource('Undead', new Set());
  const index = new Map();
  for (const tile of tiles) {
    const e = world.spawn({ HexPos: { hex: tile.hex }, TileTerrain: { terrain: tile.terrain }, Owner: { owner: null }, Fenced: { by: [] }, HexCoins: { coins: 0 } });
    // A nebula, a gold mine or a derelict on the tile (territory.featureAt).
    if (tile.feature) world.insert(e, 'Feature', { kind: tile.feature.kind, coins: tile.feature.coins ?? 0, captured: false });
    // Coins lying loose on it (territory.lootAt).
    if (tile.loot > 0) world.insert(e, 'Loot', { coins: tile.loot });
    index.set(key(tile.hex), e);
  }
  world.setResource('TileIndex', index);
  return world;
}

/**
 * Applies one command and returns its events. Rules are checked before anything
 * changes, so a refused command (a thrown CommandError) leaves the world as it was.
 */
export function applyCommand(world, cmd) {
  let events;
  switch (cmd.type) {
    case 'Move':
      events = moveUnit(world, cmd.unit, cmd.to);
      break;
    case 'Buy':
      events = buy(world, cmd.from, cmd.tier, cmd.at);
      break;
    case 'Upgrade':
      events = upgrade(world, cmd.unit, cmd.stat, cmd.resist ?? null);
      break;
    case 'EndTurn':
      events = endTurn(world);
      break;
    default:
      throw new CommandError('NoSuchCommand');
  }
  world.resource('EventLog').push(...events);
  return events;
}

/** Starts a faction's turn: its economy runs, and its units can act again. */
export function beginTurn(world) {
  return beginFaction(world, world.resource('Turn').side);
}

function endTurn(world) {
  const turn = world.resource('Turn');
  const events = [{ type: 'TurnEnded', side: turn.side, round: turn.round }];
  // The next faction still in the game: a faction with no base and no units has no turn.
  let next = turn.side;
  for (let i = 0; i < FACTIONS; i++) {
    next = (next + 1) % FACTIONS;
    if (inGame(world, next)) break;
  }
  // Coming back round to an earlier faction (or the same one) starts a new round.
  const wrapped = next <= turn.side;
  world.setResource('Turn', { side: next, round: wrapped ? turn.round + 1 : turn.round });
  if (wrapped) {
    // Rebels, then zombies, then the spawners, act once per round, before the first faction's economy runs.
    events.push(...rebelsAct(world));
    events.push(...zombiesAct(world));
    events.push(...spawnersAct(world));
  }
  events.push(...beginTurn(world));
  return events;
}

/** Units (the base among them) of each faction. Rebels and zombies don't count. */
export function unitsPerFaction(world) {
  return perFaction(world, world.query('Unit', 'Side'));
}

/** Bases of each faction. Neutral bases don't count. */
export function basesPerFaction(world) {
  return perFaction(world, world.query('Base', 'Side'));
}

function perFaction(world, ids) {
  const counts = Array(FACTIONS).fill(0);
  for (const id of ids) {
    const f = world.get(id, 'Side').side;
    if (f !== null && f < FACTIONS) counts[f] += 1;
  }
  return counts;
}

/** Whether `faction` is still in the game: it has a unit (its base counts). */
export function inGame(world, faction) {
  return unitsPerFaction(world)[faction] > 0;
}

/**
 * The game's result, for the people playing it (sim/players.js): 'lost' when none of them has a
 * unit left, 'won' when one faction alone has units (then it is a person's), 'draw' past the round
 * limit, else 'ongoing'. With one person this is their win or loss; with more, winner() says who.
 */
export function outcome(world) {
  const units = unitsPerFaction(world);
  const round = world.resource('Turn').round;
  const alive = units.flatMap((n, f) => (n > 0 ? [f] : []));
  if (!alive.some((f) => isHuman(world, f))) return 'lost';
  if (alive.length === 1) return 'won';
  if (round > MAX_ROUNDS) return 'draw';
  return 'ongoing';
}

/** The faction that won (the only one with units left), or null while none has. */
export function winner(world) {
  const alive = unitsPerFaction(world).flatMap((n, f) => (n > 0 ? [f] : []));
  return alive.length === 1 ? alive[0] : null;
}

/** Plays a game to the end with the AI on every faction. */
export function playOut(world) {
  for (;;) {
    const result = outcome(world);
    if (result !== 'ongoing') return report(world, result);
    const side = world.resource('Turn').side;
    for (let i = 0; i < 64; i++) {
      const cmd = nextCommand(world, side);
      if (!cmd) break;
      applyCommand(world, cmd);
    }
    applyCommand(world, { type: 'EndTurn' });
  }
}

function report(world, result) {
  const log = world.resource('EventLog');
  const count = (type) => log.filter((e) => e.type === type).length;
  return {
    outcome: result,
    rounds: world.resource('Turn').round,
    conquests: count('Conquered'),
    rebellions: count('Rebelled'),
  };
}
