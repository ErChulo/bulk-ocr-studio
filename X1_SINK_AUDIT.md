# X1 application HTML sink inventory

Historical record for the commits named below. Line numbers and file layout changed in v1.11.0. For the release status, see `RELEASE_GATE.md`.

Baseline: `e3639977353df16af1eb930736c08c15c5d8036a`. Corrected application code: `c939a860033f31f5a98ca0247df31c827d28bf99`; code and final regression test evidence commit: `cc5102a42bba2b4d91cbb6c70e827a05b2a6c8da`.

Scope: the application markup and application scripts in `o-bulk-ocr-studio/index.html` (offline) and `bulk-ocr-app/index.html` (CDN). Vendor scripts, assets and bundled vendor-worker code are excluded. Online line numbers are offline line numbers plus six. The PII engine is generated from `src/pii-engine.js`; the PII modal is generated from `src/pii-modal.html`. No new runtime dependencies.

## HTML parsing sinks

T = trusted application constant or derived numeric/boolean/enum; U = untrusted source (including stored document values). Line pairs are offline / CDN; the first column records the baseline, the second the corrected code. Dynamic inline handlers are included in the next table as well.

| Before | After | Sink | Source / trust | Correction |
|---|---|---|---|---|
| 1284 / 1290 | 1284 / 1290 | innerHTML | Fixed scan instruction (T) | None needed |
| 1292 / 1298 | 1292 / 1298 | innerHTML | Two constant messages selected by diagnostic count (T) | None needed |
| 1332 / 1338 | 1332 / 1338 | innerHTML | Finding file/masked text (U); detector-generated ID, type, field, policy, severity/status/action (T) | Escape all interpolated text and attributes; bind action handler by closure |
| 1537 / 1543 | 1540 / 1546 | innerHTML | Finding mask (U), detector type/ID (T) | Create buttons; textContent and event listener |
| 1552 / 1558 | 1562 / 1568 | innerHTML | Empty string (T) | replaceChildren() |
| 2345 / 2351 | 2355 / 2361 | insertAdjacentHTML | Document counts (T); static buttons | Convert counts to Number; no interpolated handler |
| 2387 / 2393 | 2397 / 2403 | innerHTML | Fixed empty queue prompt (T) | None needed |
| 2423 / 2429 | 2433 / 2439 | innerHTML | File name, ID and preview URL (U); size/progress/status-derived text (T) | Escape name; bind ID via closure; assign local blob URL via DOM property |
| 2611 / 2617 | 2622 / 2628 | innerHTML | Fixed Resume icon/label (T) | None needed |
| 2615 / 2621 | 2626 / 2632 | innerHTML | Fixed Pause icon/label (T) | None needed |
| 2723 / 2729 | Removed | outerHTML read | Previously parsed restored-batch banner (T) | Remove serialization; preserve DOM node |
| 2727 / 2733 | 2741 / 2747 | innerHTML | Fixed empty results message and serialized banner (T) | Preserve banner separately as DOM node |
| 2741 / 2747 | 2756 / 2762 | innerHTML | Fixed messages selected by search error boolean and serialized banner (T) | Preserve banner separately as DOM node |
| 2791 / 2797 | 2807 / 2813 | innerHTML | Name, ID, preview URL, extracted text (U); numeric size/counts/progress and static status/CSS (T) | Escape name and raw search text segments; local blob URL property; ID closure; preserve banner DOM node |


## Inline event attributes

All retained inline event attributes contain fixed application code. An event or `this.value` may carry untrusted data as a function argument, but it is not interpolated as JavaScript source. The four former dynamic attributes are removed, including the two card handlers that used restored IDs.

