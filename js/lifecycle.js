import { AppError } from './errors.js';

/** @type {Readonly<Record<import('./types.js').DragPhase,readonly import('./types.js').DragPhase[]>>} */
export const DRAG_TRANSITIONS = Object.freeze({
  idle: ['pressed'],
  pressed: ['dragging', 'released', 'cancelled'],
  dragging: ['committed', 'cancelled'],
  released: ['idle'],
  committed: ['idle'],
  cancelled: ['idle'],
});
/** @type {Readonly<Record<import('./types.js').InspectionPhase,readonly import('./types.js').InspectionPhase[]>>} */
export const INSPECTION_TRANSITIONS = Object.freeze({
  closed: ['opening'],
  opening: ['open', 'closed'],
  open: ['closing', 'closed'],
  closing: ['closed'],
});
/** @type {Readonly<Record<import('./types.js').ExportPhase,readonly import('./types.js').ExportPhase[]>>} */
export const EXPORT_TRANSITIONS = Object.freeze({
  idle: ['rendering'],
  rendering: ['succeeded', 'failed'],
  succeeded: ['idle'],
  failed: ['idle'],
});

/** Reject impossible lifecycle transitions, keeping state mutations at the controller boundary.
 * @template {string} Phase
 * @param {Readonly<Record<Phase,readonly Phase[]>>} graph
 * @param {Phase} from
 * @param {Phase} to
 * @returns {Phase}
 */
export function transition(graph, from, to) {
  if (!graph[from]?.includes(to))
    throw new AppError('invalid-transition', 'Illegal application state transition');
  return to;
}
