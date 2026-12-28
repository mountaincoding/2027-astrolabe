import { $ } from './dom.js';
import { state } from './runtime.js';
import { openDialog } from './inspection.js';
import { exportWallpaper, renderWallpaper } from './canvas.js';
import { transition, EXPORT_TRANSITIONS } from './lifecycle.js';
import { reportError } from './errors.js';

function updatePreview() {
  try {
    renderWallpaper(
      $('wallpaper-preview'),
      state.preferences.stops,
      state.preferences.theme,
      state.runtime.exportRatio,
      1,
      true,
    );
    $('download-wallpaper').disabled = state.runtime.exportPhase === 'rendering';
    $('export-status').textContent = 'preview · ' + state.runtime.exportRatio;
  } catch (error) {
    reportError(error, 'export-failed');
    $('download-wallpaper').disabled = true;
    $('export-status').textContent = 'preview unavailable · please try again';
  }
}
function bindExport() {
  $('export').addEventListener('click', () => {
    $('export-status').textContent = '';
    openDialog('export', $('export'));
    if (state.runtime.exportPhase === 'idle') updatePreview();
  });
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll('button[data-ratio]')
  ))
    button.addEventListener('click', () => {
      if (state.runtime.exportPhase === 'rendering') return;
      const ratio = button.dataset.ratio;
      if (ratio !== '9:16' && ratio !== '4:5') return;
      state.runtime.exportRatio = ratio;
      for (const option of document.querySelectorAll('button[data-ratio]'))
        option.setAttribute('aria-pressed', String(option === button));
      updatePreview();
    });
  $('download-wallpaper').addEventListener('click', async () => {
    if (state.runtime.exportPhase !== 'idle') return;
    state.runtime.exportPhase = transition(
      EXPORT_TRANSITIONS,
      state.runtime.exportPhase,
      'rendering',
    );
    const buttons = [
      .../** @type {NodeListOf<HTMLButtonElement>} */ (
        document.querySelectorAll('button[data-ratio]')
      ),
      $('download-wallpaper'),
    ];
    buttons.forEach((b) => (b.disabled = true));
    $('export-status').textContent = 'engraving your wallpaper…';
    try {
      await exportWallpaper(
        state.preferences.stops,
        state.preferences.theme,
        state.runtime.exportRatio,
      );
      state.runtime.exportPhase = transition(
        EXPORT_TRANSITIONS,
        state.runtime.exportPhase,
        'succeeded',
      );
      $('export-status').textContent = 'wallpaper ready · download started';
    } catch (error) {
      reportError(error, 'export-failed');
      state.runtime.exportPhase = transition(
        EXPORT_TRANSITIONS,
        state.runtime.exportPhase,
        'failed',
      );
      $('export-status').textContent = 'could not export · please try again';
    } finally {
      state.runtime.exportPhase = transition(EXPORT_TRANSITIONS, state.runtime.exportPhase, 'idle');
      buttons.forEach((b) => (b.disabled = false));
    }
  });
}

export { bindExport };
