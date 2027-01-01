                    const tesseractOpts = {
                        workerPath: URL.createObjectURL(new Blob([document.getElementById('tesseractWorkerCode').textContent], { type: 'text/javascript' })),
                        workerBlobURL: false,
                        corePath: './vendor/core/',
                        langPath: './vendor/langs',
                        gzip: true,
                        logger: m => {
                            if (m && m.status) {
                                statusTextEl.textContent = `${m.status} (${Math.round((m.progress || 0) * 100)}%)`;
                            }
                        }
                    };
                    // The worker source is embedded in this HTML. Never fall back to Tesseract's CDN default.
