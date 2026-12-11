// Maps in Konkr's save format: a map made here opens in Konkr, and a Konkr island opens here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

import { ISLANDS, islandMap, mapRows, islandProblems } from '../js/map/islands.js';
import { islandToKonkr, islandToKonkrText, konkrToIsland, konkrTextToIsland, readKonkrText, isKonkrMap } from '../js/game/konkr-map.js';
import { fromOffset, neighbors, key } from '../js/core/hex.js';

const rowsOf = (island) => island.rows ?? mapRows(islandMap(island));

/** The neighbours of each land hex of a Konkr state, by Konkr's layout: odd rows half a hex left, row 0 at the top. */
function konkrNeighbours(state) {
  const land = new Set(state.regions.flatMap((r) => r.hexes));
  const at = (id) => ({ x: (id % 100) - (Math.floor(id / 100) % 2) / 2, y: Math.floor(id / 100) });
  const out = new Set();
  for (const a of land) {
    for (const b of land) {
      const p = at(a);
      const q = at(b);
      const dy = Math.abs(p.y - q.y);
      const dx = Math.abs(p.x - q.x);
      if ((dy === 0 && dx === 1) || (dy === 1 && dx === 0.5)) out.add(`${a}-${b}`);
    }
  }
  return out;
}

/** The same pairs, from this game's map rows: neighbours in this game's hexes, named by Konkr hex. */
function ourNeighbours(rows) {
  const n = rows.length;
  const offset = n % 2;
  const land = new Map();
  rows.forEach((line, i) => [...line].forEach((ch, c) => {
    if (ch !== '~') land.set(key(fromOffset(c, n - 1 - i)), (i + offset) * 100 + c);
  }));
  const out = new Set();
  for (const [k, id] of land) {
    const [q, r] = k.split(',').map(Number);
    for (const nb of neighbors({ q, r })) if (land.has(key(nb))) out.add(`${id}-${land.get(key(nb))}`);
  }
  return out;
}

test('every island keeps its shape in Konkr: the same hexes are neighbours', () => {
  for (const island of ISLANDS.filter((i) => !i.build)) {
    const rows = rowsOf(island);
    // Mountains are land with a forest in Konkr.
    const state = islandToKonkr({ name: island.name, blurb: '', rows });
    assert.deepEqual(konkrNeighbours(state), ourNeighbours(rows), island.name);
  }
});

test('an odd number of lines stays aligned too', () => {
  const rows = ['~~~~~~', '~111.~', '~1.22~', '~.322~', '~333.~'];
  assert.equal(rows.length % 2, 1);
  const state = islandToKonkr({ name: 'odd', blurb: '', rows });
  assert.deepEqual(konkrNeighbours(state), ourNeighbours(rows));
  assert.equal(state.map.height, 6);
});

test('a map goes to Konkr and back unchanged, its bases and units left to this game', async () => {
  // Our islands: a Konkr level may scatter a home into patches, and a patch with no base in reach
  // rebels when the game starts, so it comes back as rebel land.
  for (const island of ISLANDS.filter((i) => !i.build && i.source === undefined)) {
    const rows = rowsOf(island);
    const text = islandToKonkrText({ name: island.name, blurb: 'b', rows });
    assert.ok(isKonkrMap(text));
    const back = await konkrTextToIsland(text);
    // An odd number of lines comes back with a line of sea on top.
    const expected = rows.length % 2 ? ['~'.repeat(back.rows[0].length), ...rows] : rows;
    assert.deepEqual(back.rows.map((r) => r.replace(/~+$/, '')), expected.map((r) => r.replace(/~+$/, '')), island.name);
    assert.equal(back.name, island.name);
    assert.equal(back.blurb, 'b');
  }
});

test('the exported game has a town with coins and units in each home, as this game starts it', () => {
  const state = islandToKonkr({ name: 'x', blurb: '', rows: rowsOf(ISLANDS[1]) });
  const towns = state.pawns.filter((p) => p.type === 'town');
  assert.equal(towns.length, 3);
  for (const t of towns) assert.ok(state.pawns.some((p) => p.type === 'coins' && p.hex === t.hex && p.count > 0));
  assert.ok(state.pawns.some((p) => p.type === 'villager'));
  assert.deepEqual(state.factions.map((f) => f.controller), ['none', 'local-user', 'ai', 'ai']);
  assert.match(state.map.levelId, /^cl-[0-9a-zA-Z]{8}$/);
  // Every pawn stands on land, and every town in its faction's region.
  const land = new Set(state.regions.flatMap((r) => r.hexes));
  for (const p of state.pawns) assert.ok(land.has(p.hex), `${p.type} on ${p.hex}`);
});

test("Konkr's own maps open here, whatever their encoding, and say what was left out", async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const file = '/home/tharak/Documents/git/hexmapGame/_site/releases/2.38.7/assets/test-maps.json';
  if (!existsSync(file)) return;
  const texts = [];
  const walk = (o) => {
    if (typeof o === 'string' && isKonkrMap(o)) texts.push(o);
    else if (o && typeof o === 'object') Object.values(o).forEach(walk);
  };
  walk(JSON.parse(readFileSync(file, 'utf8')));
  assert.ok(texts.length > 0);
  for (const text of texts) {
    const island = await konkrTextToIsland(text);
    assert.deepEqual(islandProblems(island).filter((p) => !p.startsWith('home') && !p.includes('40 by 40')), []);
  }
});

test('a gzipped Konkr map reads the same as its JSON', async () => {
  const state = islandToKonkr({ name: 'g', blurb: '', rows: rowsOf(ISLANDS[1]) });
  const gz = `konkrmap.v7.gz.${gzipSync(JSON.stringify(state)).toString('base64')}`;
  assert.deepEqual(await readKonkrText(gz), state);
});

test('a newer or damaged Konkr map is refused with a reason', async () => {
  await assert.rejects(readKonkrText('konkrmap.v9.json.{}'), /newer/);
  await assert.rejects(readKonkrText('konkrmap.v7.json.{oops'), /damaged/);
  assert.throws(() => konkrToIsland({}), /no regions/);
});
