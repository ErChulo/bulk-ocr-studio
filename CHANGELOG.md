# Changelog

## v1.11.0 (not released)

For the release status, see `RELEASE_GATE.md`.

- Generate both editions from one source in `src/`. CI rejects drift. This replaces the PII-only comparison.
- CDN edition: pin all libraries to the exact offline versions. Use the same OCR models as the offline edition (`4.0.0`, not `4.0.0_best_int`). OCR results can differ from rc.2 in this edition.
- Both editions: offer only English and Spanish. The other 10 languages had no offline model and failed there.
- Use a versioned OCR model cache key, so that a browser does not reuse the old CDN model.
- Correct the offline page title.
- PII scan fingerprint: SHA-256 hash, not the full corpus as text. Hash a document again only when it changes. Gate behavior is unchanged.
- File intake: load files with equal names from different folders. Before, PDF and image files after the first were lost with no message. Skip a file only if path, name, size and modification time are equal, and show a message. Name failed files in the result message. Keep the folder path for all formats.
- Folder drop: load all files. Before, only the first 100 entries of each folder, and only the first dropped folder, were loaded.
- Low-confidence wizard: show each word one time. Before, Accept skipped every second word. A correction now changes only the selected word, not all equal words on the page. If the position is not certain, nothing changes and a message appears.
- JSONC export: add the page structure `pages[] > blocks[] > paragraphs[] > lines[]` with the confidence of each OCR line, a low-confidence mark (below 75), and the position. `cleanedText` joins words divided at line ends and makes white space uniform; raw text is unchanged. The output has a `schemaVersion` and a JSON Schema (`schema/bulk-ocr-export.schema.json`, also in the offline package).
- **Changed for JSONC consumers:** a PDF with n pages is now one document with n pages, not n documents. `extractedText` contains all pages, with the line `[page break]` between them. `metadata.totalItems` still counts pages; `metadata.totalDocuments` counts documents. The `.json` export is unchanged.
- Tables: export rows and cells only if the structure is certain (CSV, spreadsheets, and strictly aligned OCR or PDF lines with a numeric column). Otherwise the lines stay as they are.
- JSONL export: one document on each line, behind the same PII export gate.
- The stored structure holds positions only, not text. Thus a redaction applies to all exports. If cleaned text shows a PII pattern that the raw text does not show, it is omitted and marked `pii_check`.
- Third-party notices: add `dingbat-to-unicode` and `eastasianwidth`. One record stays open: `dlv@1.1.3` has no notice upstream.
- `RELEASE_GATE.md` is the only status source. Remove status text and stale claims from the other documents, for example the LLM schema and prompt editor, which the application does not have.
- GitHub Pages: stop the publication of `offline.html`. It could not work without the `vendor/` files. The offline ZIP is the only offline distribution.
- Remove `scripts/sync_pii.py`. `scripts/build_editions.py` replaces it.
- PII window: replace "Compliant with PBGC IM…" by "Designed with reference to PBGC IM…". The application claims no compliance and no approval. The PII report files are now `pii-review-report-…`, not `pii-compliance-report-…`; their contents are unchanged.
- Corrections after the independent audit of the structure export:
  - **Export gate (owner decision):** a PII value that a page break divides between two pages is now a finding with severity high. It blocks all exports until it is redacted or reviewed. Redaction removes both parts.
  - After an edit that joins two lines, the export also joins them. Before, a line could show a value that the scan did not see.
  - Cleaned text keeps the white space between digits, so that it cannot restore a redacted value. JSONC comments mark line breaks in file names with `␤`. If a line alone shows a value that the scan reported in another form, the page is exported as one line.
  - Cleaned text and table cells are omitted if they show a PII value in a form that the raw text does not have.
  - An edit of spreadsheet text does not put data under the wrong sheet. If a sheet title is lost, the export uses plain text blocks.
  - File intake continues in memory if browser storage is blocked or full, with a warning. Before, the intake stopped with no message, and files were lost.
- **Complete PDF pages:**
  - Before, 30 characters of PDF text marked a page as complete. A scanned body below a searchable header was lost without a message, and the PII scan did not see it. Now the visible content decides. OCR reads the content that the PDF text does not cover, and the app merges both without duplicates (`extractionMethod`: `hybrid`).
  - An invisible text layer, or the text of a page with a large image, is compared with the OCR text.
  - **Export gate (owner decision):** a page that can be incomplete shows a warning and blocks all exports until the user marks that page as reviewed. The PII acknowledgment does not replace this review. Blank pages do not block.
  - **Export gate (owner decision):** an item that is not read yet, was stopped, or failed without a review blocks all exports. Before, most exports left it out and did not tell the user.
  - Text on a fill-in line, or below a diagonal watermark, is read. Vertical text, pale text, small text on a large sheet, a form value that the app cannot show, text with a wrong character map, a value on printed placeholder text, tilted stamps, and short light text on a dark or mid-tone label cause a review.
  - **Force OCR** for one page or all pages of a PDF.
  - PDF pages that an older version read from PDF text need a review.
  - Export: `pages[].review`, and `review` in the flat JSON.
