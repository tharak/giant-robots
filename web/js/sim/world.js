// The turn structure and the one entry point the game uses to change the simulation:
// applyCommand. Everything the player or the AI does goes through it.

import { World } from '../ecs/world.js';
import { key } from '../core/hex.js';
import { Mulberry32 } from '../core/rng.js';
import { FACTIONS, MAX_ROUNDS } from './constants.js';
import { CommandError } from './errors.js';
import { newRelations } from './relations.js';
import { isHuman } from './players.js';
import { planningTurn, noOrders, giveOrder, markReady, step, aiOrders, planning, factionsPlaying, isReady } from './orders.js';

/**
 * A world holding the map's tiles and the resources every system needs. Callers place
 * factions and units on top.
 */
export function openWorld(tiles, seed) {
  const world = new World();
  world.setResource('Seed', seed >>> 0);
  world.setResource('Rng', new Mulberry32(Math.imul(seed >>> 0, 2654435761) + 1));
  // The dice of the fighting are their own, so they leave the game's other chances (the parasites'
  // steps) as they were.
  world.setResource('Dice', new Mulberry32(Math.imul(seed >>> 0, 1597334677) + 3));
  // Every faction plans its orders at once, then they play out (sim/orders.js).
  world.setResource('Turn', planningTurn(1));
  world.setResource('Orders', noOrders());
  world.setResource('EventLog', []);
  world.setResource('Relations', newRelations());
  const index = new Map();
  for (const tile of tiles) {
    const e = world.spawn({ HexPos: { hex: tile.hex }, TileTerrain: { terrain: tile.terrain, ground: tile.ground ?? null }, Owner: { owner: null }, Fenced: { by: [] }, HexCoins: { coins: 0 } });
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
    case 'Order':
      events = giveOrder(world, cmd.side, cmd.order);
      break;
    case 'Ready':
      events = markReady(world, cmd.side);
      break;
    case 'Step':
      events = step(world);
      break;
    default:
      throw new CommandError('NoSuchCommand');
  }
  world.resource('EventLog').push(...events);
  return events;
}

/** Units (the base among them) of each faction, but for its wrecks. */
export function unitsPerFaction(world) {
  return perFaction(world, world.query('Unit', 'Side').filter((id) => !world.get(id, 'Robot')?.wreck));
}

/** Bases of each faction. */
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

/** Plays a game to the end with the AI on every faction: each plans its orders, then they play out. */
export function playOut(world) {
  for (;;) {
    const result = outcome(world);
    if (result !== 'ongoing') return report(world, result);
    if (planning(world)) {
      for (const side of factionsPlaying(world)) {
        if (isReady(world, side)) continue;
        for (const order of aiOrders(world, side)) {
          try {
            applyCommand(world, { type: 'Order', side, order });
          } catch (e) {
            if (!(e instanceof CommandError)) throw e;
          }
        }
        applyCommand(world, { type: 'Ready', side });
      }
    } else {
      applyCommand(world, { type: 'Step' });
    }
  }
}

function report(world, result) {
  const log = world.resource('EventLog');
  const count = (type) => log.filter((e) => e.type === type).length;
  return {
    outcome: result,
    rounds: world.resource('Turn').round,
    conquests: count('Conquered'),
  };
}
