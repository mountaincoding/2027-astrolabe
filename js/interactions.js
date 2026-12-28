import { required } from './dom.js';
import { state, chart, mobile, reducedMotion, viewFor, sceneFor, stopFor, say } from './runtime.js';
import { changed, setRestore } from './preferences-controller.js';
import { writeReadouts, updateReticle, clearReticle, pulse } from './reticle.js';
import {
  layoutScene,
  writePosition,
  updateTrajectory,
  writeRotation,
  renderBoard,
  invalidateLayout,
  requestFrame,
  syncMotion,
} from './scene.js';
import {
  clamp,
  normalizePoint,
  projectPolar,
  harmonicSnap,
  overlapsDial,
  avoidCollision,
  readPolar,
  signedAngle,
  wrapAngle,
} from './geometry.js';
import { transition, DRAG_TRANSITIONS } from './lifecycle.js';
import { DRAG_THRESHOLD_PX, KEYBOARD_STEP_PX } from './constants.js';
/** @typedef {import('./types.js').Stop} Stop */
/** @typedef {import('./types.js').Pixel} Pixel */

/** @param {Stop} stop @param {Pixel} desired */
function moveStop(stop, desired, snap = true) {
  const view = viewFor(stop.id),
    scene = sceneFor();
  const bounds = required(view.bounds),
    footprint = required(view.footprint);
  let pos = normalizePoint(desired, scene, bounds, stop.position.angle);
  let pixel = projectPolar(pos, scene, bounds);
  const occupied = state.preferences.stops
    .filter((other) => other !== stop)
    .map((other) => {
      const v = viewFor(other.id);
      return { center: required(v.center), footprint: required(v.footprint) };
    });
  const otherCenters = occupied.map((other) => other.center);
  const match = snap ? harmonicSnap(pixel, otherCenters, scene, bounds) : null;
  if (match && !overlapsDial(match, footprint, occupied)) {
    pos = normalizePoint(match, scene, bounds, pos.angle);
    pixel = projectPolar(pos, scene, bounds);
    pulse(match.label);
  } else {
    chart.classList.remove('locked');
    say('charting course · ' + stop.headline);
  }
  if (overlapsDial(pixel, footprint, occupied)) {
    const clear = avoidCollision(pixel, bounds, footprint, occupied);
    if (!clear) return required(view.center);
    pixel = clear;
    pos = normalizePoint(pixel, scene, bounds, pos.angle);
  }
  if (state.runtime.drag?.id === stop.id) state.runtime.drag.draftPosition = pos;
  else stop.position = pos;
  view.center = pixel;
  writePosition(view);
  updateTrajectory();
  setRestore();
  return pixel;
}
/** @param {PointerEvent} event @param {string} id @param {boolean} reorder */
function beginDrag(event, id, reorder) {
  if (!event.isPrimary || event.button !== 0 || state.runtime.drag || state.runtime.activeModal)
    return;
  if ((state.runtime.layoutDirty || !state.runtime.scene) && !layoutScene()) return;
  if (!state.runtime.scene) return;
  const view = viewFor(id),
    stop = stopFor(id),
    target = /** @type {HTMLButtonElement} */ (event.currentTarget);
  view.suppressClick = false;
  state.runtime.selectedId = id;
  const initial = { ...required(view.center) };
  state.runtime.drag = {
    id,
    view,
    target,
    pointerId: event.pointerId,
    reorder,
    startX: event.clientX,
    startY: event.clientY,
    initial,
    draftPosition: { ...stop.position },
    phase: transition(DRAG_TRANSITIONS, 'idle', 'pressed'),
    pending: null,
    lastAngle: readPolar(initial, state.runtime.scene).angle,
    lastTime: event.timeStamp,
    lastX: event.clientX,
    lastY: event.clientY,
    dropIndex: state.preferences.stops.indexOf(stop),
    mobileCenters: state.preferences.stops.map((s) => required(viewFor(s.id).center).y),
    rotation: state.runtime.rotation.angle,
  };
  target.addEventListener('pointermove', queuePointer);
  target.addEventListener('pointerup', finishPointer);
  target.addEventListener('pointercancel', cancelPointer);
  target.addEventListener('lostpointercapture', cancelPointer);
  try {
    target.setPointerCapture(event.pointerId);
  } catch {
    endDrag(true);
    return;
  }
  syncMotion();
}
/** @param {PointerEvent} event */
function queuePointer(event) {
  const drag = state.runtime.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (distance < DRAG_THRESHOLD_PX && drag.phase === 'pressed') return;
  if (drag.phase === 'pressed') drag.phase = transition(DRAG_TRANSITIONS, drag.phase, 'dragging');
  drag.pending = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  requestFrame();
}
function processPointer() {
  const drag = state.runtime.drag,
    ev = drag?.pending;
  if (!drag || !ev) return;
  drag.pending = null;
  const stop = stopFor(drag.id),
    dx = ev.x - drag.startX,
    dy = ev.y - drag.startY;
  drag.view.node.classList.add('dragging');
  if (drag.reorder) {
    const bounds = required(drag.view.bounds),
      y = clamp(drag.initial.y + dy, bounds.top, bounds.bottom);
    // Mobile keeps the stack stationary while the target slot is indicated.
    drag.view.node.style.setProperty('--drag-y', '0px');

    drag.dropIndex = drag.mobileCenters.reduce(
      (best, center, i) =>
        Math.abs(y - center) < Math.abs(y - required(drag.mobileCenters[best])) ? i : best,
      drag.dropIndex,
    );
    for (const [i, item] of state.preferences.stops.entries())
      viewFor(item.id).node.classList.toggle(
        'drop-target',
        i === drag.dropIndex && item.id !== drag.id,
      );
    updateReticle({ x: drag.initial.x, y }, 0);
    say('charting course · ' + stop.headline);
    return;
  }
  const pixel = moveStop(stop, { x: drag.initial.x + dx, y: drag.initial.y + dy });
  const angle = readPolar(pixel, sceneFor()).angle,
    delta = signedAngle(angle - drag.lastAngle);
  const omega = delta / Math.max(0.016, (ev.time - drag.lastTime) / 1000);
  if (!reducedMotion.matches) {
    state.runtime.rotation.angle = wrapAngle(
      state.runtime.rotation.angle +
        delta * 0.65 +
        Math.hypot(ev.x - drag.lastX, ev.y - drag.lastY) * 0.07 * Math.sign(delta || 1),
    );
    writeRotation();
    drag.view.node.style.setProperty('--tilt', angle * 0.2 + 'deg');
  }
  updateReticle(pixel, omega);
  Object.assign(drag, { lastAngle: angle, lastTime: ev.time, lastX: ev.x, lastY: ev.y });
}
/** @param {PointerEvent} event */
function finishPointer(event) {
  if (state.runtime.drag?.pointerId !== event.pointerId) return;
  queuePointer(event);
  processPointer();
  endDrag(false);
}
/** @param {PointerEvent} event */
function cancelPointer(event) {
  if (state.runtime.drag?.pointerId === event.pointerId) endDrag(true);
}
/** @param {boolean} cancelled */
function endDrag(cancelled) {
  const drag = state.runtime.drag;
  if (!drag) return;
  const moved = drag.phase === 'dragging';
  drag.phase = transition(
    DRAG_TRANSITIONS,
    drag.phase,
    cancelled ? 'cancelled' : moved ? 'committed' : 'released',
  );
  state.runtime.drag = null;
  const { target, view, pointerId } = drag,
    stop = stopFor(drag.id);
  // Remove listeners before releasing capture; lostpointercapture then does not double-commit.
  target.removeEventListener('pointermove', queuePointer);
  target.removeEventListener('pointerup', finishPointer);
  target.removeEventListener('pointercancel', cancelPointer);
  target.removeEventListener('lostpointercapture', cancelPointer);
  try {
    if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId);
  } catch {
    /* capture already released */
  }
  for (const current of state.runtime.views.values()) current.node.classList.remove('drop-target');
  view.node.classList.remove('dragging');
  view.node.style.removeProperty('--drag-y');
  if (moved || cancelled) view.suppressClick = true;
  if (cancelled) {
    state.runtime.rotation.angle = drag.rotation;
    writeRotation();
    if (moved) say('course unchanged');
  } else if (moved && drag.reorder) {
    const from = state.preferences.stops.indexOf(stop),
      to = drag.dropIndex;
    if (from !== to) {
      reorderStop(from, to);
      renderBoard();
      state.runtime.views.get(stop.id)?.dial.focus({ preventScroll: true });
    }
    changed(true);
    say('course charted');
  } else if (moved) {
    stop.position = drag.draftPosition;
    changed(true);
    if (!chart.classList.contains('locked')) say('course charted');
  }
  clearReticle();
  setRestore();
  invalidateLayout();
  syncMotion();
}
/** @param {number} from @param {number} to */
function reorderStop(from, to) {
  if (from === to) return;
  // Give the new ordering the existing polar slots instead of discarding custom positions.
  const positions = state.preferences.stops.map((stop) => ({ ...stop.position }));
  const [stop] = state.preferences.stops.splice(from, 1);
  state.preferences.stops.splice(to, 0, required(stop));
  state.preferences.stops.forEach((item, i) => (item.position = required(positions[i])));
}
/** @param {KeyboardEvent} event @param {string} id @param {boolean} reorder */
function keyboardMove(event, id, reorder) {
  if (
    !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) ||
    state.runtime.activeModal ||
    state.runtime.drag
  )
    return;
  event.preventDefault();
  if ((state.runtime.layoutDirty || !state.runtime.scene) && !layoutScene()) return;
  const stop = stopFor(id),
    view = viewFor(id);
  if (!view.center) return;
  state.runtime.selectedId = id;
  if (mobile.matches || reorder || event.shiftKey) {
    const i = state.preferences.stops.indexOf(stop),
      n = clamp(
        i + (['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1),
        0,
        state.preferences.stops.length - 1,
      );
    if (i !== n) {
      reorderStop(i, n);
      renderBoard();
      changed(true);
      viewFor(id).dial.focus({ preventScroll: true });
      say('course reordered');
    }
  } else {
    const dx =
      event.key === 'ArrowRight'
        ? KEYBOARD_STEP_PX
        : event.key === 'ArrowLeft'
          ? -KEYBOARD_STEP_PX
          : 0;
    const dy =
      event.key === 'ArrowDown'
        ? KEYBOARD_STEP_PX
        : event.key === 'ArrowUp'
          ? -KEYBOARD_STEP_PX
          : 0;
    const pixel = moveStop(
      stop,
      { x: required(view.center).x + dx, y: required(view.center).y + dy },
      false,
    );
    writeReadouts(pixel, 0);
    changed(true);
    say('course charted');
  }
}

export { beginDrag, keyboardMove, processPointer, endDrag };
