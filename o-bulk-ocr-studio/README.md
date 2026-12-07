# Offline Bulk OCR Studio (`o-bulk-ocr-studio`)

![Version](https://img.shields.io/badge/version-v1.10.2--offline-blue.svg)
![Offline test](https://img.shields.io/badge/offline-tested%20in%20CI-blue.svg)
![IndexedDB](https://img.shields.io/badge/storage-IndexedDB-orange.svg)
![License](https://img.shields.io/github/license/ErChulo/bulk-ocr-studio)

**Offline Bulk OCR Studio** (`o-bulk-ocr-studio`) bundles local runtime files. CI tests selected synthetic OCR, formats, exports, and reload recovery through `file://` with HTTP/HTTPS requests blocked. The tests do not prove every feature or managed-browser policy. This is a technical test build, not an approved office release. See `VENDOR_INVENTORY.md` for known provenance gaps.

---

## 🔒 100% Offline & Vendored Architecture
All core JavaScript libraries—including **Tesseract.js**, **PDF.js**, **SheetJS (xlsx)**, **zip.js** (real WinZip AE-2 AES-256 support), and **Lucide Icons**—are locally vendored inside the `./vendor/` directory and referenced via relative paths.

* **Network test scope**: The CI browser test blocked and recorded HTTP/HTTPS requests during tested OCR, PII, and export flows. Other actions and managed-browser policies still need testing.
* **IndexedDB Caching**: Document processing, regex searches, low-confidence word reviews, and JSONC exports all execute locally with zero data leakage.

---

## 🚀 Quick Start

1. Open `o-bulk-ocr-studio/index.html` directly in any modern desktop/laptop browser (Chrome, Safari, Firefox, Edge).
2. Add PNG, JPG, WEBP, BMP, GIF (first frame only), PDF, DOCX/DOCM/DOTM, XLS/XLSX/XLSM, CSV, TXT, or Markdown files. Legacy DOC, XLSB, and TIFF are not supported.
3. Review low-confidence words, configure LLM schemas/prompts, and export schema-compliant `.jsonc` payloads for downstream LLMs!
