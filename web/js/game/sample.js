// Sessions for the views to read when nothing is being played: the sample map, and any
// world shown on its own (the rule examples). The canvas and the emoji view read the same session,
// so they show the same state.

import { sampleWorld } from '../sim/sample.js';

/** The map's scale on the canvas, in world units per CSS pixel. */
const SAMPLE_SCALE = 0.9;

/** A session over `world` with no selection, no hover and nothing held: what the views need to draw it. */
export function viewSession(world, scale = SAMPLE_SCALE) {
  return {
    world,
    mapCenter: { x: 0, y: 0 },
    scale,
    selected: null,
    base: null,
    placing: null,
    hover: null,
    heldAt: null,
    history: [],
    coinLabels: false,
    message: '',
    dirty: true,
  };
}

/** The session the views read: the sample world, centred on the base, and no selection. */
export function sampleSession() {
  return viewSession(sampleWorld());
}
