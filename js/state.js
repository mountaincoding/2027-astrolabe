// Central state: persisted preferences and ephemeral interaction state are separate.
import { cloneDefaults, DEFAULT_STOPS } from './data.js';
import { loadPreferences, removePreferences } from './storage.js';
/** @typedef {import('./types.js').AppState} AppState */
/** @typedef {import('./types.js').Preferences} Preferences */
/** @typedef {import('./types.js').StorageAdapter} StorageAdapter */
export const DEFAULT_SPEED = 0.75;
/** @returns {Preferences} */
export function defaultPreferences() {
  return { stops: cloneDefaults(), theme: 'midnight', rotationSpeed: DEFAULT_SPEED };
}
/** @param {StorageAdapter|null} storage @returns {AppState} */
export function createState(storage) {
  const loaded = loadPreferences(storage);
  const preferences = loaded.preferences ?? defaultPreferences();
  return {
    preferences,
    runtime: {
      storage,
      storageStatus: loaded.status,
      storageSnapshot: loaded.snapshot,
      activeModal: null,
      drag: null,
      rotation: { angle: 0, lastTime: null },
      scene: null,
      views: new Map(),
      selectedId: null,
      stars: [],
      frameId: null,
      layoutDirty: true,
      saveTimer: null,
      lockTimer: null,
      serial: 0,
      exportPhase: 'idle',
      exportRatio: '9:16',
    },
  };
}

/** @param {AppState} state */
export function resetState(state) {
  const defaults = defaultPreferences();
  state.preferences = defaults;
  state.runtime.rotation.angle = 0;
  state.runtime.rotation.lastTime = null;
  state.runtime.selectedId = null;
  state.runtime.drag = null;
  state.runtime.serial = 0;
  const result = removePreferences(state.runtime.storage);
  state.runtime.storageStatus = result.ok ? 'missing' : result.reason;
  if (result.ok) state.runtime.storageSnapshot = result.snapshot;
  return result;
}

/** @param {AppState} state */
export function isCustomized(state) {
  return (
    state.preferences.theme !== 'midnight' ||
    state.preferences.rotationSpeed !== DEFAULT_SPEED ||
    JSON.stringify(state.preferences.stops) !== JSON.stringify(DEFAULT_STOPS)
  );
}
