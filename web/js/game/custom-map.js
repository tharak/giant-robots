// The map made in the editor, kept in the browser between visits so the game's menu can offer it.

import { islandProblems } from '../map/islands.js';

const STORE = 'dominion-isles.custom-map';

/** The editor's map, or null when there is none or it can't be played. */
export function loadCustomMap() {
  try {
    const map = JSON.parse(localStorage.getItem(STORE));
    return map && islandProblems(map).length === 0 ? { ...map, id: 'custom' } : null;
  } catch {
    return null;
  }
}

/** Keeps `map` ({ name, blurb, rows }) as the editor's map. */
export function saveCustomMap(map) {
  localStorage.setItem(STORE, JSON.stringify({ name: map.name, blurb: map.blurb, rows: map.rows }));
}
