// Field-note typography and ring display. Text is already canonical at the trust boundary.
/** @param {string} value */
export function ringWords(value) {
  const words = value
    .split('·')
    .map((word) => word.trim())
    .filter(Boolean);
  return words.length ? words : ['chart a course'];
}
// Fit authored lines into the circular aperture. Only unusually long custom
// phrases are wrapped, and then only on word boundaries.
/** @param {readonly string[]} notes @param {number} diameter @param {(text:string,size:number)=>number} measure */
export function fitNoteLines(notes, diameter, measure, preserveLines = false) {
  const phrases = notes.length ? notes : ['no field notes yet'];
  const radius = Math.max(24, diameter / 2 - 7);
  const maxSize = Math.min(34, Math.max(12, Math.floor(diameter * 0.075)));
  /** @param {readonly string[]} lines @param {number} size */
  const fits = (lines, size) =>
    lines.every((line, i) => {
      const edge = Math.abs((i - (lines.length - 1) / 2) * size * 1.53) + size * 0.625;
      const chord = 2 * Math.sqrt(Math.max(0, radius * radius - edge * edge));
      return measure(line, size) <= chord * 0.94;
    });
  for (let size = maxSize; size >= 12; size--) {
    if (fits(phrases, size)) return { lines: phrases, size, fallback: false };
  }
  if (preserveLines) return { lines: phrases, size: 15, fallback: true };
  for (let size = maxSize; size >= 12; size--) {
    const lines = phrases.flatMap((phrase) => {
      const rows = [];
      let row = '';
      for (const word of phrase.split(/\s+/)) {
        const next = row ? row + ' ' + word : word;
        if (row && measure(next, size) > radius * 1.35) {
          rows.push(row);
          row = word;
        } else row = next;
      }
      if (row) rows.push(row);
      return rows;
    });
    if (fits(lines, size)) return { lines, size, fallback: false };
  }
  // Do not shrink custom content to unreadable sizes. Caller uses a scrollable reading panel.
  return { lines: phrases, size: 15, fallback: true };
}
