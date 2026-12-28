# 2027 astrolabe

a tactile, text-only vision board inspired by antique brass astrolabes, celestial atlases, and the ancient greek concepts of kairos, techne, agora, and telos

## release r11.2 · 2026-12-27

this is the consolidated revised version, not the original iteration

R11 preserves the R10 feature set while adding canonical Unicode input, structured storage recovery and stale-tab checks, transactional drag drafts, accessible contrast tokens, focused controller modules, stricter static typing, and adversarial regression tests. The R10 storage key and supported schema remain compatible.

R10 adds strict JSDoc type checking, Prettier, ESLint, explicit interaction lifecycle transitions, input and storage validation, a local language policy, collision-aware placement, small-screen reading mode and wallpaper previews. It retains all eight R8 vector engravings and the original theme/content.

revision r9 is an architecture and performance refactor; it retains the exact r8 engravings, including an eight-phase lunar orbit and a projected three-dimensional armillary sphere. the techne and telos engravings are unchanged. both updated emblems use #e5d9b6 on the midnight theme, with the existing contrasting ink retained on parchment.

- revised header: vision board project for handshake ai
- four plain greek callsigns: kairos, techne, agora, telos
- center pivot renamed zenith; upper-left celestial atlas / roman numeral inscription removed
- desktop instruction: click any dial to read field notes · drag to chart a course
- centered enlarged dial inspection with turnover animation, a prominent close x, and elastic return to its original orbit
- first field note uses three explicit lines: first priority of 2027 / spending maternity leave / creating memories with my son
- four precision monoline engravings: lunar phase orbital diagram, antikythera-inspired differential gear train, tilted 3d armillary sphere, and 16-point celestial windrose
- the shatter & re-forge control and functionality have been removed
- matching artwork and simplified labels in wallpaper exports

the entry point and stylesheet URLs are versioned. module-to-module imports use normal relative paths for static type checking. after replacing files on an existing host, hard refresh or use a fresh local port.

## features

- four preloaded milestones for 2027, with up to six editable stops
- midnight observatory and antique brass & parchment themes
- draggable dials, orbital trajectory recalculation, live polar readouts, and harmonic alignment snaps
- tactile engraving flips with enlarged field-note inspection and a visible close control
- eight built-in celestial engravings, including mathematically generated lunar phases, antikythera gear train, armillary sphere, and 16-point windrose; no file upload or external assets
- portrait png exports at 1440 × 2560 (9:16) and 1440 × 1800 (4:5), or 2160 × 3840 and 2160 × 2700 on 3x+ DPI screens
- pointer-capture dragging, direct touch reordering, keyboard navigation, and reduced-motion support
- restore default appears when the roadmap differs from its original configuration or saved data needs recovery

## structure

```text
index.html
css/
  theme.css
  styles.css
js/
  data.js       # immutable milestone content
  symbols.js    # vector engravings, shared by DOM and export
  text.js       # ring words and note fitting
  geometry.js   # pure polar projection and alignment
  state.js      # preferences and ephemeral runtime state
  storage.js    # canonical schema, persistence and recovery
  canvas.js     # on-demand high-DPI export
  app.js        # composition root and event wiring
  dom.js        # tag-checked DOM utilities
  runtime.js    # application context and DOM references
  scene.js      # board layout, painting and animation scheduler
  reticle.js    # coordinate readouts and targeting geometry
  interactions.js # pointer and keyboard movement
  inspection.js # field-note dialogs and animation
  editor.js     # milestone editing and feedback
  preferences-controller.js # persistence orchestration and theme
  export-controller.js      # export preview and download
  types.js      # JSDoc type contracts
  constants.js  # named configuration values
  lifecycle.js  # legal drag, inspection and export transitions
  errors.js     # typed operational errors
  validation.js # shared plain-text/content policy
tests/          # Node regressions and optional browser checks
package.json    # development scripts and pinned dev tools
package-lock.json
jsconfig.json   # strict JavaScript type checking
eslint.config.js
SECURITY.md     # trust boundaries, threat model, limitations
REVIEW.md       # R11 implementation and verification
docs/review-r9.md
docs/review-r10.md
README.md
```

## local development

no npm, runtime dependencies, compilation, or build steps required to run the application

extract the revised archive into its own new folder, then from that project directory start a local static server on a fresh port

```bash
python3 -m http.server 8001
```

open http://localhost:8001/?v=20261227-r11.2 in a modern browser

if testing an existing github pages deployment, update all source files and open the pages url with `?v=20261227-r11.2` appended; a hard refresh may also help

## github pages

1. create a github repository named `2027-astrolabe`
2. copy the contents of this directory into the repository root
3. commit and push to the default branch
4. open repository settings → pages
5. choose deploy from a branch, then select the default branch and root folder
6. open the pages url after deployment

all resource links are relative to the project root, so repository subpaths work without changes

## using the board

click or tap a dial to bring it into the center of the screen, enlarge it and turn it over to read field notes in their authored lines; click the dial again, click outside, use the close button, or press escape to return it to its original orbital position

on desktop, drag a dial or use its arrow keys to reposition it; use shift + arrow to change stop order

on mobile, drag a dial or its ↕ handle to reorder; the dial and handle also support arrow keys. scroll the page starting outside a dial.

customize text and engraving choices in the workshop; changes persist locally in browser storage, including theme, stop order, content, normalized positions and rotation speed. restore default asks for confirmation, clears saved preferences and reapplies all four original milestones. If stored data is corrupt or from an unsupported version, defaults are displayed while the original saved data is preserved. If another tab changes the storage, reload to adopt its version or explicitly restore defaults; edits in the stale tab remain session-only. Browser storage is not an atomic transactional database.

wallpapers use a dedicated portrait layout to fit the current stop order, notes, and chosen engravings, rather than stretching the interactive desktop chart. choose a ratio, inspect the local preview, then download. on desktop, the collision resolver keeps complete dials and labels apart. on mobile, the drop target is highlighted during reordering. unusually long notes switch to a readable, scrollable panel.

## security

native es modules, no external resources, restrictive content security policy, fixed engraving allowlist, bounded plain-text inputs, safe DOM creation, and no user-provided HTML. invalid input is rejected at editing and storage boundaries. the local language policy is intentionally limited; it is not comprehensive content moderation. see SECURITY.md.

the app makes no network requests beyond loading its own static resources and accepts no files or images. local storage is per browser and origin, not a cloud account.

## Development checks

Run the application using Python as above. Node.js 22.13+ is only required for development checks. Node 24 or newer is also supported.

```bash
npm test              # built-in Node test runner; no installation needed
npm ci                # install the locked development-only dependencies
npm run check         # Prettier, ESLint, strict JSDoc type checking, tests
npm run format        # after editing source
npm run security      # adversarial tests alone
npm run audit:deps    # online audit of development dependency advisories
```

See REVIEW.md for verification details and acceptance checks. The project ships without node_modules.

## optional browser security checks

The Node suite includes seeded Unicode cases, storage recovery and conflict tests, simulated interaction coverage and contrast checks. A separate Playwright browser harness exercises real dialogs, hostile input, cancelled dragging, local storage, cross-tab events, export and CSP. It is development-only and uses a temporary localhost server.

On macOS, run from the extracted project directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright==1.60.0
python -m playwright install chromium
python tests/browser_security.py
```

If you already have a locally installed compatible Chromium, set `CHROMIUM_EXECUTABLE` to its executable path. The optional browser suite does not run as part of `npm run check`. See REVIEW.md for the verification status.
