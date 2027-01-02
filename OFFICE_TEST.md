# Office test of the offline edition

Time: about 10 minutes for each browser. Use only the four synthetic PDF files of this test.
Do this test on a managed office computer, in **Microsoft Edge** and then in **Google Chrome**.
Do not start the browser from a command line. Do not use a local server or a changed security setting.
If a step is not possible on your computer, write **Not done** and the reason.

| | Step | Expected result | Edge | Chrome |
|---|---|---|---|---|
| 1 | In PowerShell, run `Get-FileHash Bulk-OCR-Studio-Offline.zip`. This only checks the file. If PowerShell is blocked, write **Not done**. | The same SHA-256 as in `RELEASE_GATE.md` in the repository. | | |
| 2 | Extract the full ZIP. Double-click `o-bulk-ocr-studio\index.html`. For the second browser, right-click it, then select **Open with**. | The app opens. The address starts with `file:`. | | |
| 3 | Add `searchable.pdf`, `scanned.pdf`, `hybrid.pdf` and `divided.pdf`. | 5 items. Three are complete; `scanned.pdf` and `hybrid.pdf` wait for OCR. | | |
| 4 | Select the JSON export. | "Export blocked": items are not read yet. | | |
| 5 | Select **Process**. | All 5 items are complete. `scanned.pdf` shows `SYNTHETIC IMAGE 24680`. `hybrid.pdf` shows the header, `1250 dollars`, an SSN and the footer. | | |
| 6 | Open `hybrid.pdf`. Delete a part of its text. Select **Force OCR: this page** and confirm. | The text comes back. | | |
| 7 | Select **PBGC PII Scan**, then **Run PBGC Scan**. | An SSN in `hybrid.pdf`. In `divided.pdf`: an SSN divided between pages 1 and 2, an e-mail address divided between two lines, and a phone number. | | |
| 8 | Select **Resolve all critical/high**. Set the phone number to **Redact**. Select **Apply Redactions to Corpus**. Select the same button again in less than 6 seconds. The window closes. Select **PBGC PII Scan**, then **Run PBGC Scan** again. | No finding. The text shows `[REDACTED_SSN]`. | | |
| 9 | Export TXT, JSON, JSONC, JSONL, and ZIP with a password. Open TXT and JSON, and search for `219-09`. | 5 files. No result for `219-09`. 7-Zip or a similar tool asks for the password. Windows File Explorer possibly cannot open this ZIP: then write **Not done** for the ZIP. | | |
| 10 | Close all windows of the browser. Open `index.html` again in the same browser, as in step 2. Select **Load DB**. | 5 items with the redacted text. Exports are blocked until a new scan. | | |

Write **Pass**, **Fail** or **Not done** in each field. For a fail, write the message on the screen, and the version of the browser.

| | Edge | Chrome |
|---|---|---|
| Browser version | | |
| Date and name of the tester | | |
| Result (Pass / Fail) | | |

If OCR does not start, a company policy can block Web Workers or WebAssembly. Do not change the policy. Report the message.
