import { $, required } from './dom.js';
import { createState } from './state.js';
/** @typedef {import('./types.js').DialView} DialView */
/** @typedef {import('./types.js').Scene} Scene */
/** @typedef {import('./types.js').Stop} Stop */
/** @param {string} id @returns {DialView} */
function viewFor(id) {
  return required(state.runtime.views.get(id));
}
/** @returns {Scene} */
function sceneFor() {
  return required(state.runtime.scene);
}

const chart = $('chart'),
  stopsEl = $('stops'),
  sky = $('sky'),
  status = $('status');
const mobile = matchMedia('(max-width:760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const state = createState(getStorage());
/** @param {string} message */
function say(message) {
  if (status.value !== message) status.value = message;
}
/** @param {string} id @returns {Stop} */
function stopFor(id) {
  return required(state.preferences.stops.find((stop) => stop.id === id));
}

export { state, chart, stopsEl, sky, mobile, reducedMotion, viewFor, sceneFor, stopFor, say };
