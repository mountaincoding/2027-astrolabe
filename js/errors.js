/** @typedef {'invalid-transition'|'missing-element'|'storage-write'|'storage-reset'|'invalid-export'|'canvas-unavailable'|'png-encoding'|'inspection-failed'|'export-failed'} ErrorCode */

export class AppError extends Error {
  /** @param {ErrorCode} code @param {string} message @param {unknown} [cause] */
  constructor(code, message, cause) {
    super(message, { cause });
    this.name = 'AppError';
    this.code = code;
  }
}

/** @param {unknown} error @param {ErrorCode} fallback @returns {ErrorCode} */
export function errorCode(error, fallback) {
  return error instanceof AppError ? error.code : fallback;
}

/** Log only an application-defined code, never user text or exception contents.
 * @param {unknown} error @param {ErrorCode} fallback
 */
export function reportError(error, fallback) {
  console.warn('[astrolabe]', errorCode(error, fallback));
}
