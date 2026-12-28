import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneDefaults, DEFAULT_STOPS } from '../js/data.js';
import {
  safeBounds,
  projectPolar,
  normalizePoint,
  readPolar,
  trajectoryPath,
  harmonicSnap,
  wrapAngle,
} from '../js/geometry.js';
import { createState, resetState, isCustomized } from '../js/state.js';
import { savePreferences, validatePreferences, STORAGE_KEY } from '../js/storage.js';
import { ICONS, ASTRONOMICAL_GOLD, validIcon } from '../js/symbols.js';
import { fitNoteLines } from '../js/text.js';
import { wallpaperDimensions, renderWallpaper } from '../js/canvas.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
const memory = () => {
  const map = new Map();
  return {
    getItem: (key) => map.get(key),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
};

test('polar coordinates remain within the visible dial and plate bounds on resize', () => {
  for (const scene of [
    { width: 720, height: 620 },
    { width: 1200, height: 760 },
    { width: 1500, height: 780 },
    { width: 900, height: 650 },
  ]) {
    for (const stop of DEFAULT_STOPS) {
      const dial = { width: 218, height: 218 },
        plate = { width: 245, height: 70 },
        bounds = safeBounds(scene, dial, plate);
      for (const position of [
        stop.position,
        ...Array.from({ length: 24 }, (_, i) => ({ angle: i * 15, radius: 1 })),
      ]) {
        const p = projectPolar(position, scene, bounds);
        assert.ok(p.x >= bounds.left - 1e-7 && p.x <= bounds.right + 1e-7);
        assert.ok(p.y >= bounds.top - 1e-7 && p.y <= bounds.bottom + 1e-7);
        const back = normalizePoint(p, scene, bounds, position.angle);
        near(back.radius, position.radius);
        near(wrapAngle(back.angle - position.angle + 180), 180);
        near(readPolar(p, scene).angle, position.angle);
      }
    }
  }
});
test('out-of-bounds drag clamps; trajectory endpoints and harmonic snap coincide', () => {
  const scene = { width: 1200, height: 760 },
    bounds = safeBounds(scene, { width: 140, height: 140 }, { width: 180, height: 55 });
  const clamped = normalizePoint({ x: 9000, y: -1000 }, scene, bounds);
  assert.equal(clamped.radius, 1);
  const a = { x: 780, y: 380 },
    b = { x: 730, y: 250 };
  const snap = harmonicSnap(b, [a], scene, bounds);
  assert.ok(snap);
  assert.match(snap.label, /45°/);
  near(readPolar(snap, scene).angle, 45);
  assert.equal(trajectoryPath([a, b]), 'M780 380 C755 380,755 250,730 250');
});
test('storage round trip and reset include content, positions, theme, rotation', () => {
  const storage = memory(),
    state = createState(storage);
  assert.equal(isCustomized(state), false);
  state.preferences.stops[0].headline = 'a new milestone';
  state.preferences.stops[0].position = { angle: 42.7, radius: 0.33 };
  state.preferences.theme = 'parchment';
  state.preferences.rotationSpeed = 3.2;
  assert.equal(savePreferences(storage, state.preferences, null).ok, true);
  const loaded = createState(storage);
  assert.deepEqual(loaded.preferences.stops, state.preferences.stops);
  assert.equal(loaded.preferences.theme, 'parchment');
  assert.equal(loaded.preferences.rotationSpeed, 3.2);
  assert.equal(loaded.runtime.activeModal, null);
  assert.ok(isCustomized(loaded));
  resetState(loaded);
  assert.equal(isCustomized(loaded), false);
  assert.equal(storage.getItem(STORAGE_KEY), undefined);
  assert.deepEqual(loaded.preferences.stops, cloneDefaults());
});
test('invalid and duplicate state, invalid icons, or unavailable storage are safe', () => {
  const storage = memory();
  storage.setItem(STORAGE_KEY, '{no');
  assert.deepEqual(createState(storage).preferences.stops, cloneDefaults());
  const prefs = { version: 1, stops: cloneDefaults(), theme: 'midnight', rotationSpeed: 999 };
  assert.equal(validatePreferences(prefs).rotationSpeed, 12);
  prefs.stops[0].position = { angle: -720, radius: 5 };
  assert.deepEqual(validatePreferences(prefs).stops[0].position, { angle: 0, radius: 1 });
  prefs.stops[1].id = prefs.stops[0].id;
  assert.equal(validatePreferences(prefs), null);
  prefs.stops = cloneDefaults();
  prefs.stops[0].icon = '__proto__';
  assert.equal(validatePreferences(prefs), null);
  const denied = {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
    removeItem() {
      throw Error();
    },
  };
  const state = createState(denied);
  assert.equal(savePreferences(denied, state.preferences, null).ok, false);
  resetState(state);
  assert.equal(isCustomized(state), false);
});
test('a saved default does not spuriously show restore button', () => {
  const s = memory();
  savePreferences(s, createState(s).preferences, null);
  assert.equal(isCustomized(createState(s)), false);
});
test('engraving allowlist and original Kairos lines are retained', () => {
  assert.equal(Object.keys(ICONS).length, 8);
  assert.equal(ASTRONOMICAL_GOLD, '#E5D9B6');
  assert.ok(validIcon('moon'));
  assert.ok(!validIcon('constructor'));
  const phrases = DEFAULT_STOPS[0].notes;
  for (const width of [160, 220, 420])
    assert.deepEqual(
      fitNoteLines(phrases, width, (s, n) => s.length * n * 0.56, true).lines,
      phrases,
    );
});
test('wallpaper backing store dimensions preserve ratio and cap memory', () => {
  assert.deepEqual(wallpaperDimensions('9:16', 1), {
    w: 1440,
    h: 2560,
    scale: 1,
    width: 1440,
    height: 2560,
  });
  assert.equal(wallpaperDimensions('9:16', 3).height, 3840);
  assert.equal(wallpaperDimensions('4:5', 5).width, 2160);
  assert.equal(wallpaperDimensions('4:5', 2).height, 1800);
  assert.throws(() => wallpaperDimensions('1:1'));
});
test('wallpaper renderer draws all notes, header, zenith, and engravings at both ratios', () => {
  globalThis.Path2D = class {
    constructor(d) {
      this.d = d;
    }
  };
  const log = [],
    strokes = [],
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (s) => ({ width: s.length * 12 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      fillText: (s) => log.push(s),
      stroke: (path) => {
        if (path) strokes.push(path.d);
      },
    },
    {
      get(target, key) {
        return key in target ? target[key] : () => {};
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    },
  );
  const canvas = { getContext: () => ctx };
  const stops = cloneDefaults();
  for (const ratio of ['9:16', '4:5']) {
    const d = renderWallpaper(canvas, stops, 'midnight', ratio, 3);
    assert.equal(canvas.width, d.width);
    assert.equal(canvas.height, d.height);
    assert.equal(d.centers.length, 4);
    for (const stop of stops) {
      assert.ok(log.includes(stop.headline));
      assert.ok(strokes.includes(ICONS[stop.icon]));
    }
    for (const label of [
      'vision board project for handshake ai',
      'zenith',
      'first priority of 2027',
      'spending maternity leave',
      'creating memories with my son',
    ])
      assert.ok(log.includes(label));
  }
});
