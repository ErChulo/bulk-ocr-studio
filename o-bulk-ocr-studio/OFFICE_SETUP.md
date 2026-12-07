# Offline use instructions

This package is a technical test build. It is not an approved release. Use synthetic documents only until all release gates pass.

1. Download and extract `Bulk-OCR-Studio-Offline.zip` to a local folder.
2. Open `o-bulk-ocr-studio/index.html` in Microsoft Edge or Google Chrome. Do not open the online edition.
3. Use the application diagnostics if shown. The browser must allow local files, WebAssembly, and workers for OCR. Do not bypass enterprise browser controls.
4. Select the OCR language, add a synthetic image, PDF, or text file, and select **Process**.
5. Open the PBGC PII panel and run a scan. Review every finding. Redact or erase selected findings, apply the changes, and run a new scan before export.
6. Export only when the application reports that the current corpus has a completed scan and no export blockers.
7. If OCR or local resources are blocked, do not use the affected operation. Contact the browser or endpoint administrator. Do not install software or enable network access as a workaround.

This test build has not verified every file type, encrypted ZIP behavior, or persistence recovery. Text redaction does not delete source images or files. Deleting browser storage is not guaranteed forensic erasure.
