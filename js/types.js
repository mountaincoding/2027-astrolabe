/** @typedef {'midnight' | 'parchment'} Theme */
/** @typedef {'moon' | 'gears' | 'calipers' | 'compass star' | 'hourglass' | 'flame' | 'wave' | 'mountain'} Icon */
/** @typedef {'9:16' | '4:5'} ExportRatio */
/** @typedef {{ x: number, y: number }} Pixel */
/** @typedef {{ angle: number, radius: number }} PolarPosition */
/** @typedef {{ width: number, height: number }} Size */
/** @typedef {Size & { left: number, top: number, mobile: boolean }} Scene */
/** @typedef {{ left: number, right: number, top: number, bottom: number }} Bounds */

/**
 * A milestone. Position uses zenith-relative degrees and a normalized ray fraction.
 * @typedef {object} Stop
 * @property {string} id
 * @property {string} callsign
 * @property {string} headline
 * @property {string} ring
 * @property {Icon} icon
 * @property {string[]} notes
 * @property {PolarPosition} position
 */

/** @typedef {{ stops: Stop[], theme: Theme, rotationSpeed: number }} Preferences */
/** @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} StorageAdapter */

/**
 * Runtime-only layout and element references for a single milestone.
 * @typedef {object} DialView
 * @property {HTMLElement} node
 * @property {HTMLButtonElement} dial
 * @property {HTMLDivElement} face
 * @property {HTMLDivElement} plate
 * @property {HTMLSpanElement} callsign
 * @property {HTMLElement} headline
 * @property {HTMLButtonElement} handle
 * @property {SVGSVGElement | null} bezel
 * @property {Icon | null} icon
 * @property {string | null} ring
 * @property {boolean} suppressClick
 * @property {Pixel | null} center
 * @property {Bounds | null} bounds
 * @property {import('./geometry.js').Footprint | null} footprint
 */

/** @typedef {{ u: number, v: number, r: number, opacity: number, glow: number, x: number, y: number, node: SVGCircleElement }} Star */
/** @typedef {'idle' | 'pressed' | 'dragging' | 'released' | 'committed' | 'cancelled'} DragPhase */
/** @typedef {'closed' | 'opening' | 'open' | 'closing'} InspectionPhase */
/** @typedef {'idle' | 'rendering' | 'succeeded' | 'failed'} ExportPhase */

/**
 * Captured pointer operation; draftPosition is never persisted until commit.
 * @typedef {object} Drag
 * @property {string} id
 * @property {DialView} view
 * @property {HTMLButtonElement} target
 * @property {number} pointerId
 * @property {boolean} reorder
 * @property {number} startX
 * @property {number} startY
 * @property {Pixel} initial
 * @property {PolarPosition} draftPosition
 * @property {DragPhase} phase
 * @property {{ x: number, y: number, time: number } | null} pending
 * @property {number} lastAngle
 * @property {number} lastTime
 * @property {number} lastX
 * @property {number} lastY
 * @property {number} dropIndex
 * @property {number[]} mobileCenters
 * @property {number} rotation
 */

/**
 * Enlarged dial inspection with its own transition phase and focus return target.
 * @typedef {object} Inspection
 * @property {'notes'} kind
 * @property {Stop} stop
 * @property {HTMLButtonElement} source
 * @property {HTMLButtonElement} dial
 * @property {HTMLDivElement} notes
 * @property {InspectionPhase} phase
 * @property {HTMLDialogElement} dialog
 * @property {HTMLElement} opener
 * @property {boolean} closeRequested
 */

/** @typedef {{ kind: 'drawer' | 'export', dialog: HTMLDialogElement, opener: HTMLElement }} SimpleModal */

/**
 * Ephemeral controller state, never serialized.
 * @typedef {object} RuntimeState
 * @property {StorageAdapter | null} storage
 * @property {import('./storage.js').StorageStatus} storageStatus
 * @property {string|null} storageSnapshot
 * @property {Inspection | SimpleModal | null} activeModal
 * @property {Drag | null} drag
 * @property {{ angle: number, lastTime: number | null }} rotation
 * @property {Scene | null} scene
 * @property {Map<string, DialView>} views
 * @property {string | null} selectedId
 * @property {Star[]} stars
 * @property {number | null} frameId
 * @property {boolean} layoutDirty
 * @property {ReturnType<typeof setTimeout> | null} saveTimer
 * @property {ReturnType<typeof setTimeout> | null} lockTimer
 * @property {number} serial
 * @property {ExportPhase} exportPhase
 * @property {ExportRatio} exportRatio
 */

/** @typedef {{ preferences: Preferences, runtime: RuntimeState }} AppState */
export {};
