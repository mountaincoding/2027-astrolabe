import { $, element, makeButton } from './dom.js';
import { state } from './runtime.js';
import { canonicalText, LIMITS } from './validation.js';
import { MIN_STOPS, MAX_STOPS } from './constants.js';
import { ICON_LABELS, iconKeys, validIcon, engraving } from './symbols.js';
import { renderBoard, updateView } from './scene.js';
import { changed } from './preferences-controller.js';
import { openDialog } from './inspection.js';
/** @typedef {import('./types.js').Stop} Stop */

// --- Customizer and persistence. ---
function renderEditor() {
  const editor = $('editor');
  editor.replaceChildren();
  state.preferences.stops.forEach((stop, index) => {
    const section = element('section', 'editor-stop'),
      heading = element('div', 'editor-heading'),
      title = element('h3', '', stop.headline || 'untitled');
    const remove = makeButton('remove', {
      'aria-label': 'remove ' + (stop.headline || 'untitled'),
    });
    remove.disabled = state.preferences.stops.length <= MIN_STOPS;
    remove.addEventListener('click', () => {
      if (state.preferences.stops.length <= MIN_STOPS) return;
      state.preferences.stops.splice(index, 1);
      if (state.runtime.selectedId === stop.id) state.runtime.selectedId = null;
      renderBoard();
      renderEditor();
      changed(true);
      $('add').focus();
    });
    heading.append(title, remove);
    section.append(heading);
    /** @type {[import('./validation.js').TextField,string][]} */
    const fields = [
      ['callsign', 'greek callsign'],
      ['headline', 'headline'],
      ['ring', 'etched ring words'],
      ['notes', 'field notes · one phrase per line'],
    ];
    for (const [key, label] of fields) {
      const id = 'edit-' + stop.id + '-' + key,
        l = element('label', 'editor-label', label);
      l.htmlFor = id;
      const input = element(key === 'notes' ? 'textarea' : 'input', '');
      input.id = id;
      // Do not use maxlength: it counts UTF-16 units and silently truncates paste.
      input.setAttribute('aria-description', `up to ${LIMITS[key]} Unicode characters`);
      input.value = key === 'notes' ? stop.notes.join('\n') : stop[key];
      const feedback = element('p', 'field-error');
      feedback.id = id + '-error';
      feedback.setAttribute('role', 'status');
      input.setAttribute('aria-describedby', feedback.id);
      const applyInput = () => {
        const result = canonicalText(input.value, key);
        const error = result.ok ? null : result.error;
        feedback.textContent = error || '';
        input.setAttribute('aria-invalid', String(!!error));
        if (!result.ok) {
          input.value = key === 'notes' ? stop.notes.join('\n') : stop[key];
          return;
        }
        if (key === 'notes') stop.notes = result.lines;
        else stop[key] = result.value;
        if (key === 'headline') title.textContent = stop.headline || 'untitled';
        updateView(stop);
        changed();
      };
      input.addEventListener('input', (event) => {
        if (!(event instanceof InputEvent) || !event.isComposing) applyInput();
      });
      input.addEventListener('compositionend', applyInput);
      input.addEventListener('blur', () => {
        input.value = key === 'notes' ? stop.notes.join('\n') : stop[key];
        input.setAttribute('aria-invalid', 'false');
        feedback.textContent = '';
      });
      section.append(l, input, feedback);
    }
    section.append(element('span', 'editor-label', 'celestial engraving'));
    const picker = element('div', 'icon-picker');
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', 'celestial engraving');
    for (const key of iconKeys) {
      const label = ICON_LABELS[key] || key,
        b = makeButton('', { 'aria-label': label, 'aria-pressed': String(stop.icon === key) });
      b.append(engraving(key), element('span', '', label));
      b.addEventListener('click', () => {
        if (!validIcon(key)) return;
        stop.icon = key;
        for (const sibling of picker.children)
          sibling.setAttribute('aria-pressed', String(sibling === b));
        updateView(stop);
        changed(true);
      });
      picker.append(b);
    }
    section.append(picker);
    editor.append(section);
  });
  $('add').disabled = state.preferences.stops.length >= MAX_STOPS;
}
function nextId() {
  let id = '';
  do {
    id = 'custom-' + ++state.runtime.serial;
  } while (state.preferences.stops.some((stop) => stop.id === id));
  return id;
}
function bindEditor() {
  $('add').addEventListener('click', () => {
    if (state.preferences.stops.length >= MAX_STOPS) return;
    /** @type {Stop} */
    const stop = {
      id: nextId(),
      callsign: 'new stop',
      headline: 'untitled',
      ring: '· chart · create ·',
      icon: 'hourglass',
      notes: ['a new course'],
      position: { angle: state.preferences.stops.length === 4 ? 145 : 60, radius: 0.72 },
    };
    state.preferences.stops.splice(state.preferences.stops.length - 1, 0, stop);
    renderBoard();
    renderEditor();
    changed(true);
    $('edit-' + stop.id + '-headline').focus();
  });

  $('customize').addEventListener('click', () => {
    renderEditor();
    openDialog('drawer', $('customize'));
  });
}

export { bindEditor };
