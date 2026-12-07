# Changelog

## Unreleased — recovery work
- Require a completed, current-corpus PII scan before plaintext export; bind the scan to a deterministic corpus fingerprint and detector configuration marker.
- Mark detector errors and scan errors as failed instead of accepting an empty findings list as a successful scan.
- Apply the PII export guard to compliance report downloads, inspector clipboard copy, and individual TXT downloads.
- Remove legacy binary `.doc` from the file picker. Convert legacy files to `.docx` before processing.
- Added audit, release gate, and known limitations documents. This is not a release declaration.
