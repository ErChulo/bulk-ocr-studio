# Known limitations

- This work is not a release candidate. The release predicate is false; see `RELEASE_GATE.md` and `AUDIT_REPORT.md`.
- The app still loads runtime libraries from external CDNs. The offline edition is not self-contained and must not be used where network access is prohibited.
- `file://` OCR initialization, cold-cache operation, worker/WASM path handling, SIMD fallback, and blocked-capability behavior are not verified.
- PII scanning is now fingerprint-gated for the paths covered in code, but scan decisions/redaction execution are not yet modeled with the required independent review and verification attributes. The existing redaction implementation needs additional integrity and behavioral testing.
- Storage persistence, imported corpus validity, and scan-state persistence are not verified. A reload cannot rely on the in-memory scan fingerprint.
- Compliance reports may contain sensitive metadata. Do not export them before the required privacy review and complete controls.
- `.doc` was removed from the picker. Users must convert binary legacy Word files to `.docx` before processing. The format matrix for other formats is not verified.
- Browser privacy/security controls can block local workers, file access, WASM, IndexedDB, or download behavior. Do not circumvent enterprise policy. Use a managed browser configuration or omit the affected operation.
- No JavaScript-only OCR fallback is claimed. OCR requires its runtime dependencies and browser capabilities.
- Text redaction does not securely erase original source files or images. Browser storage deletion is not guaranteed forensic erasure. Standard ZIP encryption may not conceal archive filenames.
- Performance, accessibility, OCR accuracy, spreadsheet/Word/PDF parser robustness, AES-256 interoperability, and full distribution integrity have not been measured.
