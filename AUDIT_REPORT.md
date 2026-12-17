# Recovery audit — evidence at `85eaa3b23026680b6e0ad82775c29c4c8d32c345`

Historical record for the commit named above; not the current gate decision. See `RELEASE_GATE.md`.

`origin/main` was inspected before changes and remained at audited baseline `c1ed80c716007e550e66f21252befa410857a1ec`.

## Executed evidence

GitHub Actions run `47920087251` on commit `85eaa3b23026680b6e0ad82775c29c4c8d32c345` completed successfully: [run](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/47920087251). Jobs executed `npm ci`, unit/static tests, `npx playwright install --with-deps chromium`, deterministic build twice and byte comparison, extracted the ZIP, ran Playwright against the extracted distribution through `file://`, then independently checked ZIP AES encryption with pyzipper. All steps passed.

The browser suite exercised synthetic English and Spanish image OCR; blocked and recorded HTTP/HTTPS requests; tested PII scan requirement, unapplied-redaction export blocking, redaction, re-scan, corpus persistence after reload; and actual protected ZIP export. The separate Python test verified AES-256 strength, correct password extraction, incorrect password failure, missing-password failure, and expected contents.

Local checks also passed: `npm run test:unit`; `python3 scripts/build_offline.py dist`; `python3 -m zipfile -t dist/Bulk-OCR-Studio-Offline.zip`; and `git diff --check`. Two deterministic local build outputs had matching SHA-256 `382397e8daea8ef29f5ad95b7d01edee16d13292052696ecb5b3152a869f44de` at that source state.

## Repairs

- PII export is bound to a deterministic corpus fingerprint in both editions. Failed, absent, stale, or in-progress scans block export; explicit acknowledgment cannot replace a scan.
- Redact/Erase review decisions remain blockers until applied. Text replacement accepts only resolved actions, replaces repeated matches, fails on stale/conflicting matches, and awaits IndexedDB writes. A new scan is required after redaction.
- Offline Tesseract uses embedded worker code and local core/language paths. Removed the `file://` code path that discarded the worker path and restored CDN fallback.
- Removed `.doc` from both format claims/routing. DOCX parser failure or empty extracted text is not marked successful.
- Offline distribution builder is deterministic; CI builds twice and compares archives, then tests the extracted archive.

## Release gates

| Gate | Result | Evidence / remaining scope |
|---|---|---|
| G01 Reproducible build | PASS (scoped) | CI byte-compares two generated ZIPs. Full dependency/toolchain lock and source-to-binary provenance not independently audited. |
| G02 Functional automated tests | PARTIAL | Unit, static, and Playwright suites pass for listed cases. Not a full test matrix of every supported feature. |
| G03 Offline cold start | PASS (scoped) | Fresh Playwright Chromium context opened extracted archive through `file://`; English and Spanish OCR passed. |
| G04 Zero external network | PASS (scoped) | HTTP/HTTPS routes blocked and recorded; tested OCR, PII, and ZIP flows produced zero requests. Not every feature path tested. |
| G05 PII scan enforcement | PASS (tested cases) | Unscanned, PII-containing, clean-scan, corpus-change and export gate cases in both editions’ unit logic; browser PII workflow exercised in offline edition. |
| G06 Redaction enforcement | PASS (tested cases) | Pending/unapplied blocker, applied redaction, re-scan and persistence tested; unit checks repeated values and stale/overlap fail-closed behavior. Full adversarial corpus not covered. |
| G07 OCR quality thresholds | UNVERIFIED | No CER/WER benchmark or numeric-field exact-match benchmark. |
| G08 Advertised formats | UNVERIFIED | DOC removed; full DOCX/DOCM/DOTM/XLS/XLSX/XLSM/XLSB/CSV/TXT/Markdown/PDF/image matrix not verified. |
| G09 Export integrity | PARTIAL | AES ZIP content checked. JSON/JSONC independent parsing, ordering, schema/content validation, duplicate names, and corruption cases not verified. |
| G10 AES-256 ZIP | PASS (tested case) | Actual application export independently verified by pyzipper; correct/wrong/no password and content checks passed. Other archive cases remain. |
| G11 Persistence/recovery | PARTIAL | IndexedDB corpus restoration after refresh tested. Quota, failed transactions, termination, interrupted processing, migration/update not tested. |
| G12 GUI tests | PARTIAL | Browser OCR and PII/export workflow passed. Accessibility, keyboard, modes, pause/stop, responsiveness not fully tested. |
| G13 Complete distribution | PASS (artifact generated) | Deterministic offline archive generated and extracted for tests; SHA-256 above. Distribution is a test build, not RC. |
| G14 Documentation matches | FAIL | Setup and limitations are documented, but complete format/dependency/license inventory and all release caveats are not finished. |
| G15 No unresolved critical/high defects | FAIL | Release-quality evidence gaps remain; do not infer absence of defects from scoped tests. |

The release predicate is **FALSE**. No RC maturity or office approval is claimed.
