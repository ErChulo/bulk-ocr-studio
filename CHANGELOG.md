# Changelog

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
