# Release gate — v1.11.0-rc.2

**Objective:** practical end-to-end office testing. No formal PBGC approval is claimed. The independent application audit is complete within its stated scope; this was not a full security review. No legal review was performed. The owner revised G14 for office testing only.

**Code evidence commit:** `0e09db09ca0dc7223bcae1c5e54392e69fbbe499` (L1 notice/archive regression and inventory; application files unchanged from the independently audited baseline `8d7f72b`). The application, tests, scripts and dependencies are unchanged from `988368a`. Its [final regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120323099) and [synchronization](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120323030) passed. The closure commit `01ddae9` also passed [regression CI](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50121910019) and [synchronization CI](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50121910092). The RC packaging documentation commit must pass CI before tagging.

**Evidence:** [release regression run 50120008159](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159) and [PII synchronization run 50120008168](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008168).

| Gate | Result | Bounded evidence |
|---|---|---|
| G01 | PASS | [Build twice, compare, extract, and verify manifest](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359279): byte comparison, ZIP integrity, extraction and all 38 manifest entries pass. |
| G02 | PASS | [Unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359745) (13 defect tests, original checks and the new missing/corrupt notice regression); [Run browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) (11 tests), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495418), [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495533), [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359279) and [strict PII synchronization](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008168) pass. |
| G03 | PASS | [Fixed actual-engine OCR benchmark: five English, five Spanish, three degraded synthetic pages](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495418) runs the extracted archive through file:// in a fresh Chromium context, with the CI file-access flag. Standard office launch is not verified. |
| G04 | PASS | [D1–D7 load, scan, resolve, atomically redact, rescan and export no synthetic PII](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470), [fixed actual-engine OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495418), and [application AES-256 ZIP](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495533) record HTTP/HTTPS, WebSocket and FTP requests and assert zero; HTTP/HTTPS are blocked. Scope is these recorded flows, not all possible actions. |
| G05 | PASS | [PII gate state regressions; D2 detector compilation failure; R1 legacy detector languages; R2 unavailable storage](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359745) and [R2 reload gate cases](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470): absent, failed, stale and current scans; export gating and rescans. |
| G06 | PASS | [D1 interval union, stale source and D1/D3/D5 staged changes](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359745) and [D1–D7 end-to-end and five R2 browser cases](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) verify pending redactions, applied text/metadata changes, overlap, repeated matches, rollback, memory-only warning and refresh/rescan. |
| G07 | PASS | [Fixed actual-engine OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495418): five clean pages per language, CER 0%, WER 0%, 200/200 numeric strings found per language (literal normalized string criterion). Three degraded pages: each CER 11%, WER 15.38%, 3/4 numeric strings found. Low-confidence arrays exist locally for review; JSON/JSONC contain only counts, and affected arrays are cleared after redaction ([D3 and D1–D7 tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470)). |
| G08 | PASS | [Advertised synthetic formats ingest, extract, preserve PDF pages and OCR supported image frames](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470): PNG, JPG, WEBP, BMP, first-frame GIF, native/scanned PDF, DOCX, DOCM, DOTM, XLS, XLSX, XLSM, CSV, TXT, Markdown. DOC, XLSB and TIFF are excluded; macros are not executed. |
| G09 | PASS | [Application JSON and JSONC exports preserve order, metadata, Unicode and escaping; D1–D7 end-to-end export](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) independently parse JSON/JSONC and check TXT, JSON, JSONC, ZIP contents and PII report downloads; [X1 hostile document fields remain literal across views, export and reload](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) checks literal hostile metadata and downloaded JSON/JSONC; [independent ZIP verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495533) reads entries. |
| G10 | PASS | [Application AES-256 ZIP and Independently verify AES-256 export](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495533) check strength, correct/wrong/no password and contents with pyzipper. |
| G11 | PASS | [IndexedDB save, reload recovery, duplicate identity, and storage failure are handled; five R2 browser cases; D1–D7 transaction rollback](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) verify representative writes, reload and failures. |
| G12 | PASS | [Run browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) covers defined ingestion, extraction/OCR, PII gating, export, persistence and error flows. Some calls use browser evaluation rather than manual clicks. Office UI/accessibility tests remain open. |
| G13 | PASS | [Build twice, compare, extract, and verify manifest](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359279) verifies the offline archive; [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495470) and [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539495418) use its extracted file:// entry point. |
| G14 | PASS | Under the repository owner’s revised office-testing criterion only (2026-12-17): [notice inclusion and integrity test](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159/job/154539359279) verifies 176 source-backed notice sections. All known gaps from the bundle examination are listed below and in `o-bulk-ocr-studio/VENDOR_INVENTORY.md` and `third-party-licenses/NOTICE_INDEX.json`. No legal review; no claim of exhaustive component proof or legal compliance. |
| G15 | PASS | Independent audit of `8d7f72bb45f9e979afcbcdf95139792e44f1379a` reported by the repository owner: no open critical/high defect in its scope. Application code is byte-for-byte unchanged from that commit. [Regression CI](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50120008159) retains prior D1–D7, R1–R2 and X1 checks. Scope limit: not a full security review. |

## G14 owner decision — 2026-12-17

**Previous criterion (as recorded at `8113169`):**

> Supported formats, office setup, dependencies, provenance, bundled third-party license texts, and known limitations are documented in the distribution.

At `988368a`, the previous G14 was FAIL. The 176 source-backed notice sections passed the inclusion and integrity test, but complete upstream notice text for bundled dingbat-to-unicode@1.0.1 was not found in its exact npm tarball or source tag. Other candidate notices and full CDN/native component provenance remained unverified.

**New criterion (repository owner decision, 2026-12-17):**

> The package includes all notices that the exact upstream packages or source tags supply. Each known gap is listed.

The repository owner approved this definition for office testing only. G14 passes against the new text, not the previous completeness standard. The existing notice evidence and test remain unchanged. No legal review was performed.

**Known gaps (unchanged):**

- `dingbat-to-unicode@1.0.1`: confirmed bundled; full upstream license text and copyright line not found in the exact npm tarball or source tag.
- `dlv@1.1.3`: Tailwind source-lock candidate; full upstream notice not retrieved.
- `eastasianwidth@0.2.0`: Tailwind source-lock candidate; full upstream notice not retrieved.
- Tailwind CDN: exact bundle bytes matched, but full internal component provenance is not verified.
- Native/WASM: pinned build sources and available notices are documented, but complete symbol-level component proof is not verified.

No additional component search or notice change was performed in this records-only decision. The archive test verifies the indexed notices, not the completeness of upstream metadata or legal sufficiency.

## Known limits

See `KNOWN_LIMITATIONS.md` (also included in the offline archive). The test scope is synthetic, with Chromium CI using a file-access flag. Work does not establish general PII detection completeness, actual managed-office compatibility, or formal approval.

**Gate predicate: PASS (G01 ∧ G02 ∧ … ∧ G15).** All 15 gates pass their bounded office-testing criteria, including the revised G14 only. The repository owner authorized tagging v1.11.0-rc.2 and publishing a GitHub prerelease with the offline ZIP on 2026-12-17, after CI passes. No merge or stable release is authorized.
