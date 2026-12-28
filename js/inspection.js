import { $, required, element, makeButton } from './dom.js';
import { state, reducedMotion, stopFor, viewFor, say } from './runtime.js';
import { createBezel, syncMotion } from './scene.js';
import { writeReadouts } from './reticle.js';
import { DEFAULT_STOPS } from './data.js';
import { engraving } from './symbols.js';
import { fitNoteLines } from './text.js';
import { transition, INSPECTION_TRANSITIONS } from './lifecycle.js';
import { reportError } from './errors.js';
import { INSPECT_OPEN_MS, INSPECT_CLOSE_MS } from './constants.js';
/** @typedef {import('./types.js').Inspection} Inspection */
const inspector = $('notes-dialog'),
  inspectShell = $('inspect-shell'),
  inspectSlot = $('inspect-dial-slot');
const noteMeasure = document.createElement('canvas').getContext('2d');

// --- Modal lifecycle and accessible, reversible dial inspection. ---
/** @param {Inspection} modal */
function layoutInspection(modal) {
  inspector.classList.remove('reading-mode');
  const aperture = modal.notes.offsetWidth;
  if (!aperture) return;
  const family = getComputedStyle(modal.notes).fontFamily;
  /** @param {string} text @param {number} size */
  const measure = (text, size) => {
    if (!noteMeasure) return text.length * size * 0.55;
    noteMeasure.font = size + 'px ' + family;
    return noteMeasure.measureText(text).width;
  };
  const original = DEFAULT_STOPS.find((stop) => stop.id === modal.stop.id);
  const preserve =
    !!original && JSON.stringify(original.notes) === JSON.stringify(modal.stop.notes);
  const fitted = fitNoteLines(modal.stop.notes, aperture, measure, preserve);
  modal.notes.style.fontSize = fitted.size + 'px';
  const panel = $('inspect-reading');
  inspector.classList.toggle('reading-mode', fitted.fallback);
  panel.hidden = !fitted.fallback;
  panel.replaceChildren(
    ...(fitted.fallback ? fitted.lines.map((line) => element('p', '', line)) : []),
  );
  modal.dial.setAttribute(
    'aria-describedby',
    fitted.fallback ? 'inspect-reading' : 'inspect-field-notes',
  );
  modal.notes.replaceChildren(
    ...(fitted.fallback
      ? [element('span', '', 'field notes below')]
      : fitted.lines.map((line) => element('span', '', line))),
  );
}
/** @param {HTMLElement} source */
function sourceTransform(source) {
  const a = source.getBoundingClientRect(),
    b = inspectShell.getBoundingClientRect();
  if (b.width < 1) return 'translate(0,0) scale(1)';
  return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`;
}
/** @param {HTMLElement} el @param {Keyframe[]} frames @param {number} duration */
function play(el, frames, duration) {
  if (reducedMotion.matches || typeof el.animate !== 'function') return Promise.resolve();
  return el
    .animate(frames, { duration, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' })
    .finished.catch(() => {});
}
/** @param {string} id */
async function openInspection(id) {
  if (state.runtime.activeModal || state.runtime.drag) return;
  const stop = stopFor(id),
    view = viewFor(id),
    source = view.dial;
  state.runtime.selectedId = id;
  const dial = makeButton('', {
    class: 'dial inspect-dial',
    tabindex: '0',
    'aria-label': 'return ' + stop.headline + ' to chart',
    'aria-describedby': 'inspect-field-notes',
  });
  const face = element('div', 'dial-face'),
    notes = element('div', 'field-notes');
  notes.id = 'inspect-field-notes';
  face.append(engraving(stop.icon));
  const bezel = createBezel(stop, '-inspection');
  bezel.style.transform = getComputedStyle(required(view.bezel)).transform;
  dial.style.setProperty(
    '--tilt',
    getComputedStyle(view.node).getPropertyValue('--tilt') || '0deg',
  );
  dial.append(face, bezel, notes);
  dial.addEventListener('click', requestInspectionClose);
  /** @type {Inspection} */
  const modal = {
    kind: 'notes',
    stop,
    source,
    dial,
    notes,
    phase: transition(INSPECTION_TRANSITIONS, 'closed', 'opening'),
    dialog: inspector,
    opener: source,
    closeRequested: false,
  };
  state.runtime.activeModal = modal;
  syncMotion();
  inspectSlot.replaceChildren(dial);
  $('notes-title').textContent = stop.headline || 'untitled';
  $('notes-callsign').textContent = stop.callsign || 'unnamed stop';
  inspector.showModal();
  layoutInspection(modal);
  source.classList.add('inspection-source');
  source.setAttribute('aria-expanded', 'true');
  inspector.classList.add('inspect-active');
  writeReadouts(view.center, 0);
  say('field notes · ' + stop.headline);
  const origin = sourceTransform(source);
  const travel = play(
    inspectShell,
    [{ transform: origin }, { transform: 'translate(0,0) scale(1)' }],
    INSPECT_OPEN_MS,
  );
  await play(
    dial,
    [
      { transform: 'perspective(1000px) rotateY(0deg)' },
      { transform: 'perspective(1000px) rotateY(90deg)' },
    ],
    INSPECT_OPEN_MS / 2,
  );
  if (state.runtime.activeModal !== modal) return;
  dial.classList.add('flipped');
  await Promise.all([
    travel,
    play(
      dial,
      [
        { transform: 'perspective(1000px) rotateY(-90deg)' },
        { transform: 'perspective(1000px) rotateY(0deg)' },
      ],
      INSPECT_OPEN_MS / 2,
    ),
  ]);
  if (state.runtime.activeModal !== modal) return;
  modal.phase = transition(INSPECTION_TRANSITIONS, modal.phase, 'open');
  inspector.classList.add('inspect-ready');
  if (modal.closeRequested) requestInspectionClose();
  else dial.focus({ preventScroll: true });
}
async function closeInspection() {
  const modal = state.runtime.activeModal;
  if (modal?.kind !== 'notes' || modal.phase === 'closing') return;
  if (modal.phase === 'opening') {
    modal.closeRequested = true;
    return;
  }
  modal.phase = transition(INSPECTION_TRANSITIONS, modal.phase, 'closing');
  const { source, dial } = modal,
    destination = sourceTransform(source);
  inspector.classList.remove('inspect-ready', 'inspect-active');
  const travel = play(
    inspectShell,
    [{ transform: 'translate(0,0) scale(1)' }, { transform: destination }],
    INSPECT_CLOSE_MS,
  );
  await play(
    dial,
    [
      { transform: 'perspective(1000px) rotateY(0deg)' },
      { transform: 'perspective(1000px) rotateY(-90deg)' },
    ],
    INSPECT_CLOSE_MS / 2,
  );
  dial.classList.remove('flipped');
  await Promise.all([
    travel,
    play(
      dial,
      [
        { transform: 'perspective(1000px) rotateY(90deg)' },
        { transform: 'perspective(1000px) rotateY(0deg)' },
      ],
      INSPECT_CLOSE_MS / 2,
    ),
  ]);
  finishInspection(modal);
}
/** @param {Inspection} modal */
function finishInspection(modal) {
  if (state.runtime.activeModal !== modal) return;
  modal.source.classList.remove('inspection-source');
  modal.source.setAttribute('aria-expanded', 'false');
  inspector.classList.remove('inspect-ready', 'inspect-active', 'reading-mode');
  $('inspect-reading').hidden = true;
  $('inspect-reading').replaceChildren();
  modal.phase = transition(INSPECTION_TRANSITIONS, modal.phase, 'closed');
  state.runtime.activeModal = null;
  if (inspector.open) inspector.close();
  inspectShell.getAnimations?.().forEach((a) => a.cancel());
  inspectSlot.replaceChildren();
  modal.source.focus({ preventScroll: true });
  say('orbital chart stable');
  syncMotion();
}
/** @param {'drawer'|'export'} kind @param {HTMLElement} opener */
function openDialog(kind, opener) {
  if (state.runtime.activeModal || state.runtime.drag) return;
  const dialog = $(kind === 'drawer' ? 'drawer' : 'export-dialog');
  state.runtime.activeModal = { kind, dialog, opener };
  dialog.showModal();
  syncMotion();
}
function requestInspectionClose() {
  void closeInspection().catch((error) => {
    reportError(error, 'inspection-failed');
    if (state.runtime.activeModal?.kind === 'notes') finishInspection(state.runtime.activeModal);
  });
}
function bindDialogs() {
  for (const dialog of [$('drawer'), $('export-dialog')]) {
    dialog.addEventListener('close', () => {
      const modal = state.runtime.activeModal;
      if (modal?.dialog !== dialog) return;
      state.runtime.activeModal = null;
      modal.opener.focus({ preventScroll: true });
      syncMotion();
    });
  }
  $('notes-close').addEventListener('click', requestInspectionClose);
  inspector.addEventListener('cancel', (event) => {
    event.preventDefault();
    requestInspectionClose();
  });
  inspector.addEventListener('close', () => {
    if (state.runtime.activeModal?.kind === 'notes') finishInspection(state.runtime.activeModal);
  });
  inspector.addEventListener('click', (event) => {
    if (event.target === inspector) requestInspectionClose();
  });
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll('button[data-close]')
  ))
    button.addEventListener('click', () => closeNamedDialog(button.dataset.close));
}
/** @param {string|undefined} id */
function closeNamedDialog(id) {
  if (id === 'drawer' || id === 'export-dialog') $(id).close();
}

export { layoutInspection, openInspection, finishInspection, openDialog, bindDialogs };
