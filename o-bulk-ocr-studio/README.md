# Offline Bulk OCR Studio (`o-bulk-ocr-studio`)

![Version](https://img.shields.io/badge/version-v1.11.0--rc.2-blue.svg)
![Offline test](https://img.shields.io/badge/offline-tested%20in%20CI-blue.svg)
![IndexedDB](https://img.shields.io/badge/storage-IndexedDB-orange.svg)
![License](https://img.shields.io/github/license/ErChulo/bulk-ocr-studio)

**Offline Bulk OCR Studio** (`o-bulk-ocr-studio`) bundles its runtime files. CI tests selected synthetic OCR, formats, exports, and reload recovery through `file://` with HTTP/HTTPS requests blocked. Version v1.11.0-rc.2 passes all 15 bounded office-testing gates, including the repository owner’s revised G14 criterion (2026-12-17) only. Final records-commit CI must pass before office testing. Known license and component-proof gaps remain listed in the inventory. No legal review was performed; the independent application audit was not a full security review. No formal PBGC approval is claimed. Managed-browser compatibility remains part of user acceptance testing. See `VENDOR_INVENTORY.md` and `third-party-licenses/` for dependency provenance and notices.

---

## 🔒 100% Offline & Vendored Architecture
All core JavaScript libraries—including **Tesseract.js**, **PDF.js**, **SheetJS (xlsx)**, **zip.js** (real WinZip AE-2 AES-256 support), and **Lucide Icons**—are locally vendored inside the `./vendor/` directory and referenced via relative paths.

* **Network test scope**: The CI browser test blocked and recorded HTTP/HTTPS requests during tested OCR, PII, and export flows. Other actions and managed-browser policies still need testing.
* **IndexedDB Caching**: Document processing, regex searches, low-confidence word reviews, and JSONC exports execute locally. The tested workflows produced no external requests; this is not a guarantee for every browser or operation.

---

## 🚀 Quick Start

1. Open `o-bulk-ocr-studio/index.html` directly in a managed desktop browser. CI uses Chromium with a file-access flag. Normal managed-browser compatibility is not verified; do not bypass policy.
2. Add PNG, JPG, WEBP, BMP, GIF (first frame only), PDF, DOCX/DOCM/DOTM, XLS/XLSX/XLSM, CSV, TXT, or Markdown files. Legacy DOC, XLSB, and TIFF are not supported.
3. Review low-confidence words, configure LLM schemas/prompts, and export schema-compliant `.jsonc` payloads for downstream LLMs!

See `KNOWN_LIMITATIONS.md` for the full limits.
