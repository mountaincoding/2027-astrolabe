import { MAX_NOTE_LINES, MAX_RAW_TEXT_CODE_UNITS, MAX_NOTE_LINE_CODE_POINTS } from './constants.js';

export const LIMITS = Object.freeze({ callsign: 34, headline: 32, ring: 64, notes: 180 });
/** @typedef {keyof typeof LIMITS} TextField */

// Deliberately modest local policy, not a semantic classifier. Whole-word matching
// avoids rejecting unrelated words merely because they contain a substring.
const BLOCKED_WORDS = new Set([
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'bullshit',
  'bitch',
  'asshole',
  'cunt',
  'dickhead',
  'motherfucker',
  'whore',
  'slut',
  'nigger',
  'faggot',
  'kike',
  'chink',
  'spic',
  'retard',
]);
const UNSAFE_SCHEME = /(?:https?:\/\/|www\.|(?:javascript|vbscript|data|file|blob)\s*:)/iu;
const ENTITY_MARKUP = /&(?:#\d+|#x[\da-f]+|lt|gt);/iu;
// Reject controls, lone surrogates and deceptive formatting, while retaining
// joiners used in multilingual writing and emoji sequences.
const FORBIDDEN_FORMAT = /[\p{Cc}\p{Cf}\p{Cs}]/u;
export const LINE_BREAK = /\r\n|[\r\n\u0085\u2028\u2029]/gu;
const count = (/** @type {string} */ text) => Array.from(text).length;

/** @typedef {{ok:true, value:string, lines:string[]} | {ok:false, error:string}} TextResult */
/** Normalize once; validate the exact NFC value we will store. NFKC is only
 * used as a security comparison so compatibility characters are not lost.
 * Limits count Unicode code points, not UTF-16 units or visual graphemes.
 * @param {unknown} value @param {TextField} field @returns {TextResult}
 */
export function canonicalText(value, field) {
  const fail = (/** @type {string} */ error) => ({ ok: /** @type {const} */ (false), error });
  if (typeof value !== 'string') return fail('enter plain text');
  if (value.length > MAX_RAW_TEXT_CODE_UNITS) return fail('text exceeds the character limit');
  const normalized = value.normalize('NFC').replace(LINE_BREAK, '\n');
  if (FORBIDDEN_FORMAT.test(normalized.replace(/[\n\u200C\u200D]/gu, '')))
    return fail('unsupported control or invisible character');
  const lines = normalized.split('\n');
  if (field !== 'notes' && lines.length > 1) return fail('use one line');
  if (field === 'notes' && lines.length > MAX_NOTE_LINES)
    return fail('use up to four lines of 80 characters each');
  const canonicalLines = lines.map((line) => line.replace(/\s+/gu, ' ').trim());
  if (field === 'notes' && canonicalLines.some((line) => count(line) > MAX_NOTE_LINE_CODE_POINTS))
    return fail('use up to four lines of 80 characters each');
  const canonical = canonicalLines.join('\n');
  if (count(canonical) > LIMITS[field]) return fail(`use at most ${LIMITS[field]} characters`);
  // Security policy ignores joiners for comparisons, but retains legitimate text.
  const comparison = canonical.normalize('NFKC').replace(/[\u200C\u200D]/gu, '');
  if (/[<>]/u.test(comparison) || ENTITY_MARKUP.test(comparison) || UNSAFE_SCHEME.test(comparison))
    return fail('plain text only · markup and links are not allowed');
  /** @type {Record<string,string>} */
  const substitutions = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a' };
  const words =
    comparison
      .toLowerCase()
      .replace(/[013457@]/g, (c) => substitutions[c] ?? c)
      .match(/[\p{L}\p{N}]+/gu) || [];
  if (words.some((word) => BLOCKED_WORDS.has(word))) return fail('please use respectful language');
  return { ok: true, value: canonical, lines: canonicalLines.filter(Boolean) };
}

/** @param {unknown} value @param {TextField} field @returns {string|null} */
export function validateText(value, field) {
  const result = canonicalText(value, field);
  return result.ok ? null : result.error;
}

/** @param {unknown} value @returns {value is Record<string,unknown>} */
export function isRecord(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}
/** @param {Record<string,unknown>} value @param {readonly string[]} keys */
export function exactKeys(value, keys) {
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}
