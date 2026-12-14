// The player's own map, imported from Konkr's map editor (see konkr-map.js), kept in the browser
// between visits so the game's menu can offer it.

import { islandProblems } from '../map/islands.js';

const STORE = 'dominion-isles.custom-map';

/** The player's map, or null when there is none or it can't be played. */
export function loadCustomMap() {
  try {
    const map = JSON.parse(localStorage.getItem(STORE));
    return map && islandProblems(map).length === 0 ? { ...map, id: 'custom' } : null;
  } catch {
    return null;
  }
}

/** Keeps `map` ({ name, blurb, rows, bases?, units?, coins? }) as the player's map: the last three are its Konkr towns, units and coins. */
export function saveCustomMap(map) {
  localStorage.setItem(STORE, JSON.stringify({ name: map.name, blurb: map.blurb, rows: map.rows, ...(map.bases ? { bases: map.bases } : {}), ...(map.units ? { units: map.units, coins: map.coins ?? [] } : {}), ...(map.things ? { things: map.things } : {}), ...(map.features ? { features: map.features } : {}), ...Object.fromEntries(['loot', 'mana', 'undead'].filter((k) => map[k]).map((k) => [k, map[k]])) }));
}
