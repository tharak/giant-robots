// Maps in Konkr's save format, so a map made in Konkr's map editor opens here, and one of ours
// opens in Konkr. Konkr (release 2.38.7) saves a map as the text `konkrmap.v7.` followed by its game
// state: `json.` and the JSON, or `gz.` and the gzipped JSON in base64 (an older form, base64 with
// no tag, is LZUTF8). The state is
//   { map: { width, height, name, description, levelId, plugins }, version: 7,
//     regions: [{ id, name, hexes }], factions: [{ id, name, themeIndex, controller, regions }],
//     pawns: [{ id, type, hex, count? }], ruleSet, currentPhase }
// A hex is row * 100 + column, row 0 at the top, and odd rows sit half a hex to the left. Land is
// any hex in a region and water every other hex; a faction owns regions, faction 0 being nature
// (no one). Forests, towns, units and coins are pawns on hexes.
//
// What maps to what:
//   ~ water         a hex in no region
//   . land          a hex of nature's region
//   ^ mountain      a nature hex with a forest pawn (Konkr has no mountains; its forests block too)
//   1 to 6 homes    the regions of factions 1 to 6, faction 1 the player. On export each home also
//                   gets the base (town, with its coins) and units this game starts it with. On
//                   import the player's faction is home 1 and the other factions that hold land,
//                   in order, are homes 2 on: a faction that holds nothing is left out.
//   r R z l h       bandit, camp, zombie, ladder zombie, haunted town
// A home's towns, units and coins are kept apart from the letters, so the island starts as Konkr's
// does: `bases` ([row, column] of its rows) are the homes' towns, where their motherships start;
// `units` ([row, column, pawn]) the homes' villagers, pikemen, knights, heroes and castles (towers);
// `coins` ([row, column, count]) the coins on a home's town, a camp or a haunted town, which the
// mothership, rebel base or haunted base there holds. Then
//   `things` ([row, column, pawn, coins]): what belongs to no one (sim NATURE): chests, presents,
//            bunnies, spawners and refuges, with the coins on them;
//   `features` ([row, column, kind, coins]): what lies on a hex (territory.featureAt): a swamp is a
//            nebula, a gold mine a mine, town ruins and a town of no one a derelict (with its coins).
//   `loot` ([row, column, count]): coins on bare ground or a mine, for the first unit there;
//   `mana` ([row, column, count]): a necromancer's mana, kept by its mothership nearest it;
//   `undead` ([home, ...]): the homes of Konkr's undead factions (necromancers, sim isUndead).
// Nothing is dropped but the hexes of factions past the ones this game has; the import says how
// many.

import { islandGame } from '../sim/scenario.js';
import { snapshot } from '../sim/rules.js';
import { KONKR_PAWN } from '../sim/konkr.js';
import { FACTIONS } from '../sim/constants.js';
import { TERRAIN } from '../map/mapgen.js';
import { toOffset, neighbors, key } from '../core/hex.js';

/** The start of every Konkr map text. */
export const KONKR_MAP = /^konkrmap\.v(\d+)\./;
/** The newest map version Konkr writes, and the one this module writes. */
const VERSION = 7;

/** The Konkr pawn of each extra map letter, and back. */
const PAWN_OF_LETTER = { r: 'bandit', R: 'camp', z: 'zombie', l: 'ladder-zombie', h: 'haunted-town' };
const LETTER_OF_PAWN = Object.fromEntries(Object.entries(PAWN_OF_LETTER).map(([ch, pawn]) => [pawn, ch]));
/** The Konkr pawns a home starts with that this game has as units: kept as the island's `units`. */
const UNIT_PAWNS = new Set(['villager', 'pikeman', 'knight', 'hero', 'castle', 'unique-hero', 'dread-knight']);
/** The Konkr pawns of no one that this game has as nature's (NATURE): kept as the island's `things`. */
const THING_PAWNS = new Set(['chest', 'present', 'bunny', 'spawner', 'refuge']);
/** The Konkr pawns that lie on a hex (territory.featureAt): kept as the island's `features`. */
const FEATURE_OF_PAWN = { swamp: 'nebula', 'gold-mine': 'mine', 'town-ruins': 'derelict' };
const PAWN_OF_FEATURE = Object.fromEntries(Object.entries(FEATURE_OF_PAWN).map(([pawn, kind]) => [kind, pawn]));

/** Whether `text` is a Konkr map. */
export function isKonkrMap(text) {
  return KONKR_MAP.test(text.trim());
}

/**
 * The rows of a map have their line 0 at the top, as Konkr's rows do, but this game's odd hex rows
 * (counted from the bottom line) sit half a hex right, and Konkr's odd rows half a hex left. So a
 * map with an odd number of lines starts at Konkr row 1: then each line has the same neighbours
 * in both games. Columns stay as they are.
 */
