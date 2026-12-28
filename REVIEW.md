# R11 engineering review

R11 implements the selected R10 audit recommendations without changing the original milestone defaults or astronomical engravings. No runtime dependency, backend, API or analytics was added.

## Changes

- **Unicode:** canonical NFC text preserves case and international characters; all supported line endings are normalized before counting; code point limits prevent surrogate splitting. Markup, unsafe schemes, incompatible control/format characters and the local language policy are checked at editing and storage boundaries. Inappropriate language filtering remains imperfect.
- **Persistence:** structured read/write outcomes, canonical payloads, recovery notices, confirmed restore and stale-tab checks. Runtime state is never serialized. Drag drafts commit only on release.
- **Architecture:** app.js shrank from 1,235 to 109 lines and is a composition root; feature-specific modules own painting, interaction, preferences, inspection, editing and export. The scene receives explicit callbacks at initialization, avoiding a circular module graph. DOM lookups verify typed element tags. Strict JSDoc now includes noUncheckedIndexedAccess.
- **Contrast:** semantic text, action foreground/background and control-border tokens preserve decorative brass. Flat-token checks cover both themes. Parchment gold-text/page improved from 4.08:1 to 5.60:1; gold-text/panel from 4.46:1 to 6.12:1. Primary action text is 7.59:1 and functional border/page is 3.32:1 on parchment.
- **Tests:** added seeded Unicode regression corpus, structured storage outcomes, corrupt/future recovery, conflict detection, canonical serialization, drag draft integration, static policy checks and token contrast checks. The optional Python Playwright harness serves a temporary loopback site to check actual browser behavior.

## Compatibility and limits

The storage schema/key are deliberately still v1, so previously saved valid R10 boards load. Older values are normalized on load, but no automatic write occurs just because a board was opened. Restore default is destructive and requests confirmation; reload discards unsaved changes in the current tab. Snapshot comparison and storage events cannot make Web Storage atomic across tabs.

The content policy is a local heuristic and is not comprehensive moderation. Safe plain-text rendering remains the essential injection defense. Flat-color contrast tests are not a formal WCAG conformance certification. Other audit recommendations (motion control, alternative non-drag positioning, optional linear reading mode, privacy mode, deployment headers, and CI) were not requested for this release.

## Verification

- All eight procedural engraving path strings compared byte-for-byte with R10 and matched.
- Automated quality gate: Prettier, ESLint, strict JSDoc type checking and all 26 Node tests passed, including 1,500 deterministic adversarial Unicode cases. Node 24.24.0.
- Browser harness: the user successfully ran the corrected R11 suite on macOS (Playwright 1.60.0, Chromium 148.0.7778.96). R11.1 consolidates that exact test correction and updates the Telos default note to “full-time engineering role”. The real-input test checks rejection; a separate dispatched input checks the validation message and ARIA state. Feedback disappeared after normal Playwright fill, so ordinary typing/pasting feedback still needs manual verification. Safari/VoiceOver and complete rendered-gradient checks remain outstanding.

- R11.2 changes only the Telos ring inscription to “fall 2027 · software engineering · machine learning” and updates release metadata. The earlier browser results apply to R11; the updated release requires browser visual verification.
