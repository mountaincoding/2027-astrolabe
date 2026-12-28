// Application composition root. Controllers own feature-specific behavior.
import { $ } from './dom.js';
import { state, chart, mobile, reducedMotion, say } from './runtime.js';
import { resetState } from './state.js';
import {
  applyTheme,
  changed,
  persist,
  cancelSave,
  showStorageStatus,
  handleStorageChange,
} from './preferences-controller.js';
import {
  configureScene,
  buildSky,
  renderBoard,
  writeRotation,
  invalidateLayout,
  syncMotion,
} from './scene.js';
import { beginDrag, keyboardMove, processPointer, endDrag } from './interactions.js';
import { bindDialogs, openInspection, finishInspection, layoutInspection } from './inspection.js';
import { bindEditor } from './editor.js';
import { bindExport } from './export-controller.js';
import { reportError } from './errors.js';

/** @param {string} id @param {import('./types.js').DialView} view */
function wireDial(id, view) {
  const { dial, handle } = view;
  dial.addEventListener('pointerdown', (event) => beginDrag(event, id, mobile.matches));
  handle.addEventListener('pointerdown', (event) => beginDrag(event, id, true));
  dial.addEventListener('click', (event) => {
    // A keyboard-generated click has detail=0. Drag gestures never open notes.
    if (view.suppressClick && event.detail !== 0) {
      view.suppressClick = false;
      return;
    }
    void openInspection(id).catch((error) => {
      reportError(error, 'inspection-failed');
      if (state.runtime.activeModal?.kind === 'notes') finishInspection(state.runtime.activeModal);
      say('field notes unavailable · please try again');
    });
  });
  dial.addEventListener('keydown', (event) => keyboardMove(event, id, false));
  handle.addEventListener('keydown', (event) => keyboardMove(event, id, true));
}
$('restore').addEventListener('click', () => {
  if (!window.confirm('Restore the default course? This removes saved changes for this browser.'))
    return;
  if (state.runtime.drag) endDrag(true);
  cancelSave();
  if (state.runtime.lockTimer !== null) clearTimeout(state.runtime.lockTimer);
  chart.classList.remove('locked');
  const cleared = resetState(state).ok;
  showStorageStatus();
  applyTheme();
  writeRotation();
  for (const id of /** @type {const} */ (['ra', 'dec', 'radius', 'velocity'])) $(id).value = '—';
  renderBoard();
  say(cleared ? 'default course restored' : 'defaults restored for this session only');
  syncMotion();
  $('theme').focus();
});
$('theme').addEventListener('click', () => {
  state.preferences.theme = state.preferences.theme === 'midnight' ? 'parchment' : 'midnight';
  applyTheme();
  changed(true);
});
// Resize while dragging cancels the active gesture, not the persisted position.
const onLayoutChange = () => {
  if (state.runtime.drag) endDrag(true);
  if (mobile.matches) chart.style.removeProperty('min-height');
  invalidateLayout();
};
new ResizeObserver(onLayoutChange).observe(chart);
window.addEventListener('resize', () => {
  chart.style.removeProperty('min-height');
  onLayoutChange();
});
mobile.addEventListener('change', onLayoutChange);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    $('inspect-shell')
      .getAnimations?.()
      .forEach((a) => a.cancel());
    if (state.runtime.activeModal?.kind === 'notes')
      state.runtime.activeModal.dial.getAnimations?.().forEach((a) => a.cancel());
  }
  syncMotion();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.runtime.drag) endDrag(true);
  if (document.hidden && state.runtime.saveTimer !== null) persist(true);
  syncMotion();
});
window.addEventListener('pagehide', () => {
  if (state.runtime.drag) endDrag(true);
  if (state.runtime.saveTimer !== null) persist(true);
});
window.addEventListener('storage', handleStorageChange);
bindDialogs();
bindEditor();
bindExport();
configureScene({ wireDial, layoutInspection, processPointer });
showStorageStatus();
buildSky();
applyTheme();
renderBoard();
syncMotion();
