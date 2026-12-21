// The sample map: one island with every unit a faction has, to look at them.
// Most of it is the player's (faction 0): its mothership and one of each of its units. A rival
// (faction 1) holds the east, with a mothership, a robot and a tower, so two sides' fences meet
// at a border. Between them lies a strip of land no one holds, with a rebel, a rebel base and the
// aliens (a zombie and a ladder zombie). The outermost ring is a border of asteroids. The sample
// screen (app.js) lets you move any unit anywhere (moveSampleUnit).

import { within, distance, sameHex, key } from '../core/hex.js';
import { openWorld } from './world.js';
import { spawnUnit, spawnBase, spawnRebelBase, placeUnit, canMoveAtAll, unitSnapshot } from './rules.js';
import * as territory from './territory.js';
import { UnitType } from './tier.js';
import { TERRAIN } from '../map/mapgen.js';
import { START_COINS, FACTIONS, REBELS, ZOMBIES } from './constants.js';

/** The faction whose units the sample shows first: the player's. */
export const SAMPLE_FACTION = 0;
/** The rival on the sample map. */
const RIVAL = 1;
/** Radius of the island; the ring round it is the border. */
const MAP_RADIUS = 7;
const T = UnitType;

/** Where each unit starts, as [q, r, side, tier]. The player's west, the strip of no one, the rival's east. */
const UNITS = [
  [-3, 0, SAMPLE_FACTION, T.BASE],
  [-5, 2, SAMPLE_FACTION, T.VILLAGER],
  [-3, 3, SAMPLE_FACTION, T.PIKEMAN],
  [-1, 2, SAMPLE_FACTION, T.KNIGHT],
  [-1, -1, SAMPLE_FACTION, T.HERO],
  [-4, -2, SAMPLE_FACTION, T.TOWER],
  [-2, -3, SAMPLE_FACTION, T.ARCHER],
  [0, -4, SAMPLE_FACTION, T.UNIQUE_HERO],
  [-6, 4, SAMPLE_FACTION, T.DREAD_KNIGHT],
  [1, 0, REBELS, T.REBEL],
  [2, -4, REBELS, T.REBEL_BASE],
  [1, 3, ZOMBIES, T.ZOMBIE],
  [0, 5, ZOMBIES, T.LADDER_ZOMBIE],
  [4, -1, RIVAL, T.BASE],
  [4, 2, RIVAL, T.KNIGHT],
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
  for (const [q, r, side, tier] of UNITS) {
    const h = { q, r };
    if (tier === T.BASE) spawnBase(world, side, h, START_COINS);
    else if (tier === T.REBEL_BASE) spawnRebelBase(world, h, 0);
    else spawnUnit(world, side, h, tier, false);
  }
  return world;
}

/** The unit on `h`, or undefined. */
export function unitAt(world, h) {
  return world.query('HexPos', 'Unit').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
}

/** Whether `h` is a land hex with no unit on it: where a sandbox unit may be put. */
export function isFreeLand(world, h) {
  const tile = territory.tileEntity(world, h);
  return tile !== undefined && world.get(tile, 'TileTerrain').terrain === TERRAIN.LAND && unitAt(world, h) === undefined;
}

/** Every free land hex (isFreeLand): where a unit of a sandbox world can go (moveSampleUnit). */
export function freeLandHexes(world) {
  const taken = new Set(world.query('HexPos', 'Unit').map((id) => key(world.get(id, 'HexPos').hex)));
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
