# 2027 astrolabe — R9 code review and implemented refactor

Baseline: the complete R8 project, dated 2026-12-25. All eight original R8 engraving paths are retained byte-for-byte, including the eight-phase lunar orbit, 3D armillary sphere, Antikythera-inspired mechanism and windrose. This is a source-level refactor, not a redesign.

## Findings and priorities

| Priority | Area               | R8 finding                                                                                                                            | R9 implementation                                                                                                                                                                                                   |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | Data and rendering | `data.js` contained content, shape-generation algorithms, DOM helpers, input cleaning and note fitting.                               | Separate `data.js`, `symbols.js`, `text.js`; shared vector paths for SVG and Canvas.                                                                                                                                |
| High     | State              | Mutable stops, theme, inspection, drag and rotation lived in separate variables; edits were session-only.                             | `state.js` owns centralized state, versioned validated localStorage, corruption fallback, and complete reset. Transient DOM references and animation state are deliberately excluded from the saved JSON.           |
| High     | Layout             | Percentage positions and a stretched, fixed 1200×760 SVG meant visual circles distorted and geometry diverged from the actual screen. | Zenith-relative polar positions; safe per-dial visible ray bounds including nameplates; actual chart-sized SVG viewBox; uniform scale for the engraved astronomical rings.                                          |
| High     | Input              | Desktop drag and touch reorder followed separate paths; touch relied on a separate handle; capture and cleanup were inconsistent.     | One Pointer Events lifecycle with capture, 6px threshold, cancellation rollback, drag-click suppression and native button semantics.                                                                                |
| High     | Accessibility      | Existing keyboard/dialog support was helpful but motion, focus and live updates were not consistently coordinated.                    | Native focusable dial buttons, accessible labels and dialog state, arrow navigation, Escape, focus restoration, reduced-motion support, non-live telemetry measurements.                                            |
| Medium   | Motion             | R8 used a 100ms interval for the rings. Rendering and gesture work were not centrally scheduled.                                      | One visibility-aware RAF scheduler; elapsed-time rotation; drag writes coalesced once per frame; no idle canvas loop; pause on hidden tab, reduced motion, inspection and active drag.                              |
| Medium   | Wallpaper          | Fixed-resolution raster export; no explicit DPR backing-store strategy; header attribution and detailed reticles were incomplete.     | Logical canvas coordinates + capped DPR scale; complete starfield, orbital rings, ticks, reticles, zenith, trajectory, shared brass icons, headings, attribution and notes. PNG object URLs cleaned after download. |
| Medium   | DOM churn          | Edits could rebuild complex engraving paths unnecessarily.                                                                            | Rebuild icon/bezel only when icon/ring parameters change; static sky geometry created once; layout reads batched before writes.                                                                                     |
| Low      | Maintainability    | No centralized regression suite.                                                                                                      | Nine dependency-free Node tests; optional npm test script; versioned module URLs.                                                                                                                                   |

## Concrete code

The ZIP contains the full implementation, not pseudocode.

### 1. Separation and state

`data.js` contains frozen defaults, with a deep clone for editing. `symbols.js` exposes the eight generated vector paths and the SVG renderer. `state.js` validates the schema and stores only serializable preferences:

```js
storage.setItem(
  STORAGE_KEY,
  JSON.stringify({
    version: SCHEMA_VERSION,
    stops: state.stops,
    theme: state.theme,
    rotationSpeed: state.rotation.speed,
  }),
);
```

Storage failure cannot prevent startup; invalid or unsupported versions fall back to defaults. Edits persist after a short debounce; drag commits, reorders, theme and reset are immediate. Rotation angle is transient; speed is persisted. There is no new speed control in the interface (the existing slow rotation remains unchanged). Readouts and the active modal are runtime-only.

### 2. Responsive geometry

`geometry.js` represents each position as an angle in degrees (counterclockwise; zero to the right) and radius 0–1 along its visible ray. A radius of 1 is the farthest safe dial center for that angle, taking its footprint and nameplate into account.

