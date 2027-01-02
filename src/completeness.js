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
            form_value_not_shown: 'A form field on this page has a value that this app cannot show or read. Open the PDF in a PDF viewer and compare.',
            older_version: 'An older version of the app read this page and did not check that the text is complete.'
        };
        // OCR words below this confidence do not prove that the content at their position was read.
        const UNREADABLE = 30;

        // Visible text-like content outside the boxes [[x0, y0, x1, y1, ...]]: areas with many vertical strokes.
        // Lines, borders, dots and plain areas have few strokes. Returns [{ x0, y0, x1, y1, tiles }] in pixels.
        // pixels(y, height) gives the image data of a band, so that a large page does not need one large copy.
        function visibleContent({ pixels, width, height }, boxes) {
            const TILE = 16, BAND = 1024;
            const known = boxes.filter(box => !box.notRead);
            const light = (data, at) => data[at] * 3 + data[at + 1] * 6 + data[at + 2];
            // The strokes of a light watermark are not text that is not read. Its most frequent level sets the limit in its box.
            // A dark watermark does not change the limit.
            const limits = boxes.filter(box => box.notRead === 'diagonal').map(([x0, y0, x1, y1]) => {
                const from = Math.max(0, x0 | 0), to = Math.min(width, Math.ceil(x1)), end = Math.min(height, Math.ceil(y1));
                const levels = new Uint32Array(256);
                for (let top = Math.max(0, y0 | 0); top < end; top += BAND) {
                    const size = Math.min(BAND, end - top), data = pixels(top, size);
                    for (let y = 0; y < size; y++) for (let x = from; x < to; x++) levels[Math.round(light(data, (y * width + x) * 4) / 10)]++;
                }
                const level = levels.subarray(0, 246).reduce((best, n, i, all) => n > all[best] ? i : best, 0);
                return { from, to, y0, y1, limit: level >= 175 ? (255 - level + 15) * 10 : 300 };
            });
            const columns = Math.ceil(width / TILE), rows = Math.ceil(height / TILE);
            const strokeColumns = new Uint16Array(columns * rows), strokeRows = new Uint16Array(columns * rows);
            for (let top = 0; top < height; top += BAND) {
                const size = Math.min(BAND, height - top);
                const data = pixels(top, size);
                const hidden = new Uint8Array(width * size);
                for (const [x0, y0, x1, y1] of known) {
                    const from = Math.max(0, Math.floor(x0)), to = Math.min(width, Math.ceil(x1));
                    for (let y = Math.max(0, Math.floor(y0) - top); y < Math.min(size, Math.ceil(y1) - top) && from < to; y++) hidden.fill(1, y * width + from, y * width + to);
                }
                for (let y = 0; y < size; y++) {
                    const here = limits.filter(l => y + top >= l.y0 && y + top < l.y1);
                    for (let x = 0; x + 2 < width; x++) {
                        const at = y * width + x;
                        if (hidden[at] || hidden[at + 2]) continue;
                        // 300: a difference of 30 from 255 grey levels.
                        const step = Math.abs(light(data, at * 4) - light(data, at * 4 + 8));
                        if (step < 300 || here.some(l => step < l.limit && x >= l.from && x < l.to)) continue;
                        const tile = ((y + top) >> 4) * columns + (x >> 4);
                        strokeColumns[tile] |= 1 << (x & 15);
                        strokeRows[tile] |= 1 << (y & 15);
                    }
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

        // True if the remaining areas look like a horizontal or vertical text line, or cover 2 % of the page.
        // A small logo does not.
        function contentNotRead(areas, { width, height }) {
            const long = (a, b) => a >= 80 && a >= 3 * b;
            return areas.some(a => long(a.x1 - a.x0, a.y1 - a.y0) || long(a.y1 - a.y0, a.x1 - a.x0)) ||
                areas.reduce((n, a) => n + a.tiles * 256, 0) >= 0.02 * width * height;
        }

        // Boxes of the PDF text items in pixels, with their positions in the text: [x0, y0, x1, y1, start, end].
        // Other text can be on a fill-in line (____ or ....), on a wide space, or inside the box of diagonal text.
        // Such a box has notRead: it shows the position of its text, but not that the content of the box was read.
        // measure(text) gives a relative width, to find the position of a part of an item.
        function pdfTextBoxes(items, viewport, text, measure = part => part.length) {
            const boxes = [];
            let cursor = 0;
            for (const { str, transform: [a, b, c, d, x, y], width, height } of items) {
                const along = Math.hypot(a, b) || 1, up = Math.hypot(c, d) || 1, size = height || up;
                const diagonal = Math.min(Math.abs(a), Math.abs(b)) > 0.05 * along;
                const total = measure(str) || 1;
                let done = 0;
                for (const [part, line] of str.matchAll(/([_.\u00b7\u2026\-\u2010-\u2015](?:\s*[_.\u00b7\u2026\-\u2010-\u2015]){2,}|\s{3,})|(?:(?![_.\u00b7\u2026\-\u2010-\u2015](?:\s*[_.\u00b7\u2026\-\u2010-\u2015]){2,}|\s{3,})[\s\S])+/g)) {
                    const from = width * done / total;
                    done += measure(part);
                    const to = width * done / total;
                    const raw = part.replace(/\s+/g, ' ').trim();
                    if (!raw) continue;
                    const start = nextInText(text, raw, cursor);
                    if (start === -1) return null;
                    cursor = start + raw.length;
                    const corners = [[from, -0.3], [to, -0.3], [from, 1.1], [to, 1.1]].map(([w, h]) =>
                        viewport.convertToViewportPoint(x + w * a / along + h * size * c / up, y + w * b / along + h * size * d / up));
                    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
                    const box = [Math.min(...xs) - 3, Math.min(...ys), Math.max(...xs) + 3, Math.max(...ys), start, cursor].map(Math.round);
                    if (line || diagonal) box.notRead = line ? 'line' : 'diagonal';
                    boxes.push(box);
                }
            }
            return boxes;
        }

        // Frequent words of English and Spanish. Normal sentences have some of them.
        const FREQUENT = /^(the|of|and|to|in|is|for|on|by|this|that|with|you|your|or|an?|are|be|as|at|from|not|de|la|el|los|las|que|y|en|un|una|por|para|con|del|se|su|al|es|no)$/i;

        // False if the characters can be wrong: invalid characters, 8 or more words without a frequent word, or fewer
        // words with very few vowels. OCR then examines the page.
        function textLooksNormal(text) {
            if (/[\uFFFD\uE000-\uF8FF\u0000-\u0008]/.test(text)) return false;
            const words = text.match(/\p{L}+/gu) || [];
            if (words.length >= 8) return words.filter(w => FREQUENT.test(w)).length >= 0.03 * words.length;
            const letters = words.filter(w => w.length >= 4).join('');
            return (letters.match(/[aeiouyáéíóúü]/gi) || []).length >= 0.2 * letters.length;
        }

        // True if a text or choice field has a value, but its area on the page image is empty. Some PDF files have the
        // value without its appearance. Hidden fields do not count.
        function formValueNotShown(annotations, viewport, { pixels, width, height }) {
            return annotations.some(a => {
                if (!['Tx', 'Ch'].includes(a.fieldType) || a.annotationFlags & 34 || !String(a.fieldValue ?? '').trim()) return false;
                const [xa, ya, xb, yb] = viewport.convertToViewportRectangle(a.rect);
                const x0 = Math.max(0, Math.ceil(Math.min(xa, xb)) + 4), x1 = Math.min(width, Math.floor(Math.max(xa, xb)) - 4);
                const y0 = Math.max(0, Math.ceil(Math.min(ya, yb)) + 4), y1 = Math.min(height, Math.floor(Math.max(ya, yb)) - 4);
                if (x1 <= x0 || y1 <= y0) return true;
                const data = pixels(y0, y1 - y0);
                let low = 255, high = 0;
                for (let y = 0; y < y1 - y0; y++) for (let x = x0; x < x1; x++) {
                    const level = data[(y * width + x) * 4 + 1];
                    low = Math.min(low, level);
                    high = Math.max(high, level);
                }
                return high - low < 30;
            });
        }

        // Areas of form fields that have a value: [x0, y0, x1, y1, 1]. Only the positions are stored, not the values.
        function formFieldAreas(annotations, viewport) {
            return annotations.filter(a => ['Tx', 'Ch'].includes(a.fieldType) && !(a.annotationFlags & 34) && String(a.fieldValue ?? '').trim()).map(a => {
                const [xa, ya, xb, yb] = viewport.convertToViewportRectangle(a.rect);
                return [...[Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb)].map(Math.round), 1];
            });
        }

        // True if an image or a form field on native text shows other text than the native text at that position, for
        // example a value on a printed placeholder. The merge ignores OCR words on native text.
        function overlayDiffers(text, boxes, overlays, words) {
            const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
            const meets = ([a0, b0, a1, b1], [x0, y0, x1, y1]) => Math.min(a1, x1) - Math.max(a0, x0) > 8 && Math.min(b1, y1) - Math.max(b0, y0) > 8;
            return overlays.some(area => {
                const under = boxes.filter(b => !b.notRead && meets(b, area));
                if (!under.length) return false;
                const layer = plain(under.map(b => text.slice(b[4], b[5])).join(''));
                const seen = words.filter(w => meets([w.bbox.x0, w.bbox.y0, w.bbox.x1, w.bbox.y1], area) && plain(w.text));
                // A field has a value, but OCR sees nothing at its position.
                if (area[4] && !seen.length) return true;
                return seen.some(w => onBox(w.bbox, under) && !layer.includes(plain(w.text)) &&
                    (plain(w.text).length >= 3 || plain(w.text).length === 2 && w.confidence >= 60));
            });
        }

        // OCR of tilted text gives a group of uncertain words. The average of the page hides such a group.
        function uncertainGroup(words) {
            const size = w => w.text.replace(/[^\p{L}\p{N}]/gu, '').length;
            const left = words.filter(w => size(w) && w.confidence < 60);
            while (left.length) {
                const group = [left.pop()];
                for (let i = 0; i < group.length; i++) {
                    const a = group[i].bbox, near = 1.5 * Math.min(60, Math.max(16, a.y1 - a.y0));
                    for (let k = left.length - 1; k >= 0; k--) {
                        const b = left[k].bbox;
                        if (Math.max(a.x0 - b.x1, b.x0 - a.x1) <= near && Math.max(a.y0 - b.y1, b.y0 - a.y1) <= near) group.push(...left.splice(k, 1));
                    }
                }
                const length = group.reduce((n, w) => n + size(w), 0);
                const average = group.reduce((n, w) => n + w.confidence * size(w), 0) / length;
                if (group.length >= 3 && (length >= 8 && average < 45 || length >= 5 && average < 25)) return true;
            }
            return false;
        }

        // OCR cannot correct this reason, because the value is not in the page image.
        const formValueReason = item => item.review && item.review.reasons.includes('form_value_not_shown') ? ['form_value_not_shown'] : [];

        // OCR often reads a row of dots as a very low word, or as a low word with dots in it.
        function leaderNoise(word, boxes) {
            const limit = /[._\u00b7\u2026]{3}/.test(word.text) ? 0.45 : 0.25;
            return boxes.some(b => b.notRead === 'line' &&
                word.bbox.y1 - word.bbox.y0 < limit * (b[3] - b[1]) && onBox(word.bbox, [b.slice(0, 4)]));
        }

        // OCR reads vertical text as a vertical row of short, uncertain words.
        function verticalWords(words) {
            const short = words.filter(w => w.confidence < 80 && w.bbox.x1 - w.bbox.x0 >= 10 && w.text.replace(/[^\p{L}\p{N}]/gu, '').length <= 2)
                .map(w => w.bbox).sort((a, b) => a.y0 - b.y0);
            const rows = [];
            for (const b of short) {
                const row = rows.find(r => Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0) > 0 && b.y0 - r.y1 <= 1.5 * (r.x1 - r.x0));
                if (row) Object.assign(row, { x0: Math.min(row.x0, b.x0), x1: Math.max(row.x1, b.x1), y1: Math.max(row.y1, b.y1), count: row.count + 1 });
                else rows.push({ ...b, count: 1 });
            }
            return rows.some(r => r.count >= 3 && r.y1 - r.y0 >= 60 && r.y1 - r.y0 >= 3 * (r.x1 - r.x0));
        }

        // True if the text layer can differ from the visible text: invisible text, a large image on the page, or an
        // image that touches a text box. boxes: see pdfTextBoxes. The small images that touch a box go into overlays.
        function textLayerNeedsCheck({ fnArray, argsArray }, OPS, viewport, boxes, overlays) {
            const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
                [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
            const images = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
            const groups = new Set([OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintImageMaskXObjectGroup, OPS.paintInlineImageXObjectGroup]);
            let matrix = [1, 0, 0, 1, 0, 0];
            const stack = [];
            let check = false;
            for (let i = 0; i < fnArray.length; i++) {
                const op = fnArray[i], args = argsArray[i];
                if (op === OPS.save) stack.push(matrix);
                else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) matrix = stack.pop() || matrix;
                else if (op === OPS.transform) matrix = multiply(matrix, args);
                else if (op === OPS.paintFormXObjectBegin) {
                    stack.push(matrix);
                    if (args[0]) matrix = multiply(matrix, args[0]);
                }
                else if (op === OPS.setTextRenderingMode && args[0] === 3 || groups.has(op)) check = true;
                else if (images.has(op)) {
                    const [a, b, c, d, e, f] = matrix;
                    const corners = [[e, f], [e + a, f + b], [e + c, f + d], [e + a + c, f + b + d]].map(p => viewport.convertToViewportPoint(...p));
                    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
                    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
                    const shared = ([x0, y0, x1, y1]) => [Math.min(box.x1, x1) - Math.max(box.x0, x0), Math.min(box.y1, y1) - Math.max(box.y0, y0)];
                    if ((box.x1 - box.x0) * (box.y1 - box.y0) >= 0.25 * viewport.width * viewport.height) check = true;
                    else if (boxes.some(known => shared(known).every(size => size > 8))) {
                        check = true;
                        overlays.push([box.x0, box.y0, box.x1, box.y1].map(Math.round));
                    }
                }
            }
            return check;
        }

        const ocrWords = blocks => (blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).filter(w => w.text && w.text.trim());

        function onBox(box, boxes) {
            const area = (box.x1 - box.x0) * (box.y1 - box.y0);
            return boxes.some(({ notRead, 0: x0, 1: y0, 2: x1, 3: y1 }) => !notRead &&
                Math.max(0, Math.min(box.x1, x1) - Math.max(box.x0, x0)) * Math.max(0, Math.min(box.y1, y1) - Math.max(box.y0, y0)) >= 0.5 * area);
        }

        // Compare the text layer with the OCR words at the same positions. With few words, no decision is possible.
        function textLayerAgrees(text, boxes, words) {
            const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
            const layer = plain(text);
            const visible = words.filter(w => w.confidence >= 60 && onBox(w.bbox, boxes)).map(w => plain(w.text)).filter(w => w.length >= 3);
            const expected = text.split(/\s+/).filter(w => plain(w).length >= 3).length;
            if (expected >= 8 && visible.length < 0.3 * expected) return false;
            // A very short text: no visible word is in the layer.
            if (expected < 8 && visible.length && !visible.some(w => layer.includes(w))) return false;
            // A certain number or several certain words that are not in the layer: other text is on top of this text.
            const other = words.filter(w => w.confidence >= 90 && onBox(w.bbox, boxes)).map(w => plain(w.text)).filter(w => w.length >= 4 && !layer.includes(w));
            if (other.length >= 3 || other.some(w => w.replace(/\D/g, '').length >= 4)) return false;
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
                    parts: whole ? inside.map(({ notRead, 0: x0, 2: x1, 4: start, 5: end }) => ({ text: text.slice(start, end), x0: x0 + 3, x1: x1 - 3, line: notRead === 'line' })) :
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
            // The native word must be near the OCR word. Its position comes from its place in the line.
            const near = (l, word) => {
                if (!l) return false;
                const width = word.bbox.x1 - word.bbox.x0;
                return l.parts.some(p => {
                    for (let at = p.text.indexOf(word.text.trim()); at !== -1; at = p.text.indexOf(word.text.trim(), at + 1)) {
                        if (Math.abs(p.x0 + (p.x1 - p.x0) * at / p.text.length - word.bbox.x0) <= 1.5 * width) return true;
                    }
                    return false;
                });
            };
            const rowOf = word => native.find(l => inRow(l, word.bbox));
            const all = ocrWords(blocks);
            const known = new Set(all.filter(w => onBox(w.bbox, boxes)));
            for (const word of known) take(rowOf(word), word);
            for (const word of all) if (!known.has(word) && near(rowOf(word), word) && take(rowOf(word), word)) known.add(word);
            // The words of a diagonal text, and the characters of a fill-in line, are already in the native text.
            const diagonal = boxes.filter(b => b.notRead === 'diagonal');
            const diagonalText = diagonal.map(b => text.slice(b[4], b[5])).join(' ').split(/\s+/);
            for (const word of all) {
                if (/^[_.\u00b7\u2026\-\u2010-\u2015|]+$/.test(word.text.trim()) && boxes.some(b => b.notRead === 'line' && onBox(word.bbox, [b.slice(0, 4)]))) known.add(word);
                if (diagonalText.includes(word.text.trim()) && diagonal.some(b => onBox(word.bbox, [b.slice(0, 4)]))) known.add(word);
            }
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
                    const parts = run.map(w => ({ text: w.text.trim().replace(/^_+(?=[^_])|(?<=[^_])_+$/g, ''), x0: w.bbox.x0, x1: w.bbox.x1, word: w }));
                    const row = native.find(l => inRow(l, box));
                    if (row) {
                        // A value on a fill-in line replaces the line.
                        row.parts = row.parts.filter(p => !p.line || !parts.some(v => v.x0 < p.x1 && v.x1 > p.x0));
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

        // Pixels for visibleContent. A PDF page has a known resolution and keeps its size, so that small text stays
        // visible. Other images become at most 1600 pixels wide and high.
        async function imagePixels(item) {
            const bitmap = await createImageBitmap(item.file);
            const scale = item.pageNumber ? 1 : Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
            const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            const pixels = (top, size) => {
                canvas.height = size;
                context.fillStyle = '#fff';
                context.fillRect(0, 0, width, size);
                context.drawImage(bitmap, 0, -top, width, height);
                return context.getImageData(0, 0, width, size).data;
            };
            return { image: { pixels, width, height, close: () => bitmap.close() }, scale };
        }

        // Limits of OCR: milliseconds for the page, milliseconds for one call of the second pass, and its number of calls.
        const OCR_LIMITS = { first: 300000, second: 20000, calls: 48 };

        // OCR with a time limit. A worker that does not answer is not usable again: see workerFor.
        async function recognizeInTime(worker, image, limit) {
            let timer;
            try {
                return await Promise.race([worker.recognize(image), new Promise((_, reject) => {
                    timer = setTimeout(() => {
                        worker.stuck = true;
                        reject(new Error(`OCR did not answer in ${Math.round(limit / 1000)} seconds`));
                    }, limit);
                })]);
            } finally {
                clearTimeout(timer);
            }
        }

        // The same worker, or a new one if it does not answer.
        async function workerFor(worker) {
            if (!worker || !worker.stuck) return worker;
            worker.terminate().catch(() => {});
            return createOcrWorker();
        }

        // One area of the page as dark text on white: stretch the contrast, invert light text on dark, and remove a frame.
        // read: boxes of the words that are already read. other: use the less probable background.
        // Returns the canvas, and if the background is uncertain.
        function areaImage(bitmap, x, y, width, height, zoom, read, other) {
            const canvas = document.createElement('canvas');
            const columns = canvas.width = Math.max(1, Math.round(width * zoom)), rows = canvas.height = Math.max(1, Math.round(height * zoom));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.fillStyle = '#fff';
            context.fillRect(0, 0, columns, rows);
            context.drawImage(bitmap, x, y, width, height, 0, 0, columns, rows);
            const image = context.getImageData(0, 0, columns, rows), data = image.data;
            const grey = new Uint8ClampedArray(columns * rows);
            for (let i = 0; i < grey.length; i++) grey[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
            // The levels in the centre: a label can have a lighter border. The best threshold divides them into two groups.
            const levels = new Uint32Array(256);
            let count = 0, sum = 0;
            for (let cy = Math.floor(rows * 0.3); cy < rows * 0.7; cy++) for (let cx = Math.floor(columns * 0.3); cx < columns * 0.7; cx++) {
                levels[grey[cy * columns + cx]]++;
                sum += grey[cy * columns + cx];
                count++;
            }
            let best = -1, low = 0, high = 255, share = 0, n = 0, part = 0;
            for (let level = 0; level < 255; level++) {
                n += levels[level];
                part += levels[level] * level;
                if (!n || n === count) continue;
                const a = part / n, b = (sum - part) / (count - n), score = n * (count - n) * (a - b) ** 2;
                if (score > best) [best, low, high, share] = [score, a, b, n / count];
            }
            const dark = share > 0.5 !== Boolean(other);
            for (let i = 0; i < grey.length; i++) {
                const value = 255 * (grey[i] - low) / Math.max(1, high - low);
                grey[i] = dark ? 255 - value : value;
            }
            // Parts that touch the edge in an inverted area are the surroundings. A thin part that is almost as large as
            // the area is a frame.
            const seen = new Uint8Array(grey.length);
            for (let start = 0; start < grey.length; start++) {
                if (seen[start] || grey[start] >= 128) continue;
                const points = [start];
                seen[start] = 1;
                let x0 = columns, x1 = 0, y0 = rows, y1 = 0;
                for (let k = 0; k < points.length; k++) {
                    const at = points[k], px = at % columns, py = (at - px) / columns;
                    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
                    for (const next of [px ? at - 1 : -1, px < columns - 1 ? at + 1 : -1, py ? at - columns : -1, py < rows - 1 ? at + columns : -1]) {
                        if (next >= 0 && !seen[next] && grey[next] < 128) { seen[next] = 1; points.push(next); }
                    }
                }
                const w = x1 - x0 + 1, h = y1 - y0 + 1;
                const edge = !x0 || !y0 || x1 === columns - 1 || y1 === rows - 1;
                if (dark && edge || w > 0.5 * columns && h > 0.5 * rows && points.length < 0.35 * w * h) {
                    // Also remove the soft border of the part.
                    for (const at of points) for (const near of [at, at - 1, at + 1, at - columns, at + columns]) if (near >= 0 && near < grey.length) grey[near] = 255;
                }
            }
            for (const [x0, y0, x1, y1] of read) {
                const from = Math.max(0, Math.round((x0 - x) * zoom)), to = Math.min(columns, Math.round((x1 - x) * zoom));
                for (let cy = Math.max(0, Math.round((y0 - y) * zoom)); cy < Math.min(rows, Math.round((y1 - y) * zoom)) && from < to; cy++) grey.fill(255, cy * columns + from, cy * columns + to);
            }
            for (let i = 0; i < grey.length; i++) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = grey[i];
            context.putImageData(image, 0, 0);
            return { canvas, uncertain: share > 0.25 && share < 0.75 };
        }

        // Examine the remaining areas one by one, because OCR of the full page does not see short, light or tilted text.
        // True if OCR reads a word in one of them, also after a turn, or if there are too many areas. If OCR fails here, the text of the first pass stays,
        // and the page needs a review.
        async function textInAreas(worker, item, areas, scale, known) {
            const bitmap = await createImageBitmap(item.file);
            let calls = 0;
            const read = async canvas => {
                const { data } = await recognizeInTime(worker, canvas, OCR_LIMITS.second);
                return ocrWords(data.blocks).map(w => ({ confidence: w.confidence, size: w.text.replace(/[^\p{L}\p{N}]/gu, '').length, digits: w.text.replace(/\D/g, '').length }));
            };
            try {
                // First all areas without a small turn: a large picture must not use all calls before a small label.
                for (const tilted of [false, true]) for (const area of [...areas].sort((a, b) => b.tiles - a.tiles)) {
                    // A high and wide area can have tilted lines.
                    const x = Math.max(0, area.x0 / scale - 28), y = Math.max(0, area.y0 / scale - 28);
                    const width = Math.min(bitmap.width, area.x1 / scale + 28) - x, height = Math.min(bitmap.height, area.y1 / scale + 28) - y;
                    const zoom = Math.min(3, Math.max(1, 120 / Math.min(width, height)));
                    if (tilted && !(area.tiles >= 12 && Math.min(width, height) >= 64)) continue;
                    const turns = tilted ? [7, -7, 15, -15, 22, -22, 30, -30, 45, -45, 60, -60] : height > 1.1 * width ? [0, 90, -90, 180] : [0, 180];
                    const first = areaImage(bitmap, x, y, width, height, zoom, known, false);
                    const sources = [first.canvas, ...(first.uncertain ? [areaImage(bitmap, x, y, width, height, zoom, known, true).canvas] : [])];
                    for (const turn of turns) for (const source of sources) {
                        // Not all areas are examined, thus the page is not certain.
                        if (++calls > OCR_LIMITS.calls) return true;
                        const angle = turn * Math.PI / 180, cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.round(source.width * cos + source.height * sin) + 40;
                        canvas.height = Math.round(source.width * sin + source.height * cos) + 40;
                        const context = canvas.getContext('2d');
                        context.fillStyle = '#fff';
                        context.fillRect(0, 0, canvas.width, canvas.height);
                        context.translate(canvas.width / 2, canvas.height / 2);
                        context.rotate(angle);
                        context.drawImage(source, -source.width / 2, -source.height / 2);
                        const words = await read(canvas);
                        if (words.some(w => w.confidence >= (tilted ? 80 : 60) && w.size >= (tilted ? 4 : 2) || w.digits >= 4 && w.confidence >= 20)) return true;
                    }
                }
            } catch (error) {
                console.warn('The second pass failed:', error);
                return true;
            } finally {
                bitmap.close();
            }
            return false;
        }

        // OCR of one page. Returns the new fields of the item and does not change the item.
        // onlyOcr: ignore the text in the PDF.
        async function readPage(worker, item, onlyOcr) {
            const { data } = await recognizeInTime(worker, item.file, OCR_LIMITS.first);
            const words = ocrWords(data.blocks);
            const boxes = !onlyOcr && item.nativeBoxes && (item.text || '').trim() ? item.nativeBoxes : [];
            const reasons = formValueReason(item);
            let fields;
            if (boxes.length) {
                const merged = mergeOcr(item.text, item.layout, boxes, data.blocks);
                if (!textLayerAgrees(item.text, boxes, words) || overlayDiffers(item.text, boxes, item.overlays || [], words)) reasons.push('text_layer_differs');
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
            const { image, scale } = await imagePixels(item);
            // Noise often gives words of one or two characters. They show that an area was read only if they are certain.
            const certain = w => w.confidence >= (w.text.replace(/[^\p{L}\p{N}]/gu, '').length > 2 ? UNREADABLE : 80);
            const read = words.filter(certain).map(w => [w.bbox.x0 - 4, w.bbox.y0 - 4, w.bbox.x1 + 4, w.bbox.y1 + 4]);
            const areas = visibleContent(image, [...boxes, ...read].map(box => Object.assign(box.slice(0, 4).map(v => v * scale), { notRead: box.notRead })));
            image.close();
            if (!fields.text.trim() && areas.length) reasons.push('no_text_found');
            // mergeOcr leaves out the words below UNREADABLE. A long one can be a name or a number.
            else if (contentNotRead(areas, image) || verticalWords(words) || boxes.length && words.some(w => w.confidence < UNREADABLE && !onBox(w.bbox, boxes) && !leaderNoise(w, boxes) &&
                w.text.replace(/[^\p{L}\p{N}]/gu, '').length >= 4)) reasons.push('content_not_read');
            else if (await textInAreas(worker, item, areas, scale, [...boxes.filter(b => !b.notRead), ...read])) reasons.push('content_not_read');
            const added = words.filter(w => !onBox(w.bbox, boxes));
            const length = added.reduce((n, w) => n + w.text.length, 0);
            if (!boxes.length && length && added.reduce((n, w) => n + w.confidence * w.text.length, 0) / length < 50 || uncertainGroup(added)) reasons.push('low_confidence');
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
            // The user accepts the current text after a failed OCR run. Without this, the export would omit the page.
            if (item.status === 'error') Object.assign(item, { status: 'completed', progress: 1, error: null, isOcrNeeded: false });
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
                        worker = await workerFor(worker);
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
