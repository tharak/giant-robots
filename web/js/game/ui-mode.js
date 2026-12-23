// Which of the two UIs the page shows: the desktop one (a side panel, the Key and the action bar
// over the map, keys and the mouse) or the mobile one (portrait: a top bar, the map, a bottom bar,
// and sheets that slide up for deploying, the unit and the menu; see mobile.css). `auto` picks from
// the device: a touch screen, or a window narrower than a phone held upright, gets the mobile UI.
// The choice is kept in this browser; body[data-ui] says which UI is on.

const KEY = 'giant-robots.ui';
export const UI_MODES = ['auto', 'mobile', 'desktop'];

/** The mode chosen: 'auto', 'mobile' or 'desktop'. */
export function uiMode(storage = globalThis.localStorage) {
  try {
    const m = storage?.getItem(KEY);
    return UI_MODES.includes(m) ? m : 'auto';
  } catch {
    return 'auto';
  }
}

/** Keeps `mode` as the choice. */
export function setUiMode(mode, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, mode);
  } catch {
    // Private browsing: the choice lasts this visit.
  }
}

/** The UI `mode` gives on this device: 'mobile' or 'desktop'. */
export function resolveUi(mode, { coarse = false, width = 1024, height = 768 } = {}) {
  if (mode === 'mobile' || mode === 'desktop') return mode;
  return coarse && Math.min(width, height) < 900 ? 'mobile' : width < 700 ? 'mobile' : 'desktop';
}

/** The UI this browser shows now. */
export function currentUi() {
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  return resolveUi(uiMode(), { coarse, width: globalThis.innerWidth ?? 1024, height: globalThis.innerHeight ?? 768 });
}

/**
 * Sets body[data-ui] to the UI to show, and again whenever the window changes size or turns (for
 * 'auto'). `changed(ui)` is called when it changes.
 */
export function watchUi(changed = () => {}) {
  const apply = () => {
    const ui = currentUi();
    if (document.body.dataset.ui === ui) return;
    document.body.dataset.ui = ui;
    changed(ui);
  };
  apply();
  globalThis.addEventListener('resize', apply);
  globalThis.matchMedia?.('(pointer: coarse)').addEventListener?.('change', apply);
  return apply;
}
