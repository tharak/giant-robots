// The sprite atlas: one image holding many sprites, and a JSON file (TexturePacker's format:
// textures[].frames[] with filename and frame) saying where each sprite is. The atlas is optional:
// when web/assets/atlas.json is missing the map falls back to the single images and the emoji.

const ATLAS_URL = new URL('../../assets/atlas.json', import.meta.url);

/** The atlas's sprites by name, each { x, y, w, h, sheet: { url, w, h } }, or an empty map. */
export const SPRITES = await loadAtlas(ATLAS_URL);

async function loadAtlas(url) {
  const sprites = new Map();
  try {
    const res = await fetch(url);
    if (!res.ok) return sprites;
    const json = await res.json();
    for (const t of json.textures ?? []) {
      const sheet = { url: new URL(t.image, url).href, w: t.size.w, h: t.size.h };
      for (const f of t.frames ?? []) sprites.set(f.filename, { ...f.frame, sheet });
    }
  } catch {
    // No atlas (or not in a browser): the map draws without it.
  }
  return sprites;
}

/**
 * An element showing the sprite `name` scaled `k` times, or null when the atlas has no such
 * sprite. It is a box the sprite's size with the whole sheet as its background, shifted so only
 * the sprite shows.
 */
export function spriteElement(name, k) {
  const s = SPRITES.get(name);
  if (!s) return null;
  const el = document.createElement('span');
  el.className = 'unit-art sprite';
  el.style.width = `${s.w * k}px`;
  el.style.height = `${s.h * k}px`;
  el.style.backgroundImage = `url("${s.sheet.url}")`;
  el.style.backgroundSize = `${s.sheet.w * k}px ${s.sheet.h * k}px`;
  el.style.backgroundPosition = `${-s.x * k}px ${-s.y * k}px`;
  return el;
}