| Before (offline / CDN) | After (offline / CDN) | Attribute | Source / trust | Correction |
|---|---|---|---|---|
| 93 / 99 | 93 / 99 | `onclick` | Fixed application code (T): `loadBatchFromDB()` | None needed |
| 97 / 103 | 97 / 103 | `onclick` | Fixed application code (T): `openJsoncPreviewModal()` | None needed |
| 101 / 107 | 101 / 107 | `onclick` | Fixed application code (T): `openPbgcPiiModal()` | None needed |
| 105 / 111 | 105 / 111 | `onclick` | Fixed application code (T): `toggleModal('helpModal', true)` | None needed |
| 131 / 137 | 131 / 137 | `onclick` | Fixed application code (T): `document.getElementById('folderInput').click()` | None needed |
| 135 / 141 | 135 / 141 | `onclick` | Fixed application code (T): `document.getElementById('fileInput').click()` | None needed |
| 141 / 147 | 141 / 147 | `onchange` | Fixed application code (T): `handleFileSelection(event)` | None needed |
| 142 / 148 | 142 / 148 | `onchange` | Fixed application code (T): `handleFileSelection(event)` | None needed |
| 145 / 151 | 145 / 151 | `ondragover` | Fixed application code (T): `handleDragOver(event)` | None needed |
| 145 / 151 | 145 / 151 | `ondragleave` | Fixed application code (T): `handleDragLeave(event)` | None needed |
| 145 / 151 | 145 / 151 | `ondrop` | Fixed application code (T): `handleDrop(event)` | None needed |
| 145 / 151 | 145 / 151 | `onclick` | Fixed application code (T): `document.getElementById('fileInput').click()` | None needed |
| 171 / 177 | 171 / 177 | `onclick` | Fixed application code (T): `startBatchOCR()` | None needed |
| 175 / 181 | 175 / 181 | `onclick` | Fixed application code (T): `pauseBatchOCR()` | None needed |
| 190 / 196 | 190 / 196 | `onclick` | Fixed application code (T): `clearQueue()` | None needed |
| 213 / 219 | 213 / 219 | `onclick` | Fixed application code (T): `toggleModal('statsInfoModal', true)` | None needed |
| 233 / 239 | 233 / 239 | `onclick` | Fixed application code (T): `stopBatchOCR()` | None needed |
| 244 / 250 | 244 / 250 | `oninput` | Fixed application code (T): `filterResults()` | None needed |
| 245 / 251 | 245 / 251 | `onclick` | Fixed application code (T): `toggleRegexMode()` | None needed |
| 255 / 261 | 255 / 261 | `onclick` | Fixed application code (T): `exportAllAsZip()` | None needed |
| 259 / 265 | 259 / 265 | `onclick` | Fixed application code (T): `exportAllAsSingleTxt()` | None needed |
| 263 / 269 | 263 / 269 | `onclick` | Fixed application code (T): `exportAsJson()` | None needed |
| 267 / 273 | 267 / 273 | `onclick` | Fixed application code (T): `exportAsJsonc()` | None needed |
| 297 / 303 | 297 / 303 | `onclick` | Fixed application code (T): `closeInspector()` | None needed |
| 317 / 323 | 317 / 323 | `onclick` | Fixed application code (T): `openLowConfWizardForActiveItem()` | None needed |
| 331 / 337 | 331 / 337 | `onclick` | Fixed application code (T): `copyInspectorText()` | None needed |
| 335 / 341 | 335 / 341 | `onclick` | Fixed application code (T): `downloadSingleTxt()` | None needed |
| 341 / 347 | 341 / 347 | `oninput` | Fixed application code (T): `updateInspectorText(this.value)` | None needed |
| 361 / 367 | 361 / 367 | `onclick` | Fixed application code (T): `closeLowConfWizard()` | None needed |
| 398 / 404 | 398 / 404 | `onclick` | Fixed application code (T): `skipLowConfWord()` | None needed |
| 402 / 408 | 402 / 408 | `onclick` | Fixed application code (T): `acceptLowConfWord()` | None needed |
| 421 / 427 | 421 / 427 | `onclick` | Fixed application code (T): `toggleModal('statsInfoModal', false)` | None needed |
| 436 / 442 | 436 / 442 | `onclick` | Fixed application code (T): `toggleModal('statsInfoModal', false)` | None needed |
| 454 / 460 | 454 / 460 | `onclick` | Fixed application code (T): `toggleModal('pbgcPiiModal', false)` | None needed |
| 471 / 477 | 471 / 477 | `onclick` | Fixed application code (T): `runPbgcPiiScan()` | None needed |
| 504 / 510 | 504 / 510 | `onclick` | Fixed application code (T): `loadPiiSavedBatch()` | None needed |
| 528 / 534 | 528 / 534 | `onclick` | Fixed application code (T): `piiFocusFirstUnresolvedFinding()` | None needed |
| 531 / 537 | 531 / 537 | `onclick` | Fixed application code (T): `piiBulkResolve()` | None needed |
| 534 / 540 | 534 / 540 | `onchange` | Fixed application code (T): `document.getElementById('piiGateOverrideBtn').disabled = !this.checked` | None needed |
| 536 / 542 | 536 / 542 | `onclick` | Fixed application code (T): `piiAcknowledgeRisk()` | None needed |
| 548 / 554 | 548 / 554 | `onchange` | Fixed application code (T): `renderPiiFindingsTable()` | None needed |
| 554 / 560 | 554 / 560 | `onclick` | Fixed application code (T): `piiBulkResolve()` | None needed |
| 583 / 589 | 583 / 589 | `onclick` | Fixed application code (T): `exportPiiComplianceReportJson()` | None needed |
| 586 / 592 | 586 / 592 | `onclick` | Fixed application code (T): `exportPiiComplianceReportCsv()` | None needed |
| 589 / 595 | 589 / 595 | `onclick` | Fixed application code (T): `applyRedactionsToQueue()` | None needed |
| 592 / 598 | 592 / 598 | `onclick` | Fixed application code (T): `toggleModal('pbgcPiiModal', false)` | None needed |
| 610 / 616 | 610 / 616 | `onclick` | Fixed application code (T): `toggleModal('zipPasswordModal', false)` | None needed |
| 626 / 632 | 626 / 632 | `onclick` | Fixed application code (T): `toggleModal('zipPasswordModal', false)` | None needed |
| 629 / 635 | 629 / 635 | `onclick` | Fixed application code (T): `confirmAndGenerateProtectedZip()` | None needed |
| 644 / 650 | 644 / 650 | `onclick` | Fixed application code (T): `toggleModal('jsoncPreviewModal', false)` | None needed |
| 655 / 661 | 655 / 661 | `onclick` | Fixed application code (T): `copyJsoncPreview()` | None needed |
| 659 / 665 | 659 / 665 | `onclick` | Fixed application code (T): `exportAsJsonc()` | None needed |
| 691 / 697 | 691 / 697 | `onclick` | Fixed application code (T): `toggleModal('helpModal', false)` | None needed |
| 707 / 713 | 707 / 713 | `onclick` | Fixed application code (T): `toggleModal('helpModal', false)` | None needed |
| 1318 / 1324 | Removed | `onchange` | Finding ID (T): `updateFindingAction('${f.id}', this.value)` | Remove inline handler; bind event listener |
| 1537 / 1543 | Removed | `onclick` | Finding ID (T): `piiHighlightFindingRow('${f.id}')` | Remove inline handler; bind event listener |
| 2336 / 2342 | 2346 / 2352 | `onclick` | Fixed application code (T): `openJsoncPreviewModal()` | None needed |
| 2339 / 2345 | 2349 / 2355 | `onclick` | Fixed application code (T): `document.getElementById('dbLoadedBanner').remove()` | None needed |
| 2409 / 2415 | Removed | `onclick` | Document ID (U): `inspectFile('${item.id}')` | Remove inline handler; bind event listener |
| 2766 / 2772 | Removed | `onclick` | Document ID (U): `inspectFile('${item.id}')` | Remove inline handler; bind event listener |


