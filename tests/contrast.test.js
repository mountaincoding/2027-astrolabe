import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
function luminance(hex) {
  const channels = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
test('semantic text and control tokens meet minimum flat-color contrast in both themes', () => {
  const blocks = css.split(':root').slice(1);
  assert.equal(blocks.length, 2);
  for (const block of blocks) {
    const tokens = Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map((m) => [m[1], m[2]]),
    );
    const checks = [
      ...['page', 'panel', 'canvas', 'surface'].map((bg) => ['gold-text', bg, 4.5]),
      ['action-ink', 'action-bg', 4.5],
      ['gold-light', 'plate', 4.5],
      ...['page', 'surface', 'surface-raised', 'panel'].map((bg) => ['control-border', bg, 3]),
      ['focus', 'surface', 3],
      ['focus', 'page', 3],
    ];
    for (const [fg, bg, minimum] of checks) {
      assert.ok(tokens[fg] && tokens[bg], `${fg}/${bg} missing`);
      assert.ok(
        contrast(tokens[fg], tokens[bg]) >= minimum,
        `${fg}/${bg}: ${contrast(tokens[fg], tokens[bg])}`,
      );
    }
  }
});
