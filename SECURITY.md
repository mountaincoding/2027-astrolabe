# Security and privacy

## Scope and trust assumptions

The astrolabe is a static, single-user browser application. It has no account, backend, external API, analytics, or runtime dependency. Custom text and positions are local to the browser origin; exported PNGs are generated locally. This is a prototype and not a hardened multi-user service. Treat all editor values and restored localStorage JSON as untrusted; source code, packaged vector paths, and the hosting origin are trusted.

## Lightweight threat model

| Threat                            | Trust boundary / control                                                                                                                                                           | Residual risk                                                                                                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script or markup injection        | Text-only DOM APIs, literal canvas text, closed symbol allowlist; reject markup, encoded markup and URL/scheme-like input; restrictive CSP                                         | Compromised origin, malicious extensions and code changes are outside this application's control. Input rejection is not an XSS defense by itself.                               |
| Tampered storage / malformed JSON | Exact supported schema, required types, duplicate-ID checks, finite normalized coordinates, enum allowlists, bounded note counts and character lengths                             | Invalid or unsupported state uses temporary defaults without overwriting the original; it is not a cryptographically authenticated record.                                       |
| Resource exhaustion               | 16,384 UTF-16 code-unit cap before JSON.parse and before writing; two to six stops; input length limits; maximum export resolution; bounded collision candidates                   | A browser or device can still run out of memory.                                                                                                                                 |
| Offensive text                    | Local whole-word policy with Unicode normalization and selected common substitutions; URL, invisible-character and markup rejection; last accepted value restored on invalid edits | False positives and false negatives are possible. The list is small, English-centric, not semantic, and a user can modify client-side source or storage through developer tools. |
| External data transmission        | No network APIs in application; default-deny CSP with connect-src none; static modules/styles only                                                                                 | Hosting infrastructure may log normal page requests; browser extensions and other same-origin pages are not controlled by this app.                                              |
| Dependency compromise             | No runtime dependencies; exact development versions, checked-in lockfile, npm ci, advisory audit command                                                                           | A lockfile is not proof packages are safe; dependency advisories are incomplete and can change.                                                                                  |
| Local privacy                     | No account or cloud sync; clear via Restore default                                                                                                                                | localStorage is not encrypted or a vault. People with browser or same-origin access can read it. PNGs may contain personal notes.                                                |

## Policy and enforcement

- All four editable fields are bounded and validated in validation.js, shared by live editing and storage restoration. Input is plain text only; allowed symbols are fixed in symbols.js.
- Rejected input is not committed or persisted. The editor restores the last accepted value and announces a generic reason without repeating rejected content. The same schema/policy applies to saving as loading. Invalid or future-version JSON displays temporary defaults and blocks writes until explicitly confirmed reset. A stale tab detects changed data via storage events and snapshot comparison; reload adopts the saved version.
- Angle/radius and rotation speed must be finite; out-of-range finite values are normalized or clamped rather than trusted blindly.
- Notes permit up to four lines, 80 Unicode code points per line and 180 code points total. Other limits are 34 callsign, 32 headline, and 64 ring code points. Input over 2,048 UTF-16 code units is rejected before normalization; a 16,384-code-unit storage bound protects parsing. Neither limit is a byte or on-disk quota.
- Plain text is not escaped by stripping arbitrary words as a security defense. All dynamic strings are rendered through textContent, value, or Canvas fillText; SVG path strings come only from the fixed symbol map. No untrusted HTML interpretation.
- CSP uses default-src none, allows same-origin JavaScript and CSS, denies network connections, object embedding, frames, workers, form submissions and base URL changes. No inline scripts or eval.
- A meta CSP is not a substitute for deployment-level headers. A public host should additionally provide an HTTP CSP with a framing policy (frame-ancestors), nosniff and a suitable referrer policy. Verify headers on the actual host; the app cannot set them itself.

## Verification and reporting

Run `npm test`, `npm run security`, `npm run check`, and periodically `npm run audit:deps` after installing the locked dev tools. Tests cover malformed, oversized, duplicate, prototype-like, offensive and injection-shaped input, deterministic Unicode fuzz cases, stale-tab writes, and source-policy regressions. The optional Playwright suite tests browser-enforced CSP and DOM/storage interaction; see REVIEW.md for execution status. ESLint rules prohibit common unsafe DOM operations, dynamic evaluation and selected network APIs; they supplement review rather than serving as a complete analyzer.

When a vulnerability is discovered, record a minimal reproducible example privately through the repository's private vulnerability reporting feature if enabled, without sharing personal notes or credentials. Fix and retest before releasing. No public security contact has been designated.

References:

- OWASP Input Validation Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html

## R11 data integrity decisions

- Normalize text to NFC and normalize CRLF, CR, LF, NEL and Unicode line/paragraph separators before line counting. Collapse whitespace within a line, remove blank note lines and preserve capitalization; never truncate text via UTF-16 slicing. NFKC is a separate security comparison, not the stored representation. Control characters, lone surrogates and disallowed format characters are rejected. ZWJ/ZWNJ are retained for multilingual writing and emoji, but excluded from security comparisons. The local content filter is still intentionally limited; it cannot guarantee appropriate text.
- The supported v1 schema and key remain unchanged for R10 compatibility. Read results distinguish missing, valid, corrupt, unsupported-version and unavailable storage. Writes distinguish conflicts, quota and invalid data and serialize only the canonical validated preferences. Unsupported versions are not automatically migrated or deleted.
- Dragging keeps a draft polar position in runtime state; a released valid gesture commits, while cancellation/visibility loss/resize discards the draft. The storage payload never includes modal, drag, canvas or DOM references.
- Before each write, compare the saved payload against the previously observed snapshot. Also respond to cross-tab storage events by cancelling pending saves and preserving the current local session. This is best-effort stale-write detection, not atomic compare-and-swap: two processes can still race between reading and writing. Explicit reset asks for confirmation and removes only this app's storage key. The browser notice distinguishes quota from general storage failures.
