# Release gate: v1.11.0

This file is the only source of the release status.

**Status: candidate for office testing. Not released.** 14 of 15 gates pass. G15 is open.

| | |
|---|---|
| Code commit | `cf8616d9926db84b414d7ae88223bbfe183aa61b` |
| Evidence | [CI run 53251723136](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136), all jobs pass |
| Offline ZIP, SHA-256 | `d128b5538b7727f02bdb81abb2efd4ced8f1ea53a6a4dca33751ffcb9df433f7` |
| Scope | Practical office testing with synthetic documents. No formal PBGC approval. No full security review. No legal review. |

Later commits that change only this file do not change the ZIP. Any other change makes this evidence out of date.

## Gates

| Gate | Result | Evidence and limits |
|---|---|---|
| G01 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307227): two builds are byte-identical; the manifest of 37 files is correct. |
| G02 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307051), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): all tests pass. The edition job runs the tests on both editions and compares the CDN library bytes with `vendor/`. |
| G03 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470863): runs the extracted ZIP through `file://` without a file-access flag. [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470902): the installed Edge and Chrome on Windows open the extracted ZIP from `file://` without security flags: OCR in two languages, scan, redaction, storage and 4 exports. CI starts the browser with the file path, an empty profile and a debugging port. A true double-click on a managed desktop is not verified. |
| G04 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470863), [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470879), [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470902): zero external requests in the recorded flows. Other actions are not proved. |
| G05 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307051), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888): absent, failed, stale and current scans; fingerprint; export gate. [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): unread items and pages that can be incomplete block all exports. |
| G06 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307051), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): redaction of text, names, paths and the exported structure; rollback; reload and new scan. |
| G07 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470863): fixed synthetic pages in English and Spanish. The limits are in the test. |
| G08 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888): all supported formats, with synthetic files. DOC, XLSB and TIFF are not supported. |
| G09 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): TXT, JSON, JSONC, JSONL, ZIP and PII reports. JSONC and JSONL agree with the published JSON Schema. |
| G10 | PASS | [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470879): independent check of encryption strength, passwords and contents. |
| G11 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): writes, reload, duplicate files and storage failures. |
| G12 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470899): intake, extraction, OCR, completeness of PDF pages, page review, PII gate, export and error flows. Some calls use browser evaluation, not manual clicks. |
| G13 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307227), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470888), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470863), [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910470902): the tests use the extracted ZIP through its `file://` entry point. |
| G14 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53251723136/job/164910307227): 178 source-backed notices, under the owner criterion of 2026-12-17 (below). The known gaps are listed below. No legal review. |
| G15 | **OPEN** | The same independent auditor examined the v1.11.0 changes in seven audits, up to `8eceb80`. Confirmed critical findings are corrected, or are described in `KNOWN_LIMITATIONS.md`. The correction of the last critical finding (`cf8616d`) has regression tests, but the auditor did not examine it. Some medium and low findings stay open. Not explained: one random test reported a redacted value in an export; about 6,800,000 later cases did not repeat it. A true double-click test on a managed office computer and the owner's acceptance of the audits are also necessary. |

## Open items before a release (owner)

1. G15: a true double-click test of the ZIP above on a managed office computer, and the owner's acceptance of the audits.
2. Office acceptance tests on managed desktops, with the same ZIP.
3. Tests with real anonymized scans.
4. The tag and the GitHub release.

## Owner decisions for the export gate and the limits

- A PII value that a page break divides between two pages blocks all exports until it is redacted or reviewed.
- A page that can be incomplete blocks all exports until the user reviews that page. A blank page does not block.
- An item that waits for OCR, was stopped, or failed without a review blocks all exports.
- Accepted limit: a PDF with a wrong character map can give wrong text without a warning. Force OCR reads the visible text. See `KNOWN_LIMITATIONS.md`.

## G14 criterion

Owner decision of 2026-12-17, for office testing only:

> The package includes all notices that the exact upstream packages or source tags supply. Each known gap is listed.

Known gaps:

- `dlv@1.1.3`: bundled in the Tailwind file. Upstream has no notice text. See `VENDOR_INVENTORY.md`.
- `dingbat-to-unicode@1.0.1` and `eastasianwidth@0.2.0`: these packages have no notice. The supplied notices are texts that the authors published later.
- Tailwind CDN: the bytes are equal, but the full component list is not verified.
- Native/WASM: complete symbol-level component proof is not available.

## Limits

See `KNOWN_LIMITATIONS.md`.

## Earlier versions

The status of v1.11.0-rc.2 is in `CHANGELOG.md` and in this file at the commit `86278b1`.
