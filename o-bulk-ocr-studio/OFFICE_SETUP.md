# Offline testing setup

This package is `v1.11.0-rc.2`. All 15 bounded office-testing gates pass, including the repository owner’s revised G14 criterion (2026-12-17) only. The closure commit `01ddae9` passed all CI checks. Use the verified RC package for office acceptance testing, not production deployment. Known license and component-proof gaps are listed in `VENDOR_INVENTORY.md` and `KNOWN_LIMITATIONS.md`. No legal review was performed; the independent application audit was not a full security review. No formal PBGC approval is claimed. Actual office compatibility and deployment remain subject to user acceptance testing. CI uses Chromium with a file-access flag; do not add flags or bypass managed controls.

1. Extract `Bulk-OCR-Studio-Offline.zip` to a local folder.
2. Open `o-bulk-ocr-studio/index.html` directly in the managed desktop browser. Do not open the CDN edition for offline use.
3. No Node.js, Python, package installation, local server, or internet connection is required by the office user.
4. OCR requires Web Workers and WebAssembly. Enterprise policy may disable these browser capabilities. Do not bypass managed-browser controls. Contact the browser or endpoint administrator if an operation is blocked.
5. Test with synthetic documents unless authorized office UAT procedures specify otherwise. Select a language, add supported documents, process them, and review uncertain OCR text.
6. Run a PII scan, review findings, and apply intended text redactions before export. An unapplied redaction blocks applicable exports. Text redaction does not erase the original source document.
7. Use AES-256 ZIP export only when needed and protect the password separately from the archive.

Supported formats exercised by CI: PNG, JPG/JPEG, WEBP, BMP, GIF (first frame), PDF, DOCX, DOCM, DOTM, XLS, XLSX, XLSM, CSV, TXT, and Markdown. VBA macros are not executed. Binary DOC, XLSB, and TIFF are not supported. See `VENDOR_INVENTORY.md` and `third-party-licenses/` for local runtime inventory and notices.

If storage is unavailable or a record is missing, the app warns that the stored copy was not updated. Redactions for those documents exist only in memory. Save approved exports before closing the app. After reload, run a new scan. See `KNOWN_LIMITATIONS.md`.
