# Known limitations

The release status is not in this file. See [`RELEASE_GATE.md`](https://github.com/ErChulo/bulk-ocr-studio/blob/main/RELEASE_GATE.md) in the repository.

- No legal review was performed. One third-party notice (`dlv@1.1.3`) does not exist upstream. Complete CDN and native/WASM component proof is not available. See `VENDOR_INVENTORY.md`. The archive test does not prove exhaustive notice completeness or legal compliance.
- The CDN edition requires network access for runtime libraries. The offline edition bundles its runtime libraries and models. CI tests selected offline paths; it does not prove zero requests for every possible browser or action.
- CI verifies cold-context file:// OCR with its bundled English and Spanish models in Chromium using a file-access launch flag. Normal managed-office browser behavior, blocked-capability behavior, and non-SIMD fallback are not fully verified. Do not bypass enterprise policy. Browser controls can block workers, WASM, local files, IndexedDB, or downloads. There is no JavaScript-only OCR fallback.
- PII detection is pattern-based. It cannot guarantee detection of all PII, including ordinary names, addresses, novel formats, OCR errors or unconfigured identifiers. Review the extracted text, metadata and each finding. Independent reviewer/verification attributes are not implemented. The gate permits explicit review/retention and recorded acknowledgment under the existing design.
- Redaction modifies extracted corpus fields, not original files, scanned images or embedded source blobs. Memory-only redaction warns that the stored copy was not updated. Closing the app can lose memory-only changes. After reload a new scan is mandatory. Representative persistence, atomic failure and recovery tests pass; imported/corrupt corpus validity and every storage or concurrency failure are not verified.
- JSON, JSONC and JSONL export the count of low-confidence words, not their text arrays. After redaction the affected word lists are cleared in memory and stored records where available. Review uncertain OCR text before relying on it.
- PII review reports may contain sensitive masked identifiers or metadata. Review all output before disclosure. Browser storage deletion is not guaranteed forensic erasure. ZIP encryption does not normally hide archive entry names; the app uses generic entry names.
- Supported synthetic format fixtures pass: PNG, JPEG, WEBP, BMP, first-frame GIF, native/scanned PDF, DOCX, DOCM, DOTM, XLS, XLSX, XLSM, CSV, TXT and Markdown. Convert binary DOC to DOCX before processing. XLSB and TIFF are unsupported. Macros are not executed. General parser robustness and malformed real-world files remain unverified.
- The fixed synthetic OCR benchmark and independent AES-256 ZIP checks pass. General OCR accuracy, interoperability with every ZIP tool, performance with large sets of real scans, accessibility, and all browser/device combinations are not verified.
- The PII scan reads each page separately. It does not find a value that is divided between two pages. JSONC and JSONL put the pages of a PDF together in `extractedText`.
- PII finding IDs have 32 bits. With very many findings, two findings can get the same ID and then share one review decision (estimate: about 1 % probability at 10,000 findings).
- Table detection in OCR and PDF text is strict. It needs three or more aligned rows and a numeric column. It misses many tables, and a wrong table is still possible. Compare `rows` with the lines.
- `cleanedText` can join a true hyphen at a line end (`well-` + `known` becomes `wellknown`). Use `rawText` as evidence.
- Batches saved before v1.11.0 have no line confidence or positions. Run OCR again to get them.
- OCR offers English and Spanish only.
