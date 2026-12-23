import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveUi, uiMode, setUiMode } from '../js/game/ui-mode.js';

const auto = (coarse, width, height) => resolveUi('auto', { coarse, width, height });

test('auto gives phones the mobile UI, either way up', () => {
  assert.deepEqual([auto(true, 390, 844), auto(true, 844, 390)], ['mobile', 'mobile']);
});

test('auto gives a narrow window the mobile UI', () => {
  assert.equal(auto(false, 600, 900), 'mobile');
});

test('auto gives a desktop the desktop UI', () => {
  assert.equal(auto(false, 1920, 1080), 'desktop');
});

test('auto gives a big tablet the desktop UI', () => {
  assert.equal(auto(true, 1366, 1024), 'desktop');
});

/** A browser's storage, `kept` in it. */
function shelf(kept = {}) {
  const map = new Map(Object.entries(kept));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

test('a chosen UI wins over the device', () => {
  assert.deepEqual([resolveUi('desktop', { coarse: true, width: 390, height: 844 }), resolveUi('mobile', { width: 1920, height: 1080 })], ['desktop', 'mobile']);
});

test('the UI is auto until one is chosen', () => {
  assert.equal(uiMode(shelf()), 'auto');
});

test('a chosen UI is kept', () => {
  const storage = shelf();
  setUiMode('mobile', storage);
  assert.equal(uiMode(storage), 'mobile');
});

test('a kept UI that makes no sense is read as auto', () => {
  assert.equal(uiMode(shelf({ 'giant-robots.ui': 'nonsense' })), 'auto');
});
