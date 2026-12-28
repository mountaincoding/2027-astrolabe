import test from 'node:test';
import assert from 'node:assert/strict';
import {
  transition,
  DRAG_TRANSITIONS,
  INSPECTION_TRANSITIONS,
  EXPORT_TRANSITIONS,
} from '../js/lifecycle.js';
import { avoidCollision, dialFootprint, overlapsDial, safeBounds } from '../js/geometry.js';
import { fitNoteLines } from '../js/text.js';
import { renderWallpaper } from '../js/canvas.js';
import { cloneDefaults } from '../js/data.js';

test('explicit drag, inspection and export transitions reject impossible state changes', () => {
  const run = (graph, states) =>
    states.slice(1).reduce((from, to) => transition(graph, from, to), states[0]);
  assert.equal(run(DRAG_TRANSITIONS, ['idle', 'pressed', 'dragging', 'committed', 'idle']), 'idle');
  assert.equal(run(DRAG_TRANSITIONS, ['idle', 'pressed', 'cancelled', 'idle']), 'idle');
  assert.equal(
    run(INSPECTION_TRANSITIONS, ['closed', 'opening', 'open', 'closing', 'closed']),
    'closed',
  );
  assert.equal(run(EXPORT_TRANSITIONS, ['idle', 'rendering', 'failed', 'idle']), 'idle');
  assert.throws(() => transition(DRAG_TRANSITIONS, 'idle', 'committed'), {
    code: 'invalid-transition',
  });
  assert.throws(() => transition(EXPORT_TRANSITIONS, 'rendering', 'rendering'), {
    code: 'invalid-transition',
  });
});
test('collision resolver preserves clear placements, including nameplates, and finds legal alternatives', () => {
  const scene = { width: 900, height: 650 },
    dial = { width: 140, height: 140 },
    plate = { width: 180, height: 50 };
  const bounds = safeBounds(scene, dial, plate),
    footprint = dialFootprint(dial, plate);
  const occupied = [{ center: { x: 450, y: 280 }, footprint }];
  assert.deepEqual(avoidCollision({ x: 180, y: 150 }, bounds, footprint, occupied), {
    x: 180,
    y: 150,
  });
  const result = avoidCollision({ x: 450, y: 290 }, bounds, footprint, occupied);
  assert.ok(result);
  assert.equal(overlapsDial(result, footprint, occupied), false);
  assert.ok(
    result.x >= bounds.left &&
      result.x <= bounds.right &&
      result.y >= bounds.top &&
      result.y <= bounds.bottom,
  );
  assert.equal(
    avoidCollision(
      { x: 450, y: 280 },
      { left: 450, right: 450, top: 280, bottom: 280 },
      footprint,
      occupied,
    ),
    null,
  );
});
test('tiny aperture switches to legible notes without truncating content', () => {
  const notes = ['a'.repeat(80), 'a second line containing long technical terminology'];
  const result = fitNoteLines(notes, 130, (s, n) => s.length * n * 0.65);
  assert.equal(result.fallback, true);
  assert.ok(result.size >= 15);
  assert.deepEqual(result.lines, notes);
});
test('preview has same logical composition and smaller backing store than export', () => {
  globalThis.Path2D = class {
    constructor(d) {
      this.d = d;
    }
  };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (s) => ({ width: s.length * 8 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) },
  );
  const canvas = { getContext: () => ctx };
  for (const ratio of ['9:16', '4:5']) {
    const preview = renderWallpaper(canvas, cloneDefaults(), 'midnight', ratio, 1, true);
    const full = renderWallpaper(canvas, cloneDefaults(), 'midnight', ratio, 3);
    assert.deepEqual(preview.centers, full.centers);
    assert.equal(preview.width / preview.height, full.width / full.height);
    assert.ok(preview.width < full.width);
  }
});
