import { $, required, append, element, makeButton } from './dom.js';
import { state, chart, stopsEl, sky, mobile, reducedMotion, viewFor } from './runtime.js';
import { setRestore } from './preferences-controller.js';
import { writeReadouts } from './reticle.js';
import { svgEl, engraving } from './symbols.js';
import { ringWords } from './text.js';
import {
  clamp,
  deg,
  point,
  safeBounds,
  projectPolar,
  trajectoryPath,
  zenith,
  wrapAngle,
  dialFootprint,
  avoidCollision,
} from './geometry.js';
import { FRAME_DELTA_CAP_MS, VIEWPORT_WIDTH, VIEWPORT_HEIGHT } from './constants.js';
/** @typedef {import('./types.js').Stop} Stop */
/** @typedef {import('./types.js').DialView} DialView */
/** @typedef {{wireDial:(id:string,view:DialView)=>void, layoutInspection:(modal:import('./types.js').Inspection)=>void, processPointer:()=>void}} SceneHooks */
/** @type {SceneHooks|null} */ let hooks = null;
/** @param {SceneHooks} value */
export function configureScene(value) {
  hooks = value;
}

// --- Scene construction: static SVG geometry is built once. ---
function buildSky() {
  let seed = 873;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 240; i++) {
    const u = random(),
      v = random(),
      r = 0.35 + random() * 1.3,
      opacity = 0.14 + random() * 0.49;
    state.runtime.stars.push({
      u,
      v,
      r,
      opacity,
      glow: 0,
      x: 0,
      y: 0,
      node: append($('stars'), 'circle', { r, class: 'star', opacity }),
    });
  }
  const grid = $('grid');
  for (let r = 55; r < 650; r += 55) append(grid, 'circle', { cx: 600, cy: 380, r });
  for (let a = 0; a < 360; a += 15) {
    const [x, y] = point(600, 380, 800, a);
    append(grid, 'path', { d: `M600 380 L${x} ${y}` });
  }
  for (let i = 0; i < 5; i++)
    append(grid, 'ellipse', {
      cx: 600,
      cy: 380,
      rx: 90 + i * 104,
      ry: 45 + i * 52,
      transform: 'rotate(-27 600 380)',
    });
  let spiral = '';
  for (let a = 0; a < 680; a += 4) {
    const [x, y] = point(600, 380, 8 * Math.exp(a * 0.0058), a - 80);
    spiral += (a ? 'L' : 'M') + x + ' ' + y + ' ';
  }
  append(grid, 'path', { d: spiral });
  /** @type {[Element,number[],number][]} */
  const rings = [
    [$('outer-ring'), [280, 294, 308, 320], 120],
    [$('inner-ring'), [164, 176, 205, 215], 72],
  ];
  for (const [ring, radii, teeth] of rings) {
    for (const r of radii) append(ring, 'circle', { cx: 600, cy: 380, r });
    for (let i = 0; i < teeth; i++) {
      const a = (i * 360) / teeth,
        r = required(radii.at(-1)),
        [x, y] = point(600, 380, r, a),
        [x2, y2] = point(600, 380, r + (i % 5 === 0 ? 12 : 5), a);
      append(ring, 'line', { x1: x, y1: y, x2, y2 });
    }
    for (let a = 0; a < 360; a += 30) {
      const [x, y] = point(600, 380, required(radii[0]) - 12, a);
      append(ring, 'text', {
        x,
        y,
        'text-anchor': 'middle',
        fill: 'currentColor',
        stroke: 'none',
        'font-size': 8,
      }).textContent = a + '°';
    }
  }
}
/** @param {Stop} stop */
function createBezel(stop, suffix = '') {
  const svg = svgEl('svg', { viewBox: '0 0 200 200', class: 'bezel', 'aria-hidden': 'true' });
  const defs = append(svg, 'defs', {}),
    id = 'ring-' + (suffix ? 'inspection:' : 'board:') + stop.id;
  append(defs, 'path', { id, d: 'M 100,18 A82,82 0 1,1 99.99,18' });
  const ticks = append(svg, 'g', { class: 'ticks' });
  for (let a = 0; a < 360; a += 6) {
    const [x, y] = point(100, 100, 94, a),
      [x2, y2] = point(100, 100, a % 30 === 0 ? 89 : 91, a);
    append(ticks, 'line', { x1: x, y1: y, x2, y2 });
  }
  const letters = ringWords(stop.ring).join(' · ') + ' · ';
  const text = append(svg, 'text', { textLength: 515, lengthAdjust: 'spacingAndGlyphs' });
  append(text, 'textPath', { href: '#' + id, startOffset: '0%' }).textContent = letters.repeat(
    clamp(Math.round(94 / letters.length), 1, 7),
  );
  return svg;
}

