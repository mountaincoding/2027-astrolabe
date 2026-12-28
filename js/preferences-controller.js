import { $, required } from './dom.js';
import { state } from './runtime.js';
import { isCustomized } from './state.js';
import { savePreferences, STORAGE_KEY } from './storage.js';
import { SAVE_DEBOUNCE_MS } from './constants.js';
function setRestore() {
  $('restore').hidden = !isCustomized(state) && !recoveryRequired();
}
function persist(immediate = false) {
  cancelSave();
  if (immediate) {
    saveNow();
    return;
  }
  state.runtime.saveTimer = setTimeout(() => {
    state.runtime.saveTimer = null;
    saveNow();
  }, SAVE_DEBOUNCE_MS);
}
function saveNow() {
  if (recoveryRequired() || state.runtime.storageStatus === 'unavailable') {
    showStorageStatus();
    return;
  }
  const result = savePreferences(
    state.runtime.storage,
    state.preferences,
    state.runtime.storageSnapshot,
  );
  state.runtime.storageStatus = result.ok ? 'loaded' : result.reason;
  if (result.ok) state.runtime.storageSnapshot = result.snapshot;
  showStorageStatus();
}
function recoveryRequired() {
  return ['corrupt', 'unsupported-version', 'conflict'].includes(state.runtime.storageStatus);
}
function showStorageStatus() {
  const messages = {
    loaded: '',
    missing: '',
    corrupt: 'saved data is unreadable · preserved until you choose restore default',
    'unsupported-version':
      'saved data uses a different version · preserved until you choose restore default',
    conflict: 'another tab changed saved data · changes kept here only; reload or restore default',
    unavailable: 'changes kept for this session only · storage unavailable',
    quota: 'storage full · changes not saved; free space and edit again',
    invalid: 'changes not saved · invalid preferences',
  };
  const notice = $('storage-status');
  const message = messages[state.runtime.storageStatus];
  notice.textContent = message;
  notice.hidden = !message;
  setRestore();
}
function cancelSave() {
  if (state.runtime.saveTimer !== null) clearTimeout(state.runtime.saveTimer);
  state.runtime.saveTimer = null;
}
/** @param {StorageEvent} event */
function handleStorageChange(event) {
  if (
    event.storageArea !== state.runtime.storage ||
    (event.key !== STORAGE_KEY && event.key !== null)
  )
    return;
  if (event.key === STORAGE_KEY && event.newValue === state.runtime.storageSnapshot) return;
  // Preserve existing recovery reasons and do not silently replace local work.
  if (!recoveryRequired()) state.runtime.storageStatus = 'conflict';
  cancelSave();
  showStorageStatus();
}
function changed(immediate = false) {
  setRestore();
  persist(immediate);
}
function applyTheme() {
  document.documentElement.dataset.theme = state.preferences.theme;
  $('theme-label').textContent =
    state.preferences.theme === 'midnight' ? 'midnight observatory' : 'antique brass & parchment';
  $('theme').setAttribute('aria-pressed', String(state.preferences.theme === 'parchment'));
  required(document.querySelector('meta[name="theme-color"]')).setAttribute(
    'content',
    state.preferences.theme === 'midnight' ? '#101722' : '#e3d1a8',
  );
}

export {
  setRestore,
  persist,
  changed,
  applyTheme,
  showStorageStatus,
  cancelSave,
  handleStorageChange,
  recoveryRequired,
};
