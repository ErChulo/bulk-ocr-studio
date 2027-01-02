# Release gate: v1.11.0

This file is the only source of the release status.

**Status: candidate for office testing. Not released.** 14 of 15 gates pass. G15 is open.

| | |
|---|---|
| Code commit | `f49de1fc190675882e2799c38508c821fd008d34` |
| Evidence | [CI run 53260810530](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530), all jobs pass |
| Offline ZIP, SHA-256 | `5916f5d1fabd0bb595816e8b06dcefd56dfe68e8aaa9092d00fc898f2500f58a` |
| Scope | Practical office testing with synthetic documents. No formal PBGC approval. No full security review. No legal review. |

Later commits that change only this file do not change the ZIP. Any other change makes this evidence out of date.

## Gates

| Gate | Result | Evidence and limits |
|---|---|---|
| G01 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176700): two builds are byte-identical; the manifest of 37 files is correct. |
| G02 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176948), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): all tests pass. The edition job runs the tests on both editions and compares the CDN library bytes with `vendor/`. |
| G03 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265007): runs the extracted ZIP through `file://` without a file-access flag. [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264988): the installed Edge and Chrome on Windows open the extracted ZIP from `file://` without security flags: native, scanned and hybrid PDF, OCR in two languages, Force OCR, PII review, redaction, a second browser start with the saved batch, and 8 export files. CI starts the browser with the file path, an empty profile and a debugging port. A true double-click on a managed desktop is not verified. |
| G04 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265007), [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264973), [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264988): zero external requests in the recorded flows. Other actions are not proved. |
| G05 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176948), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984): absent, failed, stale and current scans; fingerprint; export gate. [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): unread items and pages that can be incomplete block all exports. |
| G06 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176948), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): redaction of text, names, paths and the exported structure; rollback; reload and new scan. [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176948): random test with fixed seeds and one new seed for each run. [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): redacted values are absent from TXT, JSON, JSONC, JSONL, ZIP, AES ZIP, both PII reports and the stored data. |
| G07 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265007): fixed synthetic pages in English and Spanish. The limits are in the test. |
| G08 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984): all supported formats, with synthetic files. DOC, XLSB and TIFF are not supported. |
| G09 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): TXT, JSON, JSONC, JSONL, ZIP and PII reports. JSONC and JSONL agree with the published JSON Schema. |
| G10 | PASS | [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264973): independent check of encryption strength, passwords and contents. |
| G11 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): writes, reload, duplicate files and storage failures. |
| G12 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265032): intake, extraction, OCR, completeness of PDF pages, page review, PII gate, export and error flows. Some calls use browser evaluation, not manual clicks. |
| G13 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176700), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264984), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939265007), [standard browsers](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939264988): the tests use the extracted ZIP through its `file://` entry point. |
| G14 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53260810530/job/164939176700): 178 source-backed notices, under the owner criterion of 2026-12-17 (below). The known gaps are listed below. No legal review. |
| G15 | **OPEN** | The same independent auditor examined the v1.11.0 changes in ten audits, up to `0c7e9f1`. No critical, high or medium finding of the last audit is open. Critical by the strict rule and described in `KNOWN_LIMITATIONS.md`: text with a wrong character map (accepted by the owner) and one upside-down line (not accepted yet). The correction of the last low finding (`f49de1f`) has regression tests, but the auditor did not examine it. **Not explained:** one random audit test without a seed reported a redacted value in an export (1 in 33,094 cases). The original case cannot be recovered. A real defect of this type was found and corrected (`cleanedText`), but the auditor does not confirm that it was the cause. Later random tests, with recorded seeds, found no redacted value in an export. A residual risk stays. CI runs this test with a new seed each time and keeps a failing case. Also necessary: the double-click test of `OFFICE_TEST.md` on a managed office computer, in Edge and Chrome, and the owner's acceptance of the audits. |

## Open items before a release (owner)

1. G15: the test of `OFFICE_TEST.md` with the ZIP above on a managed office computer, and the owner's acceptance of the audits.
2. Office acceptance tests on managed desktops, with the same ZIP.
3. Tests with real anonymized scans.
4. The tag and the GitHub release.

## Owner decisions for the export gate and the limits

- A PII value that a page break or a line end divides blocks all exports until it is redacted or reviewed, if it is clear (a hyphen, a label or `@`). A possible value, mostly only digits, has severity medium and does not block. `KNOWN_LIMITATIONS.md` lists the exceptions.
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
