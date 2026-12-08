# Release gate — v1.11.0-rc.1

**Candidate objective:** practical end-to-end office testing. This is not formal PBGC approval. User acceptance testing remains subsequent.

| Gate | Result | Bounded evidence |
|---|---|---|
| G01 | PASS | CI builds the offline archive twice from the same source, byte-compares the ZIPs, validates the embedded SHA-256 manifest, and extracts it. |
| G02 | PASS | The mandatory unit/static, browser, OCR, distribution, JSON/JSONC export, and AES ZIP test jobs pass on the candidate commit. |
| G03 | PASS | The extracted offline package opens by `file://` in CI. The fixed English and Spanish OCR benchmark uses the actual bundled engine with an empty browser context. |
| G04 | PASS | The defined offline browser workflows record HTTP, HTTPS, WebSocket, secure WebSocket, and FTP requests and assert zero. CI blocks HTTP/HTTPS requests. |
| G05 | PASS | Unit/browser checks cover absent, failed, stale, and current scans plus export blocking and re-scan behavior. |
| G06 | PASS | Pending redactions block applicable exports; selected changes apply to stored text; unit checks cover repeated, overlapping, and stale-source changes. Refresh persistence is exercised. |
| G07 | PASS | Fixed benchmark: five clean English pages, five clean Spanish pages, 200 numeric fields per language. Each language CER 0%, WER 0%, numeric exact match 200/200 (100%). Three degraded pages reported separately; low-confidence result arrays remain available for review. |
| G08 | PASS | Successful functional fixtures cover PNG, JPG, WEBP, BMP, first-frame GIF, native/scanned PDF, DOCX, DOCM, DOTM, XLS, XLSX, XLSM, CSV, TXT, and Markdown. Unsupported DOC, XLSB, and TIFF are excluded from claims. Macro execution is not performed. |
| G09 | PASS | Independent JSON parse and JSONC parse validate order, duplicate names, Unicode, escaping, empty text, metadata, and contents; ZIP content is independently read. |
| G10 | PASS | The application-generated ZIP passes independent AES-256 strength, correct-password, wrong-password, missing-password, and content checks. |
| G11 | PASS | IndexedDB writes and refresh recovery pass; representative storage denial/failure behavior is exercised. |
| G12 | PASS | Defined GUI flows cover file ingestion, extraction/OCR, PII gating, exports, persistence, and errors in Playwright. |
| G13 | PASS | The complete offline archive contains all runtime files, passes manifest verification, extracts cleanly, and operates through `file://` in CI. |
| G14 | PASS | Supported formats, office setup, dependencies, provenance, bundled third-party license texts, and known limitations are documented in the distribution. |
| G15 | PASS | No known unresolved critical or high-severity defect prevents a tested primary operation. This does not assert that no lower-severity issues or untested defects exist. |

## Known limits

OCR needs Web Workers and WebAssembly; enterprise browser policies can disable these capabilities. Users must review OCR output when accuracy is uncertain. Text redaction does not erase source documents. Actual office compatibility is subject to user acceptance testing. No universal browser or OCR accuracy claim is made.

The release predicate is true for the bounded RC acceptance criteria above. This does not imply formal PBGC approval or replace subsequent office user acceptance testing.
