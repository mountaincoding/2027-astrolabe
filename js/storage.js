// Versioned local-storage trust boundary; never serialize runtime state.
import { validIcon } from './symbols.js';
import { canonicalText, isRecord, exactKeys } from './validation.js';
import { clamp, wrapAngle } from './geometry.js';
import {
  MIN_STOPS,
  MAX_STOPS,
  MAX_ROTATION_SPEED,
  STORAGE_MAX_CHARS,
  MAX_NOTE_LINES,
  MAX_RAW_TEXT_CODE_UNITS,
} from './constants.js';
/** @typedef {import('./types.js').Preferences} Preferences */
/** @typedef {import('./types.js').Stop} Stop */
/** @typedef {import('./types.js').StorageAdapter} StorageAdapter */
/** @typedef {'missing'|'loaded'|'corrupt'|'unsupported-version'|'unavailable'|'conflict'|'quota'|'invalid'} StorageStatus */
/** @typedef {{status:StorageStatus, preferences:Preferences|null, snapshot:string|null}} LoadResult */
/** @typedef {{ok:true,snapshot:string|null}|{ok:false,reason:StorageStatus}} WriteResult */
export const STORAGE_KEY = 'astrolabe:roadmap:v1';
export const SCHEMA_VERSION = 1;

/** @param {unknown} raw @param {Set<string>} seen @returns {Stop|null} */
function validateStop(raw, seen) {
  if (
    !isRecord(raw) ||
    !exactKeys(raw, ['id', 'callsign', 'headline', 'ring', 'icon', 'notes', 'position'])
  )
    return null;
  const { id, callsign, headline, ring, icon, notes, position } = raw;
  if (typeof id !== 'string' || !/^[-a-z0-9]{1,40}$/.test(id) || seen.has(id) || !validIcon(icon))
    return null;
  if (
    !isRecord(position) ||
    !exactKeys(position, ['angle', 'radius']) ||
    typeof position.angle !== 'number' ||
    typeof position.radius !== 'number' ||
    !Number.isFinite(position.angle) ||
    !Number.isFinite(position.radius)
  )
    return null;
  const call = canonicalText(callsign, 'callsign');
  const head = canonicalText(headline, 'headline');
  const ringText = canonicalText(ring, 'ring');
  if (!call.ok || !head.ok || !ringText.ok) return null;
  if (
    !Array.isArray(notes) ||
    notes.length > MAX_NOTE_LINES ||
    !Array.from(notes).every(
      (n) =>
        typeof n === 'string' &&
        n.length <= MAX_RAW_TEXT_CODE_UNITS &&
        !/[\r\n\u0085\u2028\u2029]/u.test(n),
    )
  )
    return null;
  const noteText = canonicalText(notes.join('\n'), 'notes');
  if (!noteText.ok) return null;
  seen.add(id);
  return {
    id,
    callsign: call.value,
    headline: head.value,
    ring: ringText.value,
    icon,
    notes: noteText.lines,
    position: { angle: wrapAngle(position.angle), radius: clamp(position.radius, 0, 1) },
  };
}

/** @param {unknown} raw @returns {Preferences|null} */
export function validatePreferences(raw) {
  if (
    !isRecord(raw) ||
    !exactKeys(raw, ['version', 'stops', 'theme', 'rotationSpeed']) ||
    raw.version !== SCHEMA_VERSION ||
    !Array.isArray(raw.stops) ||
    raw.stops.length < MIN_STOPS ||
    raw.stops.length > MAX_STOPS ||
    (raw.theme !== 'midnight' && raw.theme !== 'parchment')
  )
    return null;
  if (typeof raw.rotationSpeed !== 'number' || !Number.isFinite(raw.rotationSpeed)) return null;
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Stop[]} */
  const stops = [];
  for (const candidate of raw.stops) {
    const stop = validateStop(candidate, seen);
    if (!stop) return null;
    stops.push(stop);
  }
  return {
    stops,
    theme: raw.theme,
    rotationSpeed: clamp(raw.rotationSpeed, 0, MAX_ROTATION_SPEED),
  };
}

/** @param {StorageAdapter|null} storage @returns {LoadResult} */
export function loadPreferences(storage) {
  if (!storage) return { status: 'unavailable', preferences: null, snapshot: null };
  let snapshot;
  try {
    snapshot = storage.getItem(STORAGE_KEY) ?? null;
  } catch {
    return { status: 'unavailable', preferences: null, snapshot: null };
  }
  if (snapshot === null) return { status: 'missing', preferences: null, snapshot };
  // Do not retain or parse oversized payloads. A recovery reset is required.
  if (snapshot.length > STORAGE_MAX_CHARS)
    return { status: 'corrupt', preferences: null, snapshot: null };
  try {
    const raw = JSON.parse(snapshot);
    if (isRecord(raw) && typeof raw.version === 'number' && raw.version !== SCHEMA_VERSION)
      return { status: 'unsupported-version', preferences: null, snapshot };
    const preferences = validatePreferences(raw);
    return { status: preferences ? 'loaded' : 'corrupt', preferences, snapshot };
  } catch {
    return { status: 'corrupt', preferences: null, snapshot };
  }
}

/** @param {unknown} error @returns {WriteResult} */
function failure(error) {
  return {
    ok: false,
    reason: error instanceof Error && error.name === 'QuotaExceededError' ? 'quota' : 'unavailable',
  };
}

/** Only write the validated canonical object. Compare the previously loaded
 * snapshot before writing to detect stale tabs. Web Storage has no atomic CAS.
 * @param {StorageAdapter|null} storage @param {Preferences} preferences
 * @param {string|null} expectedSnapshot @returns {WriteResult}
 */
export function savePreferences(storage, preferences, expectedSnapshot) {
  if (!storage) return { ok: false, reason: 'unavailable' };
  try {
    const canonical = validatePreferences({ version: SCHEMA_VERSION, ...preferences });
    if (!canonical) return { ok: false, reason: 'invalid' };
    const snapshot = JSON.stringify({ version: SCHEMA_VERSION, ...canonical });
    if (snapshot.length > STORAGE_MAX_CHARS) return { ok: false, reason: 'invalid' };
    if ((storage.getItem(STORAGE_KEY) ?? null) !== expectedSnapshot)
      return { ok: false, reason: 'conflict' };
    const existing = loadPreferences(storage);
    if (existing.status !== 'loaded' && existing.status !== 'missing')
      return { ok: false, reason: existing.status };
    if (existing.snapshot !== expectedSnapshot) return { ok: false, reason: 'conflict' };
    storage.setItem(STORAGE_KEY, snapshot);
    return { ok: true, snapshot };
  } catch (error) {
    return failure(error);
  }
}

/** Explicit user-confirmed recovery/reset only.
 * @param {StorageAdapter|null} storage @returns {WriteResult}
 */
export function removePreferences(storage) {
  if (!storage) return { ok: false, reason: 'unavailable' };
  try {
    storage.removeItem(STORAGE_KEY);
    return { ok: true, snapshot: null };
  } catch (error) {
    return failure(error);
  }
}
