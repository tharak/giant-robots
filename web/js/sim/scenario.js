// Starting positions: three factions, each with a home region, a base holding coins,
// and two villagers. Everything else is neutral.

import { compareHex, distance, within, sameHex } from '../core/hex.js';
import { generate, TERRAIN } from '../map/mapgen.js';
import { evenStarts, startIn } from '../map/even-starts.js';
import { formulaMap } from '../map/formulas.js';
import { starterMap, STARTER_SEED, HOMES, ISLAND_HOMES, REBEL_PATCH } from '../map/starter.js';
import { islandMap } from '../map/islands.js';
import { COLS, ROWS, START_COINS, START_UNITS, REBELS, ZOMBIES, NATURE, FACTIONS } from './constants.js';
import { armyPool } from './roster.js';
import { named } from './robots.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, spawnHauntedBase, PRESENT_COINS, MANA_TO_SUMMON, isUndead, enlist, removeUnit } from './rules.js';
import { UnitType, priceOf, LADDER } from './tier.js';
import { beginFaction } from './economy.js';
import { openWorld } from './world.js';
import { factionsPlaying } from './orders.js';
import { refreshSight } from './vision.js';
import * as territory from './territory.js';

/**
 * A fresh game for `seed`, with turn 1 of the player begun. Seed STARTER_SEED is the fixed
 * starter map; any other seed makes a random map, `cols` by `rows` hexes (skirmishMap).
 */
export function skirmish(seed, cols = COLS, rows = ROWS) {
  if (seed === STARTER_SEED) return starter();
  const map = skirmishMap(seed, cols, rows);
  return setUp(map, map.homes);
}

/**
 * The random map of `seed`: its terrain from the generator (map/mapgen.js), and three equal starts
 * (map/even-starts.js), one in each of the home regions territory.homeRegions picks. Every start
 * has the same land, so the same minerals and income: only the terrain is left to chance.
 */
export function skirmishMap(seed, cols = COLS, rows = ROWS) {
  const map = generate(seed, cols, rows);
  const bases = [];
  for (const region of territory.homeRegions(map)) {
    const b = startIn(map, region, bases);
    if (!b) throw new Error('the map has no room for a start');
    bases.push(b);
  }
  return evenStarts(map, bases);
}

/** A fresh game on the map formula `id` draws for `seed` (map/formulas.js), with turn 1 begun. */
export function formulaGame(id, seed = 1) {
  const map = formulaMap(id, seed);
  return setUp(map, map.homes);
}

/**
 * A fresh game on `island` (an entry of ISLANDS, or a map imported from Konkr in the same shape),
 * with turn 1 of the player begun. Home region 1 goes to you, and homes 2 to 6 to the rivals.
 */
export function islandGame(island) {
  if (island.starter) return starter();
  const map = islandMap(island);
  const world = setUp(map, ISLAND_HOMES);
  for (const { hex, kind } of map.extras) {
    if (kind === 'rebel') spawnUnit(world, REBELS, hex, UnitType.REBEL, false);
    else if (kind === 'rebelBase') spawnRebelBase(world, hex, coinsAt(map, hex));
    else if (kind === 'hauntedBase') spawnHauntedBase(world, hex, coinsAt(map, hex));
    else spawnUnit(world, ZOMBIES, hex, kind, false);
  }
  return world;
}

/**
 * A fresh game: on `island` when it is given (or the world its `build` makes, for a tutorial
 * lesson), else on the map of `seed` (see skirmish).
 */
export function startWorld(seed, island = null) {
  // A tutorial lesson builds its own world.
  if (island?.build) return island.build();
  if (island?.formula) return formulaGame(island.formula, island.seed ?? 1);
  return island ? islandGame(island) : skirmish(seed);
}

/** The fixed starter map, with a small rebel patch on neutral ground. */
export function starter() {
  const map = starterMap();
  const world = setUp(map, HOMES);
  const { villager, base } = REBEL_PATCH;
  spawnUnit(world, REBELS, villager, UnitType.REBEL, false);
  spawnRebelBase(world, base, 0);
  return world;
}

/**
 * Lays the factions onto `map`: each home region becomes a faction, the first the player's, with a
 * base and two villagers (fewer when the home has no room for two). A Konkr island (one whose map
 * has `units`) starts as in Konkr instead: its units where Konkr has them, and each base holding
 * the coins of its town. The bases start on the
 * map's `bases` in the home (a Konkr map's towns), every one of them, the villagers by the first;
 * a home with none gets one base on its middle hex. A home with no land is left out, and its
 * faction with it.
 */
