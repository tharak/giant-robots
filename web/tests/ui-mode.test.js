import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveUi, uiMode, setUiMode } from '../js/game/ui-mode.js';

test('auto gives phones and narrow windows the mobile UI, and the rest the desktop one', () => {
  assert.equal(resolveUi('auto', { coarse: true, width: 390, height: 844 }), 'mobile');
  assert.equal(resolveUi('auto', { coarse: true, width: 844, height: 390 }), 'mobile', 'a phone turned sideways');
  assert.equal(resolveUi('auto', { coarse: false, width: 600, height: 900 }), 'mobile', 'a narrow window');
  assert.equal(resolveUi('auto', { coarse: false, width: 1920, height: 1080 }), 'desktop');
  assert.equal(resolveUi('auto', { coarse: true, width: 1366, height: 1024 }), 'desktop', 'a big tablet');
});

test('a chosen UI wins over the device, and is kept', () => {
  assert.equal(resolveUi('desktop', { coarse: true, width: 390, height: 844 }), 'desktop');
  assert.equal(resolveUi('mobile', { width: 1920, height: 1080 }), 'mobile');
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(uiMode(storage), 'auto');
  setUiMode('mobile', storage);
  assert.equal(uiMode(storage), 'mobile');
  kept.set('giant-robots.ui', 'nonsense');
  assert.equal(uiMode(storage), 'auto');
});

test('the rosters kept in this browser are deleted, every seat\'s, and nothing else', async () => {
  const { saveRoster, loadRoster, clearRosters } = await import('../js/game/roster-store.js');
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  saveRoster([{ id: 'a', name: 'Ada' }], 0, storage);
  saveRoster([{ id: 'b', name: 'Bo' }], 2, storage);
  storage.setItem('giant-robots.ui', 'mobile');
  clearRosters(6, storage);
  assert.deepEqual(loadRoster(0, storage), []);
  assert.deepEqual(loadRoster(2, storage), []);
  assert.equal(storage.getItem('giant-robots.ui'), 'mobile');
});
