# Offline Bulk OCR Studio (`o-bulk-ocr-studio`)

**Offline Bulk OCR Studio** (`o-bulk-ocr-studio`) bundles its runtime files. CI tests synthetic OCR, formats, exports and reload recovery through `file://` with HTTP/HTTPS requests blocked.

- Release status: [`RELEASE_GATE.md`](https://github.com/ErChulo/bulk-ocr-studio/blob/main/RELEASE_GATE.md) in the repository. It is the only status source.
- Limits: `KNOWN_LIMITATIONS.md`. Dependencies and notices: `VENDOR_INVENTORY.md` and `third-party-licenses/`.
- Export format: `bulk-ocr-export.schema.json`.

**Office download:** See [GitHub releases](https://github.com/ErChulo/bulk-ocr-studio/releases) for the offline ZIP. Extract it and open `index.html` in the offline folder. See `OFFICE_SETUP.md`.

---

## 🔒 100% Offline & Vendored Architecture
All core JavaScript libraries—including **Tesseract.js**, **PDF.js**, **SheetJS (xlsx)**, **zip.js** (real WinZip AE-2 AES-256 support), and **Lucide Icons**—are locally vendored inside the `./vendor/` directory and referenced via relative paths.

* **Network test scope**: The CI browser test blocked and recorded HTTP/HTTPS requests during tested OCR, PII, and export flows. Other actions and managed-browser policies still need testing.
* **IndexedDB Caching**: Document processing, regex searches, low-confidence word reviews, and exports execute locally. The tested workflows produced no external requests; this is not a guarantee for every browser or operation.

---

## 🚀 Quick Start

1. Open `o-bulk-ocr-studio/index.html` directly in a managed desktop browser. CI does this in the installed Edge and Chrome on Windows, without security flags. Managed-browser compatibility is not verified; do not bypass policy.
2. Add PNG, JPG, WEBP, BMP, GIF (first frame only), PDF, DOCX/DOCM/DOTM, XLS/XLSX/XLSM, CSV, TXT, or Markdown files. Legacy DOC, XLSB, and TIFF are not supported.
3. Review low-confidence words, run the PII scan, and export `.jsonc` or `.jsonl`.

See `KNOWN_LIMITATIONS.md` for the full limits.