```js
const center = zenith(scene);
const radius = clamp(position.radius, 0, 1) * rayReach(scene, bounds, position.angle);
const [x, y] = point(center.x, center.y, radius, -position.angle);
```

Resize recalculates projected pixels without modifying saved positions. Trajectory endpoints and reticles consume the same centers. RA is the displayed chart angle, DEC a normalized vertical chart value, radius in chart units (100 = half the smaller chart dimension). These are stylized UI coordinates, not actual astronomical equatorial measurements. On narrow screens the board intentionally reflows vertically; reordering preserves the existing set of desktop polar slots. User-directed overlaps are permitted; there is no collision solver. Very large custom typography may require wrapping.

### 3. Canvas and rendering

`canvas.js` has a pure dimensions helper, a reusable renderer and a download wrapper. It renders only on export, so it does not run an animation frame loop. The interactive SVG scene uses the visibility-aware scheduler in `app.js`.

```js
canvas.width = width;
canvas.height = height;
const ctx = canvas.getContext('2d', { alpha: false });
ctx.setTransform(scale, 0, 0, scale, 0, 0);
```

The baseline output is 1440×2560 or 1440×1800 at effective 2x DPI. At DPR above 2, the output is 2160×3840 or 2160×2700 (3x cap, around 32 MiB maximum raw RGBA backing store before encoding). Vector paths are cached. Export intentionally reflows current order/content in a dedicated portrait layout, rather than rasterizing or clipping a desktop screenshot. Typography, notes and all four instruments are drawn as part of the PNG.

### 4. Interaction and accessibility

The dial receives pointer capture for either mouse, pen or touch. Motion below 6px is treated as a tap. On completion, a drag sets a suppression flag and keyboard-generated clicks (detail = 0) still work. Pointer cancellation or lost capture rolls back the original polar coordinates; listeners are removed before capture release. Keyboard arrows move or reorder; Enter/Space inspect using native button behavior; Escape closes the native dialog, returning focus to the original dial. Reduced motion disables continuous rotation and animated inspection transitions, without disabling direct user-driven positioning.

## Verification completed

- Node syntax checks for all seven JavaScript modules.
- Nine tests passed: projection/resize bounds, drag clamping and trajectory, harmonic snaps, persistence/reset, invalid/blocked storage, default storage, icon and Kairos phrase preservation, DPI dimensions and complete wallpaper rendering, mocked UI event lifecycle (pointer capture, suppression, keyboard click, dialog Escape/focus, visibility/reduced-motion and reset).
- Exact R8/R9 comparison of every SVG emblem path passed.
- Actual PNG rendering via a local native Canvas implementation: midnight 9:16 at 1440×2560 and parchment 4:5 at 2160×2700. Inspected both compositions. The parchment icon contrast uses the same theme ink as the live chart.
- No production runtime dependencies or external artwork required.

## Remaining real-browser acceptance checks

The environment has no working Chromium executable, so browser-specific layout, native event timing and download behavior were not validated end-to-end. The tests exercise state, geometry, rendering and a simulated event lifecycle; they are not a substitute for browser/device testing.

1. Run a fresh static server on port 8001; open `/?v=20261225-r9`.
2. Drag every desktop dial toward all four sides. Resize from large desktop to narrow desktop; check dial and nameplates stay inside the chart, and lead lines/readouts match. Resize across the mobile breakpoint and back.
3. On a real touchscreen, tap a dial, close via X, then drag a dial to reorder. Check that completing a drag never opens inspection, and scrolling outside a dial remains possible.
4. Use keyboard only: Tab, Enter/Space, Escape, arrow keys and Shift+arrow. Check visible focus and correct restoration.
5. Toggle operating-system reduced motion; hide/reopen the browser tab; check animation pause/resume.
6. Change theme, text, order and positions, refresh, then restore default and refresh again. Check default restoration persists.
7. Export both aspect ratios in both themes, including six edited stops and very long notes; inspect the actual PNG downloads.