function setUp(map, homes) {
  const world = openWorld(map.tiles, map.seed);
  // Each faction's first units: with a roster, they are its first recruits (withRosters).
  const starters = [];
  world.setResource('Starters', starters);
  // Konkr's necromancers: these homes' factions are undead (rules.js isUndead), set before their
  // motherships are made, which makes those lairs that gather mana.
  for (const home of map.undead ?? []) {
    const faction = homes.indexOf(home);
    if (faction >= 0) world.resource('Undead').add(faction);
  }
  homes.forEach((region, faction) => {
    if (!map.tiles.some((t) => t.region === region && t.terrain === TERRAIN.LAND)) return;
    for (const t of map.tiles) {
      if (t.region === region && t.terrain === TERRAIN.LAND) territory.setOwner(world, t.hex, faction);
    }
    const regionAt = (h) => map.tiles.find((t) => sameHex(t.hex, h))?.region;
    const given = (map.bases ?? []).filter((h) => regionAt(h) === region && territory.isLand(world, h));
    const bases = given.length ? given : [territory.regionCentreHex(map, region)];
    // A Konkr island's motherships hold the coins Konkr gives their towns; others start with START_COINS.
    for (const h of bases) spawnBase(world, faction, h, map.units ? coinsAt(map, h) : START_COINS);
    if (map.units) return;
    const base = bases[0];
    for (const spot of unitSpots(world, base, faction, START_UNITS)) {
      starters.push(spawnUnit(world, faction, spot, UnitType.VILLAGER, false));
    }
  });
  // A Konkr island's units: each on its hex, its home's.
  for (const { hex, pawn } of map.units ?? []) {
    const owner = territory.ownerAt(world, hex);
    if (owner === null || !territory.isLand(world, hex) || snapshot(world).some((u) => sameHex(u.hex, hex))) continue;
    const id = spawnUnit(world, owner, hex, UNIT_OF_PAWN[pawn], false);
    // A unit of the ladder Konkr gives a faction is one of its first units too (withRosters).
    if (LADDER.includes(UNIT_OF_PAWN[pawn])) starters.push(id);
  }
  bindNecromancers(world, map);
  // And what belongs to no one: chests, presents, bunnies, spawners and refuges, with their coins
  // (a bunny and a present hold the coins they are worth to whoever takes them).
  for (const { hex, pawn, coins } of map.things ?? []) {
    if (!territory.isLand(world, hex) || snapshot(world).some((u) => sameHex(u.hex, hex))) continue;
    const worth = pawn === 'bunny' || pawn === 'present' ? Math.max(coins, PRESENT_COINS) : coins;
    spawnUnit(world, NATURE, hex, THING_OF_PAWN[pawn], false, worth);
  }
  // A Konkr island is a save at the start of your first turn, its towns' coins already counted:
  // it starts there, with no income or upkeep run first (else units Konkr gives you more upkeep
  // for than your towns hold would rebel before you could move).
  // Every faction plays at once, so every faction's first turn begins together.
  if (!map.units) for (const f of factionsPlaying(world)) beginFaction(world, f);
  // What each faction sees in its first round.
  refreshSight(world);
  return world;
}

/**
 * The game is played with rosters (roster.js): `rosters` holds a list of recruits for each side, or
 * null for a side that buys plain units. A faction with a roster starts with no units but its
 * motherships (and its towers, and Konkr's unique heroes and dread knights): each of its first
 * units, however many the map gives it (two on our maps; on a Konkr island the 1/1s to 4/3s Konkr
 * places), is taken off, and its price goes to the faction's mothership nearest it, to buy it back
 * or call in a recruit. A faction with no mothership keeps its units. Changes `world` and returns it.
 */
/**
 * A battle: every faction in the game deploys from its pool (sim/roster.js armyPool), its first
 * units turned into the minerals to deploy them (withRosters). Changes `world` and returns it.
 */
export function withPools(world) {
  const seed = world.resource('Seed') ?? 1;
  const playing = factionsPlaying(world);
  return withRosters(world, Array.from({ length: FACTIONS }, (_, side) => (playing.includes(side) ? armyPool(seed, side) : null)));
}

export function withRosters(world, rosters) {
  world.setResource('Roster', rosters.map((list) => (list ? list.map((r) => ({ ...structuredClone(r), out: false })) : null)));
  const roster = world.resource('Roster');
  for (const id of world.resource('Starters') ?? []) {
    if (!world.has(id, 'Unit')) continue;
    const side = world.get(id, 'Side').side;
    if (!roster[side]) continue;
    const h = world.get(id, 'HexPos').hex;
    const base = world
      .query('Base', 'Side')
      .filter((b) => world.get(b, 'Side').side === side)
      .sort((a, b) => distance(world.get(a, 'HexPos').hex, h) - distance(world.get(b, 'HexPos').hex, h) || compareHex(world.get(a, 'HexPos').hex, world.get(b, 'HexPos').hex))[0];
    if (base === undefined) continue;
    world.get(base, 'Coins').coins += priceOf(world.get(id, 'Unit').tier);
    removeUnit(world, id);
  }
  refreshSight(world);
  return world;
}

