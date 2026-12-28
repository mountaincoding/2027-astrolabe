// DOM/scheduler contract smoke tests. Real layout, rendering and touch behavior
// still need a modern-browser acceptance test; this mock is intentionally small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
class Element {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.listeners = new Map();
    this.attributes = {};
    this.dataset = {};
    this.classList = {
      values: new Set(),
      add(...v) {
        v.forEach((x) => this.values.add(x));
      },
      remove(...v) {
        v.forEach((x) => this.values.delete(x));
      },
      contains(v) {
        return this.values.has(v);
      },
      toggle(v, on) {
        on ? this.add(v) : this.remove(v);
      },
    };
    this.style = {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    };
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === 'class') this.className = v;
  }
  append(...nodes) {
    for (const n of nodes) {
      this.children.push(n);
      n.parent = this;
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  replaceWith(node) {
    const i = this.parent.children.indexOf(this);
    this.parent.children[i] = node;
    node.parent = this.parent;
  }
  addEventListener(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
  }
  removeEventListener(event, fn) {
    this.listeners.get(event)?.delete(fn);
  }
  emit(event, data = {}) {
    for (const fn of [...(this.listeners.get(event) || [])])
      fn({ currentTarget: this, target: this, preventDefault() {}, ...data });
  }
  getBoundingClientRect() {
    if (this.id === 'sky' || this.id === 'chart')
      return { width: 1200, height: 760, left: 0, top: 0 };
    if (this.className === 'nameplate') return { width: 180, height: 55, left: 0, top: 0 };
    return { width: 200, height: 200, left: 200, top: 200 };
  }
  get offsetWidth() {
    return 360;
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
    this.emit('close');
  }
  setPointerCapture(id) {
    this.capture = id;
  }
  hasPointerCapture(id) {
    return this.capture === id;
  }
  releasePointerCapture() {
    this.capture = null;
  }
  getAnimations() {
    return [];
  }
  getContext() {
    return { measureText: (t) => ({ width: t.length * 10 }) };
  }
}
test('app wiring: pointer capture, click suppression, keyboard, dialogs, persistence and visibility', async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    ids = new Map();
  for (const [, tag, id] of html.matchAll(/<([\w-]+)[^>]*?\bid="([^"]+)"/g)) {
    const el = new Element(tag);
    el.id = id;
    ids.set(id, el);
  }
  const find = (node, id) =>
    node.id === id ? node : node.children.map((child) => find(child, id)).find(Boolean);
  const doc = new Element();
  Object.assign(doc, {
    hidden: false,
    documentElement: new Element(),
    getElementById: (id) =>
      ids.get(id) || [...ids.values()].map((node) => find(node, id)).find(Boolean),
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    querySelector: () => new Element(),
    querySelectorAll: () => [],
  });
  const storage = new Map(),
    localStorage = {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    };
  globalThis.document = doc;
  globalThis.window = Object.assign(new Element(), { localStorage, confirm: () => true });
  globalThis.InputEvent = class {};
  const narrow = new Element(),
    reduce = new Element();
  narrow.matches = false;
  reduce.matches = false;
  globalThis.matchMedia = (query) => (query.includes('reduced-motion') ? reduce : narrow);
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.getComputedStyle = () => ({
    fontFamily: 'Georgia',
    transform: 'none',
    getPropertyValue: () => '',
  });
  let serial = 0;
  const frames = new Map();
  globalThis.requestAnimationFrame = (fn) => {
    frames.set(++serial, fn);
    return serial;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  const tick = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((fn) => fn(100));
  };
  await import('../js/app.js');
  const { state } = await import('../js/runtime.js');
  const { persist } = await import('../js/preferences-controller.js');
  const { STORAGE_KEY } = await import('../js/storage.js');
  tick();
  const dial = ids.get('stops').children[0].children[0],
    notes = ids.get('notes-dialog');
  function pointer(event, x, y) {
    dial.emit(event, {
      isPrimary: true,
      button: 0,
      pointerId: 1,
      clientX: x,
      clientY: y,
      timeStamp: 0,
    });
  }
  const original = { ...state.preferences.stops[0].position };
  pointer('pointerdown', 200, 200);
  pointer('pointermove', 250, 220);
  tick();
  assert.deepEqual(state.preferences.stops[0].position, original);
  persist(true);
  assert.deepEqual(JSON.parse(storage.get(STORAGE_KEY)).stops[0].position, original);
  pointer('pointercancel', 250, 220);
  assert.deepEqual(state.preferences.stops[0].position, original);
  tick();
  pointer('pointerdown', 200, 200);
  assert.equal(dial.capture, 1);
  pointer('pointermove', 245, 210);
  tick();
  pointer('pointerup', 245, 210);
  assert.equal(dial.capture, null);
  dial.emit('click', { detail: 1 });
  assert.ok(!notes.open);
  assert.ok(storage.size > 0);
  tick();
  dial.emit('keydown', { key: 'ArrowRight' });
  assert.ok(storage.size > 0);
  dial.emit('click', { detail: 0 });
  await new Promise((r) => setImmediate(r));
  assert.ok(notes.open);
  assert.equal(dial.attributes['aria-expanded'], 'true');
  notes.emit('cancel');
  await new Promise((r) => setImmediate(r));
  assert.equal(notes.open, false);
  assert.equal(doc.activeElement, dial);
  assert.ok(frames.size > 0);
  doc.hidden = true;
  doc.emit('visibilitychange');
  assert.equal(frames.size, 0);
  doc.hidden = false;
  doc.emit('visibilitychange');
  assert.ok(frames.size > 0);
  reduce.matches = true;
  reduce.emit('change');
  tick();
  assert.equal(frames.size, 0);
  ids.get('theme').emit('click');
  assert.equal(doc.documentElement.dataset.theme, 'parchment');
  ids.get('restore').emit('click');
  assert.equal(doc.documentElement.dataset.theme, 'midnight');
  assert.equal(storage.size, 0);
  ids.get('customize').emit('click');
  ids.get('add').emit('click');
  ids.get('add').emit('click');
  assert.equal(ids.get('stops').children.length, 6);
  assert.ok(ids.get('add').disabled);
  assert.equal(JSON.parse([...storage.values()][0]).stops.length, 6);
  const input = doc.getElementById('edit-kairos-headline');
  input.value = 'İ'.repeat(15) + 'a😀';
  input.emit('input');
  persist(true);
  assert.equal(JSON.parse(storage.get(STORAGE_KEY)).stops[0].headline, input.value);
  const saved = input.value;
  input.value = '<img onerror=alert(1)>';
  input.emit('input');
  assert.equal(input.value, saved);
  const external = JSON.stringify({ ...JSON.parse(storage.get(STORAGE_KEY)), theme: 'parchment' });
  storage.set(STORAGE_KEY, external);
  globalThis.window.emit('storage', {
    storageArea: localStorage,
    key: STORAGE_KEY,
    newValue: external,
  });
  assert.match(ids.get('storage-status').textContent, /another tab/);
  ids.get('theme').emit('click');
  assert.equal(storage.get(STORAGE_KEY), external);
  globalThis.window.confirm = () => false;
  ids.get('restore').emit('click');
  assert.equal(storage.get(STORAGE_KEY), external);
  globalThis.window.confirm = () => true;
  ids.get('restore').emit('click');
  assert.equal(storage.size, 0);
});