/** @param {Stop} stop */
function updateView(stop) {
  const view = state.runtime.views.get(stop.id);
  if (!view) return;
  view.callsign.textContent = stop.callsign || 'unnamed stop';
  view.headline.textContent = stop.headline || 'untitled';
  view.dial.setAttribute('aria-label', `${stop.headline || 'untitled'} · read field notes`);
  view.handle.setAttribute('aria-label', `reorder ${stop.headline || 'untitled'}`);
  // Only replace expensive SVG geometry when the actual icon or ring changes.
  if (view.icon !== stop.icon) {
    view.face.replaceChildren(engraving(stop.icon));
    view.icon = stop.icon;
  }
  if (view.ring !== stop.ring) {
    const bezel = createBezel(stop);
    if (view.bezel) view.bezel.replaceWith(bezel);
    else view.dial.append(bezel);
    view.bezel = bezel;
    view.ring = stop.ring;
  }
  invalidateLayout();
}

function renderBoard() {
  stopsEl.replaceChildren();
  state.runtime.views.clear();
  chart.dataset.count = String(state.preferences.stops.length);
  state.preferences.stops.forEach((stop, index) => {
    const node = element(
      'article',
      'stop' + (index === state.preferences.stops.length - 1 ? ' final' : ''),
    );
    node.dataset.id = stop.id;
    const dial = makeButton('', {
      class: 'dial',
      tabindex: '0',
      'aria-haspopup': 'dialog',
      'aria-controls': 'notes-dialog',
      'aria-expanded': 'false',
    });
    const face = element('div', 'dial-face');
    dial.append(face);
    const plate = element('div', 'nameplate'),
      callsign = element('span', 'callsign'),
      headline = element('strong', 'headline');
    plate.append(callsign, headline);
    const handle = makeButton('↕', { class: 'reorder-handle', tabindex: '0' });
    node.append(dial, plate, handle);
    /** @type {DialView} */
    const view = {
      node,
      dial,
      face,
      plate,
      callsign,
      headline,
      handle,
      bezel: null,
      icon: null,
      ring: null,
      suppressClick: false,
      center: null,
      bounds: null,
      footprint: null,
    };
    state.runtime.views.set(stop.id, view);
    required(hooks).wireDial(stop.id, view);
    stopsEl.append(node);
    updateView(stop);
  });
  setRestore();
  invalidateLayout();
}

