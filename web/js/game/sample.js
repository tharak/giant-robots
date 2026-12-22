// Sessions for the views to read when nothing is being played: the sample map, and any
// world shown on its own (the rule examples). The emoji map reads it.

import { sampleWorld } from '../sim/sample.js';

/** The map's starting scale, in world units per CSS pixel; the screen fits it to its pane. */
const SAMPLE_SCALE = 0.9;

/** A session over `world` with no selection, no hover and nothing held: what the views need to draw it. */
export function viewSession(world, scale = SAMPLE_SCALE) {
  return {
    world,
    scale,
    selected: null,
    recruit: null,
    hover: null,
    heldAt: null,
    history: [],
    message: '',
    dirty: true,
  };
}

/**
 * The session the views read: the sample world. Its `Sandbox` resource lets any of its units be
 * picked up and put on any free land hex (session.js held), so it floats under the pointer as in a
 * battle.
 */
export function sampleSession() {
  return { ...viewSession(sampleWorld()), autoSelected: false };
}