## Other display paths for untrusted fields

| Corrected offline / CDN line | Source | Destination |
|---|---|---|
| 942 / 948; 2300 / 2306 | Stored error text | Restore unchanged in memory; PII scan and JSON export retain it |
| 2854 / 2860 | Name | Inspector title textContent |
| 2855 / 2861 | Preview URL | Only local blob URL via DOM property |
| 2857 / 2863 | Extracted text | Inspector textarea value |
| 2866 / 2872 | File extension, MIME type | textContent and fixed class branches |
| 2933–2937 / 2939–2943 | Name, OCR word, confidence | textContent, input value and numeric formatting |
| 2947–2990 / 2953–2996 | Preview URL, OCR word | Local blob URL, canvas and fallback textContent |
| 3322 / 3328 | Name, path, sourceFilename, MIME type, extracted text, IDs and numeric metadata | Serialized JSONC textarea value; no HTML parsing |
| 3376 / 3382 | Error text and user messages | Toast textContent |

Stored and exported strings are not HTML-escaped in the data model. PII detection, redaction, and export guards remain active. The test corpus is synthetic. Tests are bounded to the views and fields exercised; there is no claim of exhaustive browser security or independent audit.


## Verification

- Test: `X1 hostile document fields remain literal across views, export and reload`.
- Test-only commit `d0242da087ef48a25a2cab2b2caafbdfbd8e9da1`: reproduced injection; expected zero injected elements, received two. The other ten browser tests passed.
- Application fix commit `c939a860033f31f5a98ca0247df31c827d28bf99`: the injected-element check passed; the new test later timed out at a result-card click with the inspector open. All ten prior browser tests passed.
- Final code and test evidence: [PR regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50083084415), [push regression](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50083071434), [shared PII synchronization](https://github.com/ErChulo/bulk-ocr-studio/actions/runs/50083084398). The X1 test uses a larger viewport, opens both cards, checks stored values using the actual IndexedDB wrapper, and verifies JSON and JSONC downloads. No existing test was removed or weakened.
- Not verified: CDN edition browser execution, non-Chromium browsers, standard office launch and managed Windows/IT environment, all possible malicious payloads, vendor-code audit and independent audit. The test uses synthetic values; no real PII is used.