function konkrRowOffset(lines) {
  return lines % 2;
}

/** The Konkr text of the map `island` ({ name, blurb, rows }), as it starts in this game. */
export function islandToKonkrText(island) {
  return `konkrmap.v${VERSION}.json.${JSON.stringify(islandToKonkr(island))}`;
}

/**
 * The Konkr state of the map `island` ({ name, blurb, rows }): the game this map starts, with the
 * bases, units and coins this game places on it.
 */
export function islandToKonkr(island) {
  const lines = island.rows.length;
  const offset = konkrRowOffset(lines);
  const world = islandGame({ ...island, id: 'konkr-export' });
  // islandMap puts the last line on hex row 0.
  const hexId = (h) => {
    const { col, row } = toOffset(h);
    return (lines - 1 - row + offset) * 100 + col;
  };

  let nextPawn = 1;
  const pawns = [];
  const pawn = (type, h, extra = {}) => pawns.push({ id: nextPawn++, type, hex: hexId(h), ...extra });

  // Land, by owner: a home's tiles are its faction's (1 to 6); everything else is nature's.
  const land = [];
  for (const id of world.query('HexPos', 'TileTerrain', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const terrain = world.get(id, 'TileTerrain').terrain;
    if (terrain === TERRAIN.BELOW_LAND) continue;
    const owner = world.get(id, 'Owner').owner;
    const faction = terrain === TERRAIN.LAND && owner !== null && owner < FACTIONS ? owner + 1 : 0;
    land.push({ h, faction });
    if (terrain === TERRAIN.ABOVE_LAND) pawn('forest', h);
  }

  // A faction's land is a region for each connected patch of it; nature's is one region, as in Konkr.
  const regions = [];
  const factionRegions = Array.from({ length: FACTIONS + 1 }, () => []);
  const addRegion = (faction, hexes, name) => {
    const id = regions.length + 1;
    regions.push({ id, name, hexes: hexes.map(hexId) });
    factionRegions[faction].push(id);
  };
  const nature = land.filter((t) => t.faction === 0).map((t) => t.h);
  if (nature.length) addRegion(0, nature, 'land');
  for (let f = 1; f <= FACTIONS; f++) {
    patches(land.filter((t) => t.faction === f).map((t) => t.h)).forEach((hexes, i) => addRegion(f, hexes, `Home ${f}${i ? ` (${i + 1})` : ''}`));
  }

  // What lies on the hexes: nebulas, gold mines and derelicts (with a derelict's coins).
  for (const id of world.query('HexPos', 'Feature')) {
    const h = world.get(id, 'HexPos').hex;
    const { kind, coins } = world.get(id, 'Feature');
    // A derelict holding coins is a town of no one in Konkr; one with none, its town ruins.
    pawn(kind === 'derelict' && coins > 0 ? 'town' : PAWN_OF_FEATURE[kind], h);
    if (coins > 0) pawn('coins', h, { count: coins });
  }
  // Coins lying loose.
  for (const id of world.query('HexPos', 'Loot')) pawn('coins', world.get(id, 'HexPos').hex, { count: world.get(id, 'Loot').coins });

  // The units and bases this game starts with, and the coins each holds.
  for (const u of snapshot(world)) {
    const type = KONKR_PAWN[u.tier];
    if (!type) continue;
    pawn(type, u.hex);
    if (u.coins > 0) pawn('coins', u.hex, { count: u.coins });
    // A necromancer's lair keeps its mana (up to 6: one more means its dread knight is out).
    const mana = Math.min(6, world.get(u.entity, 'Mana')?.count ?? 0);
    if (mana > 0) pawn('mana', u.hex, { count: mana });
  }

  const factions = [{ id: 0, name: 'nature', themeIndex: 0, controller: 'none', regions: factionRegions[0] }];
  // Factions up to the last one with land: a map with three homes has three players.
  const last = Math.max(1, ...factionRegions.map((r, f) => (r.length ? f : 0)));
  for (let f = 1; f <= last; f++) {
    const undead = world.resource('Undead').has(f - 1);
    factions.push({ id: f, name: undead ? 'The Necromancers' : `Player ${f}`, themeIndex: f - 1, controller: f === 1 ? 'local-user' : 'ai', ...(undead ? { persona: 'lich' } : {}), regions: factionRegions[f] });
  }

  return {
    map: {
      width: Math.max(...island.rows.map((r) => r.length)),
      height: lines + offset,
      name: island.name ?? 'Island',
      description: island.blurb ?? '',
      levelId: customLevelId(),
      plugins: [],
    },
    version: VERSION,
    regions,
    factions,
    pawns,
    ruleSet: 'default',
    currentPhase: { turnNumber: 1, faction: 1, type: 'faction-turn', tappedUnits: [] },
  };
}

/** The connected patches of `hexes`, each a list of hexes. */
function patches(hexes) {
  const left = new Map(hexes.map((h) => [key(h), h]));
  const out = [];
  for (const start of hexes) {
    if (!left.has(key(start))) continue;
    left.delete(key(start));
    const patch = [start];
    for (let i = 0; i < patch.length; i++) {
      for (const n of neighbors(patch[i])) {
        if (left.has(key(n))) {
          patch.push(left.get(key(n)));
          left.delete(key(n));
        }
      }
    }
    out.push(patch);
  }
  return out;
}

/** A new id for a custom Konkr island: `cl-` and 8 letters or digits, as Konkr makes them. */
function customLevelId() {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let id = 'cl-';
  for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

/**
 * The map in the Konkr text `text`, as { name, blurb, rows, notes }: `notes` lists what could not
 * be brought over. Throws when the text is not a Konkr map this can read.
 */
export async function konkrTextToIsland(text) {
  return konkrToIsland(await readKonkrText(text));
}

/** The Konkr state in the map text `text`, whichever of Konkr's encodings it uses. */
export async function readKonkrText(text) {
  const trimmed = text.trim();
  const m = trimmed.match(KONKR_MAP);
  if (!m) throw new Error('not a Konkr map: it should start with konkrmap.v7.');
  if (Number(m[1]) > VERSION) throw new Error(`a newer Konkr map (version ${m[1]}) than this can read (${VERSION})`);
  const body = trimmed.slice(m[0].length);
  try {
    if (body.startsWith('json.')) return JSON.parse(body.slice(5));
    if (body.startsWith('gz.')) return JSON.parse(await gunzip(fromBase64(body.slice(3))));
    return JSON.parse(lzutf8(fromBase64(body)));
  } catch {
    throw new Error('the Konkr map text is damaged or cut short');
  }
}

/**
 * The map of the Konkr state `state`, as { name, blurb, rows, bases?, notes }: `bases` lists the
 * homes' towns as [row, column] of `rows`, where their bases start.
 */
export function konkrToIsland(state) {
  if (!state || !Array.isArray(state.regions) || !Array.isArray(state.factions) || !Array.isArray(state.pawns)) {
    throw new Error('the Konkr map has no regions, factions or pawns');
  }
  const notes = [];
  const factionOf = new Map();
  for (const f of state.factions) for (const r of f.regions ?? []) factionOf.set(r, f.id);
  const homeOf = konkrHomes(state);
  const cells = new Map();
  let lostHomes = 0;
  for (const region of state.regions) {
    const faction = factionOf.get(region.id) ?? 0;
    const home = homeOf.get(faction);
    if (faction !== 0 && home === undefined) lostHomes += region.hexes.length;
    for (const id of region.hexes) cells.set(id, home === undefined ? '.' : String(home));
  }
  if (lostHomes) notes.push(`${lostHomes} hexes of Konkr factions past the ${FACTIONS} this game can have became neutral land`);
  const dropped = new Map();
  // Each town of a home is where that home's base starts, as [row, column] of `rows`.
  const regionOfHex = new Map(state.regions.flatMap((g) => g.hexes.map((id) => [id, g.id])));
  const bases = [];
  const units = [];
  const coins = [];
  const things = [];
  const features = [];
  const loot = [];
  const mana = [];
  const at = (p) => [Math.floor(p.hex / 100), p.hex % 100];
  const inHome = (p) => homeOf.has(factionOf.get(regionOfHex.get(p.hex)) ?? 0);
  // What stands on each hex, for the coins: a town's go to its base, a camp's to its rebel base.
  // A hex's coins, and what holds them: the pawn that occupies the hex (not its swamp or mine).
  const coinsOn = new Map(state.pawns.filter((p) => p.type === 'coins' && (p.count ?? 0) > 0).map((p) => [p.hex, p.count]));
  const holder = new Map(state.pawns.filter((p) => p.type !== 'coins' && !FEATURE_OF_PAWN[p.type] && p.type !== 'forest').map((p) => [p.hex, p.type]));
  const held = new Set();
  const keep = (p) => {
    if (coinsOn.has(p.hex)) held.add(p.hex);
    return coinsOn.get(p.hex) ?? 0;
  };
  for (const p of state.pawns) {
    const ch = p.type === 'forest' ? '^' : LETTER_OF_PAWN[p.type];
    if (ch) {
      cells.set(p.hex, ch);
      // A camp's or a haunted town's coins go to the rebel base or haunted base on it.
      if (coinsOn.has(p.hex) && (p.type === 'camp' || p.type === 'haunted-town')) coins.push([...at(p), keep(p)]);
    } else if (p.type === 'town' && inHome(p)) {
      bases.push(at(p));
      if (coinsOn.has(p.hex)) coins.push([...at(p), keep(p)]);
    } else if (p.type === 'town') features.push([...at(p), 'derelict', keep(p)]); // a town of no one
    else if (UNIT_PAWNS.has(p.type) && inHome(p)) units.push([...at(p), p.type]);
    else if (THING_PAWNS.has(p.type)) things.push([...at(p), p.type, keep(p)]);
    else if (FEATURE_OF_PAWN[p.type]) features.push([...at(p), FEATURE_OF_PAWN[p.type], 0]);
    else if (p.type === 'mana' && (p.count ?? 0) > 0) mana.push([...at(p), p.count]);
    else if (p.type !== 'coins' && p.type !== 'mana') dropped.set(p.type, (dropped.get(p.type) ?? 0) + 1);
  }
  // Coins nothing here holds (on a mine, or on bare ground) lie loose, for the first unit there.
  for (const [hex, n] of coinsOn) if (!held.has(hex)) loot.push([Math.floor(hex / 100), hex % 100, n]);
  // The homes of Konkr's undead factions (the lich persona): necromancers, with mana, not coins.
  const undead = state.factions.filter((f) => f.persona === 'lich' && homeOf.has(f.id)).map((f) => homeOf.get(f.id));
  if (dropped.size) {
    notes.push(`left out: ${[...dropped].map(([t, n]) => `${n} ${t}`).join(', ')}`);
  }

  const ids = [...cells.keys()];
  const height = Math.max(state.map?.height ?? 0, ...ids.map((id) => Math.floor(id / 100) + 1));
  const width = Math.max(state.map?.width ?? 0, ...ids.map((id) => (id % 100) + 1));
  // An odd number of Konkr rows gets a line of sea below, so the rows keep their neighbours.
  const lines = height + (height % 2);
  const rows = Array.from({ length: lines }, (_, r) =>
    Array.from({ length: width }, (_, c) => cells.get(r * 100 + c) ?? '~').join(''),
  );
  const byHex = (a, b) => a[0] - b[0] || a[1] - b[1];
  bases.sort(byHex);
  units.sort(byHex);
  coins.sort(byHex);
  things.sort(byHex);
  features.sort(byHex);
  loot.sort(byHex);
  mana.sort(byHex);
  // A map with towns starts as Konkr has it: its units and coins, even none.
  const start = bases.length ? { bases, units, coins } : {};
  if (things.length) start.things = things;
  if (features.length) start.features = features;
  if (loot.length) start.loot = loot;
  if (mana.length) start.mana = mana;
  if (undead.length) start.undead = undead.sort((a, b) => a - b);
  return { name: state.map?.name || 'Konkr island', blurb: state.map?.description ?? '', rows, ...start, notes };
}

/**
 * Which home (1 to FACTIONS) each Konkr faction becomes: the player's faction (the local user,
 * else faction 1) is home 1, and the next factions that hold land, in order, the other homes.
 * Factions past that, and nature, get none.
 */
export function konkrHomes(state) {
  const holds = (f) => f.id !== 0 && (f.regions ?? []).some((r) => state.regions.some((g) => g.id === r && g.hexes.length > 0));
  const players = state.factions.filter(holds);
  const you = players.find((f) => f.controller === 'local-user') ?? players.find((f) => f.id === 1) ?? players[0];
  const order = you ? [you, ...players.filter((f) => f !== you)] : players;
  return new Map(order.slice(0, FACTIONS).map((f, i) => [f.id, i + 1]));
}

function fromBase64(text) {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/**
 * Decodes LZUTF8, the compression of older Konkr maps: UTF-8 text in which a byte 110LLLLL or
 * 111LLLLL followed by a byte below 128 is a pointer that repeats L bytes from 1 or 2 bytes of
 * distance back.
 */
function lzutf8(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    let length = 0;
    let distance = 0;
    if (b >> 5 === 6 && i + 1 < bytes.length && bytes[i + 1] < 128) {
      length = b & 31;
      distance = bytes[i + 1];
      i += 2;
    } else if (b >> 5 === 7 && i + 2 < bytes.length && bytes[i + 1] < 128) {
      length = b & 31;
      distance = (bytes[i + 1] << 8) | bytes[i + 2];
      i += 3;
    } else {
      out.push(b);
      i += 1;
      continue;
    }
    const start = out.length - distance;
    for (let k = 0; k < length; k++) out.push(out[start + k]);
  }
  return new TextDecoder().decode(new Uint8Array(out));
}
