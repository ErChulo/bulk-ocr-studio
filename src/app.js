        // Global error visibility: surface silent failures instead of dead UI
        window.addEventListener('error', function (evt) {
            if (evt.target && evt.target !== window) return; // resource load errors (e.g. missing favicon)
            try {
                const msg = (evt && evt.error && (evt.error.message || evt.error)) || (evt && evt.message) || 'Unknown script error';
                console.error('[Global handler]', evt.error || msg);
                if (typeof showToast === 'function') {
                    showToast('Script error: ' + String(msg).slice(0, 180), 'alert-circle');
                }
            } catch (e) { /* never recurse */ }
        }, true);

        // Init self-check: if the PII detector functions failed to load, say so visibly
        window.addEventListener('DOMContentLoaded', function () {
            try {
                const missing = [];
                ['openPbgcPiiModal', 'runPbgcPiiScan', 'scanPbgcCorpus', 'refreshPiiBadge', 'piiExportGuard'].forEach(fn => {
                    if (typeof window[fn] !== 'function') missing.push(fn);
                });
                if (missing.length && typeof showToast === 'function') {
                    showToast('PII detector failed to initialize: missing ' + missing.join(', '), 'alert-circle');
                }
            } catch (e) { /* never recurse */ }
        });

        // Delayed Spinner Management
        let spinnerTimeout = null;
        function showLoadingSpinner(title = 'Processing...', subtitle = 'Please wait while we parse documents and prepare items.') {
            if (spinnerTimeout) clearTimeout(spinnerTimeout);
            spinnerTimeout = setTimeout(() => {
                const titleEl = document.getElementById('loadingTitle');
                const subEl = document.getElementById('loadingSubtitle');
                if (titleEl) titleEl.textContent = title;
                if (subEl) subEl.textContent = subtitle;
                const modal = document.getElementById('loadingModal');
                if (modal) {
                    modal.classList.add('flex');
                    modal.classList.remove('hidden');
                }
                refreshIcons();
            }, 500);
        }

        function hideLoadingSpinner() {
            if (spinnerTimeout) {
                clearTimeout(spinnerTimeout);
                spinnerTimeout = null;
            }
            const modal = document.getElementById('loadingModal');
            if (modal) {
                modal.classList.remove('flex');
                modal.classList.add('hidden');
            }
        }

        // Configure PDF.js worker
        if (typeof pdfjsLib !== 'undefined') {
// @@include:edition/pdf-worker.js
        }
        if (typeof zip !== 'undefined' && typeof zip.configure === 'function') {
            zip.configure({ useWebWorkers: false });
        }

        // Native Pure IndexedDB Wrapper (Zero external dependencies)
        const DB_NAME = 'BulkOcrStudioNativeDB';
        const STORE_NAME = 'pages';
        const META_STORE = 'meta';

        function openNativeDB() {
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(DB_NAME, 2);
                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                    }
                    if (!db.objectStoreNames.contains(META_STORE)) {
                        db.createObjectStore(META_STORE);
                    }
                };
                request.onsuccess = (event) => resolve(event.target.result);
                request.onerror = (event) => reject(event.target.error);
            });
        }

        const db = {
            pages: {
                async toArray() {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(STORE_NAME, 'readonly');
                            const store = tx.objectStore(STORE_NAME);
                            const req = store.getAll();
                            req.onsuccess = () => resolve(req.result || []);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) { return []; }
                },
                async put(item) {
                    const nativeDb = await openNativeDB();
                    return new Promise((resolve, reject) => {
                        const tx = nativeDb.transaction(STORE_NAME, 'readwrite');
                        const req = tx.objectStore(STORE_NAME).put(item);
                        tx.oncomplete = () => resolve(req.result);
                        tx.onerror = () => reject(tx.error || req.error);
                        tx.onabort = () => reject(tx.error || new DOMException('IndexedDB write aborted', 'AbortError'));
                    });
                },
                async update(id, changes) {
                    try {
                        const db = await openNativeDB();
                        return await new Promise((resolve, reject) => {
                            const tx = db.transaction(STORE_NAME, 'readwrite');
                            const store = tx.objectStore(STORE_NAME);
                            const getReq = store.get(id);
                            getReq.onsuccess = () => {
                                const data = getReq.result;
                                if (data) {
                                    Object.assign(data, changes);
                                    const putReq = store.put(data);
                                    putReq.onsuccess = () => resolve(putReq.result);
                                    putReq.onerror = () => reject(putReq.error);
                                } else {
                                    resolve();
                                }
                            };
                            getReq.onerror = () => reject(getReq.error);
                        });
                    } catch (error) {
                        console.warn('Change not stored:', error);
                        showToast('Warning: the change was not stored. It is in memory only', 'alert-circle');
                    }
                },
                async clear() {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(STORE_NAME, 'readwrite');
                            const store = tx.objectStore(STORE_NAME);
                            const req = store.clear();
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) {}
                },
                async count() {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(STORE_NAME, 'readonly');
                            const store = tx.objectStore(STORE_NAME);
                            const req = store.count();
                            req.onsuccess = () => resolve(req.result || 0);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) { return 0; }
                }
            },
            meta: {
                async get(key) {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(META_STORE, 'readonly');
                            const store = tx.objectStore(META_STORE);
                            const req = store.get(key);
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) { return undefined; }
                },
                async put(key, value) {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(META_STORE, 'readwrite');
                            const store = tx.objectStore(META_STORE);
                            const req = store.put(value, key);
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) {}
                },
                async clear() {
                    try {
                        const db = await openNativeDB();
                        return new Promise((resolve, reject) => {
                            const tx = db.transaction(META_STORE, 'readwrite');
                            const store = tx.objectStore(META_STORE);
                            const req = store.clear();
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => reject(req.error);
                        });
                    } catch(e) {}
                }
            }
        };

        function itemFromRecord(p) {
            const blob = (p.blob && p.blob instanceof Blob) ? p.blob : null;
            const status = p.status || 'pending';
            // Older versions accepted PDF text without a check of the other page content.
            const unchecked = status === 'completed' && p.pageNumber && !p.pageChecked && p.extractionMethod !== 'pdf_ocr';
            return {
                id: p.id,
                file: blob || new File([''], p.name, { type: p.type || 'text/plain' }),
                name: p.name,
                path: p.path || p.name,
                sourceId: p.sourceId || null,
                sourcePageCount: p.sourcePageCount || null,
                layout: p.layout || null,
                nativeBoxes: p.nativeBoxes || null,
                overlays: p.overlays || [],
                lastModified: p.lastModified ?? null,
                sourceFilename: p.sourceFilename || p.name,
                pageNumber: p.pageNumber || null,
                extractionMethod: p.extractionMethod || null,
                sourceCoordinates: p.sourceCoordinates || null,
                size: p.size,
                type: p.type,
                isOcrNeeded: status !== 'completed',
                status,
                progress: status === 'completed' ? 1 : 0,
                text: p.text || '',
                lowConfidenceWords: p.lowConfidenceWords || [],
                review: p.review || (unchecked ? { reasons: ['older_version'], reviewedAt: null } : null),
                pageChecked: Boolean(p.pageChecked),
                error: p.error ?? null,
                previewUrl: blob ? URL.createObjectURL(blob) : ''
            };
        }

        // Auto-load DB startup

        // Auto-load saved batch from IndexedDB on startup
        window.addEventListener('DOMContentLoaded', async () => {
            try {
                const savedPages = await db.pages.toArray();
                if (savedPages && savedPages.length > 0) {
                    fileQueue = savedPages.map(itemFromRecord);
                    updateQueueUI();
                    renderResultsGrid();
                    updateDbCountBadge();
                    updateTokenEstimate();
                    updateExportButtonsState();
                    showToast(`Restored ${fileQueue.length} items from previous session DB`, 'database');
                    refreshPiiBadge();
                }
            } catch(e) {
                console.error('Failed to auto-load DB session:', e);
            }
        });

        
// @@include:layout.js

// @@include:pii-engine.js

