# Recovery work audit (not a release certification)

## Main comparison
Fetched `origin/main` before changes. It resolves to audited baseline `c1ed80c716007e550e66f21252befa410857a1ec` (`v1.10.2`); no later commits were present.

## Changes implemented in this recovery turn

- Both editions now bind PII scan authorization to a deterministic fingerprint of document ID, name, path, type, extracted text, and detector configuration marker. Unscanned, failed, scanning, and changed-corpus states block export. An acknowledgment cannot authorize an unscanned/failed/stale corpus.
- Added export checks for ZIP, single TXT, inspector copy, single-document TXT, and compliance report downloads in addition to existing JSON/JSONC/TXT paths.
- Redaction helper now applies only resolved explicit Redact/Erase decisions; repeated values are replaced. Match conflicts or stale source values fail closed. Storage writes are awaited. Findings cleared after applying redaction, so the corpus remains blocked until a new scan.
- Removed legacy `.doc` from the advertised picker and parser routing. Empty/malformed Word extraction is not reported as successful.
- Offline Tesseract setup specifies embedded worker code and local core/language paths. Fixed a prior `file://` branch that deleted the worker path and therefore restored Tesseract's CDN default.
- Added Node regression tests for PII gate behavior and redaction logic, plus static offline asset/path checks.

## Executed tests and evidence

| Command | Expected | Actual | Status |
|---|---|---|---|
| `node tests/pii-gate.test.cjs` | Scan state / fingerprint behavior blocks and permits as specified | Passed in both editions | PASS (unit-level extracted function test) |
| `node tests/pii-redaction.test.cjs` | Pending actions unchanged; repeated values replaced; overlap/stale values fail closed | Passed in both editions | PASS (unit-level pure helper test) |
| `node tests/offline-assets.test.cjs` | Vendored resources and local OCR/PDF paths configured; no `.doc` claim | Passed | PASS (static checks only) |
| Inline script extraction + `node --check` on both HTML files | No JavaScript syntax errors | Exit code 0 | PASS (syntax only) |
| `git diff --check` | No whitespace errors | Exit code 0 | PASS |
| Real-browser tests | Actual OCR and offline request capture | Not executable: no Chromium, Edge, Firefox, Playwright, or Puppeteer binary/package is present in the environment | UNVERIFIED |
| Cold `file://` OCR with empty cache and HTTP/S blocked | OCR works and zero network requests | Not run; no browser runtime available | UNVERIFIED |

## Known correctness gaps

Unit-level tests do not establish end-to-end operation. Redaction state is not durably restored and independently verified after reload. Multiple DB updates are not atomic. The current app must run a new scan after redaction; no browser-based redaction workflow has been exercised. Offline OCR resource URL configuration is implemented but `file://` worker/WASM/model loading is not demonstrated; browser security may still prevent loading local model resources from a blob worker. No test suite yet covers OCR accuracy, scanned/hybrid PDF quality, formats, ZIP AES-256 behavior, persistence failure recovery, browser accessibility, or performance. Do not use real sensitive records or distribute as approved offline software.

## Release gates

The release predicate remains **FALSE**. See `RELEASE_GATE.md` for each of G01–G15. No distribution archive was generated because its immediate-use offline claim cannot be validated.

## Source identity

No commit was created. The source under test is the current uncommitted worktree based on `c1ed80c716007e550e66f21252befa410857a1ec`; therefore there is no tested commit/tree hash for this patch.
