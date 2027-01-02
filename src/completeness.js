        // Completeness of a page. Text length does not show that a page is complete: a searchable header can be on top
        // of a scanned body. Thus the visible content outside the known text boxes decides, and OCR reads the rest.
        // If completeness is not certain, item.review = { reasons, reviewedAt } blocks the export until the user
        // reviews that page.
        const REVIEW_REASONS = {
            ocr_failed: 'Text recognition failed. The text of this page can be incomplete.',
            no_text_found: 'This page has visible content, but no text was found.',
            content_not_read: 'A part of this page has visible content that was not read. It can be text, handwriting or a picture.',
            low_confidence: 'The recognized text of this page is not reliable.',
            text_layer_differs: 'The text in the PDF does not agree with the visible text.',
            older_version: 'An older version of the app read this page and did not check that the text is complete.'
        };
        // OCR words below this confidence do not prove that the content at their position was read.
        const UNREADABLE = 30;

        // Visible text-like content outside the boxes [[x0, y0, x1, y1]]: areas with many vertical strokes.
        // Lines, borders, dots and plain areas have few strokes. Returns [{ x0, y0, x1, y1, tiles }] in pixels.
        function visibleContent({ data, width, height }, boxes) {
            const TILE = 16;
            const known = new Uint8Array(width * height);
            for (const [x0, y0, x1, y1] of boxes) {
                const from = Math.max(0, Math.floor(x0)), to = Math.min(width, Math.ceil(x1));
                for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, Math.ceil(y1)) && from < to; y++) known.fill(1, y * width + from, y * width + to);
            }
            const columns = Math.ceil(width / TILE), rows = Math.ceil(height / TILE);
            const strokeColumns = new Uint16Array(columns * rows), strokeRows = new Uint16Array(columns * rows);
            const light = at => data[at] * 3 + data[at + 1] * 6 + data[at + 2];
            for (let y = 0; y < height; y++) {
                for (let x = 0; x + 2 < width; x++) {
                    const at = y * width + x;
                    if (known[at] || known[at + 2] || Math.abs(light(at * 4) - light(at * 4 + 8)) < 400) continue;
                    const tile = (y >> 4) * columns + (x >> 4);
                    strokeColumns[tile] |= 1 << (x & 15);
                    strokeRows[tile] |= 1 << (y & 15);
                }
            }
            // One vertical line gives 4 stroke columns.
            const bits = n => { let count = 0; for (; n; n &= n - 1) count++; return count; };
            const text = Uint8Array.from(strokeColumns, (c, i) => bits(c) >= 6 && bits(strokeRows[i]) >= 5 ? 1 : 0);
            const areas = [];
            for (let i = 0; i < text.length; i++) {
                if (!text[i]) continue;
                const open = [i];
                text[i] = 0;
                const area = { x0: columns, y0: rows, x1: 0, y1: 0, tiles: 0 };
                while (open.length) {
                    const at = open.pop(), x = at % columns, y = (at - x) / columns;
                    area.tiles++;
                    area.x0 = Math.min(area.x0, x); area.x1 = Math.max(area.x1, x + 1);
                    area.y0 = Math.min(area.y0, y); area.y1 = Math.max(area.y1, y + 1);
                    for (let ny = Math.max(0, y - 1); ny <= Math.min(rows - 1, y + 1); ny++) {
                        for (let nx = Math.max(0, x - 2); nx <= Math.min(columns - 1, x + 2); nx++) {
                            if (text[ny * columns + nx]) {
                                text[ny * columns + nx] = 0;
                                open.push(ny * columns + nx);
                            }
                        }
                    }
                }
                // One tile alone is a speck or a small mark.
                if (area.tiles > 1) areas.push({ x0: area.x0 * TILE, y0: area.y0 * TILE, x1: area.x1 * TILE, y1: area.y1 * TILE, tiles: area.tiles });
            }
            return areas;
        }

        // True if the remaining areas look like a text line, or cover 2 % of the page. A small logo does not.
        function contentNotRead(areas, { width, height }) {
            return areas.some(a => a.x1 - a.x0 >= 80 && a.x1 - a.x0 >= 3 * (a.y1 - a.y0)) ||
                areas.reduce((n, a) => n + a.tiles * 256, 0) >= 0.02 * width * height;
        }

        // Boxes of the PDF text items in pixels, with their positions in the text: [x0, y0, x1, y1, start, end].
        function pdfTextBoxes(items, viewport, text) {
            const boxes = [];
            let cursor = 0;
            for (const { str, transform: [a, b, c, d, x, y], width, height } of items) {
                const raw = str.replace(/\s+/g, ' ').trim();
                const start = nextInText(text, raw, cursor);
                if (start === -1) return null;
                cursor = start + raw.length;
                const along = Math.hypot(a, b) || 1, up = Math.hypot(c, d) || 1, size = height || up;
                const corners = [[0, -0.3], [width, -0.3], [0, 1.1], [width, 1.1]].map(([w, h]) =>
                    viewport.convertToViewportPoint(x + w * a / along + h * size * c / up, y + w * b / along + h * size * d / up));
                const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
                boxes.push([Math.min(...xs) - 3, Math.min(...ys), Math.max(...xs) + 3, Math.max(...ys), start, cursor].map(Math.round));
            }
            return boxes;
        }

        // True if the text layer can differ from the visible text: invisible text, or a large image on the page.
        function textLayerNeedsCheck({ fnArray, argsArray }, OPS, pageArea) {
            const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
                [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
            const images = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
            const groups = new Set([OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintImageMaskXObjectGroup, OPS.paintInlineImageXObjectGroup]);
            let matrix = [1, 0, 0, 1, 0, 0];
            const stack = [];
            for (let i = 0; i < fnArray.length; i++) {
                const op = fnArray[i], args = argsArray[i];
                if (op === OPS.save) stack.push(matrix);
                else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) matrix = stack.pop() || matrix;
                else if (op === OPS.transform) matrix = multiply(matrix, args);
                else if (op === OPS.paintFormXObjectBegin) {
                    stack.push(matrix);
                    if (args[0]) matrix = multiply(matrix, args[0]);
                }
                else if (op === OPS.setTextRenderingMode && args[0] === 3 || groups.has(op)) return true;
                else if (images.has(op) && Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) >= 0.25 * pageArea) return true;
            }
            return false;
        }

        const ocrWords = blocks => (blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).filter(w => w.text && w.text.trim());

        function onBox(box, boxes) {
            const area = (box.x1 - box.x0) * (box.y1 - box.y0);
            return boxes.some(([x0, y0, x1, y1]) =>
                Math.max(0, Math.min(box.x1, x1) - Math.max(box.x0, x0)) * Math.max(0, Math.min(box.y1, y1) - Math.max(box.y0, y0)) >= 0.5 * area);
        }

        // Compare the text layer with the OCR words at the same positions. With few words, no decision is possible.
        function textLayerAgrees(text, boxes, words) {
            const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
            const layer = plain(text);
            const visible = words.filter(w => w.confidence >= 60 && onBox(w.bbox, boxes)).map(w => plain(w.text)).filter(w => w.length >= 3);
            const expected = text.split(/\s+/).filter(w => plain(w).length >= 3).length;
            if (expected >= 8 && visible.length < 0.3 * expected) return false;
            return visible.length < 3 || visible.filter(w => layer.includes(w)).length >= 0.6 * visible.length;
        }

        // Add the OCR words that are not on native text. The native text and its order stay. OCR text in the same row
        // joins that row; other OCR lines go before the native line that is below them.
        function mergeOcr(text, layout, boxes, blocks) {
            const lines = layout && layout.lines;
            const exact = lines && lines.every(l => !l.edited);
            const native = (lines || [{ start: 0, end: text.length, bbox: null, block: 0, paragraph: 0 }]).map(l => {
                const inside = exact ? boxes.filter(([, , , , start, end]) => start >= l.start && end <= l.end) : [];
                const whole = inside.length && inside[0][4] === l.start && inside[inside.length - 1][5] === l.end;
                const box = l.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
                return {
                    native: true, bbox: l.bbox, key: `n${l.block}/${l.paragraph}`, before: [],
                    parts: whole ? inside.map(([x0, , x1, , start, end]) => ({ text: text.slice(start, end), x0: x0 + 3, x1: x1 - 3 })) :
                        [{ text: text.slice(l.start, l.end), x0: box.x0, x1: box.x1 }]
                };
            }).filter(l => l.parts.some(p => p.text.trim()));
            const last = [];
            let added = 0;
            // A native box ends at the baseline. Add the space below it.
            const inRow = (l, box) => l.bbox &&
                Math.min(l.bbox.y1 + 0.3 * (l.bbox.y1 - l.bbox.y0), box.y1) - Math.max(l.bbox.y0, box.y0) >= 0.5 * Math.min(box.y1 - box.y0, l.bbox.y1 - l.bbox.y0) &&
                l.parts.some(part => Math.max(part.x0 - box.x1, box.x0 - part.x1) <= 3 * (box.y1 - box.y0));
            // An invisible text layer can be narrower than the scan. An OCR word beside a native row is a duplicate if
            // that row has the same word and OCR did not see it on the native text.
            for (const l of native) l.unseen = l.parts.flatMap(p => p.text.split(/\s+/));
            const take = (l, word) => {
                const at = l ? l.unseen.indexOf(word.text.trim()) : -1;
                if (at !== -1) l.unseen.splice(at, 1);
                return at !== -1;
            };
            const rowOf = word => native.find(l => inRow(l, word.bbox));
            const all = ocrWords(blocks);
            const known = new Set(all.filter(w => onBox(w.bbox, boxes)));
            for (const word of known) take(rowOf(word), word);
            for (const word of all) if (!known.has(word) && take(rowOf(word), word)) known.add(word);
            (blocks || []).forEach((block, b) => block.paragraphs.forEach((paragraph, p) => paragraph.lines.forEach(line => {
                // Native words divide an OCR line into runs.
                const runs = [[]];
                for (const word of line.words.filter(w => w.text && w.text.trim())) {
                    if (known.has(word)) runs.push([]);
                    else if (word.confidence >= UNREADABLE) runs[runs.length - 1].push(word);
                }
                for (const run of runs.filter(r => r.length)) {
                    added += run.length;
                    const edge = (k, f) => f(...run.map(w => w.bbox[k]));
                    const box = { x0: edge('x0', Math.min), y0: edge('y0', Math.min), x1: edge('x1', Math.max), y1: edge('y1', Math.max) };
                    const height = box.y1 - box.y0;
                    const parts = run.map(w => ({ text: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, word: w }));
                    const row = native.find(l => inRow(l, box));
                    if (row) {
                        row.parts.push(...parts);
                        continue;
                    }
                    const overlaps = l => l.bbox && l.bbox.x0 < block.bbox.x1 && l.bbox.x1 > block.bbox.x0;
                    const below = native.find(l => overlaps(l) && l.bbox.y0 >= box.y0 + height / 2);
                    (below ? below.before : last).push({ bbox: box, key: `o${b}/${p}`, parts });
                }
            })));
            const ordered = [...native.flatMap(l => [...l.before, l]), ...last];
            const keys = new Map();
            const lowConfidenceWords = [];
            const merged = [];
            let result = '', previous = null;
            for (const line of ordered) {
                if (previous) result += previous.native && line.native ? ' ' : !previous.native && !line.native && previous.key !== line.key ? '\n\n' : '\n';
                const start = result.length;
                const words = [];
                const confidence = [];
                // Keep the order of the native parts, also if their positions are not in order.
                const nativeParts = line.parts.filter(p => !p.word);
                const inOrder = nativeParts.every((p, i) => !i || p.x0 >= nativeParts[i - 1].x0);
                const parts = line.native && inOrder ? [...line.parts].sort((a, b) => a.x0 - b.x0) : line.parts;
                for (const part of parts) {
                    if (words.length) result += ' ';
                    const at = result.length;
                    result += part.text;
                    words.push({ start: at, end: result.length, x0: part.x0, x1: part.x1 });
                    if (!part.word) continue;
                    confidence.push(part.word.confidence);
                    if (part.word.confidence < LOW_CONFIDENCE) {
                        lowConfidenceWords.push({ text: part.text, confidence: Math.round(part.word.confidence), bbox: part.word.bbox, start: at });
                    }
                }
                const key = line.key;
                if (!keys.has(key) || previous && previous.key !== key) keys.set(key, keys.size + merged.length);
                merged.push({
                    start, end: result.length, text: result.slice(start), words, bbox: line.bbox, block: keys.get(key), paragraph: 0,
                    height: line.bbox ? Math.max(1, line.bbox.y1 - line.bbox.y0) : 1,
                    confidence: confidence.length ? Math.round(confidence.reduce((a, b) => a + b, 0) / confidence.length * 10) / 10 : null
                });
                previous = line;
            }
            return { text: result, layout: finishLines('hybrid', merged), lowConfidenceWords, added };
        }

        // Pixels of an image, at most 1600 pixels wide and high, on a white page.
        async function imagePixels(file) {
            const bitmap = await createImageBitmap(file);
            const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.fillStyle = '#fff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close();
            return { image: context.getImageData(0, 0, canvas.width, canvas.height), scale };
        }

        // OCR of one page. Returns the new fields of the item and does not change the item.
        // onlyOcr: ignore the text in the PDF.
        async function readPage(worker, item, onlyOcr) {
            const { data } = await worker.recognize(item.file);
            const words = ocrWords(data.blocks);
            const boxes = !onlyOcr && item.nativeBoxes && (item.text || '').trim() ? item.nativeBoxes : [];
            const reasons = [];
            let fields;
            if (boxes.length) {
                const merged = mergeOcr(item.text, item.layout, boxes, data.blocks);
                if (!textLayerAgrees(item.text, boxes, words)) reasons.push('text_layer_differs');
                fields = merged.added ? { text: merged.text, layout: merged.layout, lowConfidenceWords: merged.lowConfidenceWords, extractionMethod: 'hybrid' } :
                    { text: item.text, layout: item.layout, lowConfidenceWords: item.lowConfidenceWords || [], extractionMethod: 'native_pdf_text' };
            } else {
                const text = (data.text || '').trim();
                // Words are in text order, thus their positions are exact.
                let cursor = 0;
                const lowConfidenceWords = words.map(w => {
                    const part = w.text.trim();
                    const at = nextInText(text, part, cursor);
                    if (at !== -1) cursor = at + part.length;
                    return { text: part, confidence: w.confidence, bbox: w.bbox, start: at === -1 ? null : at };
                }).filter(w => w.confidence < LOW_CONFIDENCE).map(w => ({ ...w, confidence: Math.round(w.confidence) }));
                fields = { text, layout: layoutFromOcr(data.blocks, text), lowConfidenceWords, extractionMethod: item.pageNumber ? 'pdf_ocr' : item.extractionMethod || null };
            }
            const { image, scale } = await imagePixels(item.file);
            const read = words.filter(w => w.confidence >= UNREADABLE).map(w => [w.bbox.x0 - 4, w.bbox.y0 - 4, w.bbox.x1 + 4, w.bbox.y1 + 4]);
            const areas = visibleContent(image, [...boxes, ...read].map(box => box.slice(0, 4).map(v => v * scale)));
            if (!fields.text.trim() && areas.length) reasons.push('no_text_found');
            else if (contentNotRead(areas, image)) reasons.push('content_not_read');
            const added = words.filter(w => !onBox(w.bbox, boxes));
            const length = added.reduce((n, w) => n + w.text.length, 0);
            if (!boxes.length && length && added.reduce((n, w) => n + w.confidence * w.text.length, 0) / length < 50) reasons.push('low_confidence');
            return { ...fields, review: reasons.length ? { reasons, reviewedAt: null } : null };
        }

        function needsReview(item) {
            return Boolean(item.review && !item.review.reviewedAt);
        }

        // The review was for the earlier text.
        function cancelReview(item) {
            if (item.review) item.review = { ...item.review, reviewedAt: null };
        }

        async function markPageReviewed() {
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (!item || !needsReview(item) || isProcessing) return;
            item.review = { ...item.review, reviewedAt: new Date().toISOString() };
            // The user accepts the text that stayed after a failed OCR run.
            if (item.status === 'error' && item.nativeBoxes) Object.assign(item, { status: 'completed', progress: 1, error: null, isOcrNeeded: false });
            await db.pages.update(item.id, { review: item.review, status: item.status, error: item.error });
            inspectFile(item.id);
            updateExportButtonsState();
            updatePiiEnforcementUI();
            const left = fileQueue.filter(needsReview).length;
            showToast(left ? `Page reviewed. ${left} page(s) still need a review` : 'Page reviewed. No other page needs a review', 'check-circle');
        }

        function renderPageReview(item) {
            const warning = document.getElementById('pageReviewWarning');
            warning.classList.toggle('hidden', !needsReview(item));
            document.getElementById('pageReviewReasons').textContent = item.review ? item.review.reasons.map(r => REVIEW_REASONS[r] || r).join(' ') : '';
            const isImage = Boolean(item.pageNumber) || isImageItem(item);
            document.getElementById('forceOcrBar').classList.toggle('hidden', !isImage);
            document.getElementById('forceOcrPdfBtn').classList.toggle('hidden', !item.pageNumber);
        }

        function togglePageImage() {
            document.getElementById('inspectorPreviewContainer').classList.toggle('page-image-large');
        }

        function isImageItem(item) {
            return /^image\//.test(item.type || '');
        }

        function forceOcrActive(allPages) {
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (!item) return;
            const group = documentGroups().find(pages => pages.includes(item));
            return forceOcr((allPages ? group : [item]).map(f => f.id));
        }

        // Replace the text of these pages with the OCR text of the page image. If OCR fails, the old text stays.
        async function forceOcr(ids) {
            if (isProcessing || piiApplyingRedactions || piiScanLock) {
                showToast('Wait until the current operation is complete', 'alert-circle');
                return;
            }
            if (!window.confirm(`Run OCR again on ${ids.length} page(s)?\n\nThis replaces the current text with the text in the page image. Your corrections are lost, and redacted values can come back. Run the PII scan again after this.`)) return;
            isProcessing = true;
            showLoadingSpinner('Force OCR', `Reading ${ids.length} page image(s)...`);
            let worker = null, failed = 0;
            try {
                let startError = null;
                try {
                    worker = await createOcrWorker();
                } catch (error) {
                    startError = error;
                }
                for (const id of ids) {
                    const item = fileQueue.find(f => f.id === id);
                    if (!item) continue;
                    let fields;
                    try {
                        if (startError) throw startError;
                        if (!item.file || !item.file.size) throw new Error('The page image is not stored');
                        const result = await readPage(worker, item, true);
                        // No text: keep the old text, because OCR did not replace it with anything.
                        const empty = !result.text && result.review && (item.text || '').trim() && item.status === 'completed';
                        if (empty) failed++;
                        fields = empty ? { review: result.review } :
                            { ...result, status: 'completed', progress: 1, error: null, isOcrNeeded: false };
                    } catch (error) {
                        console.error(`Force OCR failed on ${item.name}:`, error);
                        failed++;
                        fields = { review: { reasons: [...new Set([...(item.review ? item.review.reasons : []), 'ocr_failed'])], reviewedAt: null } };
                    }
                    Object.assign(item, fields, { pageChecked: true });
                    await saveExtraction(item);
                }
            } finally {
                if (worker) await worker.terminate();
                isProcessing = false;
                document.getElementById('engineStatusText').textContent = 'Ready';
                hideLoadingSpinner();
            }
            if (activeInspectorId) inspectFile(activeInspectorId);
            updateQueueUI();
            renderResultsGrid();
            updateExportButtonsState();
            updateTokenEstimate();
            updatePiiEnforcementUI();
            refreshPiiBadge();
            showToast(failed ? `OCR was not successful on ${failed} of ${ids.length} page(s). The old text stays, and a review is necessary` :
                `OCR complete on ${ids.length} page(s). Run the PII scan again before you export`, failed ? 'alert-circle' : 'check-circle');
        }

        function saveExtraction(item) {
            return db.pages.update(item.id, {
                status: item.status,
                text: item.text,
                layout: item.layout || null,
                lowConfidenceWords: item.lowConfidenceWords,
                extractionMethod: item.extractionMethod || null,
                error: item.error ?? null,
                review: item.review || null,
                pageChecked: true
            });
        }
