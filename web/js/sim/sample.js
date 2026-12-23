// The sample map: one island with every kind of unit, to look at them.
// Most of it is the player's (faction 0): its mothership, a tower and robots with pilots of several levels. A rival
// (faction 1) holds the east, with a mothership, a robot and a tower, so two sides' fences meet
// at a border. Between them lies a strip of land no one holds, with the
// aliens and a scavenger. The outermost ring is a border of asteroids. The sample
// screen (app.js) lets you move any unit anywhere (moveSampleUnit).

import { within, distance, sameHex, key } from '../core/hex.js';
import { openWorld } from './world.js';
import { spawnUnit, spawnBase, spawnHauntedBase, placeUnit, canMoveAtAll, unitSnapshot, standing } from './rules.js';
import * as territory from './territory.js';
import { UnitType } from './tier.js';
import { TERRAIN } from '../map/mapgen.js';
import { START_COINS, FACTIONS, ZOMBIES, SCAVENGERS } from './constants.js';

/** The faction whose units the sample shows first: the player's. */
export const SAMPLE_FACTION = 0;
/** The rival on the sample map. */
const RIVAL = 1;
/** Radius of the island; the ring round it is the border. */
const MAP_RADIUS = 7;
const T = UnitType;

/** Where each unit starts, as [q, r, side, tier, its pilot's level]. The player's west, the strip of no one, the rival's east. */
const UNITS = [
  [-3, 0, SAMPLE_FACTION, T.BASE],
  [-5, 2, SAMPLE_FACTION, T.ROBOT, 1],
  [-3, 3, SAMPLE_FACTION, T.ROBOT, 4],
  [-1, 2, SAMPLE_FACTION, T.ROBOT, 8],
  [-1, -1, SAMPLE_FACTION, T.ROBOT, 18],
  [-4, -2, SAMPLE_FACTION, T.TOWER],
  [1, 3, ZOMBIES, T.ZOMBIE],
  [0, 5, ZOMBIES, T.LADDER_ZOMBIE],
  [2, -1, ZOMBIES, T.HOST],
  [2, 3, ZOMBIES, T.HAUNTED_BASE],
  [1, 1, SCAVENGERS, T.SCAVENGER],
  [4, -1, RIVAL, T.BASE],
  [4, 2, RIVAL, T.ROBOT, 8],
  [5, -4, RIVAL, T.TOWER],
];

/** Who holds the land at a hex: the player west of the strip, the rival east of it, no one in it. */
function ownerAt(hex) {
  if (hex.q <= 0) return SAMPLE_FACTION;
  if (hex.q >= 3) return RIVAL;
  return null;
}

/** The sample world: the island, its owners and every unit on it. */
export function sampleWorld() {
  const centre = { q: 0, r: 0 };
  const tiles = within(centre, MAP_RADIUS + 1).map((hex) => ({
    hex,
    terrain: distance(hex, centre) > MAP_RADIUS ? TERRAIN.ABOVE_LAND : TERRAIN.LAND,
  }));
  const world = openWorld(tiles, 2);
  // A sandbox: any unit can be picked up at any time and put on any free land hex (session.js held).
  world.setResource('Sandbox', true);
  for (const t of tiles) {
    if (t.terrain === TERRAIN.LAND) territory.setOwner(world, t.hex, ownerAt(t.hex));
  }
  for (const [q, r, side, tier, level] of UNITS) {
    const h = { q, r };
    if (tier === T.BASE) spawnBase(world, side, h, START_COINS);
    else if (tier === T.HAUNTED_BASE) spawnHauntedBase(world, h, 0);
    else spawnUnit(world, side, h, tier, false, 0, { level });
  }
  return world;
}

/** The unit on `h`, or a wreck if none stands there, or undefined. */
export function unitAt(world, h) {
  const there = world.query('HexPos', 'Unit').filter((id) => sameHex(world.get(id, 'HexPos').hex, h));
  return there.find((id) => !isWreck(world, id)) ?? there[0];
}
const isWreck = (world, id) => Boolean(world.get(id, 'Robot')?.wreck);

/** Whether `h` is a land hex with no unit on it: where a sandbox unit may be put. */
export function isFreeLand(world, h) {
  const tile = territory.tileEntity(world, h);
  return tile !== undefined && world.get(tile, 'TileTerrain').terrain === TERRAIN.LAND && !standing(world).some((u) => sameHex(u.hex, h));
}

/** Every free land hex (isFreeLand): where a unit of a sandbox world can go (moveSampleUnit). */
export function freeLandHexes(world) {
  const taken = new Set(standing(world).map((u) => key(u.hex)));
  const out = [];
  for (const t of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(t, 'HexPos').hex;
    if (world.get(t, 'TileTerrain').terrain === TERRAIN.LAND && !taken.has(key(h))) out.push(h);
  }
  return out;
}

/**
 * Moves the unit `id` to `h`, whatever the rules say, when `h` is free land: a faction's unit takes
 * the hex for its side, so its province grows with it. Returns whether it moved.
 */
export function moveSampleUnit(world, id, h) {
  // A unit with move 0 (a tower, a mothership) stays put: it may be picked for its card only.
  if (!isFreeLand(world, h) || !canMoveAtAll(unitSnapshot(world, id))) return false;
  const side = world.get(id, 'Side').side;
  if (side < FACTIONS) territory.setOwner(world, h, side);
  placeUnit(world, id, h);
  return true;
}
