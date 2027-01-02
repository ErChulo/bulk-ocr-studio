        // PBGC PII Detector & Redaction Engine (IM 05-09 Privacy Program / IM 10-03 Protecting PII / IM 15-03 Records Management)
        let pbgcPiiFindings = [];
        let piiScanState = 'not_scanned'; // not_scanned | scanning | scan_failed | done
        let piiScanFingerprint = null;
        let piiLastScanAt = null;
        let piiScanLock = false;
        let piiScanId = 0;
        let piiExportOverride = null; // { acknowledgedAt, unresolvedCount } — cleared on next scan
        let piiRedactionsApplied = false;
        let piiConfirmingApply = null; // { at: Date.now(), redact, erase, docs } — awaiting second click
        let piiConfirmTimer = null;
        let piiApplyingRedactions = false;

        // SHA-256 of the UTF-16LE bytes, 64 hexadecimal digits. crypto.subtle is asynchronous and can be absent for file://.
        function piiHash(text) {
            const K = [
                0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
                0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
                0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
                0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
                0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
                0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
                0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
                0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
            ];
            const h = [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
            ];
            const rotr = (x, n) => (x >>> n) | (x << (32 - n));
            const units = text.length;                       // UTF-16LE bytes, two per unit
            const blocks = Math.ceil((units * 2 + 9) / 64);
            const w = new Int32Array(64);
            for (let block = 0; block < blocks; block++) {
                w.fill(0);
                for (let i = 0; i < 32; i++) {
                    const at = block * 32 + i;
                    if (at > units) break;
                    const code = at < units ? text.charCodeAt(at) : 0x80;
                    w[i >> 1] |= (((code & 0xff) << 8) | (code >>> 8)) << (i % 2 ? 0 : 16);
                }
                if (block === blocks - 1) {
                    w[14] = Math.floor(units / 0x10000000);
                    w[15] = units << 4;
                }
                for (let i = 16; i < 64; i++) {
                    const a = w[i - 15], b = w[i - 2];
                    w[i] = w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10));
                }
                let [a, b, c, d, e, f, g, last] = h;
                for (let i = 0; i < 64; i++) {
                    const t1 = (last + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
                    const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
                    last = g; g = f; f = e; e = (d + t1) | 0;
                    d = c; c = b; b = a; a = (t1 + t2) | 0;
                }
                [a, b, c, d, e, f, g, last].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
            }
            return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
        }

        // SHA-256 of the scanned corpus. One hash per document is cached with the field values it covers.
        // The values are compared on each call, so no code path can change a document and keep the gate open.
        function currentPiiFingerprint() {
            const text = v => String(v == null ? '' : v);
            const cache = currentPiiFingerprint.cache || (currentPiiFingerprint.cache = { documents: new WeakMap(), hashed: 0, key: null, value: null });
            const hashes = (fileQueue || []).map(d => {
                const values = [d.id, d.name, d.path, d.sourceFilename, d.relativePath, d.type, d.error, d.text].map(text);
                let entry = cache.documents.get(d);
                if (!entry || values.some((v, i) => v !== entry.values[i])) {
                    entry = { values, hash: piiHash(JSON.stringify(values)) };
                    cache.documents.set(d, entry);
                    cache.hashed++;
                }
                return entry.hash;
            });
            const key = ['pbgc-pii-detectors-v3', ...hashes].join('\n');
            if (key !== cache.key) {
                cache.value = piiHash(key);
                cache.key = key;
            }
            return cache.value;
        }
        function piiScanIsCurrent() { return piiScanState === 'done' && !!piiScanFingerprint && piiScanFingerprint === currentPiiFingerprint(); }

        function piiEsc(str) {
            return String(str == null ? '' : str)
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        function piiSet(id, value) {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        }

        function buildPersistedPiiReviewMap() {
            const map = {};
            pbgcPiiFindings.forEach(f => {
                if (f.status === 'resolved') {
                    map[f.id] = {
                        action: f.action,
                        status: f.status,
                        resolvedAt: f.resolvedAt || Date.now()
                    };
                }
            });
            return map;
        }

        // Saved decisions { [finding ID]: record }, and the count of records that are not used: an ID from before v1.11.0 has
        // 32 bits and can belong to another finding, and a damaged record has no clear decision. The user reviews them again.
        async function loadPersistedPiiReviewMap() {
            let saved = null;
            try {
                saved = await db.meta.get('piiReviewMap');
            } catch (e) { /* No storage: no saved decisions. */ }
            const all = Object.entries(saved && typeof saved === 'object' ? saved : {});
            const valid = all.filter(([id, r]) => /^pii_[0-9a-f]{64}$/.test(id) && r && r.status === 'resolved' && Number(r.resolvedAt) > 0 &&
                ['redact', 'erase', 'retain', 'false_positive'].includes(r.action));
            return { decisions: Object.fromEntries(valid), notUsed: all.length - valid.length };
        }

        async function persistPiiReviewMap() {
            try {
                await db.meta.put('piiReviewMap', buildPersistedPiiReviewMap());
            } catch (e) {
                console.error('Failed to persist PII review map:', e);
            }
        }

        async function clearPersistedPiiReviewMap() {
            try {
                await db.meta.put('piiReviewMap', {});
            } catch (e) {
                console.error('Failed to clear PII review map:', e);
            }
        }

        function openPbgcPiiModal() {
            console.log('[PII] modal opened. queue docs =', fileQueue.length, 'docs with text =', fileQueue.filter(i => i.text).length);
            try {
                toggleModal('pbgcPiiModal', true);
                const diag = computePiiDiag();
                updatePiiDiagnostics(diag);
                renderPiiScanState();
                renderPiiStats();
                renderPiiFindingsTable(diag);
                updatePiiEnforcementUI();
                const runBtn = document.getElementById('piiRunScanBtn');
                const target = (runBtn && !runBtn.disabled) ? runBtn : document.querySelector('#pbgcPiiModal .modal-close, #pbgcPiiModal button[onclick*="toggleModal"]');
                if (target) target.focus();
            } catch (e) {
                console.error('[PII] modal open failed:', e);
                if (typeof showToast === 'function') showToast('PII detector error: ' + (e && e.message ? e.message : e), 'alert-circle');
            }
        }

        // Use string patterns compiled safely at runtime to prevent any escape sequence corruption
        const pbgcPatterns = [
            { type: "SSN", pattern: "(?:(?<!\\d)(?!000|666|9\\d{2})\\d{3}[- ]?\\d{2}[- ]?\\d{4}(?!\\d))|(?:(?<!\\d)(?!000|666|9\\d{2})\\d{3}(?:(?!00)\\d{2}(?!0000)\\d{4}|[ \\t]*([.-])[ \\t]*(?!00)\\d{2}[ \\t]*\\1[ \\t]*(?!0000)\\d{4}|[ \\t]+(?!00)\\d{2}[ \\t]+(?!0000)\\d{4})(?!\\d))", flags: "g", severity: "critical", confidence: 0.95, policy: "Direct identifier under PBGC IM 05-09 & IM 10-03" },
            { type: "EIN_OR_ROUTING", pattern: "(?<!\\d)(?:\\d{2}-\\d{7}|\\d{9})(?!\\d)", flags: "g", severity: "high", confidence: 0.7, policy: "Financial or organizational identifier" },
            { type: "BANK_ACCOUNT", pattern: "\\b(?:account|acct|bank account)[:\\s#-]*\\d{6,17}(?!\\d)", flags: "gi", severity: "critical", confidence: 0.88, policy: "Bank or payment data requiring strong safeguards" },
            { type: "PENSION_ACCOUNT", pattern: "\\b(?:participant|claim|annuity|benefit|pension)[:\\s#-]*\\d{3,12}(?!\\d)", flags: "gi", severity: "high", confidence: 0.72, policy: "Participant/benefit identifier (pension PII under IM 05-09)" },
            { type: "PLAN_ID", pattern: "\\bplan[:\\s#-]*(?:no|number|#)?[:\\s#-]*\\d{3}-?\\d{6,7}\\b", flags: "gi", severity: "medium", confidence: 0.7, policy: "Plan identifier linked to covered pension data" },
            { type: "EMAIL", pattern: "\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b", flags: "g", severity: "medium", confidence: 0.9, policy: "Linkable identifier under PBGC privacy policy" },
            { type: "PHONE", pattern: "(?<!\\d)(?:\\+?1[-.\\s]*)?\\(?[2-9]\\d{2}\\)?[-.\\s]*\\d{3}[-.\\s]*\\d{4}(?!\\d)", flags: "g", severity: "medium", confidence: 0.85, policy: "Linkable contact identifier" },
            { type: "CREDIT_CARD", pattern: "(?<!\\d)(?:4[0-9]{12}(?:[0-9]{3})?|4[0-9]{3}[- ]?[0-9]{4}[- ]?[0-9]{4}[- ]?[0-9]{4}|5[1-5][0-9]{14}|5[1-5][0-9]{2}[- ]?[0-9]{4}[- ]?[0-9]{4}[- ]?[0-9]{4}|3[47][0-9]{13})(?!\\d)", flags: "g", severity: "critical", confidence: 0.9, policy: "Financial account data" },
            { type: "DOB", pattern: "(?:\\b(?:DOB|date of birth|birth date)[:\\s-]*(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\\d|3[01])[/-](?:19|20)\\d{2}(?!\\d))|(?:\\b(?:DOB|date of birth|birth date|born(?: on)?)[:\\s-]*(?:(?:0?[1-9]|1[0-2])([/-])(?:0?[1-9]|[12]\\d|3[01])\\1(?:19|20)\\d{2}|(?:19|20)\\d{2}([/-])(?:0?[1-9]|1[0-2])\\2(?:0?[1-9]|[12]\\d|3[01]))(?!\\d))", flags: "gi", severity: "high", confidence: 0.8, policy: "Directly linkable personal attribute" },
            { type: "AWS_KEY", pattern: "\\bAKIA[0-9A-Z]{16}\\b", flags: "g", severity: "critical", confidence: 0.98, policy: "Credential or technical secret" }
        ];

        function computePiiDiag() {
            const diag = { docs: fileQueue.length, docsWithText: 0, chars: 0, failedDetectors: [] };
            fileQueue.forEach(item => {
                if (!item.text) return;
                diag.docsWithText++;
                diag.chars += item.text.length;
            });
            return diag;
        }

        // Pure corpus scan — returns fresh findings with decision-stable IDs. Does not mutate global state.
        // Note: `diag` is already fully computed by computePiiDiag(); do NOT re-tally it here.
        function computePiiCorpus(diag, scanId) {
            const findings = [];
            const fields = ['text', 'name', 'path', 'sourceFilename', 'error', 'type'];
            for (const det of pbgcPatterns) {
                try {
                    const rx = new RegExp(det.pattern, det.flags);
                    if (!rx.global) throw new Error('Detector must use the global flag');
                    for (const item of fileQueue) {
                        for (const field of fields) {
                            const source = String(item[field] == null ? '' : item[field]);
                            if (!source) continue;
                            rx.lastIndex = 0;
                            const seenVals = new Set();
                            let match;
                            while ((match = rx.exec(source)) !== null) {
                                const val = match[0];
                                if (!val) { rx.lastIndex++; continue; }
                                if (seenVals.has(val)) continue;
                                seenVals.add(val);
                                const masked = val.length <= 4 ? "****" : "*".repeat(val.length - 4) + val.slice(-4);
                                findings.push({
                                    id: 'pii_' + piiHash(JSON.stringify([item.id, field, det.type, val, match.index])),
                                    scanId: scanId,
                                    fileId: item.id,
                                    file: String(item.name || ''),
                                    field: field,
                                    type: det.type,
                                    match: val,
                                    masked,
                                    severity: det.severity,
                                    confidence: det.confidence,
                                    policy: det.policy,
                                    action: (det.severity === 'critical' || det.severity === 'high') ? 'redact' : 'retain',
                                    status: 'pending',
                                    resolvedAt: null,
                                    scannedAt: Date.now()
                                });
                            }
                        }
                    }
                } catch (e) {
                    console.error('PII Detector error for ' + det.type + ':', e);
                    if (!diag.failedDetectors.includes(det.type)) diag.failedDetectors.push(det.type);
                }
            }
            return findings;
        }

        // PII matches in a text: [{ type, policy, confidence, value, start, end }]
        function piiMatches(text) {
            return pbgcPatterns.flatMap(det => [...text.matchAll(det.rx || (det.rx = new RegExp(det.pattern, det.flags)))]
                .map(m => ({ type: det.type, policy: det.policy, confidence: det.confidence, value: m[0], start: m.index, end: m.index + m[0].length })));
        }

        // Lines of an item as offsets, without outer white space. Rows of a sheet or a CSV file are records, not wrapped lines.
        function itemLines(item) {
            const text = item.text || '';
            const { source, blocks } = layoutBlocks(text, item.layout);
            if (source === 'spreadsheet' || source === 'csv') return [];
            return blocks.flatMap(b => b.paragraphs.flat().map(l => {
                const raw = text.slice(l.start, l.end);
                const start = l.start + raw.length - raw.trimStart().length;
                return { start, end: start + raw.trim().length, text: raw.trim(), row: b.type === 'table' };
            })).filter(l => l.text);
        }

        // Places where the text of a page can end (last) or start. A page number, or a line that the other pages also have
        // at this edge, can be a footer or a header: the place before or after it is also possible.
        function pageEdges(lines, others, last, running) {
            const edge = all => last ? all.slice(-5).reverse() : all.slice(0, 5);
            const date = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}$/;
            const form = line => date.test(line.text) ? line.text : line.text.replace(/\d+/g, '#').toLowerCase();
            const repeated = new Set(others.flatMap(all => edge(all).map(form)).filter(f => date.test(f) || /\p{L}{3}/u.test(f)));
            const places = [];
            for (const line of edge(lines)) {
                // "Page 3 of 9" is never a part of a value. "12" can be one.
                if (/^(?:(?:page|p\.?|p\u00e1gina)\s*\d{1,4}|\d{1,4}\s*(?:of|de)\s*\d{1,4})(?:\s*(?:of|de|\/)\s*\d{1,4})?$/i.test(line.text)) continue;
                places.push(last ? line.end : line.start);
                if (repeated.has(form(line))) running.push(line);
                if (!/^[-\u2013\s]*(?:(?:page|p\.?|p\u00e1gina)\s*)?\d{1,4}(?:\s*(?:of|de|\/)\s*\d{1,4})?[-\u2013\s]*$/i.test(line.text) && !repeated.has(form(line))) break;
            }
            return places;
        }

        // Is a divided value clear (true), only possible (false), or no value (null)? left and right: its two parts.
        // context: the text before it. Two numbers that are next to each other by chance must not block an export.
        function dividedValueIsClear(type, left, gap, right, context, lineEnd) {
            // The break can replace a separator.
            const has = form => (gap ? ['-', '.', ' '] : ['']).some(g => form.test(left + g + right));
            const label = (type === 'PHONE' ? /(?:phone|\btel|\bfax|\bcell|mobile)[^\d]{0,20}$/i : /(?:\bssn|\bs\.s\.n|\bss ?#|\bsoc(?:ial)?\.? sec|\bein|\btin|\btax(?:payer)? id|routing|\baba)[^\d]{0,20}$/i).test(context);
            switch (type) {
                case 'EMAIL': case 'AWS_KEY': case 'DOB':
                    return true;
                case 'CREDIT_CARD': { // Luhn check digit
                    const digits = [...(left + right).replace(/\D/g, '')].reverse();
                    const sum = digits.reduce((n, d, i) => n + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : Number(d)), 0);
                    return has(/^(?:\d{13,16}|\d{4}([- ])\d{4}\1\d{4}\1\d{4})$/) && sum % 10 === 0 ? true : null;
                }
                case 'BANK_ACCOUNT': case 'PENSION_ACCOUNT': case 'PLAN_ID':
                    // "benefit" and "250 dollars" are ordinary words. "Participant #1" or "Acct 1" is a label.
                    return !gap && /\p{L}$/u.test(left) && /^\p{L}/u.test(right) || /[:#]|acct|\bno\b|number|\d-/i.test(left + gap + right);
                case 'PHONE':
                    if (has(/^(?:\+?1[-. ]?)?(?:\(\d{3}\) ?\d{3}[-. ]\d{4}|\d{3}([-.])\d{3}\1\d{4}|\d{3} \d{3}-\d{4})$/)) return true;
                    return has(/^(?:\+?1 ?)?\d{3}( ?)\d{3}\1\d{4}$/) ? label : null;
                case 'SSN':
                    if (!has(/^\d{3}([-. ]?)\d{2}\1\d{4}$/)) return null;
                    // "Lot 437-88" and "6797 units"; a page number "12" on its own line and "3-45-6789".
                    if (gap && /\b(?:lot|case|box|file|ref|invoice|order|unit|room|form|section|im)\b(?: ?(?:no|number)\b)?[.:# ]*$/i.test(context) && !label) return false;
                    if (!lineEnd && /^\d{1,3}$/.test(left) && /^\d/.test(right) && !/^\d{3}\|\d\d-\d{4}$/.test(left + '|' + right) && /\n\s*$/.test(context) && !label) return false;
                    // "3" and "12-05-2024" are a number and a date.
                    return label || /[-.]/.test(left + right) && !/^\d\d?-\d\d?-(?:19|20)\d\d$/.test(right);
                default: // EIN_OR_ROUTING. "10-12" and "34567" are ordinary numbers.
                    return label || /^\d\d-$/.test(left);
            }
        }

        // Fast check before the detectors: almost all line ends are in ordinary text.
        function canBeDivided(before, after, lineEnd) {
            if (/@|AKIA/.test(before.slice(-60) + after.slice(0, 60))) return true;
            if (!/\d/.test(before.slice(-25) + after.slice(0, 25))) return false;
            const wordBefore = /\p{L}$/u.test(before);
            if (/^\p{L}/u.test(after)) return wordBefore && /^\p{L}+(?: \p{L}+){0,2}[\s:#-]*\d/u.test(after); // "Ac" and "ct: 123456"
            // The detectors see a label at a line end and the number after it.
            return wordBefore ? !lineEnd : /[\d\-.:#(+/)]$/.test(before) && /^[\d\-.:#(+/)]/.test(after);
        }

        // PII values that a page break of a PDF, or a line end in a page, divides. The detectors do not see them.
        // Each value is one finding with two parts, and each part is a range in the text of its page. A clear value has
        // severity high, thus the export gate blocks until the user redacts or reviews it. A possible value has medium.
        function dividedPiiFindings(scanId) {
            const found = new Map(), running = new Map(); // running: footer and header lines of each page
            // atBreak: no footer or header is between the parts. All matches with white space block then (owner decision,
            // see RELEASE_GATE.md).
            const find = (first, end, second, start, gaps, atBreak) => {
                const lineEnd = first === second;
                const size = lineEnd ? 100 : 200;
                const from = Math.max(0, end - size);
                const before = first.text.slice(from, end);
                const after = second.text.slice(start, start + size);
                if (!canBeDivided(before, after, lineEnd)) return;
                let raw = null;
                for (const gap of gaps) {
                    for (const m of piiMatches(before + gap + after)) {
                        const end2 = m.end - before.length - gap.length;
                        if (m.start >= before.length || end2 <= 0) continue;
                        const left = before.slice(m.start), right = after.slice(0, end2);
                        // The detectors report a value that is complete on one side, or that they see across the line end.
                        if (piiMatches(right).some(k => k.type === m.type)) continue;
                        raw = raw || (lineEnd ? piiMatches(first.text.slice(from, start + size)) : []);
                        if (raw.some(k => k.type === m.type && k.start < before.length && k.end > start - from)) continue;
                        const context = before.slice(Math.max(0, m.start - 50), m.start), next = after.slice(end2, end2 + 2);
                        let clear = gap && atBreak || dividedValueIsClear(m.type, left, gap, right, context, lineEnd);
                        // "45" and "11. Next item": the second number is the number of a list item.
                        if (!clear && /^\d{1,3}$/.test(right) && /^[.)]\s/.test(after.slice(end2))) continue;
                        if (piiMatches(left).some(k => k.type === m.type)) {
                            // "Acct: 123456" and "78": perhaps the value continues.
                            if (gap || !clear || !(m.type === 'EMAIL' ? right.includes('.') : /^\d+$/.test(right) && !/^[-/.,:]\d/.test(next))) continue;
                            clear = false;
                        }
                        // "219-09-99" and "12/31/2024": the second part is the first number of a date.
                        const date = after.match(/^(?:(\d{1,2})([-/])\d{1,2}\2(?:\d{2}|\d{4})|((?:19|20)\d\d)([-/])\d{1,2}\4\d{1,2})(?!\d)/);
                        if (clear && date && right === (date[1] || date[3])) clear = false;
                        // "Benefit: 88" and "144 months" are two lines of a form.
                        if (clear && !(gap && atBreak) && ['BANK_ACCOUNT', 'PENSION_ACCOUNT', 'PLAN_ID'].includes(m.type) && /\d/.test(left)) {
                            const digits = m.value.replace(/\D/g, '').length;
                            const wholeLine = /^\s*(?:\n|$)/.test(after.slice(end2)), formLine = /(?:^|\n)\s*$/.test(context);
                            if (!(wholeLine && digits >= 6)
                                && (digits < 6 || formLine && (m.type === 'PENSION_ACCOUNT' || m.type === 'BANK_ACCOUNT' && digits < 8))) clear = false;
                        }
                        // Columns of numbers and rows of a table are not wrapped lines.
                        if (clear === null || !clear && lineEnd && (first.columns || !/\p{L}{3}/u.test(before.slice(before.lastIndexOf('\n') + 1) + after.split('\n', 1)[0]))) continue;
                        const range1 = { start: from + m.start, end }, range2 = { start, end: start + end2 };
                        const key = JSON.stringify([first.item.id, second.item.id, m.type, range1, range2]);
                        if (found.has(key) && (found.get(key).severity === 'high' || !clear)) continue;
                        const pages = `pages ${first.item.pageNumber} and ${second.item.pageNumber}`;
                        found.set(key, {
                            id: 'pii_' + piiHash(JSON.stringify([key, m.value, clear])),
                            scanId,
                            fileId: first.item.id,
                            file: lineEnd ? String(first.item.name || '') : `${first.item.name} + (p. ${second.item.pageNumber})`,
                            field: lineEnd ? 'line end' : 'page break',
                            type: m.type,
                            match: m.value,
                            masked: m.value.length <= 4 ? '****' : '*'.repeat(m.value.length - 4) + m.value.slice(-4),
                            severity: clear ? 'high' : 'medium',
                            confidence: clear ? m.confidence : m.confidence / 2,
                            policy: `${clear ? 'Divided' : 'Possible value, divided'} between ${lineEnd ? 'two lines' : pages}. ${m.policy}`,
                            action: clear ? 'redact' : 'retain',
                            status: 'pending',
                            resolvedAt: null,
                            scannedAt: Date.now(),
                            parts: [[first.item, range1], [second.item, range2]].map(([item, range]) =>
                                ({ fileId: item.id, field: 'text', type: m.type, match: item.text.slice(range.start, range.end), range, action: 'redact' }))
                        });
                    }
                }
            };
            const linesOf = page => running.get(page.item.id) || running.set(page.item.id, []).get(page.item.id);
            for (const all of documentGroups()) {
                const pages = all.filter(f => f.status === 'completed' && (f.text || '').trim()).map(item => ({ item, text: item.text, lines: itemLines(item) }));
                pages.forEach((page, i) => {
                    page.lines.forEach((line, k) => {
                        const next = page.lines[k + 1];
                        page.columns = line.row && next && next.row;
                        if (next) find(page, line.end, page, next.start, [' ', '']);
                    });
                    const second = pages[i + 1];
                    if (!second || !page.item.pageNumber) return;
                    const others = [pages[i - 1], pages[i + 2]].filter(Boolean);
                    const whole = text => [{ start: text.length - text.trimStart().length, end: text.trimEnd().length, text: text.trim() }];
                    const [a, b] = [page, second].map(p => p.lines.length ? p.lines : whole(p.text));
                    const ends = pageEdges(a, [second, ...others].map(p => p.lines), true, linesOf(page)), starts = pageEdges(b, [page, ...others].map(p => p.lines), false, linesOf(second));
                    for (const end of ends) for (const start of starts) find(page, end, second, start, ['\n\n', ' ', ''], end === a[a.length - 1].end && start === b[0].start);
                });
            }
            // "jane.roe", footer "Plan records", "@example.com": "records@example.com" is not a value. If two findings use the
            // same part, and only one of them uses a footer or a header, keep the other one.
            const part = (f, p) => JSON.stringify([f.type, p.fileId, p.range]);
            const inRunning = f => f.parts.some(p => (running.get(p.fileId) || []).some(l => l.start <= p.range.start && p.range.end <= l.end));
            const all = [...found].map(([key, f]) => ({ key, f, bad: inRunning(f) }));
            const good = new Set(all.filter(x => !x.bad).flatMap(x => x.f.parts.map(p => part(x.f, p))));
            for (const { key, f, bad } of all) if (bad && f.parts.some(p => good.has(part(f, p)))) found.delete(key);
            // A number with 9 digits can be an SSN or an EIN. One finding is sufficient.
            const places = new Set([...found.values()].filter(f => f.type === 'SSN').map(f => JSON.stringify(f.parts.map(p => [p.fileId, p.range]))));
            return [...found.values()].filter(f => f.type !== 'EIN_OR_ROUTING' || !places.has(JSON.stringify(f.parts.map(p => [p.fileId, p.range]))));
        }

        // The pages of one PDF are one document; each other item is a document with one page.
        function documentGroups() {
            const groups = new Map();
            for (const item of fileQueue) {
                const key = item.pageNumber ? item.sourceId || 'path:' + JSON.stringify([item.path, item.sourceFilename]) : item;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(item);
            }
            return [...groups.values()].map(all => all.sort((a, b) => (a.pageNumber || 0) - (b.pageNumber || 0)));
        }

        function scanPbgcCorpus() {
            const diag = computePiiDiag();
            return { findings: [...computePiiCorpus(diag, piiScanId), ...dividedPiiFindings(piiScanId)], diag };
        }

        async function runPbgcPiiScan() {
            if (piiScanLock || piiApplyingRedactions) return;
            if (fileQueue.length === 0) {
                showToast('Add documents to the queue before scanning', 'alert-circle');
                return;
            }
            piiScanLock = true;
            piiScanState = 'scanning';
            piiExportOverride = null;
            renderPiiScanState();

            try {
                // Minimum perceptible feedback floor (per UX guidance: spinner for operations > 300ms)
                await new Promise(r => setTimeout(r, 450));

                const fingerprintAtStart = currentPiiFingerprint();
                const diag = computePiiDiag();
                const scanId = ++piiScanId;
                const fresh = computePiiCorpus(diag, scanId);
                updatePiiDiagnostics(diag);
                if (diag.failedDetectors.length) throw new Error('PII detector failure: ' + diag.failedDetectors.join(', '));
                fresh.push(...dividedPiiFindings(scanId));
                const priorById = new Map(pbgcPiiFindings.map(f => [f.id, f]));
                const { decisions: persistedById, notUsed } = await loadPersistedPiiReviewMap();

                // Preserve explicit review decisions across re-scans and page reloads (deterministic IDs make this safe)
                const merged = fresh.map(f => {
                    const prior = priorById.get(f.id);
                    const persisted = Object.hasOwn(persistedById, f.id) ? persistedById[f.id] : null;
                    const carry = (prior && prior.resolvedAt) ? prior : (persisted && persisted.resolvedAt ? persisted : null);
                    if (carry) {
                        return Object.assign({}, f, {
                            action: carry.action,
                            status: carry.status,
                            resolvedAt: carry.resolvedAt,
                            carriedOver: true
                        });
                    }
                    return f;
                });

                if (fingerprintAtStart !== currentPiiFingerprint()) throw new Error('Corpus changed during scan. Run scan again.');
                pbgcPiiFindings = merged;
                piiScanFingerprint = fingerprintAtStart;
                piiScanState = 'done';
                piiLastScanAt = Date.now();

                piiSet('piiCountBadge', pbgcPiiFindings.length);
                updatePiiDiagnostics(diag);
                renderPiiScanState();
                renderPiiStats();
                renderPiiFindingsTable(diag);
                updatePiiEnforcementUI();
                if (getPiiUnresolved().length > 0) {
                    setTimeout(() => piiFocusFirstUnresolvedFinding(), 120);
                }

                const crit = pbgcPiiFindings.filter(f => f.severity === 'critical' || f.severity === 'high').length;
                showToast('Scan complete — ' + pbgcPiiFindings.length + ' finding(s), ' + crit + ' critical/high' +
                    (notUsed ? '. ' + notUsed + ' saved decision(s) from an older version are not used. Review these findings again' : ''), 'shield-alert');
            } catch (e) {
                console.error('[PII] scan failed:', e);
                showToast('PII scan error: ' + (e && e.message ? e.message : e), 'alert-circle');
                piiScanState = 'scan_failed';
                piiScanFingerprint = null;
            } finally {
                piiScanLock = false;
                renderPiiScanState();
            }
        }

        function renderPiiScanState() {
            const runBtn = document.getElementById('piiRunScanBtn');
            const label = document.getElementById('piiRunScanBtnLabel');
            const dot = document.getElementById('piiScanStateDot');
            const status = document.getElementById('piiScanStatusText');
            if (!runBtn || !status) return;

            if (fileQueue.length === 0) {
                runBtn.disabled = true;
                dot.className = 'w-2 h-2 rounded-full bg-slate-600 shrink-0';
                status.textContent = 'No documents in the queue. Add files or restore your saved batch, then run a scan.';
                label.textContent = 'Run PBGC Scan';
                return;
            }
            if (piiScanState === 'scanning') {
                runBtn.disabled = true;
                label.textContent = 'Scanning corpus…';
                dot.className = 'w-2 h-2 rounded-full bg-indigo-400 animate-pulse shrink-0';
                status.textContent = 'Scanning ' + fileQueue.length + ' queued document(s) for SSN, EIN, bank data, pension identifiers, contact data, and credentials.';
                return;
            }
            runBtn.disabled = false;
            label.textContent = 'Run PBGC Scan';
            if (piiScanState === 'done' && piiLastScanAt) {
                dot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
                const crit = pbgcPiiFindings.filter(f => f.severity === 'critical' || f.severity === 'high').length;
                status.textContent = 'Last scan ' + new Date(piiLastScanAt).toLocaleTimeString() + ' · ' + pbgcPiiFindings.length + ' finding(s), ' + crit + ' critical/high across ' + fileQueue.length + ' document(s). Re-run anytime — your review decisions are preserved.';
            } else {
                dot.className = 'w-2 h-2 rounded-full bg-slate-600 shrink-0';
                status.textContent = 'No scan run yet for the queued corpus. Click "Run PBGC Scan" to detect PII under IM 05-09 & IM 10-03.';
            }
        }

        function renderPiiStats() {
            const scanned = piiScanState === 'done';
            const dash = '–';
            piiSet('piiStatTotal', scanned ? pbgcPiiFindings.length : dash);
            piiSet('piiStatCritical', scanned ? pbgcPiiFindings.filter(f => f.severity === 'critical' || f.severity === 'high').length : dash);
            piiSet('piiStatPending', scanned ? pbgcPiiFindings.filter(f => f.status === 'pending').length : dash);
            piiSet('piiStatResolved', scanned ? pbgcPiiFindings.filter(f => f.status === 'resolved').length : dash);
        }

        function piiSeverityRank(severity) {
            return severity === 'critical' ? 0 : severity === 'high' ? 1 : severity === 'medium' ? 2 : 3;
        }

        function piiFindingSort(a, b) {
            const aBlocking = (a.status !== 'resolved' && (a.severity === 'critical' || a.severity === 'high')) ? 0 : 1;
            const bBlocking = (b.status !== 'resolved' && (b.severity === 'critical' || b.severity === 'high')) ? 0 : 1;
            if (aBlocking !== bBlocking) return aBlocking - bBlocking;
            if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
            const sev = piiSeverityRank(a.severity) - piiSeverityRank(b.severity);
            if (sev !== 0) return sev;
            return a.file.localeCompare(b.file) || a.type.localeCompare(b.type);
        }

        function piiHighlightFindingRow(id, shouldScroll = true) {
            const row = document.getElementById('pii-row-' + id);
            if (!row) return;
            if (shouldScroll) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            row.classList.add('ring-2', 'ring-amber-400', 'ring-inset', 'bg-amber-500/5');
            setTimeout(() => row.classList.remove('ring-2', 'ring-amber-400', 'ring-inset', 'bg-amber-500/5'), 1800);
            const select = row.querySelector('select');
            if (select) select.focus();
        }

        function piiFocusFirstUnresolvedFinding() {
            const first = [...getPiiUnresolved()].sort(piiFindingSort)[0];
            if (first) piiHighlightFindingRow(first.id, true);
        }

        function renderPiiFindingsTable(diag) {
            const tbody = document.getElementById('pbgcPiiFindingsTableBody');
            const filterSel = document.getElementById('piiFilterStatus');
            const countEl = document.getElementById('piiFindingsCount');
            const bulkBtn = document.getElementById('piiBulkResolveBtn');
            if (!tbody) return;

            const unresolved = getPiiUnresolved();
            if (countEl) countEl.textContent = pbgcPiiFindings.length;
            if (bulkBtn) bulkBtn.classList.toggle('hidden', unresolved.length === 0);

            if (piiScanState !== 'done') {
                tbody.innerHTML = '<tr><td colspan="7" class="p-8 text-center text-slate-500 italic font-sans">Run a scan to detect PII across the corpus.</td></tr>';
                return;
            }
            if (pbgcPiiFindings.length === 0) {
                let msg = 'No PII findings detected across the corpus. Corpus is clear under PBGC IM 05-09 & IM 10-03.';
                if (diag && diag.docsWithText === 0) {
                    msg = 'No extracted text to scan. Run the OCR/processing queue first, then scan again.';
                }
                tbody.innerHTML = '<tr><td colspan="7" class="p-8 text-center text-slate-500 italic font-sans">' + msg + '</td></tr>';
                return;
            }

            const filter = filterSel ? filterSel.value : 'all';
            let rows = [...pbgcPiiFindings].sort(piiFindingSort);
            if (filter === 'unresolved') rows = rows.filter(f => f.status !== 'resolved' && (f.severity === 'critical' || f.severity === 'high'));
            else if (filter === 'pending') rows = rows.filter(f => f.status === 'pending');
            else if (filter === 'resolved') rows = rows.filter(f => f.status === 'resolved');

            let html = '';
            rows.forEach(f => {
                const isBlocking = f.status !== 'resolved' && (f.severity === 'critical' || f.severity === 'high');
                const sevClass = f.severity === 'critical' ? 'text-red-400 font-bold' : (f.severity === 'high' ? 'text-amber-400 font-semibold' : 'text-slate-400');
                const sevBadge = '<span class="' + sevClass + '">' + piiEsc(f.severity.toUpperCase()) + '</span>';
                const statusPill = f.status === 'resolved'
                    ? '<span class="inline-flex items-center gap-1 text-emerald-300"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Resolved</span>'
                    : '<span class="inline-flex items-center gap-1 text-sky-300"><span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span>Pending</span>';
                html += `
                    <tr id="pii-row-${piiEsc(f.id)}" data-pii-unresolved="${isBlocking ? 'true' : 'false'}" class="hover:bg-slate-900/50 transition-colors ${isBlocking ? 'border-l-2 border-amber-500/50' : ''}">
                        <td class="p-3 text-slate-300 truncate max-w-[140px]" title="${piiEsc(f.file)}">${piiEsc(f.file)}</td>
                        <td class="p-3 text-indigo-300 font-semibold">${piiEsc(f.type)}<span class="block text-slate-400 text-[10px]">${piiEsc(f.field || 'text')}</span></td>
                        <td class="p-3">${sevBadge}</td>
                        <td class="p-3 text-amber-200">${piiEsc(f.masked)}</td>
                        <td class="p-3">${statusPill}</td>
                        <td class="p-3">
                            <select data-pii-action aria-label="Action for ${piiEsc(f.type)} finding" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200">
                                <option value="redact" ${f.action === 'redact' ? 'selected' : ''}>Redact</option>
                                <option value="erase" ${f.action === 'erase' ? 'selected' : ''}>Erase</option>
                                <option value="retain" ${f.action === 'retain' ? 'selected' : ''}>Retain (reviewed)</option>
                                <option value="false_positive" ${f.action === 'false_positive' ? 'selected' : ''}>False Positive</option>
                                ${f.status === 'resolved' ? '<option value="pending">Set Back to Pending</option>' : ''}
                            </select>
                        </td>
                        <td class="p-3 text-slate-400 text-[10px] font-sans max-w-[190px]">${piiEsc(f.policy)}</td>
                    </tr>`;
            });
            if (rows.length === 0) {
                html = '<tr><td colspan="7" class="p-8 text-center text-slate-500 italic font-sans">No findings match the current filter.</td></tr>';
            }
            tbody.innerHTML = html;
            tbody.querySelectorAll('[data-pii-action]').forEach((select, index) => {
                select.addEventListener('change', () => updateFindingAction(rows[index].id, select.value));
            });
        }

        async function piiBulkResolve() {
            const unresolved = getPiiUnresolved();
            if (unresolved.length === 0) return;
            const now = Date.now();
            unresolved.forEach(f => {
                f.action = 'redact';
                f.status = 'resolved';
                f.resolvedAt = now;
            });
            await persistPiiReviewMap();
            renderPiiStats();
            renderPiiFindingsTable(null);
            updatePiiEnforcementUI();
            showToast('All critical/high findings resolved — Apply Redactions enabled', 'check-circle-2');
        }

        function refreshPiiBadge() {
            try {
                const badge = document.getElementById('piiCountBadge');
                if (!badge) return;
                badge.textContent = scanPbgcCorpus().findings.length;
            } catch (e) {
                console.error('PII badge refresh error:', e);
            }
        }

        function updatePiiDiagnostics(diag) {
            const box = document.getElementById('piiScanDiagnostics');
            if (!box) return;
            const msgEl = document.getElementById('piiDiagnosticMessage');
            const loadBtn = document.getElementById('piiLoadSavedBatchBtn');
            const errEl = document.getElementById('piiDetectorErrors');
            piiSet('piiDiagDocs', diag.docs);
            piiSet('piiDiagDocsText', diag.docsWithText);
            piiSet('piiDiagChars', diag.chars.toLocaleString());
            piiSet('piiDiagFailed', diag.failedDetectors.length);
            if (diag.failedDetectors.length > 0) {
                errEl.textContent = 'Detectors failed to load: ' + diag.failedDetectors.join(', ') + '. See browser console (F12) for details.';
                errEl.classList.remove('hidden');
            } else {
                errEl.classList.add('hidden');
            }
            if (diag.docs === 0) {
                msgEl.textContent = 'No documents in the queue. Add files via the drop zone, or click "Load Saved Batch" to restore your previous session.';
                loadBtn.classList.remove('hidden');
            } else if (diag.docsWithText === 0) {
                msgEl.textContent = diag.docs + ' document(s) in queue but none have extracted text yet. Run the processing/OCR queue first, then scan.';
                loadBtn.classList.add('hidden');
            } else {
                msgEl.textContent = diag.docsWithText + ' of ' + diag.docs + ' document(s) have extracted text — ' + diag.chars.toLocaleString() + ' characters ready to scan.';
                loadBtn.classList.add('hidden');
            }
            box.classList.remove('hidden');
        }

        async function loadPiiSavedBatch() {
            try {
                await loadBatchFromDB();
            } catch (e) {
                console.error('Failed to load saved batch from PII modal:', e);
            }
            pbgcPiiFindings = [];
            piiScanState = 'not_scanned';
            piiLastScanAt = null;
            piiExportOverride = null;
            refreshPiiBadge();
            const diag = computePiiDiag();
            updatePiiDiagnostics(diag);
            renderPiiScanState();
            renderPiiStats();
            renderPiiFindingsTable(diag);
            updatePiiEnforcementUI();
            showToast('Saved batch restored — run a scan to detect PII', 'database');
        }

        function getPiiUnresolved() {
            return pbgcPiiFindings.filter(f => f.status !== 'resolved' && (f.severity === 'critical' || f.severity === 'high'));
        }

        function piiExportBlocked() {
            // An item that is not read is absent from most exports. All items must be read first.
            if ((fileQueue || []).some(f => f.status === 'pending' || f.status === 'processing' || (f.status === 'error' && !f.review))) return true;
            // A page that can be incomplete needs the review of that page. The PII acknowledgment does not replace it.
            if ((fileQueue || []).some(f => f.review && !f.review.reviewedAt)) return true;
            if (!piiScanIsCurrent()) return true;
            const redactionPending = pbgcPiiFindings.some(f => (f.action === 'redact' || f.action === 'erase') && f.status === 'resolved');
            return redactionPending || (getPiiUnresolved().length > 0 && !piiExportOverride);
        }

        function redactReviewedText(source, findings, edits = []) {
            const text = String(source == null ? '' : source);
            const intervals = [];
            for (const f of findings || []) {
                if (f.status !== 'resolved' || !['redact', 'erase'].includes(f.action)) continue;
                const match = String(f.match || '');
                if (f.range) {
                    // One part of a value that a page break divides: redact this place only.
                    if (!match || text.slice(f.range.start, f.range.end) !== match) throw new Error('Redaction source is stale or absent');
                    intervals.push({ start: f.range.start, end: f.range.end, erase: f.action === 'erase', type: String(f.type || 'PII').replace(/[^a-z0-9_-]/ig, '') || 'PII' });
                    continue;
                }
                if (!match || !text.includes(match)) throw new Error('Redaction source is stale or absent');
                for (let at = text.indexOf(match); at !== -1; at = text.indexOf(match, at + 1)) {
                    intervals.push({ start: at, end: at + match.length, erase: f.action === 'erase',
                        type: String(f.type || 'PII').replace(/[^a-z0-9_-]/ig, '') || 'PII' });
                }
            }
            intervals.sort((a,b) => a.start - b.start || b.end - a.end || a.type.localeCompare(b.type));
            const union = [];
            for (const interval of intervals) {
                const last = union[union.length - 1];
                if (last && interval.start <= last.end) {
                    last.end = Math.max(last.end, interval.end);
                    last.erase = last.erase || interval.erase;
                } else {
                    union.push({...interval});
                }
            }
            let result = text;
            for (const interval of union.reverse()) {
                const replacement = interval.erase ? '[ERASED]' : '[REDACTED_' + interval.type + ']';
                result = result.slice(0, interval.start) + replacement + result.slice(interval.end);
                edits.unshift({ start: interval.start, oldEnd: interval.end, newEnd: interval.start + replacement.length });
            }
            return result;
        }

        // Memory is authoritative for scanned fields. Missing storage is allowed, but
        // a failed write aborts the whole transaction and leaves memory unchanged.
        async function commitPiiRedactions(changes) {
            let nativeDb;
            try {
                nativeDb = await openNativeDB();
            } catch (error) {
                console.warn('PII storage unavailable:', error);
                return {notUpdated: changes.length};
            }
            if (!nativeDb) return {notUpdated: changes.length};
            let notUpdated = 0;
            try {
                await new Promise((resolve, reject) => {
                    const tx = nativeDb.transaction([STORE_NAME, META_STORE], 'readwrite');
                    const store = tx.objectStore(STORE_NAME);
                    let failure = null;
                    const records = [];
                    let remaining = changes.length;
                    const abort = error => { failure = error; tx.abort(); };
                    tx.oncomplete = () => resolve();
                    tx.onabort = () => reject(failure || tx.error || new Error('Redaction transaction aborted'));
                    tx.onerror = () => { /* IndexedDB automatically aborts on unhandled request errors. */ };
                    for (const change of changes) {
                        const req = store.get(change.item.id);
                        req.onsuccess = () => {
                            try {
                                const record = req.result;
                                if (record) {
                                    // Replace all scanned fields from memory, including fields with no finding.
                                    records.push({...record, ...change.original, ...change.patch});
                                } else {
                                    notUpdated++;
                                }
                                if (--remaining === 0) {
                                    records.forEach(row => store.put(row));
                                    // No stored record: all items are in memory only. A full storage must not stop the redaction.
                                    if (records.length) tx.objectStore(META_STORE).put({}, 'piiReviewMap');
                                }
                            } catch (error) { abort(error); }
                        };
                    }
                });
                return {notUpdated};
            } finally {
                nativeDb.close();
            }
        }

        // PBGC IM 10-03 gate: critical/high PII must be resolved (or explicitly acknowledged) before plaintext corpus leaves the workspace.
        function piiExportGuard() {
            if (piiExportBlocked()) {
                const pages = (fileQueue || []).filter(f => f.review && !f.review.reviewedAt);
                const unread = (fileQueue || []).filter(f => f.status === 'pending' || f.status === 'processing' || (f.status === 'error' && !f.review));
                const reason = unread.length
                    ? unread.length + ' item(s) are not read yet. Select Process, or clear the queue: ' + unread[0].name + (unread.length > 1 ? ', …' : '')
                    : pages.length
                    ? pages.length + ' page(s) can be incomplete. Open and review: ' + pages[0].name + (pages.length > 1 ? ', …' : '')
                    : !piiScanIsCurrent()
                    ? 'Run a successful PII scan for the current corpus before export.'
                    : pbgcPiiFindings.some(f => (f.action === 'redact' || f.action === 'erase') && f.status === 'resolved')
                        ? 'Apply the selected redactions, then run the scan again.'
                        : getPiiUnresolved().length + ' critical/high PII finding(s) await review. Resolve them in the PBGC PII Detector or record an acknowledgment.';
                showToast('Export blocked — ' + reason, 'alert-circle');
                return false;
            }
            return true;
        }

        function updatePiiEnforcementUI() {
            const gate = document.getElementById('piiEnforcementGate');
            const gateFindings = document.getElementById('piiGateFindings');
            const applyBtn = document.getElementById('piiApplyRedactionsBtn');
            const unresolved = [...getPiiUnresolved()].sort(piiFindingSort);
            const blocked = piiExportBlocked();

            if (applyBtn) {
                applyBtn.disabled = unresolved.length > 0 && !piiExportOverride;
                applyBtn.title = unresolved.length > 0 && !piiExportOverride
                    ? 'Resolve ' + unresolved.length + ' critical/high finding(s) to enable redaction'
                    : 'Apply redactions to the stored corpus text';
                if (!piiConfirmingApply) {
                    applyBtn.textContent = unresolved.length > 0 && !piiExportOverride
                        ? 'Apply Redactions to Corpus — ' + unresolved.length + ' pending'
                        : 'Apply Redactions to Corpus';
                }
            }

            if (!gate) return;
            if (unresolved.length > 0) {
                gate.classList.remove('hidden');
                piiSet('piiGateMessage', unresolved.length + ' critical/high finding(s) await review — plaintext export and redaction are blocked.');
                if (gateFindings) {
                    gateFindings.replaceChildren(...unresolved.map(f => {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.className = 'px-2 py-1 rounded-md bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/35 text-amber-100 text-[10px] font-mono cursor-pointer';
                        button.textContent = f.type + ' · ' + f.masked;
                        button.addEventListener('click', () => piiHighlightFindingRow(f.id));
                        return button;
                    }));
                }
                const chk = document.getElementById('piiGateOverrideChk');
                const btn = document.getElementById('piiGateOverrideBtn');
                piiSet('piiGateOverrideCount', unresolved.length);
                if (btn && chk) btn.disabled = !chk.checked;
                const active = document.getElementById('piiGateOverrideActive');
                if (piiExportOverride && active) {
                    piiSet('piiGateOverrideAt', new Date(piiExportOverride.acknowledgedAt).toLocaleTimeString());
                    active.classList.remove('hidden');
                } else if (active) {
                    active.classList.add('hidden');
                }
            } else {
                gate.classList.add('hidden');
                if (gateFindings) gateFindings.replaceChildren();
            }
        }

        function piiAcknowledgeRisk() {
            const count = getPiiUnresolved().length;
            piiExportOverride = { acknowledgedAt: Date.now(), unresolvedCount: count };
            showToast('Override recorded — ' + count + ' unresolved finding(s) may now be exported. Decision logged in-session.', 'alert-triangle');
            updatePiiEnforcementUI();
        }

        async function updateFindingAction(id, action) {
            const f = pbgcPiiFindings.find(x => x.id === id);
            if (!f) return;
            const wasUnresolved = getPiiUnresolved().length;
            if (action === 'pending') {
                f.action = 'retain';
                f.status = 'pending';
                f.resolvedAt = null;
            } else {
                f.action = action;
                f.status = 'resolved';
                f.resolvedAt = Date.now();
            }
            await persistPiiReviewMap();
            renderPiiStats();
            renderPiiFindingsTable(null);
            updatePiiEnforcementUI();
            const nowUnresolved = getPiiUnresolved().length;
            if (action === 'pending') {
                showToast('Finding returned to Pending review', 'undo-2');
                piiFocusFirstUnresolvedFinding();
            } else if (wasUnresolved > 0 && nowUnresolved === 0) {
                showToast('All critical/high findings resolved — Apply Redactions enabled', 'check-circle-2');
            } else {
                showToast('Finding marked "' + action.replace(/_/g, ' ') + '" — ' + nowUnresolved + ' critical/high finding(s) still pending', 'shield-check');
            }
        }

        async function applyRedactionsToQueue() {
            if (piiApplyingRedactions) return;
            const unresolved = getPiiUnresolved();
            if (unresolved.length > 0 && !piiExportOverride) {
                showToast('Resolve ' + unresolved.length + ' critical/high finding(s) (or record an acknowledgment) before applying redactions', 'alert-circle');
                return;
            }

            const applyBtn = document.getElementById('piiApplyRedactionsBtn');
            const targets = pbgcPiiFindings.filter(f => f.status === 'resolved' && (f.action === 'redact' || f.action === 'erase'))
                .flatMap(f => f.parts ? f.parts.map(part => ({ ...part, action: f.action, status: f.status })) : [f]);
            const docs = new Set(targets.map(f => f.fileId));
            if (targets.length === 0) {
                showToast('No resolved findings marked for redaction or erasure', 'info');
                return;
            }

            // Two-step confirmation: destructive, irreversible edit to stored corpus text.
            if (!piiConfirmingApply) {
                const redact = targets.filter(f => f.action === 'redact').length;
                const erase = targets.filter(f => f.action === 'erase').length;
                piiConfirmingApply = { at: Date.now(), redact, erase, docs: docs.size };
                if (applyBtn) {
                    applyBtn.classList.add('bg-red-700', 'ring-2', 'ring-red-400', 'ring-offset-2', 'ring-offset-slate-950');
                    applyBtn.textContent = 'Confirm? Redact ' + redact + ' / Erase ' + erase + ' in ' + docs.size + ' doc(s)';
                    applyBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                if (piiConfirmTimer) clearTimeout(piiConfirmTimer);
                piiConfirmTimer = setTimeout(() => {
                    piiConfirmingApply = null;
                    piiResetApplyButton();
                }, 6000);
                return;
            }

            if (Date.now() - piiConfirmingApply.at > 6000) {
                piiConfirmingApply = null;
                piiResetApplyButton();
                showToast('Confirmation expired — click again to re-confirm', 'alert-circle');
                return;
            }
            piiConfirmingApply = null;
            if (piiConfirmTimer) clearTimeout(piiConfirmTimer);
            piiResetApplyButton();

            let redactedCount = 0;
            let notUpdated = 0;
            const changes = [];
            piiApplyingRedactions = true;
            try {
                if (!piiScanIsCurrent()) throw new Error('Redaction source is stale or absent. Run the scan again.');
                for (const id of docs) {
                    const item = fileQueue.find(row => row.id === id);
                    if (!item) throw new Error('Redaction source is stale or absent');
                    const itemFindings = targets.filter(f => f.fileId === id);
                    const original = {};
                    const patch = {lowConfidenceWords: []};
                    for (const field of ['text', 'name', 'path', 'sourceFilename', 'error', 'type']) {
                        // Snapshot all scanned fields, including those without findings, for the atomic write.
                        original[field] = String(item[field] == null ? '' : item[field]);
                        const selected = itemFindings.filter(f => (f.field || 'text') === field);
                        if (!selected.length) continue;
                        const edits = [];
                        patch[field] = redactReviewedText(original[field], selected, edits);
                        if (field === 'text') patch.layout = item.layout ? moveLayout(item.layout, edits, patch.text) : null;
                    }
                    if (itemFindings.some(f => !['text', 'name', 'path', 'sourceFilename', 'error', 'type'].includes(f.field || 'text')))
                        throw new Error('Redaction source is stale or absent');
                    changes.push({item, original, patch});
                }
                // Block export during the transaction, including any already-open ZIP confirmation.
                piiScanState = 'not_scanned';
                piiScanFingerprint = null;
                showLoadingSpinner('Applying PII redactions', 'Saving all selected changes...');
                const storageResult = await commitPiiRedactions(changes);
                notUpdated = storageResult?.notUpdated || 0;
                for (const change of changes) Object.assign(change.item, change.patch);
                currentPiiFingerprint.cache = null; // Release the unredacted field values.
                redactedCount = changes.length;
                if (typeof activeLowConfWords !== 'undefined') activeLowConfWords = [];
                if (typeof activeLowConfItemId !== 'undefined' && activeLowConfItemId && docs.has(activeLowConfItemId))
                    closeLowConfWizard();
            } catch (error) {
                piiScanState = 'scan_failed';
                piiScanFingerprint = null;
                piiExportOverride = null;
                console.error('PII redaction failed:', error);
                showToast('PII redaction failed: ' + (error.message || error), 'alert-circle');
                renderPiiScanState();
                updatePiiEnforcementUI();
                return;
            } finally {
                piiApplyingRedactions = false;
                hideLoadingSpinner();
            }

            if (activeInspectorId) {
                const activeItem = fileQueue.find(f => f.id === activeInspectorId);
                if (activeItem) {
                    document.getElementById('inspectorTextarea').value = activeItem.text;
                }
            }

            renderResultsGrid();
            updateQueueUI();
            updateTokenEstimate();
            pbgcPiiFindings = [];
            piiScanState = 'not_scanned';
            piiLastScanAt = null;
            piiExportOverride = null;
            if (redactedCount > 0) piiRedactionsApplied = true;
            const preview = document.getElementById('jsoncPreviewArea');
            if (preview) preview.value = '';
            refreshPiiBadge();
            renderPiiScanState();
            renderPiiStats();
            renderPiiFindingsTable(null);
            updatePiiEnforcementUI();
            toggleModal('pbgcPiiModal', false);
            showToast('Applied PBGC PII redactions across ' + redactedCount + ' document(s) — re-run the scan to confirm the corpus is clear' +
                (notUpdated ? '. Warning: the stored copy was not updated for ' + notUpdated + ' document(s). Changes are in memory only for those documents.' : ''), notUpdated ? 'alert-circle' : 'shield-check');
        }

        function piiResetApplyButton() {
            const applyBtn = document.getElementById('piiApplyRedactionsBtn');
            if (!applyBtn) return;
            applyBtn.classList.remove('bg-red-700', 'ring-2', 'ring-red-400', 'ring-offset-2', 'ring-offset-slate-950');
            updatePiiEnforcementUI();
        }

        function buildPiiComplianceReport() {
            const unresolved = getPiiUnresolved();
            return {
                generatedAt: new Date().toISOString(),
                scanState: piiScanState,
                lastScanAt: piiLastScanAt ? new Date(piiLastScanAt).toISOString() : null,
                documentsInQueue: fileQueue.length,
                findingsTotal: pbgcPiiFindings.length,
                unresolvedCriticalHigh: unresolved.length,
                overrideActive: !!piiExportOverride,
                overrideAcknowledgedAt: piiExportOverride ? new Date(piiExportOverride.acknowledgedAt).toISOString() : null,
                // Not the finding ID: it is a hash of the value, and a person could calculate a short value from it.
                findings: pbgcPiiFindings.map((f, i) => ({
                    id: 'finding-' + (i + 1),
                    documentReference: 'document-' + (fileQueue.findIndex(d => d.id === f.fileId) + 1),
                    type: f.type,
                    severity: f.severity,
                    masked: f.masked,
                    action: f.action,
                    status: f.status,
                    policy: f.policy,
                    resolvedAt: f.resolvedAt ? new Date(f.resolvedAt).toISOString() : null,
                    scannedAt: f.scannedAt ? new Date(f.scannedAt).toISOString() : null
                }))
            };
        }

        function downloadBlob(blob, fileName) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }

        function exportPiiComplianceReportJson() {
            if (!piiExportGuard()) return;
            const report = buildPiiComplianceReport();
            const stamp = getFormattedTimestamp();
            downloadBlob(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), `pii-review-report-${stamp}.json`);
            showToast('Downloaded PII review JSON report', 'download');
        }

        function exportPiiComplianceReportCsv() {
            if (!piiExportGuard()) return;
            const report = buildPiiComplianceReport();
            const rows = [
                ['id','documentReference','type','severity','masked','action','status','policy','resolvedAt','scannedAt']
            ];
            report.findings.forEach(f => {
                rows.push([f.id, f.documentReference, f.type, f.severity, f.masked, f.action, f.status, f.policy, f.resolvedAt || '', f.scannedAt || '']);
            });
            const csv = rows.map(row => row.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
            const stamp = getFormattedTimestamp();
            downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `pii-review-report-${stamp}.csv`);
            showToast('Downloaded PII review CSV report', 'download');
        }
