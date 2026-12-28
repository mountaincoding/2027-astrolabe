import { AppError } from './errors.js';
import { svgEl } from './symbols.js';
/** @template T @param {T|null|undefined} value @returns {T} */
function required(value) {
  if (value === null || value === undefined)
    throw new AppError('missing-element', 'Required application value missing');
  return value;
}
// A tag-checked map avoids unchecked dialog/canvas/output assertions.
const expectedTags = {
  sky: 'svg',
  'sky-art': 'g',
  stars: 'g',
  grid: 'g',
  'outer-ring': 'g',
  'inner-ring': 'g',
  trajectory: 'path',
  'trajectory-glow': 'path',
  reticle: 'g',
  'reticle-lines': 'path',
  'reticle-arc': 'path',
  'reticle-target': 'circle',
  'reticle-text': 'text',
  status: 'output',
  ra: 'output',
  dec: 'output',
  radius: 'output',
  velocity: 'output',
  drawer: 'dialog',
  'notes-dialog': 'dialog',
  'export-dialog': 'dialog',
  restore: 'button',
  add: 'button',
  'download-wallpaper': 'button',
  'wallpaper-preview': 'canvas',
};
/** @template {string} Id @param {Id} id
 * @returns {Id extends 'sky'|'sky-art'|'stars'|'grid'|'outer-ring'|'inner-ring'|'trajectory'|'trajectory-glow'|'reticle'|'reticle-lines'|'reticle-arc'|'reticle-target'|'reticle-text' ? SVGElement : Id extends 'status'|'ra'|'dec'|'radius'|'velocity' ? HTMLOutputElement : Id extends 'drawer'|'notes-dialog'|'export-dialog' ? HTMLDialogElement : Id extends 'restore'|'add'|'download-wallpaper' ? HTMLButtonElement : Id extends 'wallpaper-preview' ? HTMLCanvasElement : HTMLElement}
 */
function $(id) {
  const node = required(document.getElementById(id));
  const tag = /** @type {Record<string,string>} */ (expectedTags)[id];
  if (tag && node.tagName.toLowerCase() !== tag)
    throw new AppError('missing-element', 'Required application element has incorrect type');
  // TypeScript cannot infer a conditional generic from a runtime tag check.
  return /** @type {ReturnType<typeof $<Id>>} */ (/** @type {unknown} */ (node));
}
/** @template {keyof SVGElementTagNameMap} Tag @param {Element} parent @param {Tag} tag @param {Record<string,string|number|boolean>} attrs */
function append(parent, tag, attrs) {
  const el = svgEl(tag, attrs);
  parent.append(el);
  return el;
}
/** @template {keyof HTMLElementTagNameMap} Tag @param {Tag} tag @param {string} cls @param {string} [text] */
function element(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
/** @param {string} text @param {Record<string,string>} attrs */
function makeButton(text, attrs = {}) {
  const el = element('button', '', text);
  el.type = 'button';
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

export { required, $, append, element, makeButton };
