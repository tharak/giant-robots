// The sample map as the views are fed it. The canvas and the ASCII view both get this one
// session, so they show the same state.

import { sampleWorld } from '../sim/sample.js';

/** The map's scale on the canvas, in world units per CSS pixel. */
const SAMPLE_SCALE = 0.9;

/** The session the views read: the sample world, centred on the base, and no selection. */
export function sampleSession() {
  return {
    world: sampleWorld(),
    mapCenter: { x: 0, y: 0 },
    scale: SAMPLE_SCALE,
    selected: null,
    town: null,
    placing: null,
    hover: null,
    heldAt: null,
    history: [],
    coinsOnHover: true,
    message: '',
    dirty: true,
  };
}
