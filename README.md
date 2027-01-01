# Bulk OCR & LLM Pipeline Studio

![Version](https://img.shields.io/badge/version-v1.11.0--rc.2-blue.svg)
[![Release candidate](https://img.shields.io/badge/maturity-release%20candidate-brightgreen.svg)](https://github.com/ErChulo/bulk-ocr-studio/releases)
[![Office testing gates](https://img.shields.io/badge/office%20testing%20gates-15%2F15%20PASS-brightgreen.svg)](https://github.com/ErChulo/bulk-ocr-studio/blob/fix/pii-sync/RELEASE_GATE.md)
[![CI](https://github.com/ErChulo/bulk-ocr-studio/actions/workflows/regression.yml/badge.svg?branch=fix%2Fpii-sync)](https://github.com/ErChulo/bulk-ocr-studio/actions/workflows/regression.yml?query=branch%3Afix%2Fpii-sync)
![Last Commit](https://img.shields.io/github/last-commit/ErChulo/bulk-ocr-studio/fix/pii-sync)
![License](https://img.shields.io/github/license/ErChulo/bulk-ocr-studio)
![Client-Side](https://img.shields.io/badge/client--side-100%25-success.svg)
![Storage](https://img.shields.io/badge/storage-IndexedDB-orange.svg)
![Offline tests](https://img.shields.io/badge/offline-CI%20scope%20tested-blue.svg)

> **Release candidate — office acceptance testing:** Version `v1.11.0-rc.2` passes all 15 bounded gates, including the repository owner’s revised G14 criterion (2026-12-17) only. The closure commit `01ddae9` passed all CI checks. Use the verified RC package for office acceptance testing, not production deployment. Known license and component-proof gaps remain listed in `RELEASE_GATE.md` and `o-bulk-ocr-studio/VENDOR_INVENTORY.md`. No legal review was performed; the independent application audit was not a full security review. No formal PBGC approval is claimed. Office deployment remains subject to user acceptance testing and managed-browser policy.

**Offline office package:** See [GitHub releases](https://github.com/ErChulo/bulk-ocr-studio/releases) for the v1.11.0-rc.2 prerelease and offline ZIP. Extract the ZIP, then open `o-bulk-ocr-studio/index.html` directly. See [office setup](o-bulk-ocr-studio/OFFICE_SETUP.md).

![Demo](https://img.shields.io/badge/demo-live-brightgreen.svg)

**Bulk OCR & LLM Pipeline Studio** is a 100% client-side, browser-based document ingestion and Optical Character Recognition (OCR) studio. It ingests, parses, and packages messy multi-format document corpora into structured, schema-compliant **JSONC (JSON with Comments)** payloads ready for downstream Large Language Model (LLM) agents, Retrieval-Augmented Generation (RAG) pipelines, and automated data extraction modules — with browser-local processing. See the offline release notes and known limitations before use.

It ships in **two editions**:

| Edition | Directory | Runtime |
|---|---|---|
| **Bulk OCR Studio** | `bulk-ocr-app/` | CDN-loaded libraries (needs network for first load) |
| **Offline Bulk OCR Studio** | `o-bulk-ocr-studio/` | Self-contained offline distribution; CI tests through `file://` with external requests blocked |

### RC test scope

The offline RC includes vendored OCR, PDF, Word, spreadsheet, and ZIP runtime files. CI verifies the deterministic archive, functional format fixtures, selected English/Spanish OCR benchmark pages, JSON/JSONC exports, IndexedDB recovery, and independent AES-256 ZIP extraction. Tests use synthetic documents. This does not establish universal OCR accuracy or universal browser compatibility.

Known limits: OCR requires Web Workers and WebAssembly, which enterprise browser policies can disable. Review OCR results when accuracy is uncertain. Text redaction does not erase the original source document. Actual office compatibility requires user acceptance testing. See `o-bulk-ocr-studio/VENDOR_INVENTORY.md` for third-party versions and notices.

### 🌐 Live Demo
The CDN edition is deployed at **[https://erchulo.github.io/bulk-ocr-studio/](https://erchulo.github.io/bulk-ocr-studio/)** — open it in any modern browser to try the CDN edition instantly.

---

## 🌟 What It Does, How, and Why

### 1. What It Does
* **Multi-Format Ingestion**: Ingests individual files, entire local directories, or drag-and-drop batches spanning:
  * **Images**: PNG, JPG, WEBP, BMP, GIF (first frame only; TIFF is not supported)
  * **PDF Documents**: Multi-page PDFs (automatically split and rendered page-by-page into high-resolution canvases)
  * **Word Documents**: `.docx`, `.docm`, and `.dotm` text extraction via Mammoth.js. VBA macros are not executed. Binary `.doc` is unsupported.
  * **Spreadsheets**: Excel `.xls`, `.xlsx`, and `.xlsm` text/data extraction via SheetJS; VBA macros are not executed. `.xlsb` is unsupported.
  * **Tabular Data**: CSV files
  * **Text & Markdown**: `.txt` and `.md` files with zero overhead
* **Per-Page Processing & Inspection**: Inspect, review, and manually edit extracted text page-by-page side-by-side with original document previews and VS Code-style file icons.
* **PII review and redaction controls**: Scans document text for configured PII patterns, records per-finding review decisions, applies selected text redactions, blocks applicable exports until the scan/review gates pass, and provides JSON/CSV review reports. This describes application behavior; it does not claim formal PBGC approval or complete policy compliance.
* **AES-256 Protected ZIP Export**: Password-protected batch ZIP export using WinZip AES-256; the tested exporter can be independently extracted with the correct password.
* **PII Compliance Report Export**: Download JSON or CSV audit logs of findings, severities, statuses, decisions, and timestamps.
* **LLM Schema & Prompt Packaging**: Embeds custom system prompts and target JSON Schemas directly into `.jsonc` exports so downstream LLMs know exactly how to validate and extract structured entities.
* **Real-Time Token Estimation**: Calculates approximate token usage in real time to ensure your batches fit within LLM context limits.
* **Acrobat-Style Low-Confidence Review Wizard**: Flags uncertain OCR words with a visual context-image crop and inline correction.

### 2. How It Works (Architecture)
* **Local browser processing**: PDF rendering (PDF.js), OCR (Tesseract.js), document parsing (Mammoth.js and SheetJS), and ZIP encryption (zip.js) run in the browser. CI blocks and records HTTP/HTTPS requests during defined offline workflows; this is not proof about every browser extension or untested path.
* **IndexedDB persistence**: The application stores results locally. CI verifies selected writes and refresh recovery. Browser storage policies, quotas, and user-managed deletion can affect persistence.
* **`file://` Protocol Support**: CI opens the extracted offline distribution directly through `file://` and tests defined workflows with external HTTP/HTTPS requests blocked. The application needs Web Workers and WebAssembly for OCR; managed-browser controls may prevent operation.

### 3. Why It Exists
Traditional OCR tools output flat text or fragile formats without provenance, making them difficult to pipe into LLMs. Bulk OCR Studio solves this by turning raw document folders into **self-describing, schema-validated JSONC payloads** equipped with system prompts, word counts, metadata, and comments for seamless RAG and agentic workflows — and, for restricted environments, does it entirely offline with enforced PII handling.

---

## 🛡️ PBGC PII Detector & Redaction (v1.9.0 → v1.10.2)

A built-in detector surfaces PII across the corpus with per-finding severity, masked matches, policy references, and review actions (Redact / Erase / Retain / False Positive).

### v1.10.2 — PII Review Clarity & Guidance
* **Apply Redactions clarity**: the footer button now shows why it is disabled (e.g. `Apply Redactions to Corpus — 3 pending`) and becomes plainly enabled as soon as the final critical/high finding is resolved.
* **Auto-guidance to blocking findings**: after a scan, the modal auto-scrolls and highlights the first unresolved critical/high finding so you don't miss the rows below the fold.
* **Gate banner navigation**: the enforcement banner now shows clickable finding pills, a `Go to first pending` shortcut, and an inline `Resolve all here` action.
* **Better ordering**: findings are now sorted with unresolved critical/high rows first, then pending, then resolved, making the blocking rows impossible to miss.
* **Real ZIP encryption**: replaces JSZip's fake password flag with **zip.js** and genuine WinZip AE-2 AES-256 encryption. The archive is now actually unreadable without the correct password.
* **Manual scan lifecycle**: the modal opens with a clear "not yet scanned" state; you click **Run PBGC Scan** and watch scanning feedback, instead of an invisible auto-scan on open.
* **Deterministic findings**: stable, hash-based finding IDs — your review decisions **persist across re-scans** (no more wiping after the button).
* **Enforcement gates (IM 05-09 / IM 10-03)**:
  * Plaintext exports (TXT / JSON / JSONC) are **blocked** while critical/high findings await review.
  * An **override acknowledgment** lets you record a risk decision in-session (cleared on the next scan).
  * **AES-256 ZIP export** stays available but now **requires a password** whenever unresolved findings exist.
* **Decisions survive reload**: review choices now persist to IndexedDB, so a page refresh no longer wipes your PII review work.
* **Two-step redaction confirmation**: applying redactions now asks you to confirm ("Redact X / Erase Y in Z doc(s)") before permanently editing stored text — aligning with IM 15-03 disposal-friendly records management.
* **Compliance report export**: JSON and CSV audit reports can be downloaded directly from the PII modal.
* **Accessibility**: Esc closes modals, focus management on open, aria-live scan status, and fixed preview image handling.

---

## 🚀 Quick Start & User Guide

### Running Locally

**Offline edition (recommended, air-gapped):**
* Just double-click `o-bulk-ocr-studio/index.html` — it runs fully from `file://` with all libraries vendored locally (verified on Chromium and Brave).

**CDN edition:**
* Because browsers restrict some sub-requests on `file://` for CDN assets, serve the folder with any static server:

  1. **Using Python**:
     ```bash
     python3 -m http.server 8000
     ```
     Then open `http://localhost:8000/bulk-ocr-app/` (CDN) or `http://localhost:8000/o-bulk-ocr-studio/` (offline).
  2. **Using Node.js**:
     ```bash
     npx serve
     ```

### Step-by-Step Usage Example

1. **Select Input Source**:
   * Click **Select Folder** to point the app at an entire local directory of documents, or **Select Files** to choose individual documents.
   * Alternatively, drag and drop files/folders directly into the drop zone.
2. **Run Batch Processing**:
   * Choose your OCR language (English `eng` or Spanish `spa` offline).
   * Click **Process Queue** and watch real-time progress bars, elapsed time, and live ETA countdowns.
3. **Run the PBGC PII Scan**:
   * Open **PBGC PII Scan**, click **Run PBGC Scan**, review each finding, and apply redactions.
4. **Configure LLM Prompt & Schema (Optional)**:
   * Open **LLM Schema & Prompt**, define your system prompt and target JSON Schema (e.g., Pydantic-generated).
5. **Export**:
   * Preview and download schema-ready **JSONC**, export a password-protected **AES-256 ZIP**, or download TXT/JSON of your processed corpus.

---

## 📸 Screenshots

### PBGC PII Detector — Empty State (pre-scan)
![PII Modal Empty](pii-modal-empty.png)

### PBGC PII Detector — Findings with Enforcement Gate
![PII Modal Results](pii-modal-results.png)

---

## 📂 Repository Structure

```text
bulk-ocr-studio/
├── bulk-ocr-app/
│   └── index.html              # CDN edition (single-file application)
├── o-bulk-ocr-studio/
│   ├── index.html              # Offline air-gapped edition (single-file application)
│   ├── README.md               # Offline edition documentation
│   └── vendor/                 # 100% vendored libraries (zero CDN calls)
│       ├── core/               # Tesseract WASM binaries
│       ├── langs/              # eng + spa traineddata offline models
│       └── *.js                # Tesseract, PDF.js, SheetJS, mammoth, zip.js, Lucide
├── design-system/
│   └── MASTER.md               # Global design tokens and architecture standards
├── uploads/                    # Sample uploads for local testing
├── PRODUCT.md                  # Product overview and downstream consumer specs
├── DESIGN.md                   # OKLCH-aligned design system and anti-slop rules
├── LICENSE                     # MIT license
└── README.md                   # This documentation
```

---

## 📜 Version History

| Version | Highlights |
|---|---|
| **v1.10.2** | UX clarity fix: Apply Redactions pending counter, auto-scroll/highlight to first unresolved finding, clickable gate pills, in-banner resolve-all shortcut, final-resolution enable toast, and critical/high-first sort |
| **v1.10.1** | Security fix: replace JSZip with zip.js for real WinZip AE-2 AES-256 ZIP encryption, add compatible-tool hint, keep IndexedDB-persisted PII review decisions and JSON/CSV compliance report export |
| **v1.10.0** | PBGC PII enforcement lifecycle: manual scan, deterministic findings, decision persistence, export gates + override, mandatory ZIP password, bulk resolve, undo, two-step redaction confirmation, Esc/a11y polish, diagnostics fix |
| **v1.9.0** | PBGC PII Detector & Redaction Studio (IM 05-09/IM 10-03), AES-256 ZIP export, Word macro (`.docm`) + Excel macro (`.xlsm`/`.xlsb`) support, VS Code-style inspector icons, JSONC live preview, low-confidence wizard polish |
| **v1.8.0** | Offline edition maturity: vendored Tailwind + all libraries for zero-CDN air-gapped use, Spanish OCR model, timestamp naming, JSONC packaging refinements |
| **v1.7.0** | Architecture, ui-ux-pro-max, and impeccable fine-tuning pass |
| **v1.6.0** | Consistent timestamp naming, screen-size enforcement, Adobe Acrobat-style low-confidence OCR review wizard |
| **v1.5.0** | Drag-and-drop tree traversal, IndexedDB restore banner CTA, LLM schema/prompt UX overhaul with real-time validation, regex search toggle |
| **v1.4.0** | LLM Schema & Prompt injector for downstream LLM/RAG pipelines, real-time token estimator |
| **v1.3.0** | CSV, XLSX, XLS, TXT, and Markdown parsers, Dexie.js IndexedDB persistence |
| **v1.2.0** | IndexedDB persistence, drag-and-drop refinement |
| **v1.1.0** | JSONC (JSON with comments) export feature |
| **v1.0.0** | Initial Bulk OCR Studio: batch OCR, PDF splitting, image ingestion |

---

## 🛡️ License
Distributed under the **MIT License**. See [LICENSE](LICENSE). Feel free to use, modify, and integrate into your data pipelines.

## Export structure

`.jsonc` (one file) and `.jsonl` (one document on each line) have the same documents. The schema is [`schema/bulk-ocr-export.schema.json`](schema/bulk-ocr-export.schema.json).

```
documents[] > pages[] > blocks[] > paragraphs[] > lines[]
                          |          |              rawText, confidence, lowConfidence, edited, bbox
                          |          cleanedText
                          type: text | table | sheet, rows[] > cells[]
```

- `rawText` is the source of truth. `cleanedText` is a convenience and can be `null`.
- `confidence` is `null` if the text is not from OCR or was edited.
- OCR reads a page as one uniform block. Thus a page has one text block, and more only around a table.

## Change the application

Edit the files in `src/`. Do not edit the two `index.html` files: they are generated. Then run:

```sh
python3 scripts/build_editions.py
npm run test:unit
```

Commit `src/` and both generated files. CI regenerates both editions and fails if they differ from the committed files.

The editions may differ only in the edition name and in `src/editions/<edition>/`, which holds library paths. A test enforces this. The CDN edition uses the exact library and model versions of `o-bulk-ocr-studio/vendor/`; CI compares the bytes (`scripts/verify_cdn_assets.py`).