// @@include:completeness.js

        // State management
        let fileQueue = [];
        let isProcessing = false;
        let isPaused = false;
        // Each start has its own number. Stop changes the number, thus an old run cannot change an item or use the worker
        // of a new run.
        let ocrRun = 0;
        let activeInspectorId = null;
        let currentWorker = null;
        let startTime = 0;
        let timerInterval = null;
        let isRegexSearchEnabled = false;

        // Low-Confidence Review Wizard State
        let activeLowConfWords = [];
        let currentLowConfIndex = 0;
        let activeLowConfItemId = null;

        // Initialize Lucide icons and DB count on load
        document.addEventListener('DOMContentLoaded', async () => {
            refreshIcons();
            await updateDbCountBadge();
            updateTokenEstimate();
            document.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                const open = document.querySelectorAll('.fixed.inset-0.flex[id$="Modal"]:not(.hidden)');
                if (open.length > 0) toggleModal(open[open.length - 1].id, false);
            });
        });

        async function updateDbCountBadge() {
            try {
                const count = await db.pages.count();
                document.getElementById('dbCountBadge').textContent = count;
            } catch (e) {
                console.error(e);
            }
        }

        function refreshIcons() {
            if (typeof lucide !== 'undefined') {
                try {
                    lucide.createIcons();
                } catch(e) {}
            }
        }

        // Consistent Timestamp Nominator: batch-yyyy-mm-dd_hh-mm[pm|am]
        function getFormattedTimestamp() {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            let hours = now.getHours();
            const minutes = String(now.getMinutes()).padStart(2, '0');
            const ampm = hours >= 12 ? 'pm' : 'am';
            hours = hours % 12;
            hours = hours ? hours : 12;
            const hh = String(hours).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}_${hh}-${minutes}${ampm}`;
        }

        // Token Estimator
        function updateTokenEstimate() {
            let totalWords = 0;
            fileQueue.forEach(item => {
                if (item.text) {
                    totalWords += item.text.split(/\s+/).filter(Boolean).length;
                }
            });
            const estTokens = Math.round(totalWords * 1.3);
            document.getElementById('queueTokenEstimate').textContent = `${estTokens.toLocaleString()} tokens`;
        }

        // Delayed Spinner Management
        // spinnerTimeout declared at top
        function showLoadingSpinner(title = 'Processing...', subtitle = 'Please wait while we parse documents and prepare items.') {
            if (spinnerTimeout) clearTimeout(spinnerTimeout);
            spinnerTimeout = setTimeout(() => {
                document.getElementById('loadingTitle').textContent = title;
                document.getElementById('loadingSubtitle').textContent = subtitle;
                const modal = document.getElementById('loadingModal');
                modal.classList.add('flex');
                modal.classList.remove('hidden');
                refreshIcons();
            }, 1000);
        }

        function hideLoadingSpinner() {
            if (spinnerTimeout) {
                clearTimeout(spinnerTimeout);
                spinnerTimeout = null;
            }
            const modal = document.getElementById('loadingModal');
            modal.classList.remove('flex');
            modal.classList.add('hidden');
        }

        // Drag & Drop Handlers (Fixed event propagation & entry support)
        function handleDragOver(e) {
            e.preventDefault();
            e.stopPropagation();
            document.getElementById('dropZone').classList.add('border-indigo-500', 'bg-zinc-950');
        }

        function handleDragLeave(e) {
            e.preventDefault();
            e.stopPropagation();
            document.getElementById('dropZone').classList.remove('border-indigo-500', 'bg-zinc-950');
        }

        async function handleDrop(e) {
            e.preventDefault();
            e.stopPropagation();
            document.getElementById('dropZone').classList.remove('border-indigo-500', 'bg-zinc-950');
            
            const filesArray = [];
            // Read all entries before the first await: the browser clears the drop data after this event.
            const entries = Array.from(e.dataTransfer.items || [])
                .map(item => item.webkitGetAsEntry ? item.webkitGetAsEntry() : null)
                .filter(Boolean);
            const files = Array.from(e.dataTransfer.files || []);

            if (entries.length > 0) {
                showLoadingSpinner('Processing Drop', 'Traversing dropped files and folders...');
                try {
                    for (const entry of entries) await traverseFileTreeAsync(entry, filesArray);
                } finally {
                    hideLoadingSpinner();
                }
            } else {
                filesArray.push(...files.filter(isSupportedFile));
            }

            if (filesArray.length > 0) {
                processIncomingFiles(filesArray);
            } else {
                showToast('No supported files or folders found', 'alert-circle');
            }
        }

        async function traverseFileTreeAsync(item, filesArray) {
            if (item.isFile) {
                const file = await new Promise(resolve => item.file(resolve, () => resolve(null)));
                if (file && isSupportedFile(file)) {
                    file.droppedPath = (item.fullPath || '').replace(/^\//, '');
                    filesArray.push(file);
                }
            } else if (item.isDirectory) {
                // readEntries gives a limited number of entries (100 in Chromium). Read until it gives none.
                const reader = item.createReader();
                for (;;) {
                    const entries = await new Promise(resolve => reader.readEntries(resolve, () => resolve([])));
                    if (entries.length === 0) break;
                    for (const entry of entries) await traverseFileTreeAsync(entry, filesArray);
                }
            }
        }

        function isSupportedFile(file) {
            const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/bmp', 'image/gif', 'application/pdf', 'text/plain', 'text/csv', 'text/markdown', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
            return validTypes.includes(file.type) || /\.(png|jpe?g|webp|bmp|gif|pdf|txt|csv|md|xlsx|xls|xlsm|docx|dotm|docm)$/i.test(file.name);
        }

        function handleFileSelection(e) {
            const rawFiles = Array.from(e.target.files);
            const validFiles = rawFiles.filter(isSupportedFile);
            const rejected = rawFiles.length - validFiles.length;
            if (rejected) showToast(rejected + ' unsupported or invalid file(s) were not processed.', 'alert-circle');
            if (validFiles.length) processIncomingFiles(validFiles);
            e.target.value = '';
        }

        // Folder path of the file. A dropped file has no webkitRelativePath; traverseFileTreeAsync sets droppedPath.
        function sourcePath(file) {
            return file.webkitRelativePath || file.droppedPath || file.name;
        }

        // Queue items that came from this same file: equal path, name, size and modification time.
        function itemsFromFile(file) {
            return fileQueue.filter(f => f.path === sourcePath(file) && (f.sourceFilename || f.name) === file.name &&
                f.size === file.size && f.lastModified === file.lastModified);
        }
        // 128 random bits. Two items with the same ID would share stored text and PII decisions.
        function randomId(prefix) {
            return prefix + Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
        }

        async function processIncomingFiles(files) {
            let addedCount = 0;
            const skipped = [];
            const failed = [];
            // Storage can be blocked by policy or full. The item is then in memory only; the intake continues.
            let notStored = 0;
            const store = async record => {
                try {
                    await db.pages.put(record);
                } catch (error) {
                    notStored++;
                    console.warn('Item not stored:', error);
                }
            };
            showLoadingSpinner('Parsing Documents', 'Reading directories, parsing spreadsheets, text, and rendering PDFs...');

            try {
                for (const file of files) {
                    const ext = file.name.split('.').pop().toLowerCase();
                    const known = itemsFromFile(file);
                    const isPdf = ext === 'pdf' || file.type === 'application/pdf';
                    if (known.length > 0 && !isPdf) {
                        skipped.push(sourcePath(file));
                        continue;
                    }
                    // A random ID, not a hash: a hash of a file name could reveal redacted PII.
                    const sourceId = known[0]?.sourceId || randomId('source_');
                    const source = { sourceId, path: sourcePath(file), lastModified: file.lastModified };

                    if (isPdf) {
                        try {
                            const arrayBuffer = await file.arrayBuffer();
                            const isFileProtocol = window.location.protocol === 'file:';
                            const loadingTask = pdfjsLib.getDocument({ 
                                data: arrayBuffer,
                                disableWorker: isFileProtocol
                            });
                            const pdfDoc = await loadingTask.promise;
                            
                            // Load only the missing pages, so that an interrupted PDF can be completed.
                            const knownPages = new Set(known.map(f => f.pageNumber));
                            if (knownPages.size === pdfDoc.numPages) skipped.push(source.path);

                            for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
                                if (knownPages.has(pageNum)) continue;
                                const page = await pdfDoc.getPage(pageNum);
                                const textContent = await page.getTextContent();
                                const nativeItems = (textContent.items || []).filter(x => typeof x.str === 'string' && x.str.trim());
                                const nativeText = nativeItems.map(x => x.str).join(' ').replace(/\s+/g, ' ').trim();
                                const viewport = page.getViewport({ scale: 2.0 });
                                const canvas = document.createElement('canvas');
                                const context = canvas.getContext('2d');
                                canvas.width = viewport.width;
                                canvas.height = viewport.height;

                                await page.render({ canvasContext: context, viewport: viewport }).promise;

                                // The text is complete only if it covers the visible content and agrees with it.
                                const layout = nativeText ? layoutFromPdfItems(nativeItems, viewport, nativeText) : null;
                                context.font = '100px sans-serif';
                                const nativeBoxes = nativeText ? pdfTextBoxes(nativeItems, viewport, nativeText, part => context.measureText(part).width) || [] : null;
                                // Form fields, stamps and notes are visible, but they are not in the text of the page.
                                const annotations = await page.getAnnotations();
                                const overlay = annotations.some(a => a.subtype !== 'Link');
                                const image = { pixels: (top, size) => context.getImageData(0, top, canvas.width, size).data, width: canvas.width, height: canvas.height };
                                const review = formValueNotShown(annotations, viewport, image) ? { reasons: ['form_value_not_shown'], reviewedAt: null } : null;
                                const overlays = nativeText ? formFieldAreas(annotations, viewport) : [];
                                const check = Boolean(nativeText) && textLayerNeedsCheck(await page.getOperatorList(), pdfjsLib.OPS, viewport, nativeBoxes, overlays);
                                const complete = Boolean(nativeText) && !overlay && !check && textLooksNormal(nativeText) && visibleContent(image, nativeBoxes).length === 0;

                                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                                const pageFile = new File([blob], `${file.name}_page_${pageNum}.png`, { type: 'image/png' });

                                const id = randomId('file_');
                                const previewUrl = URL.createObjectURL(pageFile);
                                const itemData = {
                                    id,
                                    file: pageFile,
                                    name: `${file.name} (p. ${pageNum})`,
                                    ...source,
                                    sourceFilename: file.name,
                                    pageNumber: pageNum,
                                    sourcePageCount: pdfDoc.numPages,
                                    layout,
                                    nativeBoxes,
                                    overlays,
                                    extractionMethod: complete ? 'native_pdf_text' : nativeText ? 'hybrid' : 'pdf_ocr',
                                    sourceCoordinates: nativeItems.map(x => ({ x: x.transform && x.transform[4], y: x.transform && x.transform[5], width: x.width, height: x.height })),
                                    size: file.size,
                                    type: file.type || 'application/pdf',
                                    isOcrNeeded: !complete,
                                    pageChecked: true,
                                    review,
                                    status: complete ? 'completed' : 'pending',
                                    progress: complete ? 1 : 0,
                                    text: nativeText,
                                    lowConfidenceWords: [],
                                    error: null,
                                    previewUrl
                                };
                                fileQueue.push(itemData);
                                
                                await store({
                                    id,
                                    ...source,
                                    name: itemData.name,
                                    size: itemData.size,
                                    type: itemData.type,
                                    sourceFilename: itemData.sourceFilename,
                                    pageNumber: itemData.pageNumber,
                                    sourcePageCount: itemData.sourcePageCount,
                                    layout,
                                    nativeBoxes,
                                    overlays,
                                    pageChecked: true,
                                    review,
                                    extractionMethod: itemData.extractionMethod,
                                    sourceCoordinates: itemData.sourceCoordinates,
                                    status: itemData.status,
                                    text: itemData.text,
                                    lowConfidenceWords: [],
                                    blob: pageFile
                                });

                                addedCount++;
                            }
                        } catch (err) {
                            console.error('Error parsing PDF:', err);
                            failed.push(source.path);
                            showToast(`Failed to parse PDF: ${file.name}`, 'alert-circle');
                        }
                    } 
                    else if (['docx', 'dotm', 'docm'].includes(ext)) {
                        try {
                            const arrayBuffer = await file.arrayBuffer();
                            let extractedText = '';
                            if (window.mammoth) {
                                const result = await window.mammoth.extractRawText({ arrayBuffer });
                                extractedText = result.value || '';
                            } else {
                                throw new Error('DOCX parser is unavailable. The file was not processed.');
                            }
                            if (!extractedText.trim()) throw new Error('The Open XML Word file contains no extractable text.');

                            const canvas = document.createElement('canvas');
                            canvas.width = 200; canvas.height = 200;
                            const ctx = canvas.getContext('2d');
                            ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 200, 200);
                            ctx.fillStyle = '#3b82f6'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('WORD', 50, 110);
                            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                            const thumbFile = new File([blob], `${file.name}_thumb.png`, { type: 'image/png' });

                            const id = randomId('file_');
                            const previewUrl = URL.createObjectURL(thumbFile);

                            const itemData = {
                                id,
                                file: thumbFile,
                                name: file.name,
                                ...source,
                                size: file.size,
                                type: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                isOcrNeeded: false,
                                status: 'completed',
                                progress: 1,
                                text: extractedText.trim(),
                                lowConfidenceWords: [],
                                error: null,
                                previewUrl
                            };
                            fileQueue.push(itemData);

                            await store({
                                id,
                                ...source,
                                name: itemData.name,
                                size: itemData.size,
                                type: itemData.type,
                                status: 'completed',
                                text: itemData.text,
                                lowConfidenceWords: [],
                                blob: thumbFile
                            });

                            addedCount++;
                        } catch (err) {
                            console.error('Error parsing Word document:', err);
                            failed.push(source.path);
                            showToast(`Failed to parse Word file: ${file.name}`, 'alert-circle');
                        }
                    }
                    else if (['xlsx', 'xls', 'xlsm'].includes(ext)) {
                        try {
                            const arrayBuffer = await file.arrayBuffer();
                            const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
                            
                            let combinedText = `--- EXCEL SPREADSHEET: ${file.name} ---\n`;
                            const layout = { kind: 'spreadsheet', sheets: [] };
                            workbook.SheetNames.forEach(sheetName => {
                                layout.sheets.push(combinedText.length + 1);
                                const sheet = workbook.Sheets[sheetName];
                                const csvData = XLSX.utils.sheet_to_csv(sheet);
                                combinedText += `\n[Sheet: ${sheetName}]\n${csvData}\n`;
                            });

                            const canvas = document.createElement('canvas');
                            canvas.width = 200; canvas.height = 200;
                            const ctx = canvas.getContext('2d');
                            ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 200, 200);
                            ctx.fillStyle = '#34d399'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('XLSX', 65, 110);
                            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                            const thumbFile = new File([blob], `${file.name}_thumb.png`, { type: 'image/png' });

                            const id = randomId('file_');
                            const previewUrl = URL.createObjectURL(thumbFile);

                            const itemData = {
                                id,
                                file: thumbFile,
                                name: file.name,
                                ...source,
                                size: file.size,
                                type: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                                isOcrNeeded: false,
                                status: 'completed',
                                progress: 1,
                                text: combinedText.trim(),
                                lowConfidenceWords: [],
                                layout,
                                error: null,
                                previewUrl
                            };
                            fileQueue.push(itemData);

                            await store({
                                id,
                                ...source,
                                name: itemData.name,
                                size: itemData.size,
                                type: itemData.type,
                                status: 'completed',
                                text: itemData.text,
                                lowConfidenceWords: [],
                                layout,
                                blob: thumbFile
                            });

                            addedCount++;
                        } catch (err) {
                            console.error('Error parsing Excel:', err);
                            failed.push(source.path);
                            showToast(`Failed to parse Excel file: ${file.name}`, 'alert-circle');
                        }
                    }
                    else if (ext === 'csv' || ext === 'txt' || ext === 'md' || file.type.startsWith('text/')) {
                        try {
                            const textContent = await file.text();
                            const layout = ext === 'csv' ? { kind: 'csv' } : null;
                            
                            const canvas = document.createElement('canvas');
                            canvas.width = 200; canvas.height = 200;
                            const ctx = canvas.getContext('2d');
                            ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 200, 200);
                            ctx.fillStyle = '#6366f1'; ctx.font = 'bold 24px sans-serif'; ctx.fillText(ext.toUpperCase(), 60, 110);
                            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                            const thumbFile = new File([blob], `${file.name}_thumb.png`, { type: 'image/png' });

                            const id = randomId('file_');
                            const previewUrl = URL.createObjectURL(thumbFile);

                            const itemData = {
                                id,
                                file: thumbFile,
                                name: file.name,
                                ...source,
                                size: file.size,
                                type: file.type || 'text/plain',
                                isOcrNeeded: false,
                                status: 'completed',
                                progress: 1,
                                text: textContent.trim(),
                                lowConfidenceWords: [],
                                layout,
                                error: null,
                                previewUrl
                            };
                            fileQueue.push(itemData);

                            await store({
                                id,
                                ...source,
                                name: itemData.name,
                                size: itemData.size,
                                type: itemData.type,
                                status: 'completed',
                                text: itemData.text,
                                lowConfidenceWords: [],
                                layout,
                                blob: thumbFile
                            });

                            addedCount++;
                        } catch (err) {
                            console.error('Error reading text file:', err);
                            failed.push(source.path);
                            showToast(`Failed to read text file: ${file.name}`, 'alert-circle');
                        }
                    }
                    else {
                        const id = randomId('file_');
                        const previewUrl = URL.createObjectURL(file);
                        const itemData = {
                            id,
                            file,
                            name: file.name,
                            ...source,
                            size: file.size,
                            type: file.type,
                            isOcrNeeded: true,
                            status: 'pending',
                            progress: 0,
                            text: '',
                            lowConfidenceWords: [],
                            error: null,
                            previewUrl
                        };
                        fileQueue.push(itemData);

                        await store({
                            id,
                            ...source,
                            name: itemData.name,
                            size: itemData.size,
                            type: itemData.type,
                            status: 'pending',
                            text: '',
                            lowConfidenceWords: [],
                            blob: file
                        });

                        addedCount++;
                    }
                }
            } finally {
                hideLoadingSpinner();
                await updateDbCountBadge();
                updateTokenEstimate();
            }

            if (addedCount > 0 || skipped.length > 0) {
                const list = names => names.slice(0, 3).join(', ') + (names.length > 3 ? ', …' : '');
                const parts = [];
                if (addedCount > 0) parts.push(`Added ${addedCount} items to queue${notStored ? '' : ' & IndexedDB'}`);
                if (notStored > 0) parts.push(`Warning: browser storage is not available. ${notStored} item(s) are in memory only. Export them before you close the app`);
                if (skipped.length > 0) parts.push(`${skipped.length} file(s) skipped (already in the queue): ${list(skipped)}`);
                if (failed.length > 0) parts.push(`${failed.length} file(s) failed: ${list(failed)}`);
                showToast(parts.join('. '), skipped.length || failed.length || notStored ? 'alert-circle' : 'check-circle');
            }
            if (addedCount > 0) {
                if (fileQueue.length > 0 && !activeInspectorId) {
                    inspectFile(fileQueue[0].id);
                }
                updateQueueUI();
                renderResultsGrid();
                updateExportButtonsState();
                document.getElementById('startBtn').removeAttribute('disabled');
                refreshPiiBadge();
            }
        }

        // Load saved batch from IndexedDB with prominent call-to-action banner
        async function loadBatchFromDB() {
            showLoadingSpinner('Loading from IndexedDB', 'Fetching saved documents and OCR results...');
            try {
                const savedPages = await db.pages.toArray();
                if (savedPages.length === 0) {
                    showToast('No saved batch found in IndexedDB', 'info');
                    hideLoadingSpinner();
                    return;
                }

                // Items that could not be stored are in memory only. Keep them.
                const stored = new Set(savedPages.map(p => p.id));
                const memoryOnly = fileQueue.filter(f => !stored.has(f.id));
                fileQueue = [...savedPages.map(itemFromRecord), ...memoryOnly];
                updateQueueUI();
                renderResultsGrid();
                updateExportButtonsState();
                document.getElementById('startBtn').removeAttribute('disabled');
                
                const completedCount = fileQueue.filter(f => f.status === 'completed').length;
                if (completedCount > 0) {
                    document.getElementById('exportZipBtn').removeAttribute('disabled');
                    document.getElementById('exportTxtBtn').removeAttribute('disabled');
                    document.getElementById('exportJsonBtn').removeAttribute('disabled');
                    document.getElementById('exportJsoncBtn').removeAttribute('disabled');
                    document.getElementById('exportJsonlBtn').removeAttribute('disabled');
                    document.getElementById('previewJsoncModalBtn').removeAttribute('disabled');
                }

                showToast(`Successfully loaded ${fileQueue.length} items from IndexedDB!`, 'database');
                refreshPiiBadge();
                
                // Visual CTA Banner in UI
                showDbLoadedBanner(fileQueue.length, completedCount);
            } catch (e) {
                console.error(e);
                showToast('Failed to load from IndexedDB', 'alert-circle');
            } finally {
                hideLoadingSpinner();
                await updateDbCountBadge();
                updateTokenEstimate();
            }
        }

        function showDbLoadedBanner(total, completed) {
            const container = document.getElementById('resultsContainer');
            const bannerHtml = `
                <div id="dbLoadedBanner" class="col-span-full bg-gradient-to-r from-emerald-950/90 to-slate-900 border border-emerald-500/40 rounded-3xl p-5 mb-2 flex items-center justify-between shadow-xl ring-1 ring-emerald-500/20">
                    <div class="flex items-center space-x-3.5">
                        <div class="p-3 bg-emerald-500/20 border border-emerald-500/30 rounded-2xl text-emerald-400">
                            <i data-lucide="database" class="w-6 h-6"></i>
                        </div>
                        <div>
                            <h4 class="text-sm font-bold text-white tracking-tight">IndexedDB Session Restored Successfully!</h4>
                            <p class="text-xs text-emerald-300/90 mt-0.5">Loaded <strong>${Number(total)} items</strong> (${Number(completed)} completed). You can inspect contents, review low-confidence words, or preview/export JSONC immediately.</p>
                        </div>
                    </div>
                    <div class="flex items-center space-x-3">
                        <button onclick="openJsoncPreviewModal()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md cursor-pointer">
                            Preview JSONC
                        </button>
                        <button onclick="document.getElementById('dbLoadedBanner').remove()" class="text-slate-400 hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>
            `;
            container.insertAdjacentHTML('afterbegin', bannerHtml);
            refreshIcons();
        }

        function clearQueue() {
            if (isProcessing) {
                showToast('Cannot clear queue while processing', 'alert-circle');
                return;
            }
            fileQueue.forEach(f => {
                try { URL.revokeObjectURL(f.previewUrl); } catch(e) {}
            });
            fileQueue = [];
            activeInspectorId = null;
            pbgcPiiFindings = [];
            piiScanState = 'not_scanned';
            piiLastScanAt = null;
            piiExportOverride = null;
            document.getElementById('inspectorPanel').classList.add('hidden');
            updateQueueUI();
            renderResultsGrid();
            document.getElementById('startBtn').setAttribute('disabled', 'true');
            document.getElementById('exportZipBtn').setAttribute('disabled', 'true');
            document.getElementById('exportTxtBtn').setAttribute('disabled', 'true');
            document.getElementById('exportJsonBtn').setAttribute('disabled', 'true');
            document.getElementById('exportJsoncBtn').setAttribute('disabled', 'true');
            document.getElementById('exportJsonlBtn').setAttribute('disabled', 'true');
            document.getElementById('previewJsoncModalBtn').setAttribute('disabled', 'true');
            document.getElementById('queueEtaText').textContent = 'Calculating...';
            
            db.pages.clear().then(() => updateDbCountBadge());
            db.meta.clear();
            updateTokenEstimate();
            refreshPiiBadge();
            showToast('Queue cleared — stored PII disposed per IM 15-03', 'trash-2');
        }

        function updateQueueUI() {
            const listEl = document.getElementById('fileQueueList');
            const badgeEl = document.getElementById('fileCountBadge');
            badgeEl.textContent = `${fileQueue.length} items`;

            if (fileQueue.length === 0) {
                listEl.innerHTML = `
                    <div class="text-center py-16 text-slate-500">
                        <div class="w-12 h-12 rounded-2xl bg-zinc-900 border border-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-600 shadow-inner">
                            <i data-lucide="inbox" class="w-6 h-6"></i>
                        </div>
                        <p class="text-xs font-semibold text-slate-400">No items selected</p>
                        <p class="text-[10px] text-slate-500 mt-1 max-w-[200px] mx-auto">Select files, folders, or documents</p>
                    </div>
                `;
                refreshIcons();
                return;
            }

            let html = '';
            fileQueue.forEach(item => {
                let statusBadge = '';
                if (item.status === 'pending') statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium text-slate-400 bg-slate-800/80">Pending</span>';
                else if (item.status === 'processing') statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 animate-pulse">OCR ' + Math.round(item.progress * 100) + '%</span>';
                else if (needsReview(item)) statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30">Needs review</span>';
                else if (item.status === 'completed') statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">Done</span>';
                else if (item.status === 'error') statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold text-red-400 bg-red-500/10 border border-red-500/20">Error</span>';

                html += `
                    <div data-document-card class="p-3 rounded-2xl hover:bg-zinc-900 cursor-pointer transition-all flex items-center space-x-3 group ${activeInspectorId === item.id ? 'bg-zinc-900 border border-indigo-500/50 shadow-md' : 'border border-transparent'}">
                        <div class="w-10 h-10 rounded-xl bg-black border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                            <img data-document-preview class="w-full h-full object-cover">
                        </div>
                        <div class="flex-1 min-w-0">
                            <h4 class="text-xs font-semibold text-slate-200 truncate group-hover:text-indigo-300 transition-colors">${escapeHtml(item.name)}</h4>
                            <p class="text-[10px] text-slate-400 truncate mt-0.5">${formatBytes(item.size)}</p>
                        </div>
                        <div class="shrink-0">
                            ${statusBadge}
                        </div>
                    </div>
                `;
            });
            listEl.innerHTML = html;
            bindDocumentCards(listEl, fileQueue);
            refreshIcons();
        }

        function formatBytes(bytes, decimals = 2) {
            if (bytes === 0) return '0 Bytes';
            const k = 1024;
            const dm = decimals < 0 ? 0 : decimals;
            const sizes = ['Bytes', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
        }

// @@include:edition/tesseract-paths.js
        async function createOcrWorker() {
            const lang = document.getElementById('ocrLang').value;
            const statusTextEl = document.getElementById('engineStatusText');
            const paths = await tesseractPaths(lang);
            try {
                // Tesseract.js reports a start error only to errorHandler. Without this, a damaged file stops the app.
                return await new Promise((resolve, reject) => {
                    const limit = setTimeout(() => reject(new Error('The OCR engine did not start in 2 minutes')), 120000);
                    Tesseract.createWorker(lang, 1, {
                        ...paths,
                        // Versioned key: an older build cached a different model under the default key.
                        cachePath: 'tessdata-4.0.0',
                        gzip: true,
                        errorHandler: error => reject(new Error('The OCR engine did not start: ' + (error && error.message || error))),
                        logger: m => {
                            if (m && m.status) {
                                statusTextEl.textContent = `${m.status} (${Math.round((m.progress || 0) * 100)}%)`;
                            }
                        }
                    }).then(resolve, reject).finally(() => clearTimeout(limit));
                });
            } finally {
                if (paths.workerPath.startsWith('blob:')) URL.revokeObjectURL(paths.workerPath);
            }
        }

        // Robust Batch OCR & Parser Engine with Confidence Extraction
        async function startBatchOCR() {
            if (isProcessing) return;
            const pendingFiles = fileQueue.filter(f => f.status === 'pending' || f.status === 'error');
            if (pendingFiles.length === 0) {
                showToast('All items have already been processed', 'info');
                return;
            }

            isProcessing = true;
            isPaused = false;
            const run = ++ocrRun;
            const stopped = () => run !== ocrRun;
            let worker = null;
            startTime = Date.now();
            
            document.getElementById('startBtn').setAttribute('disabled', 'true');
            document.getElementById('pauseBtn').removeAttribute('disabled');
            document.getElementById('progressBarContainer').classList.remove('hidden');
            
            if (timerInterval) clearInterval(timerInterval);
            
            let completedCountStart = fileQueue.filter(f => f.status === 'completed').length;
            
            timerInterval = setInterval(() => {
                const elapsed = Math.floor((Date.now() - startTime) / 1000);
                document.getElementById('queueTimeText').textContent = `Elapsed: ${elapsed}s`;

                const completedNow = fileQueue.filter(f => f.status === 'completed').length;
                const newlyCompleted = completedNow - completedCountStart;
                const totalPending = fileQueue.length - completedNow;

                if (newlyCompleted > 0 && elapsed > 2) {
                    const avgTimePerItem = elapsed / newlyCompleted;
                    const remainingSeconds = Math.round(totalPending * avgTimePerItem);
                    document.getElementById('queueEtaText').textContent = formatTimeRemaining(remainingSeconds);
                } else if (completedNow === 0) {
                    document.getElementById('queueEtaText').textContent = 'Calculating...';
                }
            }, 1000);

            const statusTextEl = document.getElementById('engineStatusText');
            statusTextEl.textContent = 'Processing Queue...';
            
            const needsOcr = pendingFiles.some(f => f.isOcrNeeded);

            try {
                if (needsOcr) {
                    showLoadingSpinner('Initializing Tesseract OCR', 'Loading language model data...');
                    worker = await createOcrWorker();
                    if (stopped()) return;
                    currentWorker = worker;
                    hideLoadingSpinner();
                }

                for (let i = 0; i < fileQueue.length; i++) {
                    if (stopped()) break;
                    
                    while (isPaused) {
                        await new Promise(r => setTimeout(r, 200));
                        if (stopped()) break;
                    }
                    if (stopped()) break;

                    const item = fileQueue[i];
                    if (item.status === 'completed') continue;

                    item.status = 'processing';
                    item.progress = 0;
                    updateQueueUI();
                    renderResultsGrid();

                    document.getElementById('currentProcessingLabel').textContent = `Processing (${i+1}/${fileQueue.length}): ${item.name}`;

                    try {
                        if (item.isOcrNeeded) {
                            if (!worker) throw new Error('The OCR engine is not available');
                            if (worker.stuck) {
                                worker = await workerFor(worker);
                                if (stopped()) break;
                                currentWorker = worker;
                            }
                            const result = await readPage(worker, item, false);
                            if (stopped()) break;
                            Object.assign(item, result, { pageChecked: true });
                        }
                        item.status = 'completed';
                        item.progress = 1;
                        item.error = null;
                        await saveExtraction(item);
                    } catch (err) {
                        // Stop ends the OCR engine. The page waits for the next start.
                        if (stopped()) break;
                        console.error(`Processing Error on ${item.name}:`, err);
                        item.status = 'error';
                        item.error = err.message || 'Processing Failed';
                        // Keep the native text of a PDF page. The page stays incomplete.
                        if (!item.nativeBoxes) {
                            item.text = '[Extraction Failed: ' + item.error + ']';
                            item.layout = null;
                        }
                        item.lowConfidenceWords = [];
                        item.review = { reasons: [...formValueReason(item), 'ocr_failed'], reviewedAt: null };
                        await saveExtraction(item);
                    }

                    updateQueueUI();
                    renderResultsGrid();
                    updateExportButtonsState();
                    updateGlobalProgress();
                    updateTokenEstimate();
                }

            } catch (err) {
                if (stopped()) return;
                console.error('Engine error:', err);
                showToast('Engine Error: ' + (err.message || err), 'alert-circle');
            } finally {
                if (worker) await worker.terminate().catch(() => {});
                if (!stopped()) {
                    currentWorker = null;
                    hideLoadingSpinner();
                    await updateDbCountBadge();
                }
            }
            if (stopped()) return;

            // Cleanup & Reset state
            isProcessing = false;
            if (timerInterval) clearInterval(timerInterval);
            document.getElementById('startBtn').removeAttribute('disabled');
            document.getElementById('pauseBtn').setAttribute('disabled', 'true');
            document.getElementById('progressBarContainer').classList.add('hidden');
            statusTextEl.textContent = 'Ready';
            document.getElementById('queueEtaText').textContent = 'Completed';

            const completedCount = fileQueue.filter(f => f.status === 'completed').length;
            if (completedCount > 0) {
                document.getElementById('exportZipBtn').removeAttribute('disabled');
                document.getElementById('exportTxtBtn').removeAttribute('disabled');
                document.getElementById('exportJsonBtn').removeAttribute('disabled');
                document.getElementById('exportJsoncBtn').removeAttribute('disabled');
                document.getElementById('exportJsonlBtn').removeAttribute('disabled');
                document.getElementById('previewJsoncModalBtn').removeAttribute('disabled');
                const reviews = fileQueue.filter(needsReview).length;
                showToast(`Batch processing completed! ${completedCount} items processed successfully.` +
                    (reviews ? ` ${reviews} page(s) can be incomplete and need your review before export.` : ''), reviews ? 'alert-circle' : 'check-circle');
            }
            refreshPiiBadge();
        }

        function formatTimeRemaining(seconds) {
            if (seconds < 60) return `${seconds}s remaining`;
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}m ${secs}s remaining`;
        }

        function pauseBatchOCR() {
            isPaused = !isPaused;
            const pauseBtn = document.getElementById('pauseBtn');
            const statusTextEl = document.getElementById('engineStatusText');
            if (isPaused) {
                pauseBtn.innerHTML = '<i data-lucide="play" class="w-3.5 h-3.5"></i><span>Resume</span>';
                statusTextEl.textContent = 'Paused';
                showToast('Batch paused', 'pause');
            } else {
                pauseBtn.innerHTML = '<i data-lucide="pause" class="w-3.5 h-3.5"></i><span>Pause</span>';
                statusTextEl.textContent = 'Resuming...';
                showToast('Batch resumed', 'play');
            }
            refreshIcons();
        }

        function stopBatchOCR() {
            ocrRun++;
            isPaused = false;
            hideLoadingSpinner();
            if (currentWorker) {
                currentWorker.terminate().catch(() => {});
                currentWorker = null;
            }
            isProcessing = false;
            if (timerInterval) clearInterval(timerInterval);
            document.getElementById('startBtn').removeAttribute('disabled');
            document.getElementById('pauseBtn').setAttribute('disabled', 'true');
            document.getElementById('progressBarContainer').classList.add('hidden');
            document.getElementById('engineStatusText').textContent = 'Ready';
            document.getElementById('queueEtaText').textContent = 'Stopped';
            // The page was not read. It waits for the next start.
            for (const item of fileQueue) if (item.status === 'processing') Object.assign(item, { status: 'pending', progress: 0 });
            updateQueueUI();
            renderResultsGrid();
            showToast('Batch stopped', 'square');
        }

        function updateGlobalProgress() {
            const total = fileQueue.length;
            if (total === 0) return;
            const completed = fileQueue.filter(f => f.status === 'completed' || f.status === 'error').length;
            
            let totalProgressSum = 0;
            fileQueue.forEach(f => {
                if (f.status === 'completed') totalProgressSum += 1;
                else if (f.status === 'processing') totalProgressSum += (f.progress || 0);
            });

            const percent = Math.round((totalProgressSum / total) * 100);
            document.getElementById('progressPercentage').textContent = percent + '%';
            document.getElementById('progressBarFill').style.width = percent + '%';
            document.getElementById('queueProgressText').textContent = `Progress: ${completed} / ${total} items`;
        }

        // Toggle RegEx Search Mode
        function toggleRegexMode() {
            isRegexSearchEnabled = !isRegexSearchEnabled;
            const btn = document.getElementById('regexToggleBtn');
            const input = document.getElementById('searchInput');
            if (isRegexSearchEnabled) {
                btn.className = 'absolute right-2 inline-flex items-center justify-center px-2 py-1 bg-indigo-600 text-white text-[10px] font-mono rounded-lg border border-indigo-400 transition-all cursor-pointer shadow-sm';
                btn.title = 'RegEx Search Enabled';
                input.placeholder = 'Search RegEx (e.g. \\d{3}-\\d{2})...';
                showToast('RegEx search mode enabled', 'code');
            } else {
                btn.className = 'absolute right-2 inline-flex items-center justify-center px-2 py-1 bg-slate-800 hover:bg-slate-750 text-slate-400 hover:text-indigo-300 text-[10px] font-mono rounded-lg border border-slate-700 transition-all cursor-pointer';
                btn.title = 'Toggle Regular Expression Search';
                input.placeholder = 'Search text (RegEx supported)...';
                showToast('Standard search mode enabled', 'search');
            }
            filterResults();
        }

        // Results Rendering, Search & RegEx Support
        
        function highlightMatches(text, regex) {
            if (!text) return '<span class="text-slate-600 italic">No text extracted yet...</span>';
            const raw = String(text);
            if (!regex) return escapeHtml(raw);
            try {
                const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
                const gRegex = new RegExp(regex.source, flags);
                let html = '', offset = 0;
                for (const match of raw.matchAll(gRegex)) {
                    html += escapeHtml(raw.slice(offset, match.index));
                    html += '<mark class="bg-amber-500/40 text-amber-200 font-bold rounded px-1 py-0.5 border border-amber-500/50">' + escapeHtml(match[0]) + '</mark>';
                    offset = match.index + match[0].length;
                }
                return html + escapeHtml(raw.slice(offset));
            } catch(e) {
                return escapeHtml(raw);
            }
        }

        function renderResultsGrid() {
            const container = document.getElementById('resultsContainer');
            const searchInput = document.getElementById('searchInput');
            const rawQuery = searchInput ? searchInput.value.trim() : '';
            
            let regex = null;
            let searchError = false;
            if (rawQuery) {
                if (isRegexSearchEnabled) {
                    try {
                        let pq = rawQuery.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t'); regex = new RegExp(pq, 'gi');
                    } catch (e) {
                        searchError = true;
                    }
                } else {
                    regex = new RegExp(rawQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                }
            }
            
            const filteredQueue = fileQueue.filter(item => {
                if (!rawQuery) return true;
                if (searchError) return false;
                const matchName = regex.test(item.name);
                const matchText = regex.test(item.text || '');
                return matchName || matchText;
            });

            document.getElementById('resultsCount').textContent = `Showing ${filteredQueue.length} of ${fileQueue.length} items`;

            const existingBanner = document.getElementById('dbLoadedBanner');
            if (existingBanner) existingBanner.remove();

            if (fileQueue.length === 0) {
                container.innerHTML = `
                    <div class="col-span-full flex flex-col items-center justify-center py-28 text-slate-600">
                        <div class="w-16 h-16 rounded-3xl bg-zinc-950 border border-slate-800 flex items-center justify-center mb-4 text-slate-600 shadow-inner">
                            <i data-lucide="file-search" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-sm font-semibold text-slate-300">No Document Results Yet</h3>
                        <p class="text-xs text-slate-500 mt-1 max-w-sm text-center">Add images, PDFs, CSV, Excel (.xlsx), Text, or Markdown files to the queue and extract structured data instantly.</p>
                    </div>
                `;
                if (existingBanner) container.prepend(existingBanner);
                refreshIcons();
                return;
            }

            if (filteredQueue.length === 0) {
                container.innerHTML = `
                    <div class="col-span-full flex flex-col items-center justify-center py-28 text-slate-600">
                        <div class="w-16 h-16 rounded-3xl bg-zinc-950 border border-slate-800 flex items-center justify-center mb-4 text-slate-600 shadow-inner">
                            <i data-lucide="search-x" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-sm font-semibold text-slate-300">${searchError ? 'Invalid Regular Expression syntax' : 'No matching items found'}</h3>
                        <p class="text-xs text-slate-500 mt-1">${searchError ? 'Check your RegEx pattern brackets and escape sequences' : 'Try adjusting your search query or RegEx pattern'}</p>
                    </div>
                `;
                if (existingBanner) container.prepend(existingBanner);
                refreshIcons();
                return;
            }

            let html = '';
            filteredQueue.forEach(item => {
                let statusBadge = '';
                if (item.status === 'pending') statusBadge = '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium text-slate-400 bg-slate-800">Pending</span>';
                else if (item.status === 'processing') statusBadge = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 animate-pulse">Processing ${Math.round((item.progress || 0) * 100)}%</span>`;
                else if (needsReview(item)) statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30">Needs review</span>';
                else if (item.status === 'completed') statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">Completed</span>';
                else if (item.status === 'error') statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-red-400 bg-red-500/10 border border-red-500/30">Error</span>';

                const displayText = highlightMatches(item.text, regex);
                const lowConfCount = Array.isArray(item.lowConfidenceWords) ? item.lowConfidenceWords.length : 0;

                html += `
                    <div data-document-card class="bg-zinc-950 border ${activeInspectorId === item.id ? 'border-indigo-500 shadow-xl shadow-indigo-500/10 ring-1 ring-indigo-500/30' : 'border-slate-800 hover:border-slate-700'} rounded-3xl p-5 flex flex-col transition-all cursor-pointer group shadow-md">
                        <div class="flex items-center justify-between mb-3.5">
                            <div class="flex items-center space-x-3 min-w-0">
                                <div class="w-10 h-10 rounded-2xl bg-black border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                                    <img data-document-preview class="w-full h-full object-cover">
                                </div>
                                <div class="min-w-0">
                                    <h4 class="text-xs font-bold text-slate-200 truncate group-hover:text-indigo-300 transition-colors">${escapeHtml(item.name)}</h4>
                                    <p class="text-[10px] text-slate-400 mt-0.5 font-mono">${formatBytes(item.size)}</p>
                                </div>
                            </div>
                            <div class="shrink-0 flex items-center space-x-2">
                                ${lowConfCount > 0 ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30">⚠️ ' + lowConfCount + ' low-conf</span>' : ''}
                                ${statusBadge}
                            </div>
                        </div>
                        <div class="flex-1 bg-black border border-slate-850 rounded-2xl p-3.5 font-mono text-xs text-slate-300 h-36 overflow-y-auto select-text whitespace-pre-wrap shadow-inner leading-relaxed">${displayText}</div>
                        <div class="mt-4 flex items-center justify-between pt-3 border-t border-slate-800/80 text-[11px] text-slate-400">
                            <span class="font-medium">${item.text ? item.text.split(/\s+/).filter(Boolean).length + ' words' : '0 words'}</span>
                            <span class="text-indigo-400 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-1">Inspect Item <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></span>
                        </div>
                    </div>
                `;
            });

            container.innerHTML = html;
            bindDocumentCards(container, filteredQueue);
            if (existingBanner) container.prepend(existingBanner);
            refreshIcons();
        }

        function filterResults() {
            renderResultsGrid();
        }

        function escapeHtml(text) {
            const map = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            };
            return String(text ?? '').replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        // Preview URLs are generated locally from file blobs, never from document text.
        function safePreviewUrl(url) {
            return typeof url === 'string' && url.startsWith('blob:') ? url : '';
        }

        function setDocumentPreview(img, url) {
            const safe = safePreviewUrl(url);
            if (safe) img.src = safe;
            else img.removeAttribute('src');
        }

        function bindDocumentCards(container, items) {
            container.querySelectorAll('[data-document-card]').forEach((card, index) => {
                const item = items[index];
                card.addEventListener('click', () => inspectFile(item.id));
                setDocumentPreview(card.querySelector('[data-document-preview]'), item.previewUrl);
            });
        }

        // Inspector Panel Actions
        function inspectFile(id) {
            activeInspectorId = id;
            const item = fileQueue.find(f => f.id === id);
            if (!item) return;

            document.getElementById('inspectorPanel').classList.remove('hidden');
            document.getElementById('inspectorTitle').textContent = item.name;
            setDocumentPreview(document.getElementById('inspectorImage'), item.previewUrl);
            document.getElementById('inspectorMetaSize').textContent = `${formatBytes(item.size)}`;
            document.getElementById('inspectorTextarea').value = item.text || '';

                        // Set rich, colorful VS Code / Material style SVG file icons
            const ext = item.name.split('.').pop().toLowerCase();
            // iconContainer removed
            const typeLabel = document.getElementById('inspectorDocTypeLabel');
            const docBadge = document.getElementById('inspectorDocBadge');
            const imgEl = document.getElementById('inspectorImage');
            
            typeLabel.textContent = `${ext.toUpperCase()} Document`;

            if (['xlsx', 'xls', 'csv', 'txt', 'md'].includes(ext) || (!item.pageNumber && item.type && !item.type.startsWith('image/'))) {
                docBadge.classList.remove('hidden');
                imgEl.classList.add('hidden');
            } else {
                docBadge.classList.add('hidden');
                imgEl.classList.remove('hidden');
            }

            let svgIcon = '';
            let containerBg = 'bg-zinc-950 border-slate-700';

            if (ext === 'pdf') {
                containerBg = 'bg-red-500/15 border-red-500/40 shadow-red-500/20';
                svgIcon = `<svg class="w-10 h-10 text-red-400 drop-shadow-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15h6"/><path d="M9 11h6"/></svg>`;
            } else if (['xlsx', 'xls', 'csv'].includes(ext)) {
                containerBg = 'bg-emerald-500/15 border-emerald-500/40 shadow-emerald-500/20';
                svgIcon = `<svg class="w-10 h-10 text-emerald-400 drop-shadow-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="10" y1="9" x2="10" y2="9.01"/></svg>`;
            } else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
                containerBg = 'bg-purple-500/15 border-purple-500/40 shadow-purple-500/20';
                svgIcon = `<svg class="w-10 h-10 text-purple-400 drop-shadow-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
            } else if (['txt', 'md'].includes(ext)) {
                containerBg = 'bg-blue-500/15 border-blue-500/40 shadow-blue-500/20';
                svgIcon = `<svg class="w-10 h-10 text-blue-400 drop-shadow-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`;
            } else {
                containerBg = 'bg-amber-500/15 border-amber-500/40 shadow-amber-500/20';
                svgIcon = `<svg class="w-10 h-10 text-amber-400 drop-shadow-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
            }

            renderPageReview(item);
            const reviewTrigger = document.getElementById('inspectorReviewTrigger');
            const reviewBtnText = document.getElementById('inspectorReviewBtnText');
            if (item.lowConfidenceWords && item.lowConfidenceWords.length > 0) {
                reviewTrigger.classList.remove('hidden');
                reviewBtnText.textContent = `Review Low-Confidence Words (${item.lowConfidenceWords.length})`;
            } else {
                reviewTrigger.classList.add('hidden');
            }

            updateQueueUI();
            renderResultsGrid();
        }

        // Low-Confidence Review Wizard Functions
        function openLowConfWizardForActiveItem() {
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (!item || !item.lowConfidenceWords || item.lowConfidenceWords.length === 0) {
                showToast('No low-confidence words flagged for this item', 'info');
                return;
            }
            activeLowConfItemId = item.id;
            activeLowConfWords = [...item.lowConfidenceWords];
            currentLowConfIndex = 0;
            showCurrentLowConfWord();
            toggleModal('lowConfModal', true);
        }

        function showCurrentLowConfWord() {
            if (currentLowConfIndex >= activeLowConfWords.length) {
                closeLowConfWizard();
                showToast('All low-confidence words reviewed!', 'check-circle');
                renderResultsGrid();
                return;
            }
            const wordObj = activeLowConfWords[currentLowConfIndex];
            const item = fileQueue.find(f => f.id === activeLowConfItemId);
            
            document.getElementById('lowConfItemName').textContent = item?.name || 'Document';
            document.getElementById('lowConfCounter').textContent = `Word ${currentLowConfIndex + 1} of ${activeLowConfWords.length}`;
            document.getElementById('lowConfWordDisplay').textContent = wordObj.text;
            document.getElementById('lowConfScoreBadge').textContent = `${Math.round(wordObj.confidence)}% conf`;
            document.getElementById('lowConfInput').value = wordObj.text;
            document.getElementById('lowConfInput').focus();
            document.getElementById('lowConfInput').select();

            renderLowConfSnippetCrop(item, wordObj);
        }

        function renderLowConfSnippetCrop(item, wordObj) {
            const canvas = document.getElementById('lowConfCropCanvas');
            const fallbackText = document.getElementById('lowConfFallbackCropText');
            if (!item || !safePreviewUrl(item.previewUrl)) {
                if (canvas) canvas.classList.add('hidden');
                if (fallbackText) {
                    fallbackText.classList.remove('hidden');
                    fallbackText.textContent = wordObj.text;
                }
                return;
            }

            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                if (!canvas) return;
                const ctx = canvas.getContext('2d');
                canvas.width = canvas.parentElement.clientWidth || 250;
                canvas.height = canvas.parentElement.clientHeight || 96;
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                if (wordObj.bbox) {
                    const bx = wordObj.bbox;
                    const pad = 24;
                    const sx = Math.max(0, bx.x0 - pad);
                    const sy = Math.max(0, bx.y0 - pad);
                    const sw = Math.min(img.width - sx, (bx.x1 - bx.x0) + (pad * 2));
                    const sh = Math.min(img.height - sy, (bx.y1 - bx.y0) + (pad * 2));

                    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
                    canvas.classList.remove('hidden');
                    if (fallbackText) fallbackText.classList.add('hidden');
                } else {
                    ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, canvas.width, canvas.height);
                    canvas.classList.remove('hidden');
                    if (fallbackText) fallbackText.classList.add('hidden');
                }
            };
            img.onerror = () => {
                if (canvas) canvas.classList.add('hidden');
                if (fallbackText) {
                    fallbackText.classList.remove('hidden');
                    fallbackText.textContent = wordObj.text;
                }
            };
            img.src = safePreviewUrl(item.previewUrl);
        }

        // Move word positions after an edit. A word that the edit touches gets start = null: no certain position.
        function moveLowConfWords(words, oldText, edit) {
            for (const word of words) {
                const at = locateLowConfWord(oldText, word);
                if (at === -1) word.start = null;
                else if (at + word.text.length <= edit.start) word.start = at;
                else word.start = at >= edit.oldEnd ? at + edit.newEnd - edit.oldEnd : null;
            }
        }

        // Position of the word in the text, or -1 if it is not certain.
        // Records from older versions have no start. Their word is certain only if it occurs one time.
        function locateLowConfWord(text, word) {
            if (word.start === null) return -1;
            if (Number.isInteger(word.start)) return text.startsWith(word.text, word.start) ? word.start : -1;
            const first = text.indexOf(word.text);
            return first !== -1 && text.indexOf(word.text, first + 1) === -1 ? first : -1;
        }

        function acceptLowConfWord() {
            const corrected = document.getElementById('lowConfInput').value.trim();
            const word = activeLowConfWords[currentLowConfIndex];
            const item = fileQueue.find(f => f.id === activeLowConfItemId);
            let uncertain = false;

            if (item && word) {
                const at = corrected === word.text ? 0 : locateLowConfWord(item.text || '', word);
                uncertain = at === -1;
                if (!uncertain) {
                    item.lowConfidenceWords = item.lowConfidenceWords.filter(w => w !== word);
                    if (corrected !== word.text) {
                        const edit = { start: at, oldEnd: at + word.text.length, newEnd: at + corrected.length };
                        moveLowConfWords(item.lowConfidenceWords, item.text, edit);
                        item.text = item.text.slice(0, at) + corrected + item.text.slice(edit.oldEnd);
                        item.layout = moveLayout(item.layout, [edit], item.text);
                        cancelReview(item);
                    }
                    if (activeInspectorId === item.id) inspectFile(item.id);
                    db.pages.update(item.id, { review: item.review || null, text: item.text, layout: item.layout || null, lowConfidenceWords: item.lowConfidenceWords });
                    updateTokenEstimate();
                }
            }
            skipLowConfWord();
            if (uncertain) showToast(`Not changed: the position of "${word.text}" is not certain. Correct it in the text editor.`, 'alert-circle');
        }

        function skipLowConfWord() {
            currentLowConfIndex++;
            showCurrentLowConfWord();
        }

        function closeLowConfWizard() {
            toggleModal('lowConfModal', false);
            activeLowConfWords = [];
            currentLowConfIndex = 0;
            activeLowConfItemId = null;
            renderResultsGrid();
        }

        function closeInspector() {
            activeInspectorId = null;
            document.getElementById('inspectorPanel').classList.add('hidden');
            updateQueueUI();
            renderResultsGrid();
        }

        async function updateInspectorText(newText) {
            if (!activeInspectorId) return;
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (item) {
                item.lowConfidenceWords = item.lowConfidenceWords || [];
                const edit = textEdit(item.text || '', newText);
                moveLowConfWords(item.lowConfidenceWords, item.text || '', edit);
                item.layout = editLayout(item.layout, item.text || '', newText);
                item.text = newText;
                cancelReview(item);
                renderPageReview(item);
                await db.pages.update(item.id, { review: item.review || null, text: newText, layout: item.layout || null, lowConfidenceWords: item.lowConfidenceWords });
                renderResultsGrid();
                updateTokenEstimate();
            }
        }

        function copyInspectorText() {
            if (!piiExportGuard()) return;
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (!item) return;
            const textarea = document.getElementById('inspectorTextarea');
            textarea.value = item.text || '';
            textarea.select();
            navigator.clipboard.writeText(textarea.value);
            showToast('Extracted text copied to clipboard', 'copy');
        }

        function downloadSingleTxt() {
            if (!piiExportGuard()) return;
            if (!activeInspectorId) return;
            const item = fileQueue.find(f => f.id === activeInspectorId);
            if (!item) return;

            const blob = new Blob([item.text || ''], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${item.name.replace(/\.[^/.]+$/, '')}_parsed.txt`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Downloaded text file', 'download');
        }

        // Export Functions with Consistent Timestamp Naming: batch-yyyy-mm-dd_hh-mm[pm|am]
        function exportAllAsZip() {
            if (!piiExportGuard()) return;
            const completedItems = fileQueue.filter(f => f.status === 'completed');
            if (completedItems.length === 0) {
                showToast('No completed results to export', 'alert-circle');
                return;
            }
            const unresolved = getPiiUnresolved();
            if (unresolved.length > 0 && !piiExportOverride) {
                showToast('Heads-up: ' + unresolved.length + ' unresolved critical/high PII finding(s) will be included in this encrypted ZIP. Use a strong password (IM 10-03).', 'info');
            }
            document.getElementById('zipPasswordInput').value = '';
            toggleModal('zipPasswordModal', true);
        }

        async function confirmAndGenerateProtectedZip() {
            if (!piiExportGuard()) return;
            const password = document.getElementById('zipPasswordInput').value.trim();
            const unresolved = getPiiUnresolved();
            if (unresolved.length > 0 && !password) {
                showToast('Password required — ' + unresolved.length + ' unresolved critical/high PII finding(s) must be encrypted per PBGC IM 10-03. Set a strong password.', 'lock-keyhole');
                toggleModal('zipPasswordModal', true);
                document.getElementById('zipPasswordInput').focus();
                return;
            }
            toggleModal('zipPasswordModal', false);

            const completedItems = fileQueue.filter(f => f.status === 'completed').map(f => ({text: f.text || ''}));
            const exportFingerprint = currentPiiFingerprint();
            if (completedItems.length === 0) return;
            if (typeof zip === 'undefined' || !zip.ZipWriter || !zip.BlobWriter || !zip.TextReader) {
                showToast('ZIP encryption library failed to load', 'alert-circle');
                return;
            }

            showLoadingSpinner('Generating Protected ZIP', password ? 'Compressing and encrypting with WinZip AES-256...' : 'Compressing files into ZIP...');
            try {
                const timestamp = getFormattedTimestamp();
                const folderName = `batch-${timestamp}`;
                const writer = new zip.ZipWriter(new zip.BlobWriter('application/zip'));
                const entryOptions = password ? { password, encryptionStrength: 3 } : {};

                for (const [idx, item] of completedItems.entries()) {
                    const safeName = `document-${String(idx + 1).padStart(4, '0')}.txt`;
                    await writer.add(`${folderName}/${safeName}`, new zip.TextReader(item.text || ''), entryOptions);
                }

                let mergedContent = '';
                completedItems.forEach((item, idx) => {
                    mergedContent += `=== DOCUMENT ${idx+1} ===\n\n${item.text || ''}\n\n\n`;
                });
                await writer.add(`${folderName}/_merged_all_documents.txt`, new zip.TextReader(mergedContent), entryOptions);

                const content = await writer.close();
                if (exportFingerprint !== currentPiiFingerprint() || !piiExportGuard()) return;
                const url = URL.createObjectURL(content);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${folderName}.zip`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);

                showToast(password ? 'Password-protected AES-256 ZIP downloaded successfully' : 'ZIP archive downloaded successfully', 'check-circle');
            } catch (err) {
                console.error(err);
                showToast('Failed to generate ZIP archive', 'alert-circle');
            } finally {
                hideLoadingSpinner();
            }
        }

        function exportAllAsSingleTxt() {
            if (!piiExportGuard()) return;
            const completedItems = fileQueue.filter(f => f.status === 'completed');
            if (completedItems.length === 0) {
                showToast('No completed results to export', 'alert-circle');
                return;
            }
            if (!piiExportGuard()) return;

            const timestamp = getFormattedTimestamp();
            let mergedContent = `# BULK DOCUMENT STUDIO - MERGED EXPORT\n# Generated: ${new Date().toLocaleString()}\n# Total Items: ${completedItems.length}\n\n`;
            completedItems.forEach((item, idx) => {
                mergedContent += `==================================================\n`;
                mergedContent += `ITEM [${idx + 1}]: ${item.name}\n`;
                mergedContent += `==================================================\n\n`;
                mergedContent += `${item.text || ''}\n\n\n`;
            });

            const blob = new Blob([mergedContent], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `batch-${timestamp}.txt`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Merged text file downloaded', 'download');
        }

        function exportAsJson() {
            if (!piiExportGuard()) return;
            const timestamp = getFormattedTimestamp();
            const data = fileQueue.map(f => ({
                id: f.id,
                name: f.name,
                path: f.path || f.name,
                sourceFilename: f.sourceFilename || f.name,
                pageNumber: f.pageNumber || null,
                extractionMethod: f.extractionMethod || null,
                size: f.size,
                type: f.type,
                status: f.status,
                text: f.text || '',
                lowConfidenceWordsCount: (f.lowConfidenceWords || []).length,
                error: f.error || null,
                review: f.review || null
            }));

            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `batch-${timestamp}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('JSON export downloaded', 'code');
        }

        // Generate JSONC string
        
        function updateExportButtonsState() {
            const completedItems = fileQueue.filter(f => f.status === 'completed');
            const hasCompleted = completedItems.length > 0;
            const zipBtn = document.getElementById('exportZipBtn');
            const txtBtn = document.getElementById('exportTxtBtn');
            const jsonBtn = document.getElementById('exportJsonBtn');
            const jsoncBtn = document.getElementById('exportJsoncBtn');
            const jsonlBtn = document.getElementById('exportJsonlBtn');
            const previewBtn = document.getElementById('previewJsoncModalBtn');
            
            [zipBtn, txtBtn, jsonBtn, jsoncBtn, jsonlBtn, previewBtn].forEach(btn => {
                if (!btn) return;
                if (hasCompleted) {
                    btn.removeAttribute('disabled');
                    btn.classList.remove('opacity-50', 'cursor-not-allowed');
                } else {
                    btn.setAttribute('disabled', 'true');
                    btn.classList.add('opacity-50', 'cursor-not-allowed');
                }
            });
        }

        function generateJsoncString() {
            const documents = buildExportDocuments();
            const pages = documents.flatMap(d => d.pages);
            const metadata = {
                app: '@@EDITION_NAME@@',
                version: '@@VERSION@@',
                exportTimestamp: new Date().toISOString(),
                totalDocuments: documents.length,
                totalItems: pages.length,
                completedItems: pages.length,
                policyReferences: 'IM 05-09, IM 10-03',
                piiRedactionApplied: piiRedactionsApplied,
                piiScanState,
                piiFindings: pbgcPiiFindings.length,
                cleanedTextOmitted: pages.reduce((n, p) => n + p.blocks.flatMap(b => b.paragraphs).filter(x => x.cleanedTextOmitted).length, 0)
            };
            // Use a visible mark, not a space: a space could change the name into a PII value.
            const comment = value => String(value).replace(/[\r\n\u2028\u2029]/g, '\u2424');

            const parts = [
                `{\n`,
                `  // ====================================================================\n`,
                `  // BULK DOCUMENT STUDIO - RAW LLM PIPELINE JSONC EXPORT\n`,
                `  // Packaged with extracted text, structure & metadata for downstream LLM schema extraction\n`,
                `  // Structure: documents[] > pages[] > blocks[] > paragraphs[] > lines[]\n`,
                `  // Generated: ${new Date().toLocaleString()}\n`,
                `  // ====================================================================\n\n`,
                `  "schemaVersion": "1.0.0",\n`,
                `  "metadata": ${JSON.stringify(metadata, null, 2).replace(/\n/g, '\n  ')},\n\n`,
                `  "documents": [\n`
            ];
            documents.forEach((doc, idx) => {
                parts.push(`    {\n`);
                parts.push(`      // [Document ${idx + 1}] File: ${comment(doc.name)} (${formatBytes(doc.sizeBytes)})\n`);
                parts.push(`      // Type: ${comment(doc.mimeType)} | Pages: ${doc.pages.length} of ${doc.sourcePageCount} | Word Count: ${doc.wordCount} words\n`);
                const { pages: docPages, ...fields } = doc;
                for (const [key, value] of Object.entries(fields)) parts.push(`      ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`);
                // One text line for each page: indented structure would multiply the file size.
                parts.push(`      "pages": [\n${docPages.map(p => '        ' + JSON.stringify(p)).join(',\n')}\n      ]\n`);
                parts.push(`    }${idx < documents.length - 1 ? ',' : ''}\n`);
            });
            parts.push(`  ]\n}\n`);
            return parts.join('');
        }

        // JSONL: one JSON document on each line. Each document has the same form as in the JSONC export.
        function exportAsJsonl() {
            if (!piiExportGuard()) return;
            const documents = buildExportDocuments();
            if (documents.length === 0) {
                showToast('No completed results to export', 'alert-circle');
                return;
            }
            downloadBlob(new Blob(documents.map(d => JSON.stringify(d) + '\n'), { type: 'application/x-ndjson;charset=utf-8' }), `batch-${getFormattedTimestamp()}.jsonl`);
            showToast('JSONL downloaded', 'message-square-code');
        }

        // Open JSONC Preview Modal
        function openJsoncPreviewModal() {
            if (!piiExportGuard()) return;
            const completedItems = fileQueue.filter(f => f.status === 'completed');
            if (completedItems.length === 0) {
                showToast('No completed results to preview', 'alert-circle');
                return;
            }
            const jsoncStr = generateJsoncString();
            document.getElementById('jsoncPreviewArea').value = jsoncStr;
            toggleModal('jsoncPreviewModal', true);
        }

        function copyJsoncPreview() {
            if (!piiExportGuard()) return;
            const area = document.getElementById('jsoncPreviewArea');
            area.value = generateJsoncString();
            area.select();
            navigator.clipboard.writeText(area.value);
            showToast('JSONC copied to clipboard', 'copy');
        }

        // Export as JSONC (JSON with Comments) with consistent timestamp naming
        function exportAsJsonc() {
            if (!piiExportGuard()) return;
            const completedItems = fileQueue.filter(f => f.status === 'completed');
            if (completedItems.length === 0) {
                showToast('No completed results to export', 'alert-circle');
                return;
            }

            const timestamp = getFormattedTimestamp();
            const jsonc = generateJsoncString();
            const blob = new Blob([jsonc], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `batch-${timestamp}.jsonc`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('LLM-ready JSONC downloaded', 'message-square-code');
            toggleModal('jsoncPreviewModal', false);
        }

        // Modal & Toast Helpers
        function toggleModal(modalId, show) {
            const modal = document.getElementById(modalId);
            if (show) {
                modal.classList.add('flex');
                modal.classList.remove('hidden');
            } else {
                modal.classList.remove('flex');
                modal.classList.add('hidden');
            }
        }

        function showToast(message, iconName = 'check-circle') {
            const toast = document.getElementById('toast');
            const toastMessage = document.getElementById('toastMessage');
            const toastIcon = document.getElementById('toastIcon');

            toastMessage.textContent = message;
            toastIcon.setAttribute('data-lucide', iconName);
            refreshIcons();

            toast.classList.remove('translate-y-20', 'opacity-0');
            clearTimeout(showToast.timer); // An earlier message must not hide this one.
            showToast.timer = setTimeout(() => {
                toast.classList.add('translate-y-20', 'opacity-0');
            }, Math.max(3500, message.length * 60));
        }
