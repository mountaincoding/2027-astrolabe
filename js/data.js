// Immutable roadmap content, in zenith-relative polar coordinates.
/** @param {string} id @param {string} callsign @param {string} headline @param {string} ring @param {import('./types.js').Icon} icon @param {string[]} notes @param {number} angle @param {number} radius */
const stop = (id, callsign, headline, ring, icon, notes, angle, radius) =>
  Object.freeze({
    id,
    callsign,
    headline,
    ring,
    icon,
    notes: Object.freeze(notes),
    position: Object.freeze({ angle, radius }),
  });
export const DEFAULT_STOPS = Object.freeze([
  stop(
    'kairos',
    'kairos',
    'maternity leave',
    '· motherhood · family ·',
    'moon',
    ['first priority of 2027', 'spending maternity leave', 'creating memories with my son'],
    203.191811,
    0.971111,
  ),
  stop(
    'techne',
    'techne',
    'coding practice',
    '· break · rebuild · calibrate ·',
    'gears',
    [
      'building for curiosity',
      'returning to first principles',
      'following weird ideas',
      'wherever they lead',
    ],
    201.950928,
    0.295556,
  ),
  stop(
    'agora',
    'agora',
    'open source',
    '· build · contribute ·',
    'calipers',
    [
      'continuing to support',
      'open-source projects and tools',
      'collaborating and learning together',
    ],
    25.974394,
    0.322314,
  ),
  stop(
    'telos',
    'telos',
    'new job',
    '· fall 2027 · software engineering · machine learning ·',
    'compass star',
    ['next chapter', 'full-time engineering role', 'by fall 2027'],
    26.869813,
    0.901695,
  ),
]);
export const cloneDefaults = () =>
  DEFAULT_STOPS.map((s) => ({ ...s, notes: [...s.notes], position: { ...s.position } }));
