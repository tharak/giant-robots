// How long ago each event was first drawn, so that a redraw carries its text or icon on where it was, and does not begin it anew.

const first = new WeakMap();
/** Milliseconds since the event `e` was first drawn: none when it is now. */
export function ageOf(e) {
  const now = performance.now();
  if (!first.has(e)) first.set(e, now);
  return now - first.get(e);
}
/** The CSS delay of an animation for the event `e` that begins `late` ms after it is first drawn: under 0 once it has begun. */
export const delayOf = (e, late = 0) => `${Math.round(late - ageOf(e))}ms`;
