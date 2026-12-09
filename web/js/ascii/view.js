// The emoji view: the model as emoji, one emoji per hex. It reads the world only, so it shows
// whatever the model holds at the time. It draws one faction: that faction's base, its units by
// kind, and the terrain under them. Every emoji is two columns wide, so each hex takes two columns.

import { snapshot } from '../sim/rules.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';

/** The emoji for the ground at each level. */
const TERRAIN = { [WATER_LEVEL]: '🌊', [LAND_LEVEL]: '🟩', [FOREST_LEVEL]: '🌲' };

/** The emoji for each kind of unit, and for the base. */
const UNIT = {
  base: '🏰',
  villager: '🧑',
  pikeman: '🔱',
  knight: '🐴',
  hero: '🦸',
  tower: '🗼',
  archer: '🏹',
};

/** The emoji for a hex with nothing known about it. */
const UNKNOWN = '❓';

/** The emoji text of the map for `faction` in the session `s`, with a key under it. */
export function asciiMap(s, faction) {
  const world = s.world;
  const cells = new Map();
  const put = (h, ch) => cells.set(`${h.q},${h.r}`, { h, ch });
  for (const id of world.query('HexPos', 'TileTerrain')) {
    const h = world.get(id, 'HexPos').hex;
    put(h, TERRAIN[world.get(id, 'TileTerrain').level] ?? UNKNOWN);
  }
  for (const id of world.query('HexPos', 'Town', 'Owner')) {
    if (world.get(id, 'Owner').owner === faction) put(world.get(id, 'HexPos').hex, UNIT.base);
  }
  for (const u of snapshot(world)) {
    if (u.side === faction) put(u.hex, UNIT[u.tier] ?? UNKNOWN);
  }
  const key = [Object.values(UNIT).join(' '), Object.values(TERRAIN).join(' ')];
  return render([...cells.values()]) + '\n\n' + key.join('\n');
}

/** Lays the cells out as odd-r hex rows: each row starts at its column, odd rows shifted half a hex. */
function render(cells) {
  if (cells.length === 0) return '';
  const col = ({ h }) => h.q + (h.r - (h.r & 1)) / 2;
  const minC = Math.min(...cells.map(col));
  const minR = Math.min(...cells.map(({ h }) => h.r));
  const maxR = Math.max(...cells.map(({ h }) => h.r));
  const lines = [];
  // The canvas has y pointing up, so the highest row is printed first to match it.
  for (let r = maxR; r >= minR; r--) {
    const row = cells.filter(({ h }) => h.r === r).sort((a, b) => col(a) - col(b));
    let line = r & 1 ? ' ' : '';
    let at = minC;
    for (const cell of row) {
      while (at < col(cell)) {
        line += '  ';
        at++;
      }
      line += cell.ch;
      at++;
    }
    lines.push(line.trimEnd());
  }
  return lines.join('\n');
}