- **OCR starts after a normal double-click.** Before, the offline edition needed a browser flag that only the tests had. The OCR engine and the models are now in `vendor/ocr/` as script data.
- Stop puts the current page back in the queue. A quick Start after Stop cannot mark an unread page as completed. A damaged OCR file gives an error; before, the app waited without an end.
- Load Saved Batch keeps items that are in memory only. Redaction works if the storage is full. A change that cannot be stored gives a warning and does not stop OCR.
- **Redaction integrity:** `cleanedText` could show a redacted value as a part of a longer number, because it makes white space uniform (`participant : 12345678` in `participant`, line end, `: 12345678123456789`). Such a paragraph now has no `cleanedText`. New random test with a recorded seed; CI uses a new seed for each run and keeps the failing case.
- **Divided PII values:** also find a value that is divided inside a number or a word, at a line end, or with a footer or header between the parts. A possible value, mostly with only digits, has severity medium and does not block (owner decision; the list is in `KNOWN_LIMITATIONS.md`). Redaction removes both parts and no other text. The detector patterns are unchanged.
- OCR limits: 5 minutes for the first pass of a page, 20 seconds for each call of the second pass. An OCR worker that does not answer is replaced. A page with too many areas needs a review.
- **Finding IDs:** full SHA-256 and 128-bit item IDs; before, 32 and about 36 bits. Two findings could get the same ID and share one decision. Saved decisions of older versions are not used, and a message tells you this. The PII reports use `finding-1`, `finding-2`: an ID made from a value could reveal it.
- `OFFICE_TEST.md`: a procedure for the office test, with synthetic files from CI (`office-test-files`).

## v1.11.0-rc.2 — PII defect remediation and license notices (office-testing gates)

Code evidence: `0e09db09ca0dc7223bcae1c5e54392e69fbbe499`; [release regression run](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159), [PII sync run](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008168).

- D1: Union selected redaction intervals, give erase precedence, and stage changes before an atomic transaction. Show errors and preserve stale-source checks.
- D2: Reject a scan if a detector fails.
- D3: Export only the low-confidence word count; clear affected word lists from memory and stored records after redaction.
- D4: Add dotted and spaced SSNs, contextual birth dates, and ISO DOBs.
- D5: Scan and redact names, paths, and source filenames; bind these fields to the scan fingerprint.
- D6: Use documentReference in PII report CSV.
- D7: Describe and enforce the same gate for encrypted ZIP export, including confirmation.
- R1: Keep every 5203180 detector pattern and flag; add new forms as alternatives. Freeze the baseline and test separator combinations.
- R2: Allow memory-only redaction when storage is unavailable or a record is absent, with a warning. Update stale stored records from scanned memory. Roll back the whole batch on write errors. Require a new scan after reload.
- L1: Add source-backed third-party notices for Tesseract worker dependencies and native libraries, Mammoth, PDF.js, SheetJS, zip.js and Tailwind. Correct the Tailwind CDN version to 3.4.17. Verify the notice index and archive notice bytes, including missing/corrupt-notice negative tests. At `988368a`, G14 failed the previous criterion: one confirmed bundled component lacks a full upstream notice; other provenance gaps remain. No application code changed.
- RC packaging (2026-12-17): identify the office-testing candidate in both READMEs and badges. The owner authorized tagging and publishing a GitHub prerelease with the verified offline ZIP after CI passes; no merge or stable release.
- Owner decision (2026-12-17): G14 now passes only against the revised office-testing criterion: the package includes all notices that the exact upstream packages or source tags supply, and each known gap is listed. All 15 bounded gates pass. Known gaps remain: dingbat-to-unicode@1.0.1, dlv@1.1.3, eastasianwidth@0.2.0, and incomplete CDN and native/WASM component proof. No legal review, no formal PBGC approval; the independent application audit was not a full security review. At that stage, no merge, tag or release was authorized.
- X1: Display hostile document names and other untrusted values as literal text. Remove dynamic inline handlers, restrict preview URLs to local blobs, retain stored error text, and preserve the original data in exports. Add browser checks before and after reload. See repository file `X1_SINK_AUDIT.md`.
- Export self-check: scan diagnostic text and MIME-type metadata; derive clipboard content from the current scanned corpus and snapshot ZIP inputs before asynchronous generation.


## Unreleased — PII synchronization repair

- Use one shared source for the PII engine and modal; embed both blocks in each edition at build time.
- Remove duplicate fingerprint functions from the CDN edition. Preserve the existing scan, detector, review and redaction logic.
- Explain whether export requires a current scan, applied redactions or review.
- Reject drift from the shared source in unit tests and before building the offline archive. Keep the strict edition-to-edition CI check.
- The repair requires a new independent audit; no release tag is created by this change.

## v1.11.0-rc.1 — Offline RC recovery

- Added independent CI jobs for deterministic distribution verification, functional browser regression, actual-engine English/Spanish OCR benchmark, and independent AES-256 ZIP extraction.
- Verified the fixed synthetic benchmark: five clean English pages and five clean Spanish pages, 200 numeric fields per language; clean CER and WER are both 0%, numeric exact-match is 200/200 for each language. Three degraded pages are reported separately.
- Tested the extracted distribution through `file://` with external HTTP/HTTPS requests blocked in the defined workflows.
- Added runtime dependency provenance and bundled third-party license notices.
- This RC is prepared for practical office testing. It is not formal PBGC approval.

## Unreleased — recovery work
- Require a completed, current-corpus PII scan before plaintext export; bind the scan to a deterministic corpus fingerprint and detector configuration marker.
- Mark detector errors and scan errors as failed instead of accepting an empty findings list as a successful scan.
- Apply the PII export guard to compliance report downloads, inspector clipboard copy, and individual TXT downloads.
- Remove legacy binary `.doc` from the file picker. Convert legacy files to `.docx` before processing.
- Added audit, release gate, and known limitations documents. This is not a release declaration.
