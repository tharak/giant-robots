// The sprites: one PNG per sprite under web/assets/sprites, named as in the atlas they were cut
// from (tools/split_atlas.py), so `pawns/villager` is sprites/pawns/villager.png. Each can be
// replaced on its own. A sprite whose file is missing falls back to what the caller gives.

const SPRITES_URL = new URL('../../assets/sprites/', import.meta.url);

/** The height in pixels of each sprite loaded so far, by name. */
const NATURAL_HEIGHT = new Map();

/**
 * Loads the sprites `names` ahead of their first draw, so each shows at once when first needed
 * (a ship turning to a new heading) instead of after a blank frame. Only in a browser.
 */
export function preloadSprites(names) {
  if (typeof Image === 'undefined') return;
  for (const name of names) {
    if (NATURAL_HEIGHT.has(name)) continue;
    const img = new Image();
    img.addEventListener('load', () => NATURAL_HEIGHT.set(name, img.naturalHeight));
    img.src = spriteUrl(name);
  }
}

/** The URL of the sprite `name`. */
export function spriteUrl(name) {
  return new URL(`${name}.png`, SPRITES_URL).href;
}

/**
 * An image of the sprite `name`, drawn `k` times its size in pixels once it loads (or capped to
 * `maxHeight` px, when given), or `width` px wide when that is given. If the file is missing, the
 * node `fallback()` returns takes its place.
 */
export function spriteElement(name, k, { maxHeight = Infinity, width = null, fallback = () => null } = {}) {
  const img = document.createElement('img');
  img.className = 'unit-art sprite';
  img.alt = name;
  img.draggable = false;
  if (width !== null) img.style.width = `${width}px`;
  const fit = () => {
    if (width === null) img.style.height = `${Math.min(img.naturalHeight * k, maxHeight)}px`;
    img.style.visibility = '';
  };
  // A sprite drawn before is shown at once, at its size, so a redraw of the map does not blink;
  // a new one is hidden until it loads and its size is known.
  const seen = NATURAL_HEIGHT.get(name);
  if (seen !== undefined) {
    if (width === null) img.style.height = `${Math.min(seen * k, maxHeight)}px`;
  } else {
    img.style.visibility = 'hidden';
  }
  img.addEventListener('load', () => {
    NATURAL_HEIGHT.set(name, img.naturalHeight);
    fit();
  });
  img.addEventListener('error', () => {
    const other = fallback();
    if (other) img.replaceWith(other);
    else img.remove();
  });
  img.src = spriteUrl(name);
  return img;
}
