# Release gate: v1.11.0

This file is the only source of the release status.

**Status: candidate for office testing. Not released.** 14 of 15 gates pass. G15 is open.

| | |
|---|---|
| Code commit | `19f2b07ab06991a986a9dcf6c8a3e280c938c6d9` |
| Evidence | [CI run 53219483896](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896), all jobs pass |
| Offline ZIP, SHA-256 | `13d42479efbaae2c1d9d10f63f07826eae6fde1f2c5965511a1599cf4da8a1a9` |
| Scope | Practical office testing with synthetic documents. No formal PBGC approval. No full security review. No legal review. |

Later commits that change only this file do not change the ZIP. Any other change makes this evidence out of date.

## Gates

| Gate | Result | Evidence and limits |
|---|---|---|
| G01 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459906): two builds are byte-identical; the manifest of 39 files is correct. |
| G02 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459650), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532089): all tests pass. The edition job runs the tests on both editions and compares the CDN library bytes with `vendor/`. |
| G03 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532167): runs the extracted ZIP through `file://` with the CI file-access flag. Standard office launch is not verified. |
| G04 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532167), [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532134): zero external requests in the recorded flows. Other actions are not proved. |
| G05 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459650), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184): absent, failed, stale and current scans; fingerprint; export gate. |
| G06 | PASS | [unit and static checks](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459650), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532089): redaction of text, names, paths and the exported structure; rollback; reload and new scan. |
| G07 | PASS | [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532167): fixed synthetic pages in English and Spanish. The test fails above its CER, WER and numeric limits. |
| G08 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184): all supported formats, with synthetic files. DOC, XLSB and TIFF are not supported. |
| G09 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532089): TXT, JSON, JSONC, JSONL, ZIP and PII reports. JSONC and JSONL agree with the published JSON Schema. |
| G10 | PASS | [AES verification](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532134): independent check of encryption strength, passwords and contents. |
| G11 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532089): writes, reload, duplicate files and storage failures. |
| G12 | PASS | [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [edition tests](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532089): intake, extraction, OCR, PII gate, export and error flows. Some calls use browser evaluation, not manual clicks. |
| G13 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459906), [browser regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532184), [OCR benchmark](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806532167): the tests use the extracted ZIP through its `file://` entry point. |
| G14 | PASS | [distribution](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/53219483896/job/164806459906): 178 source-backed notices, under the owner criterion of 2026-12-17 (below). The known gaps are listed below. No legal review. |
| G15 | **OPEN** | The independent audit covers `8d7f72b` only. The application code changed in v1.11.0. A new audit or an owner decision is necessary. |

## Open items before a release (owner)

1. G15: a new independent audit of `19f2b07`, or a recorded decision.
2. Office acceptance tests on managed desktops, with the ZIP that has the SHA-256 above.
3. Tests with real anonymized scans.
4. The tag and the GitHub release.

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
