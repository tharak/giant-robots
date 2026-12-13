// The sprites: one PNG per sprite under web/assets/sprites, named as in the atlas they were cut
// from (tools/split_atlas.py), so `pawns/villager` is sprites/pawns/villager.png. Each can be
// replaced on its own. A sprite whose file is missing falls back to what the caller gives.

const SPRITES_URL = new URL('../../assets/sprites/', import.meta.url);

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
  img.style.visibility = 'hidden';
  if (width !== null) img.style.width = `${width}px`;
  img.addEventListener('load', () => {
    if (width === null) img.style.height = `${Math.min(img.naturalHeight * k, maxHeight)}px`;
    img.style.visibility = '';
  });
  img.addEventListener('error', () => {
    const other = fallback();
    if (other) img.replaceWith(other);
    else img.remove();
  });
  img.src = spriteUrl(name);
  return img;
}