// --- Responsive coordinates and a single animation scheduler. ---
function invalidateLayout() {
  state.runtime.layoutDirty = true;
  requestFrame();
}
function layoutScene() {
  const rect = sky.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return false;
  const scene = {
    width: rect.width,
    height: rect.height,
    left: rect.left,
    top: rect.top,
    mobile: mobile.matches,
  };
  state.runtime.scene = scene;
  const center = zenith(scene);
  sky.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`);
  // Scale the astrolabe isotropically, instead of stretching its circles.
  const scale = Math.min(scene.width / VIEWPORT_WIDTH, scene.height / VIEWPORT_HEIGHT);
  $('sky-art').setAttribute(
    'transform',
    `translate(${center.x} ${center.y}) scale(${scale}) translate(-600 -380)`,
  );
  for (const star of state.runtime.stars) {
    star.x = star.u * scene.width;
    star.y = star.v * scene.height;
    star.node.setAttribute('cx', String(star.x));
    star.node.setAttribute('cy', String(star.y));
  }
  // Batch geometry reads before writing positioning styles.
  const measured = state.preferences.stops.map((stop) => {
    const view = viewFor(stop.id),
      dial = view.dial.getBoundingClientRect(),
      plate = view.plate.getBoundingClientRect();
    return { stop, view, dial, plate };
  });
  /** @type {import('./geometry.js').OccupiedDial[]} */ const occupied = [];
  for (const { stop, view, dial, plate } of measured) {
    view.bounds = safeBounds(scene, dial, plate);
    view.footprint = dialFootprint(dial, plate);
    if (scene.mobile) {
      view.center = {
        x: dial.left + dial.width / 2 - scene.left,
        y: dial.top + dial.height / 2 - scene.top,
      };
    } else {
      const position =
        state.runtime.drag?.id === stop.id ? state.runtime.drag.draftPosition : stop.position;
      const desired = projectPolar(position, scene, view.bounds);
      const clear = avoidCollision(desired, view.bounds, view.footprint, occupied);
      if (!clear) {
        chart.style.setProperty('min-height', Math.ceil(scene.height + 180) + 'px');
        invalidateLayout();
        return false;
      }
      view.center = clear;
      occupied.push({ center: clear, footprint: view.footprint });
      writePosition(view);
    }
  }
  updateTrajectory();
  if (state.runtime.selectedId) {
    const selected = state.runtime.views.get(state.runtime.selectedId);
    if (selected) writeReadouts(selected.center, 0);
  }
  if (state.runtime.activeModal?.kind === 'notes')
    required(hooks).layoutInspection(state.runtime.activeModal);
  state.runtime.layoutDirty = false;
  return true;
}
/** @param {DialView} view */
function writePosition(view) {
  view.node.style.setProperty('--x', required(view.center).x + 'px');
  view.node.style.setProperty('--y', required(view.center).y + 'px');
}
function updateTrajectory() {
  const views = state.preferences.stops
    .map((stop) => viewFor(stop.id))
    .filter((view) => view.center !== null);
  const path = trajectoryPath(views.map((view) => required(view.center)));
  $('trajectory').setAttribute('d', path);
  $('trajectory-glow').setAttribute('d', path);
  views.forEach((view, i) => {
    const next = views[i + 1];
    if (next && state.runtime.drag?.view !== view) {
      const a = required(view.center),
        b = required(next.center);
      view.node.style.setProperty('--tilt', deg(Math.atan2(b.y - a.y, b.x - a.x)) * 0.12 + 'deg');
    }
  });
}
function writeRotation() {
  const angle = state.runtime.rotation.angle;
  $('outer-ring').setAttribute('transform', `rotate(${angle} 600 380)`);
  $('inner-ring').setAttribute('transform', `rotate(${-angle * 0.63} 600 380)`);
}
function shouldRotate() {
  return (
    !document.hidden &&
    !reducedMotion.matches &&
    !state.runtime.activeModal &&
    !state.runtime.drag &&
    state.preferences.rotationSpeed > 0
  );
}
function requestFrame() {
  if (document.hidden || state.runtime.frameId !== null) return;
  state.runtime.frameId = requestAnimationFrame(frame);
}
/** @param {number} timestamp */
function frame(timestamp) {
  state.runtime.frameId = null;
  if (document.hidden) return;
  if (state.runtime.layoutDirty) layoutScene();
  if (state.runtime.drag?.pending) required(hooks).processPointer();
  if (shouldRotate()) {
    const last = state.runtime.rotation.lastTime;
    if (last !== null) {
      state.runtime.rotation.angle = wrapAngle(
        state.runtime.rotation.angle +
          (state.preferences.rotationSpeed * Math.min(FRAME_DELTA_CAP_MS, timestamp - last)) / 1000,
      );
      writeRotation();
    }
    state.runtime.rotation.lastTime = timestamp;
  } else state.runtime.rotation.lastTime = null;
  if (shouldRotate() || state.runtime.drag?.pending) requestFrame();
}
function syncMotion() {
  document.documentElement.classList.toggle(
    'motion-paused',
    document.hidden || reducedMotion.matches,
  );
  state.runtime.rotation.lastTime = null;
  if (state.runtime.frameId !== null) {
    cancelAnimationFrame(state.runtime.frameId);
    state.runtime.frameId = null;
  }
  if (
    !document.hidden &&
    (state.runtime.layoutDirty || shouldRotate() || state.runtime.drag?.pending)
  )
    requestFrame();
}

export {
  buildSky,
  createBezel,
  renderBoard,
  updateView,
  invalidateLayout,
  layoutScene,
  writePosition,
  updateTrajectory,
  writeRotation,
  requestFrame,
  syncMotion,
};
