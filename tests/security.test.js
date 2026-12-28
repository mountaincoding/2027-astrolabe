import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { canonicalText, validateText } from '../js/validation.js';
import { cloneDefaults } from '../js/data.js';
import { createState } from '../js/state.js';
import {
  loadPreferences,
  validatePreferences,
  savePreferences,
  STORAGE_KEY,
} from '../js/storage.js';
import { STORAGE_MAX_CHARS } from '../js/constants.js';

const sample = () => ({
  version: 1,
  stops: cloneDefaults(),
  theme: 'midnight',
  rotationSpeed: 0.75,
});

test('plain text policy rejects markup, entity markup, URLs, control characters and invisible formatting', () => {
  const inputs = [
    '<script>alert(1)</script>',
    '<svg onload=alert(1)>',
    '&lt;img&gt;',
    '&#x3c;script',
    'javascript:alert(1)',
    'data:text/html,hi',
    'https://example.com',
    'www.example.com',
    '\u202Eabc',
    'x\u200b',
    'x\0y',
    '＜img＞',
  ];
  for (const value of inputs)
    for (const field of ['callsign', 'headline', 'ring', 'notes'])
      assert.ok(validateText(value, field), field);
});
test('local language policy rejects obvious profanity and common substitutions but permits ordinary words', () => {
  for (const value of ['fucking', 'SHIT', 'sh1t', 'a bitch', 'asshole'])
    assert.ok(validateText(value, 'notes'));
  for (const value of [
    'class assignment',
    'assistance',
    'C++ · C#',
    'résumé',
    '数学',
    'family & friends',
    'coding practice',
    'first priority of 2027\nspending maternity leave\ncreating memories with my son',
  ])
    assert.equal(validateText(value, 'notes'), null);
});
test('length, type and line limits are enforced at the shared boundary', () => {
  for (const value of [null, {}, 1, 'a'.repeat(181), 'a\nb\nc\nd\ne', 'a'.repeat(81)])
    assert.ok(validateText(value, 'notes'));
  assert.ok(validateText('a\nb', 'headline'));
  assert.equal(validateText('a'.repeat(32), 'headline'), null);
});
test('strict schema rejects tampered values, unknown fields, duplicate ids and unsupported symbols', () => {
  for (const mutate of [
    (p) => (p.extra = true),
    (p) => (p.stops[0].headline = '<img>'),
    (p) => (p.stops[0].notes = ['javascript:alert(1)']),
    (p) => (p.stops[0].position.extra = 1),
    (p) => (p.stops[0].position.angle = Infinity),
    (p) => (p.stops[0].id = 'x" onload'),
    (p) => (p.stops[0].icon = '__proto__'),
    (p) => (p.stops[1].id = p.stops[0].id),
    (p) => (p.theme = 'unknown'),
    (p) => (p.stops[0].notes = [1]),
    (p) => (p.stops[0].constructor = 'bad'),
    (p) => (p.rotationSpeed = '1'),
  ]) {
    const p = sample();
    mutate(p);
    assert.equal(validatePreferences(p), null);
  }
  assert.ok(validatePreferences(sample()));
  const proto = JSON.parse(
    JSON.stringify(sample()).replace('"version":1', '"version":1,"__proto__":{}'),
  );
  assert.equal(validatePreferences(proto), null);
});
test('oversized storage is rejected before parsing and unsafe state cannot be persisted', () => {
  const storage = {
    getItem: () => ' '.repeat(STORAGE_MAX_CHARS + 1),
    setItem() {
      throw new Error('must not write');
    },
    removeItem() {},
  };
  assert.deepEqual(loadPreferences(storage).status, 'corrupt');
  const state = createState(storage);
  state.preferences.stops[0].notes = ['<svg>'];
  let written = false;
  const sink = {
    ...storage,
    setItem() {
      written = true;
    },
  };
  assert.equal(savePreferences(sink, state.preferences, null).ok, false);
  assert.equal(written, false);
});
test('document CSP denies unnecessary capabilities and source remains local-only', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1];
  assert.ok(csp);
  for (const directive of [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "form-action 'none'",
  ])
    assert.ok(csp.includes(directive), directive);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.doesNotMatch(html, /<script\b[^>]*src="https?:/i);
  for (const file of readdirSync(new URL('../js/', import.meta.url)).filter((name) =>
    name.endsWith('.js'),
  )) {
    const source = readFileSync(new URL('../js/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(
      source,
      /\b(?:innerHTML|outerHTML)\s*=|\.insertAdjacentHTML\s*\(|\beval\s*\(|\bnew\s+Function\s*\(/,
      file,
    );
  }
});

test('canonical Unicode is preserved and validated without destructive lowercasing or slicing', () => {
  const text = 'İ'.repeat(15) + 'a😀';
  const result = canonicalText(text, 'headline');
  assert.deepEqual(result, { ok: true, value: text, lines: [text] });
  assert.equal(canonicalText('Cafe\u0301', 'headline').value, 'Café');
  for (const value of ['👩‍💻', '日本語', 'می‌خواهم', 'e\u0301', '😀'.repeat(32)])
    assert.equal(canonicalText(value, 'headline').ok, true, value);
  assert.equal(canonicalText('😀'.repeat(33), 'headline').ok, false);
  assert.equal(canonicalText('\ud800', 'headline').ok, false);
  assert.equal(canonicalText('a\u2066b', 'headline').ok, false);
  assert.equal(canonicalText('java\u200Dscript:alert(1)', 'headline').ok, false);
  assert.equal(canonicalText('a\u2028b\u2029c\u0085d\re', 'notes').ok, false);
  assert.equal(canonicalText('a\u2028b', 'headline').ok, false);
  assert.deepEqual(canonicalText(' A\r\n B\u2028 C ', 'notes').lines, ['A', 'B', 'C']);
});
function memory(initial = null) {
  let data = initial;
  return {
    getItem: () => data,
    setItem: (_key, value) => {
      data = value;
    },
    removeItem: () => {
      data = null;
    },
  };
}
test('storage classifies missing, corrupt, future schema, oversized, blocked and quota failure', () => {
  assert.equal(loadPreferences(memory()).status, 'missing');
  assert.equal(loadPreferences(memory('{broken')).status, 'corrupt');
  assert.equal(loadPreferences(memory('')).status, 'corrupt');
  assert.equal(loadPreferences(memory(' '.repeat(STORAGE_MAX_CHARS + 1))).status, 'corrupt');
  const future = JSON.stringify({ ...sample(), version: 99 });
  const store = memory(future);
  assert.equal(loadPreferences(store).status, 'unsupported-version');
  assert.equal(store.getItem(STORAGE_KEY), future);
  assert.deepEqual(savePreferences(store, createState(store).preferences, future), {
    ok: false,
    reason: 'unsupported-version',
  });
  assert.equal(store.getItem(STORAGE_KEY), future);
  assert.equal(loadPreferences(null).status, 'unavailable');
  assert.equal(
    loadPreferences({
      getItem() {
        throw Error();
      },
    }).status,
    'unavailable',
  );
  const quota = memory();
  quota.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  assert.deepEqual(savePreferences(quota, createState(quota).preferences, null), {
    ok: false,
    reason: 'quota',
  });
});
test('canonical serialization and stale-tab detection protect saved data', () => {
  const store = memory(),
    a = createState(store),
    b = createState(store);
  a.preferences.stops[0].headline = '  Cafe\u0301  ';
  const first = savePreferences(store, a.preferences, a.runtime.storageSnapshot);
  assert.ok(first.ok);
  assert.equal(JSON.parse(first.snapshot).stops[0].headline, 'Café');
  assert.deepEqual(savePreferences(store, b.preferences, b.runtime.storageSnapshot), {
    ok: false,
    reason: 'conflict',
  });
  assert.equal(store.getItem(STORAGE_KEY), first.snapshot);
  assert.equal(loadPreferences(store).preferences.stops[0].headline, 'Café');
  const damaged = sample();
  damaged.stops[0].notes = ['a\u2028b'];
  assert.equal(validatePreferences(damaged), null);
});
test('storage contains preferences only, not drag state or modal state', () => {
  const store = memory(),
    state = createState(store);
  const original = { ...state.preferences.stops[0].position };
  state.runtime.drag = { draftPosition: { angle: 180, radius: 0.2 } };
  state.runtime.activeModal = { kind: 'notes' };
  const saved = savePreferences(store, state.preferences, null);
  assert.ok(saved.ok);
  const payload = JSON.parse(saved.snapshot);
  assert.deepEqual(Object.keys(payload).sort(), ['rotationSpeed', 'stops', 'theme', 'version']);
  assert.deepEqual(payload.stops[0].position, original);
});
test('seeded adversarial Unicode corpus preserves canonicalization invariants', () => {
  let seed = 0x2027;
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed;
  };
  let accepted = 0;
  const alphabet = [
    'a',
    'Z',
    'İ',
    '😀',
    '\ud800',
    '\u2028',
    '\u202E',
    '\u200D',
    '\u0301',
    '＜',
    '>',
    ' ',
    '\n',
    '&lt;',
    '\u0000',
    'é',
    '数',
    '\u200B',
    '👩‍💻',
    '\r\n',
    '0',
  ];
  for (let i = 0; i < 1500; i++) {
    const corpus = i % 3 === 0 ? ['a', 'Z', 'İ', '😀', 'é', '数', ' ', 'e\u0301', '👩‍💻'] : alphabet;
    const value = Array.from({ length: next() % 220 }, () => corpus[next() % corpus.length]).join(
      '',
    );
    const field = ['callsign', 'headline', 'ring', 'notes'][next() % 4];
    const result = canonicalText(value, field);
    if (!result.ok) {
      assert.equal(typeof result.error, 'string');
      continue;
    }
    accepted++;
    assert.deepEqual(canonicalText(result.value, field), result);
    const p = sample();
    p.stops[0][field] = field === 'notes' ? result.lines : result.value;
    const canonical = validatePreferences(p);
    assert.ok(canonical);
    const store = memory();
    const saved = savePreferences(store, canonical, null);
    assert.ok(saved.ok);
    assert.deepEqual(loadPreferences(store).preferences, canonical);
  }
  assert.ok(accepted > 50, 'exercise accepted inputs as well as rejection');
});
test('seeded malformed and nested storage payloads fail safely', () => {
  for (const value of [
    'null',
    '[1,2,3]',
    '{}',
    '{"version":1,"stops":{}}',
    '{"version":1,"__proto__":{"polluted":true}}',
    '['.repeat(2000) + ']'.repeat(2000),
  ]) {
    assert.equal(loadPreferences(memory(value)).status, 'corrupt');
  }
  assert.equal({}.polluted, undefined);
});
