        // Document structure: pages -> blocks -> paragraphs -> lines.
        // A stored layout holds offsets into item.text, never text. The PII scan reads item.text only, so a
        // second copy could keep redacted values. All exported text is cut from the scanned text.
        //   { kind: 'ocr' | 'pdf_text', lines: [{ start, end, confidence, bbox, block, paragraph, edited, cells? }] }
        //   { kind: 'spreadsheet', sheets: [start of each "[Sheet: name]" line] }
        //   { kind: 'csv' }        other formats: null, and the structure comes from the text
        const LOW_CONFIDENCE = 75;

        // Smallest changed range between two texts: old [start, oldEnd) became new [start, newEnd).
        function textEdit(oldText, newText) {
            const limit = Math.min(oldText.length, newText.length);
            let start = 0;
            while (start < limit && oldText[start] === newText[start]) start++;
            let tail = 0;
            while (tail < limit - start && oldText[oldText.length - 1 - tail] === newText[newText.length - 1 - tail]) tail++;
            return { start, oldEnd: oldText.length - tail, newEnd: newText.length - tail };
        }

        // Find `part` at or after `from`. Only white space may be between them; otherwise -1.
        function nextInText(text, part, from) {
            let at = from;
            while (at < text.length && !text[at].trim()) at++;
            return text.startsWith(part, at) ? at : -1;
        }

        // Divide a line into cells at gaps wider than 1.5 line heights. words: [{ start, end, x0, x1 }]
        function lineCells(line) {
            const cells = [];
            let last = null;
            for (const word of line.words) {
                if (last && word.x0 < last.x0) return [];
                if (last && word.x0 - last.x1 <= 1.5 * line.height) {
                    last.end = word.end;
                    last.x1 = word.x1;
                } else {
                    last = { ...word };
                    cells.push(last);
                }
            }
            return cells;
        }

        // A table is certain only if all of these are true. Otherwise the lines stay as they are.
        // 1. Three or more successive lines have the same number (two or more) of cells.
        // 2. A clear vertical gap separates all columns, and each column has one aligned edge or center.
        // 3. One column has a digit in 80 % of the rows after the first row. This rejects multi-column prose.
        function markTables(lines) {
            const rows = lines.map(lineCells);
            const aligned = (run, height) => run[0].every((_, k) => {
                const column = run.map(cells => cells[k]);
                const spread = f => Math.max(...column.map(f)) - Math.min(...column.map(f));
                const clear = k === 0 || Math.min(...column.map(c => c.x0)) - Math.max(...run.map(cells => cells[k - 1].x1)) >= height;
                return clear && Math.min(spread(c => c.x0), spread(c => c.x1), spread(c => (c.x0 + c.x1) / 2)) <= height;
            });
            const numeric = (run, from) => run[0].some((_, k) => {
                const body = run.slice(1).map((cells, i) => /\d/.test(from(cells[k], i + 1)));
                return body.filter(Boolean).length >= 0.8 * body.length;
            });
            let table = 0;
            for (let i = 0; i < rows.length;) {
                let end = i + 1;
                if (rows[i].length >= 2) {
                    while (end < rows.length && rows[end].length === rows[i].length && lines[end].block === lines[i].block &&
                        aligned(rows.slice(i, end + 1), Math.min(...lines.slice(i, end + 1).map(l => l.height)))) end++;
                }
                if (end - i >= 3 && numeric(rows.slice(i, end), (cell, k) => lines[i + k].text.slice(cell.start - lines[i + k].start, cell.end - lines[i + k].start))) {
                    table++;
                    for (let k = i; k < end; k++) {
                        lines[k].cells = rows[k].map(c => [c.start, c.end]);
                        lines[k].table = table;
                    }
                    i = end;
                } else {
                    i++;
                }
            }
        }

        // Keep the stored fields only. Number the blocks and paragraphs; a table is a block of its own.
        function finishLines(kind, lines) {
            markTables(lines);
            let block = -1, paragraph = 0, previous = null;
            return {
                kind,
                lines: lines.map(line => {
                    if (!previous || previous.block !== line.block || previous.table !== line.table) {
                        block++;
                        paragraph = 0;
                    } else if (!line.table && previous.paragraph !== line.paragraph) {
                        paragraph++;
                    }
                    previous = line;
                    const { start, end, confidence, bbox, cells } = line;
                    return { start, end, confidence, bbox, block, paragraph, edited: false, ...(cells ? { cells } : {}) };
                })
            };
        }

        // Tesseract.js 5.1.1 result: blocks[].paragraphs[].lines[].words[], in text order.
        function layoutFromOcr(blocks, text) {
            const lines = [];
            let cursor = 0, paragraphs = 0, previous = '';
            for (const [block, b] of (blocks || []).entries()) {
                for (const p of b.paragraphs) {
                    let first = true;
                    for (const l of p.lines) {
                        const raw = l.text.trim();
                        if (!raw) continue;
                        const start = nextInText(text, raw, cursor);
                        if (start === -1) return null;
                        // Tesseract often starts a paragraph at each line. A divided word proves that it continues.
                        if (first && !(/\p{L}[-\u00ad]$/u.test(previous) && /^\p{Ll}/u.test(raw))) paragraphs++;
                        first = false;
                        previous = raw;
                        cursor = start + raw.length;
                        const words = [];
                        let at = start;
                        for (const w of l.words) {
                            const word = w.text.trim();
                            const found = word ? nextInText(text, word, at) : -1;
                            if (found === -1) continue;
                            at = found + word.length;
                            words.push({ start: found, end: at, x0: w.bbox.x0, x1: w.bbox.x1 });
                        }
                        const { x0, y0, x1, y1 } = l.bbox;
                        lines.push({ start, end: cursor, text: raw, confidence: Math.round(l.confidence * 10) / 10, bbox: { x0, y0, x1, y1 },
                            block, paragraph: paragraphs, height: Math.max(1, y1 - y0), words });
                    }
                }
            }
            return text.slice(cursor).trim() ? null : finishLines('ocr', lines);
        }

        // PDF text items, in the order of the extracted text. Coordinates become pixels of the rendered page.
        function layoutFromPdfItems(items, viewport, text) {
            const lines = [];
            let cursor = 0;
            for (const item of items) {
                const raw = item.str.replace(/\s+/g, ' ').trim();
                const start = nextInText(text, raw, cursor);
                if (start === -1) return null;
                cursor = start + raw.length;
                const [, , , , x, y] = item.transform;
                const [ax, ay] = viewport.convertToViewportPoint(x, y);
                const [bx, by] = viewport.convertToViewportPoint(x + item.width, y + item.height);
                const box = { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
                const height = Math.max(1, box.y1 - box.y0);
                const line = lines[lines.length - 1];
                const word = { start, end: cursor, x0: box.x0, x1: box.x1 };
                if (line && Math.abs(line.bbox.y1 - box.y1) <= 0.5 * Math.min(line.height, height) && box.x0 >= line.bbox.x0) {
                    line.end = cursor;
                    line.height = Math.max(line.height, height);
                    line.words.push(word);
                    for (const k of ['x0', 'y0']) line.bbox[k] = Math.min(line.bbox[k], box[k]);
                    for (const k of ['x1', 'y1']) line.bbox[k] = Math.max(line.bbox[k], box[k]);
                } else {
                    lines.push({ start, end: cursor, confidence: null, bbox: box, height, words: [word] });
                }
            }
            if (text.slice(cursor).trim()) return null;
            // A new paragraph starts after a gap of more than 1.8 line heights, or when the text moves up.
            let paragraph = 0;
            lines.forEach((line, i) => {
                const step = i ? line.bbox.y1 - lines[i - 1].bbox.y1 : 0;
                if (i && (step < 0 || step > 1.8 * Math.max(line.height, lines[i - 1].height))) paragraph++;
                line.paragraph = paragraph;
                line.block = 0;
                line.text = text.slice(line.start, line.end);
            });
            const layout = finishLines('pdf_text', lines);
            // Non-OCR text: each paragraph is a block.
            let block = -1, last = null;
            for (const line of layout.lines) {
                const key = `${line.block}/${line.paragraph}`;
                if (key !== last) block++;
                last = key;
                line.block = block;
                line.paragraph = 0;
            }
            for (const { bbox } of layout.lines) for (const k of Object.keys(bbox)) bbox[k] = Math.round(bbox[k]);
            return layout;
        }

        // Move the layout after text edits. edits: [{ start, oldEnd, newEnd }], sorted; start and oldEnd are old
        // positions, and newEnd - start is the length of the new part. A touched line loses its confidence.
        function moveLayout(layout, edits, text) {
            if (!layout || !layout.lines && !layout.sheets) return layout || null;
            // after: an insertion at the position itself goes before it.
            const move = (at, isEnd, after = false) => {
                let shift = 0;
                for (const e of edits) {
                    const insert = e.start === e.oldEnd;
                    if (after && insert ? e.start > at : isEnd ? e.start > at || e.start === at && !insert : e.start >= at) break;
                    if (e.oldEnd > at) return e.newEnd + shift;
                    shift += e.newEnd - e.oldEnd;
                }
                return at + shift;
            };
            if (layout.sheets) {
                // If a sheet title is lost, the data of that sheet would get the name of another sheet. Use no structure then.
                const sheets = layout.sheets.map(at => move(at, false, true));
                const found = at => text.startsWith('[Sheet: ', at) && (!at || text[at - 1] === '\n');
                return sheets.every((at, i) => found(at) && (!i || at > sheets[i - 1])) ? { ...layout, sheets } : null;
            }
            const touched = (s, e) => edits.some(x => x.start === x.oldEnd ? x.start >= s && x.start <= e : x.start < e && x.oldEnd > s);
            const lines = [];
            let cursor = 0;
            // Add text[from, to) as edited lines, without the outer white space of each line.
            const add = (from, to, base, cells) => {
                for (const part of text.slice(from, to).matchAll(/[^\r\n]+/g)) {
                    const raw = part[0].trim();
                    if (!raw) continue;
                    const start = from + part.index + part[0].indexOf(raw);
                    const end = start + raw.length;
                    // Keep the cells only if they still cover the line and white space separates them.
                    const whole = cells && cells[0][0] === start && cells[cells.length - 1][1] === end &&
                        cells.every(([a], i) => !i || a > cells[i - 1][1] && !text.slice(cells[i - 1][1], a).trim());
                    lines.push({ start, end, confidence: null, bbox: base ? base.bbox : null, block: base ? base.block : 0,
                        paragraph: base ? base.paragraph : 0, edited: true, ...(whole ? { cells } : {}) });
                }
            };
            for (const line of layout.lines) {
                const start = Math.max(cursor, move(line.start, false));
                const end = Math.max(start, move(line.end, true));
                add(cursor, start, lines[lines.length - 1] || line);
                const cells = line.cells && line.cells.map(([a, b]) => { const s = move(a, false); return [s, Math.max(s, move(b, true))]; });
                if (line.edited || touched(line.start, line.end)) add(start, end, line, cells);
                else lines.push({ ...line, start, end, ...(cells ? { cells } : {}) });
                cursor = end;
            }
            add(cursor, text.length, lines[lines.length - 1]);
            // Join lines that no white space separates. If not, a line could show a part of a longer token, and the
            // PII scan of the text does not see that part as a value.
            const joined = [];
            for (const line of lines) {
                const last = joined[joined.length - 1];
                if (!last || last.end !== line.start) {
                    joined.push(line);
                    continue;
                }
                const { cells, ...rest } = last;
                const [a, b] = [last.bbox, line.bbox];
                joined[joined.length - 1] = { ...rest, end: line.end, confidence: null, edited: true,
                    bbox: a && b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a || b };
            }
            return { ...layout, lines: joined };
        }

        // Move the layout after an edit in a text box. A text box changes CRLF to LF; do this as separate small edits.
        function editLayout(layout, oldText, newText) {
            if (oldText.includes('\r') && !newText.includes('\r')) {
                const unix = oldText.replace(/\r\n?/g, '\n');
                const edits = [...oldText.matchAll(/\r\n?/g)].map(m => ({ start: m.index, oldEnd: m.index + m[0].length, newEnd: m.index + 1 }));
                layout = moveLayout(layout, edits, unix);
                oldText = unix;
            }
            return moveLayout(layout, [textEdit(oldText, newText)], newText);
        }

        // Parse delimited text. Each record: { start, end, cells }. Return null if a quote is not correct.
        function parseDelimited(text, delimiter) {
            const records = [];
            let at = 0;
            while (at < text.length) {
                const record = { start: at, end: at, cells: [] };
                for (;;) {
                    let cell = '';
                    if (text[at] === '"') {
                        for (at++; ; at += 2) {
                            const quote = text.indexOf('"', at);
                            if (quote === -1) return null;
                            cell += text.slice(at, quote);
                            at = quote;
                            if (text[at + 1] !== '"') break;
                            cell += '"';
                        }
                        at++;
                        if (at < text.length && text[at] !== delimiter && !/[\r\n]/.test(text[at])) return null;
                    } else {
                        const from = at;
                        while (at < text.length && text[at] !== delimiter && text[at] !== '\n' && text[at] !== '\r') at++;
                        cell = text.slice(from, at);
                    }
                    record.cells.push(cell);
                    if (text[at] !== delimiter) break;
                    at++;
                }
                record.end = at;
                if (text[at] === '\r') at++;
                if (text[at] === '\n') at++;
                if (record.end > record.start) records.push(record);
            }
            return records;
        }

        // Rows are certain if exactly one delimiter gives the same number (two or more) of cells in all rows.
        function certainRecords(text, delimiters) {
            const found = delimiters.map(d => parseDelimited(text, d)).filter(r => r && r.length && r[0].cells.length >= 2 &&
                r.every(x => x.cells.length === r[0].cells.length));
            return found.length === 1 ? found[0] : null;
        }

        function textLines(text, from, to) {
            return [...text.slice(from, to).matchAll(/[^\r\n]+/g)].filter(m => m[0].trim())
                .map(m => ({ start: from + m.index, end: from + m.index + m[0].length, confidence: null, bbox: null, edited: null }));
        }

        function delimitedBlock(text, from, to, delimiters, type, name) {
            const records = certainRecords(text.slice(from, to), delimiters);
            const lines = records ? records.map(r => ({ start: from + r.start, end: from + r.end, confidence: null, bbox: null, edited: null })) : textLines(text, from, to);
            return { type: records || type === 'sheet' ? type : 'text', name, paragraphs: lines.length ? [lines] : [], rows: records ? records.map(r => r.cells) : null };
        }

        // Blocks of one page, as offsets. Use the stored layout only if it covers the full text.
        function layoutBlocks(text, layout) {
            const lines = layout && layout.lines;
            if (lines) {
                let cursor = 0;
                const valid = lines.every(l => {
                    const ok = l.start >= cursor && l.end > l.start && l.end <= text.length && !text.slice(cursor, l.start).trim();
                    cursor = l.end;
                    return ok;
                }) && !text.slice(cursor).trim();
                if (valid) {
                    const blocks = [];
                    let last = null;
                    for (const line of lines) {
                        if (!last || last.block !== line.block) blocks.push({ type: 'text', name: null, paragraphs: [], rows: null });
                        const block = blocks[blocks.length - 1];
                        if (!block.paragraphs.length || last.paragraph !== line.paragraph) block.paragraphs.push([]);
                        block.paragraphs[block.paragraphs.length - 1].push(line);
                        last = line;
                    }
                    for (const block of blocks) {
                        const all = block.paragraphs.flat();
                        if (all[0].cells && all.every(l => l.cells && l.cells.length === all[0].cells.length)) {
                            block.type = 'table';
                            block.rows = all.map(l => l.cells.map(([a, b]) => text.slice(a, b)));
                        }
                    }
                    return { source: layout.kind, blocks };
                }
            }
            if (layout && layout.sheets) {
                const starts = layout.sheets.filter((at, i, all) => text.startsWith('[Sheet: ', at) && (!i || at > all[i - 1]));
                const blocks = [];
                const title = textLines(text, 0, starts.length ? starts[0] : text.length);
                if (title.length) blocks.push({ type: 'text', name: null, paragraphs: [title], rows: null });
                starts.forEach((at, i) => {
                    const end = i + 1 < starts.length ? starts[i + 1] : text.length;
                    const [head] = textLines(text, at, end);
                    const name = text.slice(head.start, head.end).match(/^\[Sheet: (.*)\]$/);
                    const body = text.slice(head.end, end).match(/^\r?\n?/)[0].length + head.end;
                    const block = delimitedBlock(text, body, end, [','], 'sheet', name ? name[1] : null);
                    block.paragraphs.unshift([head]);
                    blocks.push(block);
                });
                return { source: 'spreadsheet', blocks };
            }
            if (layout && layout.kind === 'csv' && text.trim()) return { source: 'csv', blocks: [delimitedBlock(text, 0, text.length, [',', ';', '\t'], 'table', null)] };
            // One block for each paragraph. An empty line separates paragraphs.
            const blocks = [];
            let end = -1;
            for (const line of textLines(text, 0, text.length)) {
                const gap = end === -1 ? null : text.slice(end, line.start).match(/\r\n|\r|\n/g);
                if (!gap || gap.length > 1) blocks.push({ type: 'text', name: null, paragraphs: [[]], rows: null });
                blocks[blocks.length - 1].paragraphs[0].push(line);
                end = line.end;
            }
            return { source: 'text', blocks };
        }

        // Join a word that a hyphen divides at a line end, and make white space uniform. Digits are never joined.
        function cleanLines(lines, keepLines) {
            const tidy = s => s.replace(/\s+/g, ' ').trim();
            if (keepLines) return lines.map(tidy).join('\n');
            return tidy(lines.join('\n').replace(/(\p{L})[-\u00ad][ \t]*\n\s*(?=\p{Ll})/gu, '$1'));
        }

        // PII matches in a text: [{ value, start, end }]
        function piiMatches(text) {
            return pbgcPatterns.flatMap(det => [...text.matchAll(new RegExp(det.pattern, det.flags))]
                .map(m => ({ value: m[0], start: m.index, end: m.index + m[0].length })));
        }

        // Places where a PII value can be divided between two pages of a PDF. The scan reads each page separately.
        function piiAcrossPages() {
            const places = [];
            for (const all of documentGroups()) {
                const pages = all.filter(f => f.status === 'completed' && (f.text || '').trim());
                for (let i = 1; i < pages.length; i++) {
                    const before = pages[i - 1].text.trim().slice(-200);
                    const after = pages[i].text.trim().slice(0, 200);
                    const divided = ['\n\n', ' '].some(gap => piiMatches(before + gap + after)
                        .some(m => m.start < before.length && m.end > before.length + gap.length));
                    if (divided) places.push(`${pages[i].sourceFilename}, pages ${pages[i - 1].pageNumber} and ${pages[i].pageNumber}`);
                }
            }
            return places;
        }

        // Export form of one page. Cleaned text can show PII that the scan of the raw text did not see, for
        // example an e-mail address that a line end divided. Such a paragraph gets no cleaned text. A value with
        // other white space is also new: the user can redact one form of a value and keep the other form.
        function exportPage(item) {
            const text = item.text || '';
            const { source, blocks } = layoutBlocks(text, item.layout);
            const cleaned = [];
            const result = {
                pageNumber: item.pageNumber || null,
                itemId: String(item.id),
                structureSource: source,
                blocks: blocks.map(block => ({
                    type: block.type,
                    name: block.name,
                    paragraphs: block.paragraphs.map(lines => {
                        const paragraph = {
                            cleanedText: cleanLines(lines.map(l => text.slice(l.start, l.end)), block.type !== 'text'),
                            cleanedTextOmitted: null,
                            lines: lines.map(l => ({
                                rawText: text.slice(l.start, l.end),
                                confidence: l.confidence,
                                lowConfidence: l.confidence === null ? null : l.confidence < LOW_CONFIDENCE,
                                edited: l.edited,
                                bbox: l.bbox
                            }))
                        };
                        cleaned.push(paragraph);
                        return paragraph;
                    }),
                    rows: block.rows ? block.rows.map(cells => ({ cells })) : null,
                    rowsOmitted: null
                }))
            };
            let known = null;
            const isNew = value => piiMatches(value).some(m => {
                known = known || piiMatches(text).map(k => k.value);
                return !known.some(k => k.includes(m.value));
            });
            for (const block of result.blocks) {
                if (block.rows && isNew(block.rows.map(r => r.cells.join('\n\u0000\n')).join('\n\u0000\n'))) {
                    block.rows = null;
                    block.rowsOmitted = 'pii_check';
                    if (block.type === 'table') block.type = 'text';
                }
            }
            const changed = cleaned.filter(p => p.cleanedText !== p.lines.map(l => l.rawText).join('\n'));
            if (changed.length && isNew(changed.map(p => p.cleanedText).join('\n\u0000\n'))) {
                for (const p of changed) {
                    if (isNew(p.cleanedText)) {
                        p.cleanedText = null;
                        p.cleanedTextOmitted = 'pii_check';
                    }
                }
            }
            return result;
        }

        // No PII pattern can match across this text. Without it, joined pages could show a value that no scan saw.
        const PAGE_BREAK = '\n\n[page break]\n\n';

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

        function buildExportDocuments() {
            const documents = [];
            for (const all of documentGroups()) {
                const items = all.filter(f => f.status === 'completed');
                if (!items.length) continue;
                const first = items[0];
                const isPdf = Boolean(first.pageNumber);
                const pageCount = isPdf ? Math.max(first.sourcePageCount || 0, ...all.map(f => f.pageNumber)) : 1;
                const done = new Set(items.map(f => f.pageNumber));
                const methods = new Set(items.map(f => f.extractionMethod || null));
                const extractedText = items.map(f => f.text || '').join(PAGE_BREAK);
                documents.push({
                    schemaVersion: '1.0.0',
                    id: String(isPdf && first.sourceId || first.id || ''),
                    name: String(isPdf && first.sourceFilename || first.name || ''),
                    path: String(first.path || first.name || ''),
                    sourceFilename: String(first.sourceFilename || first.name || ''),
                    pageNumber: items.length === 1 ? first.pageNumber || null : null,
                    extractionMethod: methods.size === 1 ? [...methods][0] : 'mixed',
                    mimeType: String(first.type || ''),
                    sizeBytes: Number(first.size) || 0,
                    wordCount: items.reduce((n, f) => n + (f.text || '').split(/\s+/).filter(Boolean).length, 0),
                    lowConfidenceWordsCount: items.reduce((n, f) => n + (f.lowConfidenceWords || []).length, 0),
                    lowConfidenceThreshold: LOW_CONFIDENCE,
                    extractedText,
                    sourcePageCount: pageCount,
                    pagesNotExported: isPdf ? Array.from({ length: pageCount }, (_, i) => i + 1).filter(n => !done.has(n)) : [],
                    pages: items.map(exportPage)
                });
            }
            return documents;
        }