/**
 * The mana on the map goes to the lair (an undead faction's mothership) nearest it, up to
 * MANA_TO_SUMMON. Each undead faction's dread knight is bound to its lair nearest it that has
 * none, which then holds MANA_TO_SUMMON + 1 (its knight is out, as necromancy has it).
 */
function bindNecromancers(world, map) {
  const lairs = () => world.query('HexPos', 'Mana', 'Side').map((id) => ({ id, hex: world.get(id, 'HexPos').hex, side: world.get(id, 'Side').side }));
  const nearest = (list, h) => [...list].sort((a, b) => distance(a.hex, h) - distance(b.hex, h) || compareHex(a.hex, b.hex))[0];
  for (const { hex, count } of map.mana ?? []) {
    const lair = nearest(lairs(), hex);
    if (lair) world.get(lair.id, 'Mana').count = Math.min(MANA_TO_SUMMON, world.get(lair.id, 'Mana').count + count);
  }
  const bound = new Set();
  for (const k of snapshot(world).filter((u) => u.tier === UnitType.DREAD_KNIGHT && isUndead(world, u.side))) {
    const lair = nearest(lairs().filter((l) => l.side === k.side && !bound.has(l.id)), k.hex);
    if (!lair) continue;
    bound.add(lair.id);
    world.insert(k.entity, 'Lair', { base: lair.id });
    world.get(lair.id, 'Mana').count = MANA_TO_SUMMON + 1;
  }
}

/** The Konkr pawns an island's `units` hold, as this game's units. */
const UNIT_OF_PAWN = {
  villager: UnitType.VILLAGER,
  pikeman: UnitType.PIKEMAN,
  knight: UnitType.KNIGHT,
  hero: UnitType.HERO,
  castle: UnitType.TOWER,
  'unique-hero': UnitType.UNIQUE_HERO,
  'dread-knight': UnitType.DREAD_KNIGHT,
};

/** The Konkr pawns an island's `things` hold, as nature's units. */
const THING_OF_PAWN = { chest: UnitType.CHEST, present: UnitType.PRESENT, bunny: UnitType.BUNNY, spawner: UnitType.SPAWNER, refuge: UnitType.REFUGE };

/** The coins an island's map puts on `h`: 0 if none. */
function coinsAt(map, h) {
  return (map.coins ?? []).find((c) => sameHex(c.hex, h))?.count ?? 0;
}

/** Free land hexes near a base, closest first, for a faction's first units: up to `count`, as many as there are. */
function unitSpots(world, base, faction, count) {
  const taken = snapshot(world).map((u) => u.hex);
  const spots = within(base, 2)
    .filter((h) => !sameHex(h, base) && territory.ownerAt(world, h) === faction)
    .filter((h) => territory.isLand(world, h) && !taken.some((t) => sameHex(t, h)))
    .sort((a, b) => distance(a, base) - distance(b, base) || compareHex(a, b));
  return spots.slice(0, count);
}

/** The size of a campaign's battlefield (fieldGame): smaller than a game's map, for two squads. */
export const FIELD_COLS = 20;
export const FIELD_ROWS = 14;

/**
 * A battle of the hangar's campaign (lab/campaign.js): a game like any other, on a small random map of `seed` with two
 * factions, the westmost and eastmost homes, each with its mothership. Each side's pool is its squad (`squads[side]`,
 * robot specs as hangar.js squad gives them), deployed from the mothership as in a game. A map with too little land
 * for two homes is passed over for the next.
 */
export function fieldGame(seed, squads) {
  for (let n = 0; ; n++) {
    let map;
    try {
      const raw = generate(seed + 100003 * n, FIELD_COLS, FIELD_ROWS);
      const regions = territory.homeRegions(raw);
      const bases = [];
      for (const region of [regions[0], regions[1]]) bases.push(startIn(raw, region, bases));
      if (bases.some((b) => !b)) continue;
      map = evenStarts(raw, bases);
    } catch {
      continue;
    }
    const world = setUp(map, map.homes);
    return withRosters(world, Array.from({ length: FACTIONS }, (_, side) => (squads[side] ? squads[side].map((spec, i) => ({ id: `c${side}-${i}`, tier: UnitType.VILLAGER, spec: named(spec) })) : null)));
  }
}
