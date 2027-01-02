# Offline testing setup

The application header shows the version. This package is for office acceptance testing. For the release status, see [`RELEASE_GATE.md`](https://github.com/ErChulo/bulk-ocr-studio/blob/main/RELEASE_GATE.md) in the repository. For limits, see `KNOWN_LIMITATIONS.md`. Do not add browser flags or bypass managed controls.

1. Extract `Bulk-OCR-Studio-Offline.zip` to a local folder.
2. Double-click `o-bulk-ocr-studio/index.html`. It opens in Edge or Chrome. Keep the `vendor` folder beside it. Do not open the CDN edition for offline use.
3. No Node.js, Python, package installation, local server, or internet connection is required by the office user.
4. OCR requires Web Workers and WebAssembly. Enterprise policy may disable these browser capabilities. Do not bypass managed-browser controls. Contact the browser or endpoint administrator if an operation is blocked.
5. Test with synthetic documents unless authorized office UAT procedures specify otherwise. Select a language, add supported documents, process them, and review uncertain OCR text. If a page shows **Needs review**, open it, compare the image with the text, and then select **Mark page as reviewed**. Exports are blocked until then. If the text of a PDF page is wrong, use **Force OCR**.
6. Run a PII scan, review findings, and apply intended text redactions before export. An unapplied redaction blocks applicable exports. Text redaction does not erase the original source document.
7. Use AES-256 ZIP export only when needed and protect the password separately from the archive.

Supported formats exercised by CI: PNG, JPG/JPEG, WEBP, BMP, GIF (first frame), PDF, DOCX, DOCM, DOTM, XLS, XLSX, XLSM, CSV, TXT, and Markdown. VBA macros are not executed. Binary DOC, XLSB, and TIFF are not supported. See `VENDOR_INVENTORY.md` and `third-party-licenses/` for local runtime inventory and notices.

If storage is unavailable or a record is missing, the app warns that the stored copy was not updated. Redactions for those documents exist only in memory. Save approved exports before closing the app. After reload, run a new scan. See `KNOWN_LIMITATIONS.md`.
