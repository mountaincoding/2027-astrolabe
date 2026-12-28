# R10 engineering change review

R10 extends R9 while keeping the original astronomical vector paths and milestone content. This is not an AI-powered product; it is a browser-native visualization with explicit input and security controls.

## Readability and maintenance

- JSDoc contracts in types.js and annotations across all production JavaScript; strict TypeScript checkJs/noEmit through jsconfig.json (no transpilation).
- Prettier standard formatting for source and documentation; ESLint recommended plus correctness, maintainability and security-focused rules.
- Named constants for interaction thresholds, timings, bounds, state limits, rendering scale and harmonic snap. Mathematical drawing dimensions remain local to their respective algorithms to preserve readability and exact original paths.
- Guarded transitions in lifecycle.js for drag, inspection and export. Invalid transitions raise a coded AppError. Recoverable storage failures use local default/session fallback; operational export/inspection failures log fixed error codes without echoing notes.
- Reproducible exact dev dependency versions and package lock. Runtime remains dependency-free.

## Security

See SECURITY.md for trust boundaries, residual risks, content policy and deployment considerations. validation.js owns plain-text policy and exact object-shape helpers. Storage is capped before JSON parsing; schema validation applies at both boundaries, and live edits restore prior content when rejected. The local word filter is deliberately limited, not comprehensive moderation.

## Visual refinement

The collision solver checks the full dial/label footprint against occupied rectangles. It prefers original positions, then searches a bounded set of obstruction edges and intersections for the closest legal placement. User drag and keyboard repositioning share the resolver. When space is insufficient, the desktop chart can grow vertically; mobile retains an ordered stack with a highlighted drop target. During resize, visual displacement is not written back to saved polar coordinates.

Default authored notes retain their exact lines where readable. If the circular aperture cannot fit notes at a reasonable size, a dedicated scrollable reading region is shown beneath the smaller inspection dial.

Wallpaper ratio choice now displays a low-resolution preview from the same renderer as the final PNG. Download is explicit; final dimensions and vector geometry remain unchanged.

## Acceptance and limitations

Run `npm run check` after `npm ci` for formatting, lint, strict production-JS checking and tests. `npm test` independently runs all tests without additional dependencies. The original R9 review is preserved in docs/review-r9.md.

Manual acceptance should cover browser-specific CSP behavior, real touch gestures and keyboard focus, long custom notes on small viewports, six-stop collisions on resize, persistence after refresh, and both export ratios and themes. Content filtering cannot guarantee that all inappropriate natural-language expressions are caught; the static architecture cannot prevent deliberate client-side tampering.

### Results observed during R10 verification

- Prettier check, ESLint and strict JSDoc type checking passed; 19 Node tests passed.
- The development dependency advisory audit reported 0 known vulnerabilities at the time of the check (not a permanent safety guarantee).
- All eight vector path strings were compared with the previous release and were identical.
- A separate Chromium smoke run with normal web-security checks enabled verified: four and six dial/nameplate footprints without overlap at 1440×900, 820×900 and 390×844; field-note inspection and close; markup and profanity rejection with last-value restoration; accessible long-note fallback; two preview ratios; actual PNG download; persisted custom stops after refresh; default restore after refresh. No reported page or CSP errors during the run.
- The mobile-sized browser check used a desktop headless browser viewport, not physical touch hardware. Safari/macOS and manual touch/assistive-technology acceptance remain to be tested. No claim of comprehensive security, moderation or accessibility certification.
